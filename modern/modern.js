/* Velita, Modern look. The homepage shows this page in a frame, and looks.js there does the switching.
   The copper is film and pictures, drawn beforehand. Nothing here runs all the time: the browser plays the films
   that are in view, and the rest only moves when someone moves it. */
{
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const calm=matchMedia('(prefers-reduced-motion:reduce)');
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), mix=(a,b,k)=>a+(b-a)*k, rest=ms=>new Promise(r=>setTimeout(r,ms));
const PARTS=['home','work','demo','studio','contact'].map(id=>document.getElementById(id));
let awake=false;

/* ---------- films: each one lies over its first picture. It is fetched when it comes near, and plays while it is in view ---------- */
const videos=$$('video'), near=new Set(), seen=new Set(), size=innerWidth>800?'big':'small', still=calm.matches||navigator.connection?.saveData;
for(const [set,rootMargin] of [[near,'60% 0px'],[seen,'-1px 0px']]){
  const watch=new IntersectionObserver(es=>{ for(const e of es) set[e.isIntersecting?'add':'delete'](e.target); films(); },{rootMargin});
  videos.forEach(v=>watch.observe(v));
}
videos.forEach(v=>{ v.onplaying=()=>v.classList.add('on'); v.onerror=()=>v.classList.remove('on'); }); // the picture stays if a film can't play
function films(){
  for(const v of videos){
    const may=awake&&!still&&!v.closest('.show:not(.on)');
    if(may&&near.has(v)&&!v.src){ v.preload='auto'; v.muted=true; v.src=`media/${v.dataset[size]}.mp4`; }
    if(!may||!seen.has(v)) v.pause(); else if(v.paused) v.play().catch(()=>{});
  }
}

/* ---------- the work ---------- */
const tabs=$$('[role=tab]'), panels=$$('[role=tabpanel]'), shows=$$('.show'); let tab=0;
function pick(i,focus){
  if(i===tab) return; tab=i; stir(.6);
  tabs.forEach((b,n)=>{b.setAttribute('aria-selected',n===i);b.tabIndex=n===i?0:-1}); panels.forEach((p,n)=>p.hidden=n!==i);
  shows.forEach((s,n)=>{s.classList.toggle('on',n===i);s.inert=n!==i}); films(); if(focus) tabs[i].focus();
}
shows.forEach((s,n)=>{s.inert=n!==0});
tabs.forEach((b,i)=>{ b.onclick=()=>pick(i); b.onkeydown=e=>{ const d={ArrowRight:1,ArrowDown:1,ArrowLeft:2,ArrowUp:2}[e.key]; if(d){e.preventDefault();pick((i+d)%3,true)} }; });

