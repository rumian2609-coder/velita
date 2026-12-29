import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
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

function connect(name,account){
 const app=initializeApp({projectId:'demo-velita',apiKey:'demo'},name)
 const db=getFirestore(app)
 connectFirestoreEmulator(db,host,Number(port),account?{mockUserToken:{sub:account,email:account+'@example.test'}}:{})
 return {app,db}
}
// The rules name one account, so the owner here is whichever account they name.
const uid=readFileSync(new URL('firestore.rules',import.meta.url),'utf8').match(/uid == '([^']+)'/)[1]
const owner=connect('owner',uid)
const other=connect('other','other-uid')
const visitor=connect('visitor')

const fileId='doc-00000000-0000-4000-8000-000000000001'
const size=500*1024
const withFile={
 tasks:[{id:1,title:'Private task',status:'To do'}],notes:[],historyLog:[],
 expenses:[{id:'expense-1',amount:100,vat:21,date:'2026-12-01',attachments:[{id:fileId,file:{size}}]}]
}
const file=new Blob([new Uint8Array(size).fill(7)])
const record=db=>doc(db,'velitaStaff',uid)
const part=(db,n=0)=>doc(db,'velitaStaff',uid,'attachments',fileId+'-'+n)
const refused=promise=>assert.rejects(promise,{code:'permission-denied'})

let store
test.before(async()=>{
 store=await openStorage(owner.app,uid)
 await store.save(withFile,0,[[fileId,file]])
})

test('the owner can save and reopen records and attachments through the workspace code',async()=>{
 assert.equal(store.cloud,true)
 assert.deepEqual(await store.load(),{rev:1,data:withFile})
 const saved=await store.file(fileId,size)
 assert.deepEqual(new Uint8Array(await saved.arrayBuffer()),new Uint8Array(await file.arrayBuffer()))
})

// The planner at /planner/ keeps one record beside the workspace's files.
test('the owner can keep the planner, up to one record in size, and nobody else can reach it',async()=>{
 const planner=db=>doc(db,'velitaStaff',uid,'attachments','planner-0')
 const body=n=>({body:Bytes.fromUint8Array(new Uint8Array(n).fill(7))})
 await setDoc(planner(owner.db),body(393216))
 assert.equal((await getDoc(planner(owner.db))).data().body.toUint8Array().length,393216)
 await refused(setDoc(planner(owner.db),body(393217)))
 await refused(setDoc(planner(owner.db),{...body(10),more:1}))
 for(const {db} of [visitor,other]){
  await refused(getDoc(planner(db)))
  await refused(setDoc(planner(db),body(10)))
  await refused(deleteDoc(planner(db)))
 }
})

for(const [who,{app,db}] of [['a signed-out visitor',visitor],['another signed-in account',other]]){
 test(who+' cannot read the owner’s records or attachments',async()=>{
  await refused(getDoc(record(db)))
  await refused(getDoc(part(db)))
  await refused(getDocs(collection(db,'velitaStaff')))
  await refused(getDocs(collection(record(db),'attachments')))
  const attempt=await openStorage(app,uid)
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

test('another signed-in account cannot open a workspace of its own',async()=>{
 const own=await openStorage(other.app,'other-uid')
 await refused(own.load())
 await refused(own.save({tasks:[],notes:[],expenses:[],historyLog:[]},0,[]))
 await refused(setDoc(doc(other.db,'velitaStaff','other-uid'),{document:'{}',revision:1}))
})

test('even the owner cannot skip a revision or save an unexpected shape',async()=>{
 const {document}=(await getDoc(record(owner.db))).data()
 await refused(setDoc(record(owner.db),{document,revision:1}))
 await refused(setDoc(record(owner.db),{document,revision:3}))
 await refused(setDoc(record(owner.db),{document,revision:2,extra:true}))
 await refused(setDoc(part(owner.db),{body:'text'}))
})

test('paths the workspace does not use are refused, even to a signed-in account',async()=>{
 for(const {db} of [visitor,owner,other]){
  await refused(getDoc(doc(db,'elsewhere','item')))
  await refused(setDoc(doc(db,'elsewhere','item'),{value:1}))
  await refused(getDoc(doc(db,'velitaStaff',uid,'elsewhere','item')))
 }
})

test('the owner can remove an attachment, which deletes all of its pieces',async()=>{
 const without={...withFile,expenses:[{...withFile.expenses[0],attachments:[]}]}
 assert.equal(await store.save(without,1,[]),2)
 for(const n of [0,1])assert.equal((await getDoc(part(owner.db,n))).exists(),false)
})

test('the owner can remove an uploaded file that no saved record uses',async()=>{
 const {rev,data}=await store.load(),unused='doc-00000000-0000-4000-8000-000000000002'
 assert.equal(await store.save(data,rev,[[unused,file]],true),rev+1)
 for(const n of [0,1])assert.equal((await getDoc(doc(record(owner.db),'attachments',unused+'-'+n))).exists(),false)
})
