// Reads the file made by "Download records" and works out what can be added to the open workspace.
// Nothing here changes existing records. The caller adds the planned records and saves them.
const taskStatuses=['To do','Verify','Done']
const expenseTypes=['Purchase','Subscription']
const vatRates=['21%','9%','0%','Other']
const frequencies=['Weekly','Monthly','Quarterly','Yearly','Custom']
const units=['day','week','month','year']
const maxFileSize=10000000

const invalid=message=>Object.assign(Error(message),{code:'backup'})
const isObject=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
const isText=(v,max)=>typeof v==='string'&&!!v.trim()&&v.length<=max
const isWhole=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max
const isDate=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&v>='1900-01-01'&&v<='9500-12-31'&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v
const isTerm=v=>isObject(v)&&isWhole(v.count,1,365)&&units.includes(v.unit)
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
 if(!Array.isArray(e.attachments)||!e.attachments.every(d=>isObject(d)&&isObject(d.file)&&isText(d.file.name,1000)))return 'attachment list'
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
 return {expense,files:e.attachments.map(d=>d.file.name)}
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
   return {...e,id,attachments:[]}
  }),
  same:tasks.same+notes.same+expenses.same,
  kept:[...tasks.kept,...expenses.kept].map(item=>item.title),
  files:expenses.added.flatMap(e=>files.get(e).map(name=>({name,expense:e.title})))
 }
}

export {maxFileSize,parseBackup,planRestore,nextExpenseId}
