// Records saved in this browser before the account had synced ones.
// Everything here only adds to the synced workspace. It never edits or removes a synced record.
const text=v=>String(v??'').trim()
const list=v=>Array.isArray(v)?v:[]
const taskKey=t=>text(t.title).toLowerCase()
const noteKey=n=>JSON.stringify([text(n.title),text(n.text)])
const expenseKey=e=>JSON.stringify([text(e.title).toLowerCase(),e.date,e.amount,e.currency||null,e.original??null])
const taskDetails=t=>JSON.stringify([t.status,t.phase,t.priority])
const expenseDetails=e=>JSON.stringify([e.type,e.vat,e.vatRate,e.schedule||null,list(e.changes)])

// Each synced record can account for one older record, so two identical purchases stay two.
function matcher(records,key){
 const left=new Map()
 for(const r of records){const k=key(r);left.set(k,[...(left.get(k)||[]),r])}
 return r=>left.get(key(r))?.shift()
}

function compare(older,synced){
 const plan={tasks:[],notes:[],expenses:[],files:[],changed:0}
 const task=matcher(synced.tasks,taskKey)
 for(const t of older.tasks){
  const same=task(t)
  if(!same)plan.tasks.push(t)
  else if(taskDetails(same)!==taskDetails(t))plan.changed++
 }
 const note=matcher(synced.notes,noteKey)
 for(const n of older.notes)if(!note(n))plan.notes.push(n)
 // Attachment ids are random, so a shared one means the same expense even after an edit.
 // Expense ids are only counters. Two devices can use the same one for different expenses.
 const owners=new Map(synced.expenses.flatMap(e=>e.attachments.map(d=>[d.id,e])))
 const expense=matcher(synced.expenses.filter(e=>!older.expenses.some(o=>o.attachments.some(d=>owners.get(d.id)===e))),expenseKey)
 for(const e of older.expenses){
  const same=e.attachments.map(d=>owners.get(d.id)).find(Boolean)||expense(e)
  if(!same){plan.expenses.push(e);continue}
  if(expenseKey(same)!==expenseKey(e)||expenseDetails(same)!==expenseDetails(e))plan.changed++
  for(const d of e.attachments)if(!owners.has(d.id))plan.files.push({expense:same.id,title:same.title,attachment:d})
 }
 plan.count=plan.tasks.length+plan.notes.length+plan.expenses.length+plan.files.length
 return plan
}

function combine(synced,plan,blobs){
 const data=structuredClone(synced),uploads=[]
 let lost=0,added=0
 const attach=(d,parent)=>{
  const file=blobs.get(d.id)
  if(!file){lost++;return false}
  parent.attachments.push({...structuredClone(d),link:parent.id})
  uploads.push([d.id,file])
  return true
 }
 const ids=new Set(data.tasks.map(t=>t.id))
 let nextTask=Math.max(83,...ids,...plan.tasks.map(t=>t.id))
 for(const t of plan.tasks){
  const id=ids.has(t.id)?++nextTask:t.id
  ids.add(id)
  data.tasks.push({...structuredClone(t),id})
  added++
 }
 for(const n of plan.notes){data.notes.push(structuredClone(n));added++}
 let nextExpense=Math.max(data.expenses.length,...data.expenses.map(e=>Number(e.id.slice(8))))
 for(const e of plan.expenses){
  const copy={...structuredClone(e),id:'expense-'+ ++nextExpense,attachments:[]}
  for(const d of e.attachments)attach(d,copy)
  data.expenses.push(copy)
  added++
 }
 for(const f of plan.files)if(attach(f.attachment,data.expenses.find(e=>e.id===f.expense)))added++
 return {data,uploads,lost,added}
}

const crcTable=Uint32Array.from({length:256},(_,n)=>{
 for(let i=0;i<8;i++)n=n&1?n>>>1^0xedb88320:n>>>1
 return n
})
function crc32(bytes){
 let c=0xffffffff
 for(const b of bytes)c=crcTable[(c^b)&255]^c>>>8
 return (c^0xffffffff)>>>0
}
// Uncompressed zip, so the records and their original files arrive as one download.
async function zip(entries){
 const parts=[],directory=[]
 let offset=0
 for(const [path,blob] of entries){
  const name=new TextEncoder().encode(path)
  const fields=new DataView(new ArrayBuffer(26))
  fields.setUint16(0,20,true)
  fields.setUint16(2,0x800,true)
  fields.setUint16(8,33,true)
  fields.setUint32(10,crc32(new Uint8Array(await blob.arrayBuffer())),true)
  fields.setUint32(14,blob.size,true)
  fields.setUint32(18,blob.size,true)
  fields.setUint16(22,name.length,true)
  const tail=new DataView(new ArrayBuffer(14))
  tail.setUint32(10,offset,true)
  parts.push(new Uint8Array([80,75,3,4]),fields,name,blob)
  directory.push(new Uint8Array([80,75,1,2,20,0]),fields,tail,name)
  offset+=30+name.length+blob.size
 }
 const size=directory.reduce((n,p)=>n+p.byteLength,0)
 const end=new DataView(new ArrayBuffer(22))
 end.setUint32(0,0x06054b50,true)
 end.setUint16(8,entries.length,true)
 end.setUint16(10,entries.length,true)
 end.setUint32(12,size,true)
 end.setUint32(16,offset,true)
 return new Blob([...parts,...directory,end],{type:'application/zip'})
}

function olderRecords(cloud,local,record,hidden){
 async function read(attachments){
  const blobs=new Map()
  for(const d of attachments){
   const file=await local.file(d.id).catch(()=>null)
   if(file?.size===d.file.size)blobs.set(d.id,file)
  }
  return blobs
 }
 return {
  hidden,
  compare:synced=>compare(record.data,synced),
  async hide(){this.hidden=true;await local.settle('hidden',record.rev)},
  async download(){
   const json=new Blob([JSON.stringify(record)],{type:'application/json'})
   const attachments=record.data.expenses.flatMap(e=>e.attachments)
   if(!attachments.length)return {name:'Velita-older-records.json',blob:json,lost:0}
   const blobs=await read(attachments)
   const files=attachments.filter(d=>blobs.has(d.id)).map((d,i)=>[`files/${i+1}-${d.file.name.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_')}`,blobs.get(d.id)])
   return {name:'Velita-older-records.zip',blob:await zip([['records.json',json],...files]),lost:attachments.length-blobs.size}
  },
  // Compare with the account again at this point. Another tab or device may have changed it.
  async merge(entry){
   const synced=await cloud.load()
   if(!synced.data)throw Error('No synced records')
   const plan=compare(record.data,synced.data)
   const blobs=await read([...plan.expenses.flatMap(e=>e.attachments),...plan.files.map(f=>f.attachment)])
   const {data,uploads,lost,added}=combine(synced.data,plan,blobs)
   let result=synced
   if(added){
    data.historyLog=[entry(added),...data.historyLog].slice(0,200)
    result={rev:await cloud.save(data,synced.rev,uploads),data}
   }
   if(added||!plan.count)await local.settle('copied',record.rev)
   return {record:result,added,lost}
  }
 }
}

export {compare,combine,zip,olderRecords}
