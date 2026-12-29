import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.17.1/firebase-app.js'
import { getAuth,onAuthStateChanged,signInWithEmailAndPassword,sendPasswordResetEmail,signOut } from 'https://www.gstatic.com/firebasejs/12.17.1/firebase-auth.js'
import { openStorage } from './studio-store.mjs?v=4'
import { openCustomers } from './customers-store.mjs?v=2'

const firebaseConfig = {
        apiKey: "AIzaSyA90LSnCB1a7THq7Ze_BVQElGwvD6R-dhY",
        authDomain: "velita-1d360.firebaseapp.com",
        projectId: "velita-1d360",
        storageBucket: "velita-1d360.firebasestorage.app",
        messagingSenderId: "827857841403",
        appId: "1:827857841403:web:bef04968f35edd0ad7d45e",
        measurementId: "G-XCLFF0P9GV"
    }
const app=initializeApp(firebaseConfig)
const auth=getAuth(app)
const el=id=>document.getElementById(id)
const email=el('workEmail'),password=el('pass'),forgot=el('forgot'),login=el('login')
const message=el('message'),form=el('loginForm')
let mounted=null,opening=false
function state(text='',pending=false){
 form.noValidate=false
 message.textContent=text
 login.disabled=forgot.disabled=pending
 login.querySelector('span').textContent=pending?'Please wait…':'Sign in'
 form.setAttribute('aria-busy',String(pending))
}
function errorText(error){
 if(error.code==='auth/network-request-failed')return 'Check your connection and try again.'
 if(error.code==='auth/too-many-requests')return 'Too many attempts. Please wait a moment before trying again.'
 return 'Check your work email and password, then try again.'
}
form.addEventListener('submit',async e=>{
 e.preventDefault()
 if(login.disabled)return
 state('Signing in…',true)
 try{
  if(auth.currentUser){await open(auth.currentUser);return}
  await signInWithEmailAndPassword(auth,email.value.trim(),password.value)
 }catch(err){
  state(errorText(err))
  password.select()
 }
})
forgot.addEventListener('click',async()=>{
 if(!email.reportValidity())return
 state('Requesting a reset link…',true)
 try{
  await sendPasswordResetEmail(auth,email.value.trim(),{url:location.origin+'/workspace/'})
  state('If that email has a workspace account, a reset link is on its way.')
 }catch(err){
  state(err.code==='auth/user-not-found'?'If that email has a workspace account, a reset link is on its way.':'Couldn’t request a reset. Check your email and try again.')
 }
})
function sheet(path){
 return new Promise((resolve,reject)=>{
  const link=document.createElement('link')
  link.rel='stylesheet'
  link.href='/workspace/assets/'+path+'?v=5'
  link.media='not all'
  link.onload=()=>resolve(link)
  link.onerror=()=>{link.remove();reject(new Error('Style unavailable'))}
  document.head.append(link)
 })
}
async function open(user){
 if(opening||mounted)return
 opening=true
 state('Opening your workspace…',true)
 password.value=''
 try{
  const [studio,store,customers,layout,finance,people]=await Promise.all([
   import('./studio.mjs?v=10'),openStorage(app,user.uid),openCustomers(app),
   sheet('studio.css'),sheet('finance.css'),sheet('customers.css')
  ])
  if(auth.currentUser?.uid!==user.uid){location.reload();return}
  mounted=user.uid
  const root=el('workspace-shell').content.cloneNode(true)
  document.querySelector('link[href*="entrance.css"]').remove()
  document.body.replaceChildren(root)
  document.querySelector('meta[name=theme-color]').content='#21110c'
  layout.media=finance.media=people.media='all'
  studio.mount(user,store,()=>signOut(auth),customers)
 }catch(err){
  if(mounted){
   document.body.innerHTML='<main><h1>Velita</h1><p>Unable to load this workspace. <a href="/workspace/">Try again</a></p></main>'
  }else{
   state('Couldn’t open your workspace. Check the connection and try again.')
   login.querySelector('span').textContent='Try again'
   // Already signed in, so trying again needs no password.
   form.noValidate=true
  }
 }finally{opening=false}
}
function endSession(){
 document.body.replaceChildren()
 location.replace('/workspace/')
}
onAuthStateChanged(auth,user=>{
 if(mounted&&user?.uid!==mounted){endSession();return}
 if(user)open(user)
 else state()
},()=>state('Unable to verify your sign-in. Please reload.'))
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
