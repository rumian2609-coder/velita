
import {compare,olderRecords} from './older-records.mjs?v=1'
const cloudEnabled=true
const fileSize=384*1024
const files=data=>new Map((data?.expenses||[]).flatMap(e=>e.attachments.map(d=>[d.id,d.file.size])))
const empty=()=>({rev:0,data:null})
function check(state){
 if(!state||!Number.isSafeInteger(state.rev)||state.rev<0||state.rev&&!state.data)throw Error('Invalid stored record')
 if(!state.data)return state
 const {tasks,notes,expenses,historyLog}=state.data
 if(![tasks,notes,expenses,historyLog].every(Array.isArray))throw Error('Invalid collections')
 if(!tasks.every(t=>Number.isSafeInteger(t.id)&&typeof t.title==='string'&&['Verify','To do','Done'].includes(t.status)))throw Error('Invalid tasks')
 for(const e of expenses){
  if(!/^expense-\d+$/.test(e.id)||!Number.isSafeInteger(e.amount)||!Number.isSafeInteger(e.vat)||!/^\d{4}-\d\d-\d\d$/.test(e.date)||!Array.isArray(e.attachments)||e.currency!=null&&!/^[A-Z]{3}$/.test(e.currency))throw Error('Invalid expense')
  if(e.schedule&&(!['Weekly','Monthly','Yearly','Quarterly','Custom'].includes(e.schedule.frequency)||!Number.isInteger(e.schedule.count)||e.schedule.count<1||!Array.isArray(e.changes)))throw Error('Invalid schedule')
  for(const d of e.attachments)if(!/^doc-[a-f0-9-]{36}$/.test(d.id)||!d.file||!Number.isSafeInteger(d.file.size)||d.file.size>20000000||d.file.size<1)throw Error('Invalid attachment')
 }
 return state
}
function conflict(){
 return Object.assign(new Error('Newer records exist'),{code:'conflict'})
}
async function localStore(uid){
 const db=await new Promise((resolve,reject)=>{
  const req=indexedDB.open('velita-studio-v2',1)
  req.onupgradeneeded=()=>{req.result.createObjectStore('records');req.result.createObjectStore('attachments')}
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>resolve(req.result)
 })
 const read=(table,key)=>new Promise((resolve,reject)=>{
  const q=db.transaction(table).objectStore(table).get(key)
  q.onerror=()=>reject(q.error)
  q.onsuccess=()=>resolve(q.result)
 })
 const key=id=>[uid,id]
 return {
  cloud:false,
  async load(){return check(await read('records',uid)||empty())},
  async file(id){return read('attachments',key(id))},
  // Remember what happened to this browser's records, so later edits in the account don't bring the notice back.
  async settled(rev){
   const mark=await read('records',[uid,'settled']).catch(()=>null)
   return mark?.rev===rev?mark.state:null
  },
  settle(state,rev){
   return new Promise(resolve=>{
    const tx=db.transaction('records','readwrite')
    tx.oncomplete=()=>resolve(true)
    tx.onabort=()=>resolve(false)
    tx.objectStore('records').put({rev,state},[uid,'settled'])
   }).catch(()=>false)
  },
  async save(data,rev,uploads){
   check({data,rev})
   return new Promise((resolve,reject)=>{
    const tx=db.transaction(['records','attachments'],'readwrite')
    const records=tx.objectStore('records'),attachments=tx.objectStore('attachments')
    let cause
    tx.onabort=()=>reject(cause||tx.error||Error('Write cancelled'))
    tx.oncomplete=()=>resolve(rev+1)
    const q=records.get(uid)
    q.onsuccess=()=>{
     const before=q.result||empty()
     if(before.rev!==rev){cause=conflict();tx.abort();return}
     const next=files(data)
     for(const [id,file] of uploads)attachments.put(file,key(id))
     for(const id of files(before.data).keys())if(!next.has(id))attachments.delete(key(id))
     records.put({rev:rev+1,data},uid)
    }
   })
  }
 }
}
async function firestoreStore(app,uid){
 const {getFirestore,doc,getDoc,runTransaction,writeBatch,Bytes}=await import('https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore-lite.js')
 const db=getFirestore(app)
 const root=doc(db,'velitaStaff',uid)
 function unpack(snap){
  if(!snap.exists())return empty()
  const {revision,document}=snap.data()
  return check({rev:revision,data:JSON.parse(document)})
 }
 const part=(id,n)=>doc(root,'attachments',id+'-'+n)
 async function writeFile(id,file){
  let batch=writeBatch(db)
  for(let offset=0,i=0;offset<file.size;offset+=fileSize,i++){
   const blob=file.slice(offset,offset+fileSize)
   const bytes=new Uint8Array(await blob.arrayBuffer())
   batch.set(part(id,i),{body:Bytes.fromUint8Array(bytes)})
   if(i%12===11||offset+fileSize>=file.size){await batch.commit();batch=writeBatch(db)}
  }
 }
 // Saves sent since the last confirmed one. A lost reply leaves it unknown which of them arrived.
 const sent=new Set()
 // Files this tab uploaded for a save that is not confirmed yet.
 const uploaded=new Map()
 async function removeUnused(kept){
  for(const [id,size] of uploaded){
   if(!kept.has(id))try{
    const batch=writeBatch(db)
    for(let i=0;i<Math.ceil(size/fileSize);i++)batch.delete(part(id,i))
    await batch.commit()
   }catch{continue}
   uploaded.delete(id)
  }
 }
 const cloud={
  cloud:true,
  async load(){return unpack(await getDoc(root))},
  async file(id,size){
   const parts=[]
   for(let i=0;i<Math.ceil(size/fileSize);i++){
    const snapshot=await getDoc(part(id,i))
    if(!snapshot.exists())throw Error('File incomplete')
    parts.push(snapshot.data().body.toUint8Array())
   }
   const result=new Blob(parts)
   if(result.size!==size)throw Error('File incomplete')
   return result
  },
  // own: the uploads exist only in this tab, so a refused save may remove them again.
  async save(data,rev,uploads,own=false){
   check({data,rev})
   const document=JSON.stringify(data)
   if(new TextEncoder().encode(document).length>1000000)throw Object.assign(Error('Storage limit'),{code:'size'})
   const next=files(data)
   let before
   const refuseNewer=()=>{if(before.rev!==rev&&!(before.rev>rev&&sent.has(JSON.stringify(before.data))))throw conflict()}
   try{
    if(uploads.length){
     before=unpack(await getDoc(root))
     refuseNewer()
     for(const [id,file] of uploads){
      if(own)uploaded.set(id,file.size)
      await writeFile(id,file)
     }
    }
    sent.add(document)
    const saved=await runTransaction(db,async tx=>{
     before=unpack(await tx.get(root))
     refuseNewer()
     if(before.rev>rev&&JSON.stringify(before.data)===document)return before.rev
     for(const [id,size] of files(before.data))if(!next.has(id)){
      for(let i=0;i<Math.ceil(size/fileSize);i++)tx.delete(part(id,i))
     }
     tx.set(root,{document,revision:before.rev+1})
     return before.rev+1
    })
    sent.clear()
    await removeUnused(next)
    return saved
   }catch(err){
    if(err.code==='conflict')await removeUnused(files(before.data))
    throw err
   }
  }
 }
 return cloud
}
async function openStorage(app,uid){
 if(!cloudEnabled)return localStore(uid)
 const cloud=await firestoreStore(app,uid)
 let local
 try{local=await localStore(uid)}catch{return cloud}
 const existing=await local.load()
 if(!existing.rev)return cloud
 const remote=await cloud.load()
 if(!remote.rev){
  const uploads=[]
  for(const [id,size] of files(existing.data)){
   const file=await local.file(id)
   if(!file||file.size!==size)throw Error('Missing local file')
   uploads.push([id,file])
  }
  await cloud.save(existing.data,0,uploads)
  await local.settle('copied',existing.rev)
  return cloud
 }
 const state=await local.settled(existing.rev)
 if(state==='copied')return cloud
 if(compare(existing.data,remote.data).count)cloud.older=olderRecords(cloud,local,existing,state==='hidden')
 else await local.settle('copied',existing.rev)
 return cloud
}

export {openStorage}