// The website stands at an angle, so the line between house and drawing does too. Where it runs, from left to right:
// its top, the handle and its bottom, in percent of the picture.
const LINES=[[[.17,10.67],[1.4,48.93],[2.46,82.3]],[[7.46,9.97],[8.5,49.33],[9.41,83.59]],[[15.19,9.23],[16.02,49.75],[16.75,84.96]],[[23.39,8.44],[23.99,50.19],[24.51,86.41]],[[32.11,7.61],[32.45,50.66],[32.74,87.95]],[[41.41,6.71],[41.44,51.16],[41.47,89.58]],[[51.33,5.76],[51.02,51.7],[50.75,91.31]],[[61.95,4.74],[61.25,52.26],[60.64,93.16]],[[73.34,3.65],[72.19,52.87],[71.2,95.13]],[[85.58,2.47],[83.92,53.53],[82.5,97.24]],[[98.79,1.21],[96.54,54.23],[94.62,99.51]]];
const wipe=$('#wipe'), house=$('#house'), edge=$('#edge'), knob=$('#knob'), along=(a,b,k)=>[mix(a[0],b[0],k),mix(a[1],b[1],k)];
function uncover(at){
  const x=clamp(at,LINES[0][1][0],LINES[10][1][0]), i=clamp(LINES.findIndex(l=>l[1][0]>=x)-1,0,9), k=(x-LINES[i][1][0])/(LINES[i+1][1][0]-LINES[i][1][0]);
  const [top,mid,bottom]=[0,1,2].map(n=>along(LINES[i][n],LINES[i+1][n],k)), pc=p=>p.map(v=>v.toFixed(2)+'%').join(' '), px=([x,y])=>[x*15.88,y*11.99].map(v=>v.toFixed(1));
  house.style.clipPath=`polygon(-2% -20%,${pc(along(top,bottom,-.3))},${pc(along(top,bottom,1.3))},-2% 130%)`;
  const [x1,y1]=px(along(top,bottom,.136)), [x2,y2]=px(along(top,bottom,.905)); for(const [n,v] of Object.entries({x1,y1,x2,y2})) edge.setAttribute(n,v);
  knob.setAttribute('transform',`translate(${px(mid)})`);
}
let shown=false;
wipe.oninput=()=>{ shown=true; stir(.12); uncover(+wipe.value); };
uncover(+wipe.value);
// The first look at it slides the drawing in, which shows that the line can move.
let inView=false;
new IntersectionObserver(([e])=>{ inView=e.isIntersecting; demonstrate(250); },{threshold:.6}).observe($('#s0 .page'));
function demonstrate(wait){
  if(!inView||!awake||shown||calm.matches) return; shown=true;
  const start=performance.now()+wait, to=+wipe.value; let last=to;
  requestAnimationFrame(function step(now){
    if(+wipe.value!==last) return; // someone has taken over
    const k=clamp((now-start)/1300); wipe.value=mix(97,to,k*k*(3-2*k)); last=+wipe.value; uncover(last); if(k<1) requestAnimationFrame(step);
  });
}

// The phone leans with the finger, and swings back when it's let go.
const phone=$('#turn'); let held=null;
phone.onpointerdown=e=>{ held={x:e.clientX,y:e.clientY}; phone.setPointerCapture(e.pointerId); phone.classList.add('held'); };
phone.onpointermove=e=>{ if(!held) return; stir(.1); const lean=(d,most)=>most*Math.tanh(d/220); phone.style.transform=`perspective(1400px) rotateY(${lean(e.clientX-held.x,38).toFixed(2)}deg) rotateX(${lean(held.y-e.clientY,16).toFixed(2)}deg)`; };
phone.onlostpointercapture=()=>{ held=null; phone.classList.remove('held'); phone.style.transform=''; };

// The tiles: left, top, width and height in percent, which one lies in front, and what it says
const TILES=[[0,10.36,29.53,37.48,1],[22.64,5.64,36.28,44.86,3,'Approve homepage',1],[57.03,0,42.97,52.24,5,'Check mobile layout',1],[.07,47.76,31.55,38.39,0,'Test enquiry form',0],[25.54,48.76,34.05,43.45,2,'Connect domain',0],[57.91,50,39.66,50,4,'Publish website',0]];
const box=$('#tiles');
box.innerHTML=TILES.map(([x,y,w,h,z,name],i)=>`<${name?`button type="button" aria-label="${name}"`:'div role="img"'} class="tile" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%;z-index:${z}">${(name?[0,1]:[0,1,2,3,4,5]).map(s=>`<img src="media/tile-${i}-${s}.webp" alt="" loading="lazy">`).join('')}</${name?'button':'div'}>`).join('');
const tiles=[...box.children];
function tick(){
  const done=TILES.filter(t=>t[6]).length;
  tiles.forEach((el,i)=>{ const at=i?TILES[i][6]:done; [...el.children].forEach((img,s)=>img.classList.toggle('on',s===at)); if(i) el.setAttribute('aria-pressed',!!at); else el.setAttribute('aria-label',`Website launch, ${done} of 5 done`); });
}
tick();
box.onclick=e=>{ const i=tiles.indexOf(e.target.closest('button')); if(i<0) return; TILES[i][6]^=1; stir(.45); tick(); };

