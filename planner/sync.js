// One planner on every device. Uses the same sign-in as the Velita workspace and keeps the planner as one
// private record next to the workspace's own (velitaStaff/{uid}/attachments/planner-0), which the
// live access rules already limit to the studio account. Each device keeps its own full copy and works offline.
const V='https://www.gstatic.com/firebasejs/12.17.1/',KEY='personal-planner-1',BASE=KEY+'-base',app=window.PlannerApp,J=x=>JSON.parse(JSON.stringify(x));
const config={apiKey:'AIzaSyA90LSnCB1a7THq7Ze_BVQElGwvD6R-dhY',authDomain:'velita-1d360.firebaseapp.com',projectId:'velita-1d360',storageBucket:'velita-1d360.firebasestorage.app',messagingSenderId:'827857841403',appId:'1:827857841403:web:bef04968f35edd0ad7d45e'};
const LIMIT=393000; // the rules allow 393,216 bytes in one record
let A,F,auth,db,user=null,timer=0,running=null,again=false,fails=0,dirty=false;

const bytes=async s=>{const raw=new TextEncoder().encode(s);if(raw.length<LIMIT*.8||typeof CompressionStream==='undefined')return raw;return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())};
const text=async b=>b[0]===0x1f&&b[1]===0x8b?new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text():new TextDecoder().decode(b);
const base={get(){try{const b=JSON.parse(localStorage.getItem(BASE));return b&&b.uid===user.uid?b.data:undefined}catch{return undefined}},set(data){try{localStorage.setItem(BASE,JSON.stringify({uid:user.uid,data}))}catch{}},clear(){try{localStorage.removeItem(BASE)}catch{}}};
const say=o=>app.status(o);

async function sync(){
  if(!user)return;if(running){again=true;return running}
  running=(async()=>{
    const who=user.uid,ref=F.doc(db,'velitaStaff',who,'attachments','planner-0');const dirty0=dirty;dirty=false;
    try{
      if(navigator.onLine===false)throw{code:'unavailable'};
      if(dirty0||fails)say({state:'busy'});
      let sent=null;
      const out=await F.runTransaction(db,async tx=>{
        const snap=await tx.get(ref),remote=snap.exists()?clean(JSON.parse(await text(snap.data().body.toUint8Array()))):null;
        if(snap.exists()&&!remote)throw{code:'unreadable'};
        const mine=J(app.get()),b=base.get();sent=mine;
        const own=!app.isFresh()&&!mine.sample; // an example day is never shared, and never mixed into real plans
        if(!own)return remote;
        // the first time on this device, what is already in the account wins where the two differ
        const all=remote?clean(J(b===undefined?merge(undefined,remote,mine):merge(b,mine,remote))):mine;
        if(!remote||!same(all,remote)){const body=await bytes(JSON.stringify(all));if(body.length>LIMIT)throw{code:'too-big'};tx.set(ref,{body:F.Bytes.fromUint8Array(body)})}
        return all});
      if(user?.uid!==who)return;
      if(out){base.set(out);const now=J(app.get()),later=app.isFresh()||now.sample?out:merge(sent,now,out);if(!same(later,now)||app.isFresh())app.set(later);if(!same(clean(J(app.get())),out))again=true}
      fails=0;say({on:true,state:'ok',note:''});
    }catch(e){
      if(user?.uid!==who)return;fails++;const c=String(e?.code||'').replace(/^firestore\//,'');dirty=true;
      if(c==='permission-denied'||c==='unauthenticated')say({state:'error',note:'This account can’t keep a planner. Sign in with your studio account.'});
      else if(c==='too-big')say({state:'error',note:'The planner has grown too big to share. Save a copy, then delete some old plans.'});
      else if(c==='unreadable')say({state:'error',note:'The shared copy can’t be read, so nothing was changed. This device keeps its own.'});
      else{say({state:'wait',note:''});clearTimeout(timer);timer=setTimeout(sync,Math.min(3e5,4000*2**fails))}
      again=false;
    }
  })().finally(()=>{running=null;if(again){again=false;touch()}});
  return running}
const touch=()=>{if(!user)return;dirty=true;clearTimeout(timer);timer=setTimeout(sync,1200)};
const words=c=>({'auth/network-request-failed':'Check your connection and try again.','auth/too-many-requests':'Too many attempts. Wait a moment, then try again.'})[c]||'That email and password don’t match. Check both and try again.';

window.PlannerSync={touch,now:sync,
  async signIn(email,password){try{await start();await A.signInWithEmailAndPassword(auth,email,password);return{}}catch(e){return{error:String(e?.code).startsWith('auth/')?words(e.code):'Couldn’t reach the sign-in service. Check your connection and try again.'}}},
  async signOut(){clearTimeout(timer);base.clear();user=null;say({on:false,state:'off',email:''});try{await A.signOut(auth)}catch{}}};
let ready;
function start(){return ready=ready||(async()=>{
  const[{initializeApp},a,f]=await Promise.all(['app','auth','firestore-lite'].map(n=>import(`${V}firebase-${n}.js`)));A=a;F=f;
  const fb=initializeApp(config);auth=A.getAuth(fb);db=F.getFirestore(fb);window.PlannerSyncReady?.({A,F,auth,db});
  await new Promise(done=>A.onAuthStateChanged(auth,u=>{if(u?.uid!==user?.uid){user=u;if(u){say({on:true,state:'busy',email:u.email||'',note:''});sync()}else{clearTimeout(timer);say({on:false,state:'off',email:''})}}done()},done))})().catch(e=>{ready=null;throw e})}
start().catch(()=>{});
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(dirty){clearTimeout(timer);sync()}}else sync()});
addEventListener('online',()=>{fails=0;ready?sync():start().catch(()=>{})});addEventListener('focus',()=>{if(user&&!running)sync()});
setInterval(()=>{if(!document.hidden&&user&&!running)sync()},45000);
