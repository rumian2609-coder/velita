import {writeArchive,openArchive,isArchive} from './studio-archive.mjs?v=1';

// Reads a workspace backup, with or without attached files, and works out what can be added to the open workspace.
// Nothing here changes existing records. The caller adds the planned records and saves them.
const taskStatuses=['To do','Verify','Done']
const expenseTypes=['Purchase','Subscription']
const vatRates=['21%','9%','0%','Other']
const frequencies=['Weekly','Monthly','Quarterly','Yearly','Custom']
const units=['day','week','month','year']
const kinds=['Invoice','Receipt','Credit note','Statement','Contract','Other']
const maxRecordsSize=10000000,maxAttachmentSize=20000000
const recordsName='Velita-workspace.json'

const invalid=message=>Object.assign(Error(message),{code:'backup'})
const isObject=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
const isText=(v,max)=>typeof v==='string'&&!!v.trim()&&v.length<=max
const isWhole=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max
const isDate=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&v>='1900-01-01'&&v<='9500-12-31'&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v
const isTerm=v=>isObject(v)&&isWhole(v.count,1,365)&&units.includes(v.unit)
const isAttachment=d=>isObject(d)&&typeof d.id==='string'&&/^doc-[a-f0-9-]{36}$/.test(d.id)&&isText(d.title,200)&&kinds.includes(d.kind)&&isObject(d.file)&&isText(d.file.name,1000)&&/\.(pdf|jpe?g|png|webp|txt|csv)$/i.test(d.file.name)&&isWhole(d.file.size,1,maxAttachmentSize)
const optional=v=>v===undefined||v===null

function readTask(t,{phases,priorities}){
 if(!isText(t.title,200))return 'title'
 if(!isWhole(t.id,1,1e9))return 'number'
 if(!taskStatuses.includes(t.status))return 'status'
 if(!phases.includes(t.phase))return 'phase'
 if(!priorities.includes(t.priority))return 'priority'
 for(const key of ['effort','time'])if(!optional(t[key])&&(typeof t[key]!=='string'||t[key].length>200))return key
 const task={id:t.id,title:t.title,status:t.status,phase:t.phase,priority:t.priority}
 for(const key of ['effort','time'])if(!optional(t[key]))task[key]=t[key]
 return task
}
function readNote(n){
 if(!isText(n.title,200))return 'title'
 if(typeof n.text!=='string'||n.text.length>50000)return 'text'
 return {title:n.title,text:n.text}
}
function readExpense(e){
 if(!isText(e.title,200))return 'description'
 if(typeof e.id!=='string'||!/^expense-\d{1,9}$/.test(e.id))return 'number'
 if(!expenseTypes.includes(e.type))return 'type'
 if(!isDate(e.date))return 'date'
 if(!isWhole(e.amount,1,100000000))return 'amount'
 if(!isWhole(e.vat,0,e.amount)||!vatRates.includes(e.vatRate))return 'VAT'
 const foreign=!optional(e.currency)
 if(foreign&&(typeof e.currency!=='string'||!/^[A-Z]{3}$/.test(e.currency)||!isWhole(e.original,1,999999999999999)))return 'currency'
 if(!Array.isArray(e.attachments)||!e.attachments.every(d=>isAttachment(d)))return 'attachment list'
 const expense={id:e.id,title:e.title,type:e.type,date:e.date,amount:e.amount,vat:e.vat,vatRate:e.vatRate,
  currency:foreign?e.currency:null,original:foreign?e.original:null,schedule:null,changes:[]}
 if(e.type==='Subscription'){
  const s=e.schedule
  if(!isTerm(s)||!frequencies.includes(s.frequency)||!isText(s.label,100)||!optional(e.intro)&&!isTerm(e.intro))return 'renewal schedule'
  if(!isWhole(e.renewal,1,999999999999999))return 'renewal price'
  if(!Array.isArray(e.changes)||!e.changes.every(c=>isObject(c)&&isDate(c.date)&&c.date>e.date&&isWhole(c.price,1,999999999999999))||new Set(e.changes.map(c=>c.date)).size!==e.changes.length)return 'price changes'
  expense.schedule={count:s.count,unit:s.unit,frequency:s.frequency,label:s.label}
  expense.intro=e.intro?{count:e.intro.count,unit:e.intro.unit}:null
  expense.renewal=e.renewal
  expense.changes=e.changes.map(c=>({date:c.date,price:c.price})).sort((a,b)=>a.date.localeCompare(b.date))
 }else if(!optional(e.schedule))return 'renewal schedule'
 return {expense,files:e.attachments.map(d=>({id:d.id,title:d.title,kind:d.kind,name:d.file.name,size:d.file.size}))}
}

// One bad record rejects the whole file, so a damaged backup is never restored in part.
function parseBackup(text,choices){
 let json
 try{json=JSON.parse(text)}catch{throw invalid('This file is not valid JSON.')}
 const data=isObject(json)?json.data:null
 if(!isObject(data)||![data.tasks,data.notes,data.expenses].every(Array.isArray))throw invalid('This is not a Velita records download.')
 const read=(list,name,reader)=>list.map((item,i)=>{
  const result=isObject(item)?reader(item,choices):'format'
  if(typeof result==='string')throw invalid(`${name} ${i+1} in this file has an invalid ${result}. Nothing was restored.`)
  return result
 })
 return {tasks:read(data.tasks,'Task',readTask),notes:read(data.notes,'Note',readNote),expenses:read(data.expenses,'Expense',readExpense)}
}