/* ---------- sound: a low chord that opens up when something moves ---------- */
const soundB=$('#sound'), bars=[...soundB.querySelectorAll('b')], NOTES={home:55,demo:55,studio:73.4,contact:82.4}, WORK=[49,65.4,58.3];
let audio=null,sounding=false,glide=0,moved=0,last=0;
function stir(much){ moved=Math.min(1.1,Math.max(moved,much)+much*.2); }
function makeAudio(){
  const c=new (window.AudioContext||window.webkitAudioContext)(), out=c.createGain(), lp=c.createBiquadFilter(); out.gain.value=0; lp.type='lowpass'; lp.frequency.value=300; lp.Q.value=5; lp.connect(out).connect(c.destination);
  const osc=[1,1.5,2.01,2.99].map((r,i)=>{const o=c.createOscillator(),g=c.createGain();o.type=i%2?'triangle':'sawtooth';o.frequency.value=55*r;g.gain.value=.16/(i+1);o.connect(g).connect(lp);o.start();return[o,r]});
  return {c,out,lp,osc,note:55,open:300};
}
function setSound(on){
  if(on){ audio??=makeAudio(); audio.c.resume().catch(()=>{}); glide=scrollY/innerHeight; moved=0; if(!sounding) requestAnimationFrame(n=>{last=n;hum(n)}); }
  sounding=on; soundB.setAttribute('aria-pressed',on); soundB.lastElementChild.textContent=on?'Sound on':'Sound off'; if(!on) bars.forEach(b=>{b.style.transform=''});
  if(audio) audio.out.gain.setTargetAtTime(on?.5:0,audio.c.currentTime,on?.3:.12);
}
soundB.onclick=()=>{ try{ setSound(!sounding); }catch{ soundB.lastElementChild.textContent='No sound here'; } };
// sound carried over from the other look; if the browser wants a tap first, the button simply stays off
async function carrySound(){ try{ setSound(true); await rest(450); if(audio.c.state!=='running') setSound(false); }catch{ sounding=false; } }
function hum(now){
  if(!sounding) return; requestAnimationFrame(hum);
  const dt=Math.min(now-last,50)/1000, t=now/1000, at=scrollY/innerHeight; last=now; glide=mix(glide,at,1-Math.exp(-dt*9)); moved*=Math.exp(-dt*3.5);
  const move=Math.min(1.25,Math.abs(at-glide)+moved), open=260+move*3200, note=here==='work'?WORK[tab]:NOTES[here]||55, n=audio.c.currentTime;
  if(Math.abs(open-audio.open)>3){ audio.open=open; audio.lp.frequency.setTargetAtTime(open,n,.12); }
  if(note!==audio.note){ audio.note=note; for(const [o,r] of audio.osc) o.frequency.setTargetAtTime(note*r,n,.35); }
  bars.forEach((b,i)=>{ b.style.transform=`scaleY(${clamp(.3+.16*Math.sin(t*2.2+i*1.3)+(.5+.3*Math.sin(t*7+i*2.1))*Math.min(1,move),.16,1).toFixed(3)})`; });
}
document.addEventListener('visibilitychange',()=>{ if(sounding) document.hidden?audio.c.suspend():audio.c.resume(); });
$('#slotHome').addEventListener('pointerdown',()=>stir(.45));
$('#contact').addEventListener('pointermove',()=>{ if(sounding) stir(.05); },{passive:true});

/* ---------- where we are ---------- */
const links=$$('#mast nav a,#dock a'), dock=$('#dock');
let here='';
function locate(){
  const m=innerHeight*.45; let now='home'; for(const p of PARTS) if(p.getBoundingClientRect().top<=m) now=p.id;
  if(scrollY+innerHeight>=document.documentElement.scrollHeight-4) now='contact';
  if(now===here) return; here=now;
  for(const a of links) a.hash==='#'+now?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current');
  slide();
}
function slide(){ const a=dock.querySelector('[aria-current]'); dock.style.setProperty('--o',a?1:0); if(a){dock.style.setProperty('--x',a.offsetLeft+'px');dock.style.setProperty('--w',a.offsetWidth+'px')} }
let looking=false; // once for each picture on the screen is enough
addEventListener('scroll',()=>{ if(looking) return; looking=true; requestAnimationFrame(()=>{looking=false;locate()}); },{passive:true});
addEventListener('resize',()=>{locate();slide()});

