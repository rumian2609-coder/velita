(() => {
 'use strict';
 const q=s=>document.querySelector(s);
 const calm=matchMedia('(prefers-reduced-motion: reduce)');
 // Logins, demo websites and notes are kept in Firebase. Rumi adds them on the workspace's Customers page.
 let loaded;
 const remote=()=>loaded??=import('./demo-store.mjs?v=1').catch(err=>{loaded=null;throw err});
 const store={
  get(k,d){try{return JSON.parse(localStorage.getItem('velita-demo-'+k))??d}catch{return d}},
  set(k,v){try{localStorage.setItem('velita-demo-'+k,JSON.stringify(v))}catch{}}
 };
 let open=null,saved=store.get('login',null);
 // Each customer has their own list of sent notes on this browser.
 let notes=[];
 function loadNotes(){const kept=store.get('notes-'+open.id,[]);notes=Array.isArray(kept)?kept:[]}

 // Entry
 const form=q('#demoForm'),user=q('#demoUser'),pin=q('#demoPin'),error=q('#demoError'),start=q('#demoStart');
 function askLogin(focus=true){
  q('#demoIntro').hidden=true;form.hidden=false;start.setAttribute('aria-expanded','true');
  if(focus)user.focus({preventScroll:innerWidth>900});
 }
 start.onclick=()=>askLogin();
 function problem(text,field){
  error.textContent=text;
  [user,pin].forEach(el=>el.setAttribute('aria-invalid',String(!!text&&(!field||el===field))));
  if(text)(field||pin).focus();
 }
 user.oninput=()=>problem('');
 pin.oninput=()=>{pin.value=pin.value.replace(/\D/g,'');problem('')};
 const submit=form.querySelector('.solid'),submitText=submit.innerHTML;
 const offline='We couldn’t check your login. Check your connection and try again.',paused='This demo is closed for now. Write to hello@velita.co and we’ll help.';
 // Finds the demo that belongs to a login. Throws an error whose message can be shown, with the field it is about.
 async function login(username,code){
  const fail=(message,field)=>Object.assign(Error(message),{field}),name=username.trim().toLowerCase();
  if(!name)throw fail('Enter the username we gave you.','user');
  if(code.length<4)throw fail('Enter all 4 numbers of your PIN.','pin');
  let api,key,demo;
  try{api=await remote();key=await api.loginKey(name,code);demo=await api.openDemo(key)}
  catch(err){throw fail(err.code==='paused'?paused:offline)}
  if(!demo)throw fail('That username and PIN don’t match. Check them and try again.');
  if(!hasPage(demo))throw fail('Your demo isn’t ready yet. We’ll let you know when it is.','user');
  open=demo;saved=key;store.set('login',key);
  api.markOpened(demo.id).catch(()=>{});
  frame();
 }
 form.onsubmit=async e=>{
  e.preventDefault();if(submit.disabled||busy)return;
  submit.disabled=true;submit.textContent='Checking…';
  try{await login(user.value,pin.value);pin.value='';enter()}
  catch(err){problem(err.message,{user,pin}[err.field])}
  finally{submit.disabled=false;submit.innerHTML=submitText}
 };
 const hasPage=demo=>demo.type==='file'?!!demo.html:/^https:\/\//.test(demo.url||'');
 // Logging in walks through the arches, into the light and out onto the demo.
 const section=q('#demo'),hall=q('.hall'),walk=q('#walk'),white=q('#whiteout'),wide=matchMedia('(min-width: 951px)');
 const wait=ms=>new Promise(done=>setTimeout(done,ms));
 let busy=false;
 new IntersectionObserver((seen,watch)=>{
  if(!seen.some(x=>x.isIntersecting))return;
  watch.disconnect();if(wide.matches&&!calm.matches){walk.preload='auto';walk.load()}
 },{rootMargin:'60%'}).observe(section);
 section.addEventListener('pointermove',e=>{
  if(e.pointerType!=='mouse'||calm.matches||busy)return;
  hall.style.setProperty('--hx',(.5-e.clientX/innerWidth)*18+'px');hall.style.setProperty('--hy',(.5-e.clientY/innerHeight)*10+'px');
 },{passive:true});
 async function enter(){
  if(busy)return;
  if(calm.matches)return go('preview');
  busy=true;document.activeElement.blur();
  try{
   section.scrollIntoView({behavior:'smooth',block:wide.matches?'start':'end'});
   await wait(Math.abs(section.getBoundingClientRect()[wide.matches?'top':'bottom']-(wide.matches?0:innerHeight))>12?480:0);
   let filmed=wide.matches&&walk.readyState>=3;
   if(filmed){walk.currentTime=0;await walk.play().catch(()=>{filmed=false})}
   if(!filmed){hall.style.setProperty('--lightX',wide.matches?'65%':'51.5%');hall.style.setProperty('--lightY',wide.matches?'58%':'64%')}
   section.classList.toggle('filmed',filmed);section.classList.add('walking');
   await wait(filmed?1450:1050);
   white.classList.add('on');await wait(520);
   go('preview');
   await wait(120);
  }finally{
   white.classList.remove('on');walk.pause();section.classList.remove('walking','filmed');busy=false;
  }
 }

 // Modern has its own login form and way in, and shares the login and everything after it.
 window.velitaDemo={login,async open(){
  white.classList.add('on');await wait(calm.matches?0:520);
  go('preview');await wait(120);white.classList.remove('on');
 }};

 // Views. The hash keeps the browser's Back button working.
 const viewer=q('#viewer'),modern=q('#modern'),page=[q('#mast'),q('#main'),q('#contact'),modern];
 let current='';
 // An uploaded website runs in a sandbox, apart from velita.co.
 let framed=null;
 function frame(){
  if(framed===open)return;
  framed=open;
  const f=document.createElement('iframe'),file=open.type==='file';
  f.id='demoFrame';f.title='Your demo website';
  f.sandbox='allow-scripts allow-forms allow-popups'+(file?'':' allow-same-origin allow-popups-to-escape-sandbox');
  f.src=file?URL.createObjectURL(new Blob([open.html],{type:'text/html;charset=utf-8'})):open.url;
  q('#demoFrame').replaceWith(f);
 }
 function go(name){show(name);if(location.hash!=='#'+name)location.hash=name}
 function show(name){
  if(name==='preview'&&!open){askLogin(false);name='demo';q('#demo').scrollIntoView();}
  const was=current;current=name==='preview'?name:'';
  viewer.hidden=current!=='preview';
  page.forEach(el=>el.inert=!!current||(el!==modern&&document.documentElement.classList.contains('modern-on')));
  if(current==='preview'){frame();q('#demoName').textContent='Demo for '+open.name;loadNotes();text.value=store.get('unsaved-'+open.id,'');drawNotes();if(was!==current)q('#grip').focus({preventScroll:true})}
  dispatchEvent(new Event('resize'));
 }
 addEventListener('hashchange',()=>show(location.hash.slice(1)));
 q('#leave').onclick=()=>{
  if(document.documentElement.classList.contains('modern-on')){go('demo');modern.focus();return}
  go('home');scrollTo({top:0,behavior:'instant'});q('#mast .signature').focus({preventScroll:true});
 };

 // The floating window rests in one of four corners.
 const box=q('#float'),grip=q('#grip');
 let hold=null;
 function corner(v,h){box.dataset.corner=v+h;store.set('corner',v+h)}
 const kept=store.get('corner','br');if(/^[bt][lr]$/.test(kept))box.dataset.corner=kept;
 grip.addEventListener('pointerdown',e=>{
  if(e.button||hold)return;
  hold={id:e.pointerId,x:e.clientX,y:e.clientY,r:box.getBoundingClientRect()};
  grip.setPointerCapture(e.pointerId);
 });
 grip.addEventListener('pointermove',e=>{
  if(!hold||hold.id!==e.pointerId)return;
  const {r}=hold,dx=Math.max(4-r.left,Math.min(innerWidth-4-r.right,e.clientX-hold.x)),dy=Math.max(4-r.top,Math.min(innerHeight-4-r.bottom,e.clientY-hold.y));
  box.classList.add('held');box.style.transform=`translate(${dx}px,${dy}px)`;
 });
 grip.addEventListener('lostpointercapture',()=>{
  if(!hold)return;hold=null;
  if(!box.classList.contains('held'))return;
  const a=box.getBoundingClientRect();
  box.classList.remove('held');box.style.transform='';
  corner(a.top+a.height/2<innerHeight/2?'t':'b',a.left+a.width/2<innerWidth/2?'l':'r');
  glide(a);
 });
 function glide(a){
  if(calm.matches)return;
  const b=box.getBoundingClientRect();
  box.animate([{transform:`translate(${a.left-b.left}px,${a.top-b.top}px)`},{transform:'none'}],{duration:380,easing:'cubic-bezier(.22,1,.36,1)'});
 }
 grip.onkeydown=e=>{
  let [v,h]=box.dataset.corner;
  if(e.key==='ArrowLeft')h='l';else if(e.key==='ArrowRight')h='r';else if(e.key==='ArrowUp')v='t';else if(e.key==='ArrowDown')v='b';else return;
  e.preventDefault();const a=box.getBoundingClientRect();corner(v,h);glide(a);
 };
 q('#shrink').onclick=()=>{box.classList.add('small');q('#restore').focus()};
 q('#restore').onclick=()=>{box.classList.remove('small');q('#shrink').focus()};
 q('#sizeBtn').onclick=e=>{
  const phone=viewer.dataset.size!=='phone';viewer.dataset.size=phone?'phone':'full';
  e.currentTarget.setAttribute('aria-pressed',String(phone));
 };
 const pane=q('#notesPane'),text=q('#noteText');
 q('#notesBtn').onclick=e=>{
  pane.hidden=!pane.hidden;e.currentTarget.setAttribute('aria-expanded',String(!pane.hidden));
  if(!pane.hidden)text.focus({preventScroll:true});
 };

 // Notes are kept in this browser only.
 const when=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
 const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
 const names={Change:'Change this',Like:'I like this',Question:'Question'};
 const label=n=>names[n.tag]+' · '+when.format(n.at);
 function save(){store.set('notes-'+open.id,notes);drawNotes()}
 function drawNotes(){
  q('#notesBtn span').textContent=notes.length?'Notes '+notes.length:'Notes';
  q('#noteList').replaceChildren(...notes.map(n=>{
   const li=el('li','',n.text),row=el('div'),del=el('button','textbtn','Delete');
   del.type='button';del.setAttribute('aria-label','Delete note: '+n.text);
   del.onclick=async()=>{
    del.disabled=true;
    try{await (await remote()).deleteNote(open.id,n.id)}catch{del.disabled=false;q('#noteStatus').textContent='Not deleted. Check your connection and try again.';return}
    notes=notes.filter(o=>o!==n);save();q('#noteStatus').textContent='Note deleted.';text.focus();
   };
   row.append(el('span','',label(n)),del);li.append(row);return li;
  }));
 }
 text.oninput=()=>store.set('unsaved-'+open.id,text.value);
 const send=q('#noteForm .solid');
 q('#noteForm').onsubmit=async e=>{
  e.preventDefault();if(send.disabled)return;
  const value=text.value.trim(),tag=q('[name=tag]:checked').value,status=q('#noteStatus');
  if(!value){status.textContent='Write your note first.';text.focus();return}
  send.disabled=true;status.textContent='Sending…';
  try{
   const id=await (await remote()).sendNote(open.id,{tag,text:value});
   notes=[{id,tag,text:value,at:Date.now()},...notes];
   if(text.value.trim()===value){text.value='';store.set('unsaved-'+open.id,'')}
   save();status.textContent='Sent to Velita.';
  }catch(err){status.textContent=err.code==='permission-denied'?'This demo is closed for now, so your note was not sent.':'Not sent. Check your connection and try again.'}
  finally{send.disabled=false}
 };

 // Reopening the page returns to the demo that was open.
 async function reopen(){
  white.classList.add('on');
  try{const demo=saved&&await (await remote()).openDemo(saved);if(demo&&hasPage(demo))open=demo}catch{}
  show('preview');white.classList.remove('on');
 }
 if(location.hash==='#preview')reopen();
})();
