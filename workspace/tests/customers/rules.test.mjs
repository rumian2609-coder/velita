import test from 'node:test'
import assert from 'node:assert/strict'
import {initializeApp} from 'firebase/app'
import {getFirestore,connectFirestoreEmulator,setLogLevel,doc,collection,getDoc,getDocs,setDoc,updateDoc,deleteDoc,serverTimestamp,Timestamp} from 'firebase/firestore/lite'

setLogLevel('silent') // refusals are expected here
const [host,port]=(process.env.FIRESTORE_EMULATOR_HOST||'').split(':')
assert.ok(port,'Run with "npm test", which starts the local Firestore emulator')
function connect(name,uid){
 const db=getFirestore(initializeApp({projectId:'demo-velita',apiKey:'demo'},name))
 connectFirestoreEmulator(db,host,Number(port),uid?{mockUserToken:{sub:uid}}:{})
 return db
}
const studio=connect('studio','studio-uid'),stranger=connect('stranger','other-uid'),visitor=connect('visitor')
const refused=promise=>assert.rejects(promise,{code:'permission-denied'})
const demo=(db,id='rules-open')=>doc(db,'velitaDemos',id)
const page=(db,id)=>doc(demo(db,id),'site','page')
const note=(db,n='A'.repeat(20),id)=>doc(demo(db,id),'notes',n)
const good=()=>({tag:'Change',text:'Hello',at:serverTimestamp()})

test.before(async()=>{
 for(const [id,open] of [['rules-open',true],['rules-paused',false]]){
  await setDoc(demo(studio,id),{name:'Shop',open,type:'file'})
  await setDoc(page(studio,id),{html:'<h1>Hi</h1>'})
 }
 await setDoc(doc(studio,'velitaCustomers','rules-open'),{name:'Shop',username:'shop',pin:'1234'})
 await setDoc(doc(studio,'velitaLogins','abc'),{demo:'rules-open'})
})

for(const [who,db] of [['a visitor',visitor],['another signed-in account',stranger]]){
 test(who+' can open a demo they hold the login for',async()=>{
  assert.equal((await getDoc(doc(db,'velitaLogins','abc'))).data().demo,'rules-open')
  assert.equal((await getDoc(doc(db,'velitaLogins','unknown'))).exists(),false)
  assert.equal((await getDoc(demo(db))).data().name,'Shop')
  assert.equal((await getDoc(page(db))).data().html,'<h1>Hi</h1>')
  await updateDoc(demo(db),{seen:serverTimestamp()})
 })
 test(who+' cannot list customers, logins, demos or notes, or read a PIN',async()=>{
  for(const name of ['velitaCustomers','velitaLogins','velitaDemos'])await refused(getDocs(collection(db,name)))
  await refused(getDoc(doc(db,'velitaCustomers','rules-open')))
  await refused(getDocs(collection(demo(db),'notes')))
 })
 test(who+' cannot add, change or remove customers, logins or websites',async()=>{
  await refused(setDoc(doc(db,'velitaCustomers','x'),{name:'x'}))
  await refused(setDoc(doc(db,'velitaLogins','x'),{demo:'x'}))
  await refused(deleteDoc(doc(db,'velitaLogins','abc')))
  await refused(setDoc(demo(db,'x'),{open:true}))
  await refused(setDoc(page(db),{html:'changed'}))
  await refused(updateDoc(demo(db),{name:'changed'}))
  await refused(updateDoc(demo(db),{seen:serverTimestamp(),url:'https://example.com'}))
  await refused(updateDoc(demo(db),{seen:Timestamp.fromMillis(1)}))
  await refused(deleteDoc(demo(db)))
 })
 test(who+' can send and take back a note, but not read or change one',async()=>{
  await setDoc(note(db),good())
  await refused(getDoc(note(db)))
  await refused(updateDoc(note(db),{done:true}))
  await deleteDoc(note(db))
  assert.equal((await getDoc(note(studio))).exists(),false)
 })
 test(who+' cannot send a note that breaks the limits',async()=>{
  for(const bad of [{text:''},{text:'x'.repeat(601)},{text:5},{tag:'Other'},{done:true},{at:Timestamp.fromMillis(1)}])await refused(setDoc(note(db),{...good(),...bad}))
  await refused(setDoc(note(db,'"><img src=x>'),good()))
 })
 test(who+' is shut out of a paused demo',async()=>{
  await refused(getDoc(demo(db,'rules-paused')))
  await refused(getDoc(page(db,'rules-paused')))
  await refused(setDoc(note(db,undefined,'rules-paused'),good()))
  await refused(updateDoc(demo(db,'rules-paused'),{seen:serverTimestamp()}))
 })
}
