// What a customer's browser may do: open a demo with its login, and leave notes.
// workspace/assets/customer-rules.mjs holds the matching access rules.
const sdk='https://www.gstatic.com/firebasejs/12.17.1/'
const config={
 apiKey:'AIzaSyA90LSnCB1a7THq7Ze_BVQElGwvD6R-dhY',
 authDomain:'velita-1d360.firebaseapp.com',
 projectId:'velita-1d360',
 appId:'1:827857841403:web:bef04968f35edd0ad7d45e'
}
// A login is stored under a hash, so usernames and PINs are never listed in public.
export async function loginKey(username,pin){
 const bytes=new TextEncoder().encode('velita-demo\n'+username.trim().toLowerCase()+'\n'+pin)
 return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('')
}
let opening
function connect(){
 opening??=(async()=>{
  const [{initializeApp},lite]=await Promise.all([import(sdk+'firebase-app.js'),import(sdk+'firebase-firestore-lite.js')])
  return {lite,db:lite.getFirestore(initializeApp(config,'demo'))}
 })().catch(err=>{opening=null;throw err})
 return opening
}
const notes=(lite,db,id)=>lite.collection(db,'velitaDemos',id,'notes')

// Throws 'permission-denied' while the live rules do not allow customer logins yet.
export async function checkLogins(){
 const {lite,db}=await connect()
 await lite.getDoc(lite.doc(db,'velitaLogins','check'))
}
// Returns null for an unknown login. A paused demo throws an error with code 'paused'.
export async function openDemo(key){
 const {lite,db}=await connect()
 const login=await lite.getDoc(lite.doc(db,'velitaLogins',key))
 if(!login.exists())return null
 const id=login.data().demo
 let demo
 try{demo=await lite.getDoc(lite.doc(db,'velitaDemos',id))}
 catch(err){throw err.code==='permission-denied'?Object.assign(Error('Demo paused'),{code:'paused'}):err}
 if(!demo.exists())return null
 const {name,type,url}=demo.data()
 const html=type==='file'?(await lite.getDoc(lite.doc(db,'velitaDemos',id,'site','page'))).data()?.html:null
 return {id,name,type,url,html}
}
export async function markOpened(id){
 const {lite,db}=await connect()
 await lite.updateDoc(lite.doc(db,'velitaDemos',id),{seen:lite.serverTimestamp()})
}
export async function sendNote(id,{tag,text}){
 const {lite,db}=await connect()
 const ref=lite.doc(notes(lite,db,id))
 await lite.setDoc(ref,{tag,text,at:lite.serverTimestamp()})
 return ref.id
}
export async function deleteNote(id,note){
 const {lite,db}=await connect()
 await lite.deleteDoc(lite.doc(notes(lite,db,id),note))
}
