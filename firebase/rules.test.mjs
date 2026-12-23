import test from 'node:test'
import assert from 'node:assert/strict'
import {register} from 'node:module'
import {initializeApp} from 'firebase/app'
import {
 getFirestore,connectFirestoreEmulator,setLogLevel,doc,collection,getDoc,getDocs,setDoc,deleteDoc,Bytes
} from 'firebase/firestore/lite'

// studio-store.mjs imports Firebase by its browser URL. Point that URL at the
// same version from npm, so these tests run the workspace's real storage code.
register('data:text/javascript,'+encodeURIComponent(`
 const url='https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore-lite.js'
 export const resolve=(id,context,next)=>
  id===url?next('firebase/firestore/lite',{...context,parentURL:${JSON.stringify(import.meta.url)}}):next(id,context)
`))
const {openStorage}=await import('../workspace/assets/studio-store.mjs')

setLogLevel('silent') // refusals are expected here
const [host,port]=(process.env.FIRESTORE_EMULATOR_HOST||'').split(':')
assert.ok(port,'Run with "npm test", which starts the local Firestore emulator')

function connect(name,uid){
 const app=initializeApp({projectId:'demo-velita',apiKey:'demo'},name)
 const db=getFirestore(app)
 connectFirestoreEmulator(db,host,Number(port),uid?{mockUserToken:{sub:uid,email:uid+'@example.test'}}:{})
 return {app,db}
}
const owner=connect('owner','owner-uid')
const other=connect('other','other-uid')
const visitor=connect('visitor')

const fileId='doc-00000000-0000-4000-8000-000000000001'
const size=500*1024
const withFile={
 tasks:[{id:1,title:'Private task',status:'To do'}],notes:[],historyLog:[],
 expenses:[{id:'expense-1',amount:100,vat:21,date:'2026-12-01',attachments:[{id:fileId,file:{size}}]}]
}
const file=new Blob([new Uint8Array(size).fill(7)])
const record=db=>doc(db,'velitaStaff','owner-uid')
const part=(db,n=0)=>doc(db,'velitaStaff','owner-uid','attachments',fileId+'-'+n)
const refused=promise=>assert.rejects(promise,{code:'permission-denied'})

let store
test.before(async()=>{
 store=await openStorage(owner.app,'owner-uid')
 await store.save(withFile,0,[[fileId,file]])
})

test('the owner can save and reopen records and attachments through the workspace code',async()=>{
 assert.equal(store.cloud,true)
 assert.deepEqual(await store.load(),{rev:1,data:withFile})
 const saved=await store.file(fileId,size)
 assert.deepEqual(new Uint8Array(await saved.arrayBuffer()),new Uint8Array(await file.arrayBuffer()))
})

for(const [who,{app,db}] of [['a signed-out visitor',visitor],['another signed-in account',other]]){
 test(who+' cannot read the owner’s records or attachments',async()=>{
  await refused(getDoc(record(db)))
  await refused(getDoc(part(db)))
  await refused(getDocs(collection(db,'velitaStaff')))
  await refused(getDocs(collection(record(db),'attachments')))
  const attempt=await openStorage(app,'owner-uid')
  await refused(attempt.load())
  await refused(attempt.file(fileId,size))
 })
 test(who+' cannot change, add or delete the owner’s records or attachments',async()=>{
  await refused(setDoc(record(db),{document:'{}',revision:2}))
  await refused(deleteDoc(record(db)))
  await refused(setDoc(part(db),{body:Bytes.fromUint8Array(new Uint8Array(1))}))
  await refused(setDoc(part(db,99),{body:Bytes.fromUint8Array(new Uint8Array(1))}))
  await refused(deleteDoc(part(db)))
  assert.deepEqual(await store.load(),{rev:1,data:withFile})
  assert.equal((await store.file(fileId,size)).size,size)
 })
}

test('paths the workspace does not use are refused, even to a signed-in account',async()=>{
 for(const {db} of [visitor,owner,other]){
  await refused(getDoc(doc(db,'elsewhere','item')))
  await refused(setDoc(doc(db,'elsewhere','item'),{value:1}))
  await refused(getDoc(doc(db,'velitaStaff','owner-uid','elsewhere','item')))
 }
})

test('the owner can remove an attachment, which deletes all of its pieces',async()=>{
 const without={...withFile,expenses:[{...withFile.expenses[0],attachments:[]}]}
 assert.equal(await store.save(without,1,[]),2)
 for(const n of [0,1])assert.equal((await getDoc(part(owner.db,n))).exists(),false)
})
