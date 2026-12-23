(() => {
 'use strict';
 const q=s=>document.querySelector(s);
 const calm=matchMedia('(prefers-reduced-motion: reduce)');
 // The customer list is in demos/customers.js. The PIN is a courtesy, not a security check.
 const demos=window.velitaDemos||{};
 const store={
  get(k,d){try{return JSON.parse(localStorage.getItem('velita-demo-'+k))??d}catch{return d}},
  set(k,v){try{localStorage.setItem('velita-demo-'+k,JSON.stringify(v))}catch{}}
 };
 let open=store.get('open',null);
 if(!Object.hasOwn(demos,open))open=null;
 // Each customer has their own notes on this browser.
 let notes=[];
 function loadNotes(){const kept=store.get('notes-'+open,[]);notes=Array.isArray(kept)?kept:[]}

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
 form.onsubmit=e=>{
  e.preventDefault();
  const name=user.value.trim().toLowerCase();
  if(!name)return problem('Enter the username we gave you.',user);
  if(pin.value.length<4)return problem('Enter all 4 numbers of your PIN.',pin);
  if(!Object.hasOwn(demos,name)||demos[name].pin!==pin.value)return problem('That username and PIN don’t match. Check them and try again.');
  open=name;store.set('open',open);pin.value='';enter();
 };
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
  frame();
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

 // Views. The hash keeps the browser's Back button working.
 const viewer=q('#viewer'),page=[q('#mast'),q('#main'),q('#contact')];
 let current='';
 function frame(){const f=q('#demoFrame'),src=demos[open].page;if(f.getAttribute('src')!==src)f.src=src}
 function go(name){show(name);if(location.hash!=='#'+name)location.hash=name}
 function show(name){
  if(name==='preview'&&!open){askLogin(false);name='demo';q('#demo').scrollIntoView();}
  const was=current;current=name==='preview'?name:'';
  viewer.hidden=current!=='preview';
  page.forEach(el=>el.inert=!!current);
  if(current==='preview'){frame();q('#demoName').textContent='Demo for '+demos[open].name;loadNotes();text.value=store.get('unsaved-'+open,'');drawNotes();if(was!==current)q('#grip').focus({preventScroll:true})}
  dispatchEvent(new Event('resize'));
 }
 addEventListener('hashchange',()=>show(location.hash.slice(1)));
 q('#leave').onclick=()=>{go('home');scrollTo({top:0,behavior:'instant'});q('#mast .signature').focus({preventScroll:true})};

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
 function save(){store.set('notes-'+open,notes);drawNotes()}
 function drawNotes(){
  q('#notesBtn span').textContent=notes.length?'Notes '+notes.length:'Notes';
  q('#noteList').replaceChildren(...notes.map(n=>{
   const li=el('li','',n.text),row=el('div'),del=el('button','textbtn','Delete');
   del.type='button';del.setAttribute('aria-label','Delete note: '+n.text);
   del.onclick=()=>{notes=notes.filter(o=>o!==n);save();q('#noteStatus').textContent='Note deleted.';text.focus()};
   row.append(el('span','',label(n)),del);li.append(row);return li;
  }));
 }
 text.oninput=()=>store.set('unsaved-'+open,text.value);
 q('#noteForm').onsubmit=e=>{
  e.preventDefault();const value=text.value.trim();
  if(!value){q('#noteStatus').textContent='Write your note first.';text.focus();return}
  notes=[{id:Date.now(),tag:q('[name=tag]:checked').value,text:value,at:Date.now()},...notes];
  text.value='';store.set('unsaved-'+open,'');save();
  q('#noteStatus').textContent='Saved in this browser. Velita can’t see it yet.';
 };

 if(location.hash==='#preview')show('preview');
})();