// The ID keeps names unique and lets restore match a file. The original name follows it for people browsing the ZIP.
const fileEntry=(id,name)=>'files/'+id+'-'+name.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_')
// getFile returns the stored file. Files that cannot be read are reported instead of stopping the backup.
async function createBackup(text,getFile,progress=()=>{}){
 const list=JSON.parse(text).data.expenses.flatMap(e=>e.attachments.map(d=>({d,expense:e.title})))
 const entries=[{name:recordsName,blob:new Blob([text],{type:'application/json'})}],missing=[]
 for(const [i,{d,expense}] of list.entries()){
  progress(i+1,list.length)
  try{entries.push({name:fileEntry(d.id,d.file.name),blob:await getFile(d)})}
  catch{missing.push({name:d.file.name,expense})}
 }
 return {blob:await writeArchive(entries),count:entries.length-1,missing}
}
// Returns the records text and a reader that gives an attachment's bytes, or null if the backup does not hold it.
async function openBackup(file){
 if(!await isArchive(file)){
  if(file.size>maxRecordsSize)throw invalid('This file is too large to be a records download.')
  return {text:await file.text(),read:async()=>null}
 }
 const entries=await openArchive(file)
 const records=entries.find(e=>!e.name.startsWith('__MACOSX/')&&(e.name===recordsName||e.name.endsWith('/'+recordsName)))
 if(!records)throw invalid('This ZIP is not a Velita backup.')
 const folder=records.name.slice(0,-recordsName.length)+'files/'
 const files=new Map(entries.filter(e=>e.name.startsWith(folder)).map(e=>[e.name.slice(folder.length,folder.length+40),e]))
 return {
  text:new TextDecoder().decode(await records.read(maxRecordsSize)),
  async read({id,size}){
   const entry=files.get(id)
   if(!entry)return null
   if(entry.size!==size)throw invalid('This backup file is damaged or incomplete.')
   return entry.read(maxAttachmentSize)
  }
 }
}

const fold=s=>s.trim().toLowerCase()
const expenseNumber=e=>Number(e.id.slice(8))
const nextExpenseId=expenses=>'expense-'+(expenses.reduce((n,e)=>Math.max(n,expenseNumber(e)),0)+1)
// Compare the parts a person can edit. IDs, attachments and key order do not matter.
const taskKey=t=>JSON.stringify([fold(t.title),t.status,t.phase,t.priority])
const noteKey=n=>JSON.stringify([n.title.trim(),n.text.replace(/\r\n/g,'\n')])
const term=t=>t?[t.count,t.unit]:null
const expenseKey=e=>JSON.stringify([e.title.trim(),e.type,e.date,e.amount,e.vat,e.vatRate,e.currency??null,e.currency?e.original:null,
 e.schedule?[term(e.schedule),e.schedule.frequency,term(e.intro),e.renewal,(e.changes||[]).map(c=>[c.date,c.price])]:null])

// Pair each saved record with at most one record already in the workspace, exact copies first,
// so genuine duplicates inside a backup are all restored.
function compare(saved,existing,key,isEdited){
 const free=new Map()
 for(const item of existing){
  const k=key(item)
  free.set(k,[...(free.get(k)||[]),item])
 }
 const rest=saved.filter(item=>!free.get(key(item))?.pop())
 const left=new Set([...free.values()].flat())
 const added=[],kept=[]
 for(const item of rest){
  const match=[...left].find(other=>isEdited(item,other))
  if(match){left.delete(match);kept.push(item)}
  else added.push(item)
 }
 return {added,kept,same:saved.length-rest.length}
}
function planRestore(backup,current){
 const files=new Map(backup.expenses.map(({expense,files})=>[expense,files]))
 const tasks=compare(backup.tasks,current.tasks,taskKey,(a,b)=>fold(a.title)===fold(b.title))
 const notes=compare(backup.notes,current.notes,noteKey,()=>false)
 const expenses=compare([...files.keys()],current.expenses,expenseKey,(a,b)=>a.id===b.id&&fold(a.title)===fold(b.title))
 // Keep the saved number when it is free. Otherwise use one that neither side has.
 const taskIds=new Set(current.tasks.map(t=>t.id))
 let nextTask=[...current.tasks,...backup.tasks].reduce((n,t)=>Math.max(n,t.id),83)
 const expenseIds=new Set(current.expenses.map(e=>e.id))
 let nextExpense=[...current.expenses,...files.keys()].reduce((n,e)=>Math.max(n,expenseNumber(e)),0)
 const attachments=[]
 return {
  tasks:tasks.added.map(t=>{
   const id=taskIds.has(t.id)?++nextTask:t.id
   taskIds.add(id)
   return {...t,id}
  }),
  notes:notes.added.map(n=>({...n})),
  expenses:expenses.added.map(e=>{
   const id=expenseIds.has(e.id)?'expense-'+(++nextExpense):e.id
   expenseIds.add(id)
   const restored={...e,id,attachments:[]}
   for(const file of files.get(e))attachments.push({...file,expense:restored})
   return restored
  }),
  attachments,
  same:tasks.same+notes.same+expenses.same,
  kept:[...tasks.kept,...expenses.kept].map(item=>item.title),
  missing:[]
 }
}
// Puts the files held by the backup on the expenses being restored and lists the ones it does not hold.
// Each gets a new ID, so it can never replace a file that is already stored.
async function attachFiles(plan,read,progress=()=>{}){
 for(const [i,{id,size,name,title,kind,expense}] of plan.attachments.entries()){
  progress(i+1,plan.attachments.length)
  const bytes=await read({id,size})
  if(bytes)expense.attachments.push({id:'doc-'+crypto.randomUUID(),file:new File([bytes],name),link:expense.id,title,kind})
  else plan.missing.push({name,expense:expense.title})
 }
 return plan
}

export {createBackup,openBackup,parseBackup,planRestore,attachFiles,nextExpenseId}