/* ---------- your demo ---------- */
const user=$('#user'), pin=$('#pin'), msg=$('#loginMsg'), enter=$('#login .btn');
const say=(text,el)=>{msg.textContent=text;msg.classList.toggle('bad',!!el);if(el)el.focus()};
pin.oninput=()=>{pin.value=pin.value.replace(/\D/g,'')};
// The homepage checks the login and shows the demo, the same way for both looks.
$('#login').onsubmit=async e=>{
  e.preventDefault(); const box=$('#demo'), site=parent.velitaDemo; if(enter.disabled) return;
  enter.disabled=true; enter.textContent='Checking…'; say('');
  try{
    await site.login(user.value,pin.value);
    document.activeElement.blur(); pin.value='';
    if(!calm.matches){ box.classList.add('dive'); stir(1); await rest(650); }
    await site.open();
  }catch(err){ say(err.message,err.field==='user'?user:pin); }
  box.classList.remove('dive'); enter.disabled=false; enter.textContent='Go in';
};

/* ---------- starting a project ---------- */
const KINDS=['A website','A custom tool','Ongoing website care','Let’s explore the options'], brief=$('#brief');
$('#kinds').innerHTML=KINDS.map((n,i)=>`<label><input type="radio" name="kind" id="kind${i}" value="${n}"${i===3?' checked':''}>${n}</label>`).join('');
const letter=()=>['Hi Velita,','I have this in mind: '+$('#kinds :checked').value,$('#about').value.trim(),$('#when').value.trim()&&'Timing and budget: '+$('#when').value.trim()].filter(Boolean).join('\n\n');
const fill=()=>{$('#send').href='mailto:hello@velita.co?subject='+encodeURIComponent('Project enquiry: '+$('#kinds :checked').value)+'&body='+encodeURIComponent(letter())};
brief.addEventListener('input',fill);
brief.querySelector('form').onsubmit=e=>e.preventDefault();
$$('.ask').forEach(b=>b.onclick=()=>{$('#kind'+(b.dataset.kind??3)).checked=true;fill();brief.showModal();brief.scrollTop=0});
$('.shut').onclick=()=>brief.close(); brief.onclick=e=>{if(e.target===brief)brief.close()};
const copyTo=async text=>{try{await navigator.clipboard.writeText(text);return true}catch{return false}};
$('#copyB').onclick=async()=>{$('#briefMsg').textContent=await copyTo(letter())?'Copied. Paste it into an email to hello@velita.co.':'Copying was blocked. Write directly to hello@velita.co.'};
$('#copy').onclick=async e=>{const b=e.currentTarget;b.textContent=await copyTo('hello@velita.co')?'Copied':'Copying was blocked';setTimeout(()=>b.textContent='Copy address',2200)};

/* ---------- switching looks ---------- */
const tell=message=>parent.postMessage(message,location.origin);
$('#toClassic').onclick=()=>tell({velita:'classic',at:here,sound:sounding});
addEventListener('message',e=>{
  if(e.source!==parent||e.origin!==location.origin||!e.data) return;
  if(e.data.velita==='sleep'){ awake=false; if(sounding) setSound(false); films(); }
  if(e.data.velita==='wake'){
    awake=true; document.documentElement.style.setProperty('--safe',e.data.safe+'px');
    scrollTo({top:e.data.at==='home'?0:document.getElementById(e.data.at).offsetTop,behavior:'instant'});
    locate(); slide(); films(); if(e.data.sound) carrySound(); demonstrate(800); tell({velita:'awake'});
  }
});
// ready once the first screen can be shown whole
Promise.race([Promise.allSettled([$('.drop img').decode(),...['400 100px Instr','500 25px Hanken','400 42px Signature'].map(f=>document.fonts.load(f))]),rest(2500)]).then(()=>{ locate(); slide(); tell({velita:'ready'}); });
}
