/* Velita, Modern look. The homepage shows this page in a frame, and looks.js there does the switching.
   One piece of copper (copper.js) travels through the whole page. Between two screens the words leave, the copper changes shape, and the next words arrive. */
{
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const root=document.documentElement, calm=matchMedia('(prefers-reduced-motion:reduce)');
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), mix=(a,b,k)=>a+(b-a)*k, ease=k=>k*k*(3-2*k), ramp=(a,b,x)=>ease(clamp((x-a)/(b-a))), rest=ms=>new Promise(r=>setTimeout(r,ms)), soon=(rate,dt)=>1-Math.exp(-dt*rate);
const PARTS=['home','work','demo','studio','contact'].map(id=>document.getElementById(id)), WORDS=PARTS.map(p=>[...p.querySelectorAll('.words')]);
const DROP=0, SITE=1, PHONE=2, TILES=3, RING=4, LAYERS=5;

/* ---------- where the copper comes to rest on each screen, and as what ---------- */
const NEED=[[2.1,2.05],[3.32,2.5],[1.7,2.45],[3.6,2.7],[2.755,2.755],[3.25,3.25]]; // how much room each shape takes, in its own size
const TURN=[[0,0,0],[-.34,.1,-.035],[-.42,.1,-.12],[-.4,.2,-.03],[0,0,0],[.2,.42,.16]]; // turned to the side, tipped, and leaning
const slots=['slotHome','slotWork','slotDemo','slotStudio','slotContact'].map(id=>document.getElementById(id));
const canvas=$('#gl');
let C=null, live=false, W=1, H=1, unit=1, tops=[], ends=[], places=[], tab=0, was=0, change=1; // unit: how much of the copper's world one pixel is
const shapeOf=i=>[DROP,SITE+tab,RING,LAYERS,DROP][i];
function measure(){
  W=innerWidth; H=innerHeight; unit=2*Copper.AWAY/Copper.VIEW/H; const y0=scrollY;
  PARTS.forEach((p,i)=>{ const r=p.getBoundingClientRect(), s=slots[i].getBoundingClientRect(); tops[i]=i?r.top+y0:0; ends[i]=Math.max(tops[i],r.bottom+y0-H); places[i]={x:s.left+s.width/2,y:s.top-r.top+s.height/2,w:s.width,h:s.height}; });
  const last=root.scrollHeight-H; tops=tops.map(t=>Math.min(t,last)); ends=ends.map((e,i)=>clamp(e,tops[i],last));
}
// how far we are: 0 is the opening, 1 the work, 1.5 halfway between the work and your demo
function progress(){
  const y=scrollY; for(let i=0;i<5;i++){ if(y<=ends[i]+1) return i&&y<tops[i]-1?i-1+clamp((y-ends[i-1])/Math.max(1,tops[i]-ends[i-1])):i; } return 4;
}
const poseAt=i=>{ // screen i at rest
  const s=shapeOf(i), p=places[i], need=NEED[s], y=p.y-clamp(scrollY-tops[i],0,ends[i]-tops[i]);
  return {shape:s,x:(p.x-W/2)*unit,y:(H/2-y)*unit,size:Math.min(p.w/need[0],p.h/need[1])*unit*(i===4?.94:1),turn:TURN[s],tilt:s===LAYERS?-Math.PI/2:0,light:+(s===RING),lake:+(i===4),glow:s===RING?.5:.36,calm:0};
};

/* ---------- moving ---------- */
let q=0, p=0, speed=0, flight=null, dive=0, diving=false, clock=4, last=0, raf=0, awake=false, crossing=false;
const mouse={x:0,y:0,tx:0,ty:0,seen:false}, spin={x:0,y:0,vx:0,vy:0,held:null}, poke={w:0,t:9,at:[0,0,1]}, wake={x:0,z:0,on:0,to:0,px:0,py:0}, hop=[0,0,0,0,0,0], jump=[0,1,1,0,0,0].map(v=>v*.35);
let wipe=.68, press=0, pressed=false, shown=false, nudge=0, now3=null; // now3: where the copper is at this moment
const blend=(a,b,m,e,round=1)=>{ // somewhere between two places and shapes
  const o={from:a.shape,to:b.shape,m}; for(const k of ['x','y','tilt','glow','calm']) o[k]=mix(a[k],b[k],e); o.size=a.size*(b.size/a.size)**e;
  o.turn=a.turn.map((v,i)=>mix(v,b.turn[i],e)); o.turn[0]+=Math.sin(Math.PI*m)*.9*round; o.light=a.light*(1-ramp(0,.22,m))+b.light*ramp(.8,1,m);
  o.lake=a.lake*(1-ramp(0,.5,m))+b.lake*ramp(.45,1,m); o.pool=b.lake?b:a.lake?a:null; return o;
};
const still=o=>({...o,shape:o.m<.2?o.from:o.m>.8?o.to:DROP}); // a place to leave from
// takes the copper from where it is to somewhere else, in its own time
// (hold: it stays there until it is sent somewhere else)
function fly(to,time,{fade=ease,hold,done}={}){ return new Promise(r=>{ flight={from:still(now3||poseAt(Math.round(q))),to,t:0,time,fade,hold,done:()=>{done?.();r()}}; }); }

function turned([yaw,pit,rol]){ const [cy,sy,cx,sx,cz,sz]=[Math.cos(yaw),Math.sin(yaw),Math.cos(pit),Math.sin(pit),Math.cos(rol),Math.sin(rol)];
  return [cy*cz+sy*sx*sz,-cy*sz+sy*sx*cz,sy*cx, cx*sz,cx*cz,-sx, -sy*cz+cy*sx*sz,sy*sz+cy*sx*cz,cy*cx]; }
let R=turned([0,0,0]);

function frame(now){
  raf=awake?requestAnimationFrame(frame):0;
  const ms=now-last; if(ms<3) return; last=now;
  hum(Math.min(ms/1000,.05),now/1000);
  if(document.hidden||$('dialog[open]')||frameElement.inert) return; // something covers the page
  if(live&&!crossing&&!flight) steady(ms);
  step(Math.min(ms/1000,.034));
}
function step(dt){
  clock+=dt; p=progress(); const wasAt=q;
  if(!flight){
    if(live&&!calm.matches){
      if(Math.abs(p-q)>1.3) return leap(Math.round(p),true),step(0); // someone dragged the scroll bar
      const move=clamp((p-q)*soon(9,dt),-2.1*dt,2.1*dt); q=Math.abs(p-q)<.0006?p:q+move; settle();
    } else q=calm.matches?Math.round(p):p;
  }
  speed=mix(speed,Math.abs(q-wasAt)/Math.max(dt,.004),soon(8,dt));
  words(); if(!live) return;

  // the shapes and the place
  let o;
  if(flight){
    flight.t=Math.min(1,flight.t+dt/flight.time); const e=flight.fade(flight.t); o=blend(flight.from,flight.to(),flight.shape?.(flight.t)??e,e);
  } else {
    const i=Math.min(3,Math.floor(q)), f=q-i, e=ease(f), a=poseAt(i), b=poseAt(i+1), gap=(tops[i+1]-ends[i])*unit;
    if(change<1&&Math.abs(q-1)<.3){ change=Math.min(1,change+dt/.95); const m=ease(change), here1=poseAt(1), old={...here1,shape:SITE+was,turn:TURN[SITE+was],size:Math.min(places[1].w/NEED[SITE+was][0],places[1].h/NEED[SITE+was][1])*unit}; o=blend(old,here1,m,m,tab>was?1.5:-1.5); o.y+=(q-1)*gap; }
    else { change=1; o=blend(a,b,ramp(.05,.95,f),e,i%2?-1:1); o.y+=(f-e)*gap; }
  }
  now3=o;

  // what a hand does to it
  const near=soon(6,dt), quiet=1-o.calm; mouse.x=mix(mouse.x,mouse.seen?mouse.tx:0,near); mouse.y=mix(mouse.y,mouse.seen?mouse.ty:0,near);
  press=mix(press,pressed?1:0,soon(pressed?9:3,dt)); poke.t+=dt; poke.w*=Math.exp(-dt*1.5);
  if(!spin.held){ spin.x+=spin.vx*dt; spin.y+=spin.vy*dt; spin.vx=mix(spin.vx,-spin.x*1.4,soon(3,dt)); spin.vy=mix(spin.vy,-spin.y*1.4,soon(3,dt)); }
  for(let i=0;i<6;i++){ hop[i]+=((i&&tasks[i-1][1]?.35:0)-jump[i])*dt*90-hop[i]*dt*9; jump[i]+=hop[i]*dt; }
  if(nudge>0&&Math.abs(q-1)<.05){ nudge=Math.max(0,nudge-dt); setWipe(mix(.6,.97,ease(nudge/1.5))); }
  dive=diving?Math.min(1,dive+dt/1.1):0;
  const idle=calm.matches?0:quiet, bob=o.lake*Math.sin(clock*1.35)*.2, isPhone=(o.m<.5?o.from:o.to)===PHONE?1:0, lean=o.from===RING||o.to===RING?.1:.17;
  const turn=[...o.turn]; turn[0]+=(mouse.x*lean+Math.sin(clock*.45)*.05*idle)*quiet+spin.x*isPhone; turn[1]+=(-mouse.y*lean*.7+Math.sin(clock*.37)*.02*idle)*quiet+spin.y*isPhone;
  R=turned(turn); const size=o.size*(1+.04*press)*(1+4.2*dive**3), y=o.y+bob*o.size;
  o.at=[o.x,y,0]; o.real=size;
  wake.on=mix(wake.on,wake.to,soon(3,dt)); wake.to*=Math.exp(-dt*.9);
  let pool=null; if(o.pool&&o.lake>.004){ const l=o.pool, level=Math.min(l.y-1.42*l.size,-.42)-(1-o.lake)*1.3; pool=[l.x,level,0,l.size]; reach(pool,dt); }
  C.draw({from:o.from,to:o.to,m:o.m,melt:3.2*o.m*(1-o.m),at:o.at,size,turn:R,tilt:o.tilt,t:clock,glow:o.glow,light:o.light,lake:o.lake,pool,bounce:Math.max(0,-Math.sin(clock*1.35-.5))**3*o.lake,wake:[wake.x,wake.z,wake.on],
    beads:calm.matches?0:Math.sin(Math.PI*o.m)*(1-o.calm)*.98,press,calm:o.calm,poke:[...poke.at,poke.w],pokeT:poke.t,jump,open:.5-.5*Math.cos(clock*.9),wipe,clear:crossing});
  if(tab===2&&Math.abs(q-1)<.02&&change===1&&!flight) placeTiles(o);
  if(flight?.t>=1&&!flight.there){ const f=flight; f.there=true; if(!f.hold) flight=null; f.done(); }
}
// the words leave first, and come back once the copper has nearly taken its shape
const seen=WORDS.map(()=>-1); let veil=0; // veil: 1 hides all words
function words(){
  for(let i=0;i<5;i++){
    let o=1; if(live&&!calm.matches){
      if(flight?.part!==undefined) o=i===flight.part?ramp(.5,.96,flight.t)*(flight.jumped?1:0):0;
      else o=Math.min(1-ramp(.05,.4,Math.abs(p-i)),1-ramp(.05,.4,Math.abs(q-i)));
      if(flight?.part!==undefined&&i===flight.left&&!flight.jumped) o=flight.was*(1-ramp(0,.17/flight.time,flight.t));
      o*=1-veil;
    }
    if(Math.abs(o-seen[i])<.004&&(o===seen[i]||(o>0&&o<1))) continue; seen[i]=o;
    for(const el of WORDS[i]){ el.style.opacity=o.toFixed(3); el.style.transform=o<1&&flight?.part===i?`translateY(${((1-o)*26).toFixed(1)}px)`:''; el.style.visibility=o<.01?'hidden':''; }
  }
  const work=live&&!flight&&Math.abs(q-1)<.12&&change===1; if(work!==ready1){ ready1=work; slots[1].style.visibility=work||!live?'':'hidden'; }
}
let ready1=null;

/* ---------- from one screen to another ---------- */
let scrolled=0, way=0, lastY=0, gliding=false, touching=false;
function goTo(y){ scrollTo({top:y,behavior:'instant'}); lastY=scrollY; }
// straight to a screen, without passing the ones in between
function leap(i,there){
  if(!live||calm.matches){ goTo(tops[i]); locate(); return; }
  const left=Math.round(q), from=now3; if(left===i&&!there&&!flight){ glide(tops[i]); return; }
  now3=from; root.classList.add('leaping'); fly(()=>poseAt(i),1.15,{done(){ root.classList.remove('leaping'); }});
  Object.assign(flight,{part:i,left,was:Math.max(0,seen[left]),jumped:false}); change=1; q=i; const f=flight;
  const go=()=>{ f.jumped=true; if(!there) goTo(tops[i]); locate(); }; there?go():setTimeout(go,170); stir(.9);
}
function glide(y){ gliding=true; scrollTo({top:y,behavior:calm.matches?'instant':'smooth'}); }
// with a mouse or a trackpad: once scrolling stops between two screens, it goes on to the next one
const coarse=matchMedia('(pointer:coarse)');
function settle(){
  if(coarse.matches||touching||performance.now()-scrolled<(gliding?160:90)) return; gliding=false;
  const i=Math.floor(p), f=p-i; if(f<.0005||f>.9995) return; const px=f*(tops[i+1]-ends[i]), all=tops[i+1]-ends[i];
  glide(way>0?(px>9?tops[i+1]:ends[i]):(all-px>9?ends[i]:tops[i+1])); scrolled=performance.now();
}
addEventListener('scroll',()=>{ const y=scrollY; if(Math.abs(y-lastY)>.5) way=Math.sign(y-lastY); lastY=y; scrolled=performance.now(); },{passive:true});
addEventListener('wheel',()=>{gliding=false},{passive:true});
addEventListener('touchstart',()=>{touching=true},{passive:true}); for(const end of ['touchend','touchcancel']) addEventListener(end,()=>{touching=false;scrolled=performance.now()},{passive:true});
document.addEventListener('click',e=>{ const a=e.target.closest('a[href^="#"]'); if(!a||e.metaKey||e.ctrlKey) return; const i=PARTS.findIndex(s=>s.id===a.hash.slice(1)); if(i<0) return;
  e.preventDefault(); leap(i); if(a.className==='skip'||e.detail===0){ PARTS[i].tabIndex=-1; PARTS[i].focus({preventScroll:true}); } });

const links=$$('#mast nav a,#dock a'), dock=$('#dock'); let here='';
function locate(){
  const now=PARTS[flight?.part>=0?flight.part:Math.round(progress())].id; if(now===here) return; here=now;
  for(const a of links) a.hash==='#'+now?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current');
  slide();
}
function slide(){ const a=dock.querySelector('[aria-current]'); dock.style.setProperty('--o',a?1:0); if(a){dock.style.setProperty('--x',a.offsetLeft+'px');dock.style.setProperty('--w',a.offsetWidth+'px')} }
addEventListener('scroll',locate,{passive:true});
function resized(){ measure(); if(live) C.resize(); locate(); slide(); if(awake&&live) step(0); }
addEventListener('resize',resized); new ResizeObserver(()=>{ if(root.scrollHeight!==resized.was){resized.was=root.scrollHeight;measure()} }).observe($('#main'));

/* ---------- the work ---------- */
const tasks=[['Approve homepage',1],['Check mobile layout',1],['Test enquiry form',0],['Connect domain',0],['Publish website',0]];
const tabs=$$('[role=tab]'), panels=$$('[role=tabpanel]'), wipeEl=$('#wipe'), turnEl=$('#turn'), tilesEl=$('#tiles'), stills=[...slots[1].querySelectorAll('.still')];
function pick(i,focus){
  if(i===tab) return; was=tab; tab=i; change=live&&!calm.matches?0:1; stir(.7); spin.x=spin.y=spin.vx=spin.vy=0; nudge=0;
  tabs.forEach((b,n)=>{b.setAttribute('aria-selected',n===i);b.tabIndex=n===i?0:-1}); panels.forEach((x,n)=>x.hidden=n!==i); stills.forEach((x,n)=>x.classList.toggle('on',n===i));
  [wipeEl,turnEl,tilesEl].forEach((x,n)=>x.hidden=n!==i); measure(); if(focus) tabs[i].focus();
}
tabs.forEach((b,i)=>{ b.onclick=()=>pick(i); b.onkeydown=e=>{ const d={ArrowRight:1,ArrowDown:1,ArrowLeft:2,ArrowUp:2}[e.key]; if(d){e.preventDefault();pick((i+d)%3,true)} }; });

// where a point of the copper is on the screen
function spot(o,a,b,z){ const s=o.real,X=(R[0]*a+R[1]*b+R[2]*z)*s+o.at[0],Y=(R[3]*a+R[4]*b+R[5]*z)*s+o.at[1],Z=(R[6]*a+R[7]*b+R[8]*z)*s,k=Copper.AWAY/(Copper.AWAY-Z)/unit; return [W/2+X*k,H/2-Y*k]; }
// The website: the line between the house and its drawing goes where the finger is
function setWipe(v){ wipe=clamp(v,.02,.98); wipeEl.value=wipe*100; }
function under(x){ // which part of the page lies there
  const o=now3, s=o.real, X=(x-W/2)*unit/Copper.AWAY, b=-.04, z=.065, x0=o.at[0]+(R[1]*b+R[2]*z)*s, z0=(R[7]*b+R[8]*z)*s, a=(X*(Copper.AWAY-z0)-x0)/((R[0]+X*R[6])*s); return a/1.515*.5+.5;
}
let sliding=false;
wipeEl.onpointerdown=e=>{ sliding=true; shown=true; nudge=0; wipeEl.setPointerCapture(e.pointerId); setWipe(under(e.clientX)); };
wipeEl.onpointermove=e=>{ if(!sliding) return; const v=under(e.clientX); stir(Math.min(.5,Math.abs(v-wipe)*3)); setWipe(v); };
wipeEl.onlostpointercapture=wipeEl.onpointerup=wipeEl.onpointercancel=()=>{sliding=false};
wipeEl.oninput=()=>{ if(sliding) return setWipe(wipe); shown=true; nudge=0; stir(.15); setWipe(wipeEl.value/100); };
// The phone turns with the finger and swings back
turnEl.onpointerdown=e=>{ spin.held={x:e.clientX,y:e.clientY}; turnEl.setPointerCapture(e.pointerId); };
turnEl.onpointermove=e=>{ if(!spin.held) return; const dx=(e.clientX-spin.held.x)*.011,dy=(e.clientY-spin.held.y)*.006; spin.x+=dx; spin.y=clamp(spin.y+dy,-.6,.6); spin.vx=clamp(dx*34,-9,9); spin.vy=dy*30; spin.held={x:e.clientX,y:e.clientY}; stir(Math.min(.4,Math.abs(dx)*3)); };
turnEl.onlostpointercapture=()=>{spin.held=null};
turnEl.onkeydown=e=>{ const d={ArrowLeft:-1,ArrowRight:1}[e.key]; if(d){e.preventDefault();spin.vx+=d*3;stir(.4)} };
// The tiles: real buttons follow them, so they can be tapped, tabbed to and read out
tilesEl.innerHTML=tasks.map(t=>`<button type="button" aria-label="${t[0]}"></button>`).join('');
const buttons=[...tilesEl.children], ticked=()=>buttons.forEach((b,i)=>b.setAttribute('aria-pressed',!!tasks[i][1])); ticked();
function placeTiles(o){
  const r=places[1], left=r.x-r.w/2, top=r.y-r.h/2+tops[1]-scrollY;
  buttons.forEach((el,n)=>{ const i=n+1,cx=(i%3-1)*1.04,cy=(.5-(i/3|0))*1.04,z=.16+jump[i]*.5,[l,t]=spot(o,cx-.46,cy+.46,z),[a,b]=spot(o,cx+.46,cy-.46,z), box=[l-left,t-top,a-l,b-t];
    if(el.box&&box.every((v,k)=>Math.abs(v-el.box[k])<2)) return; el.box=box; el.style.width=box[2]+'px'; el.style.height=box[3]+'px'; el.style.transform=`translate(${box[0]}px,${box[1]}px)`; });
}
tilesEl.onclick=e=>{ const i=buttons.indexOf(e.target.closest('button')); if(i<0) return; tasks[i][1]^=1; paintTiles(); hop[0]+=1.4; hop[i+1]-=2.5; stir(.45); ticked(); };
const sheet=document.createElement('canvas'); sheet.width=1984; sheet.height=1310;
function paintTiles(){
  const x=sheet.getContext('2d'), w=1240/3, h=409, done=tasks.filter(t=>t[1]).length; x.setTransform(1.6,0,0,1.6,0,0); x.textAlign='left';
  for(let i=0;i<6;i++){
    const X=(i%3)*w, Y=(i/3|0)*h, t=tasks[i-1], on=t&&t[1];
    x.fillStyle=!t?'#ffe0c6':on?'#ff8a4a':'#2a0b07'; x.fillRect(X,Y,w+1,h+1); x.fillStyle=!t||on?'#2a0a04':'#ffe0c6';
    if(!t){ x.font='400 170px Instr'; x.fillText(done+'/5',X+42,Y+200); x.font='600 36px Hanken'; x.fillText('Website launch',X+44,Y+340); continue; }
    x.lineWidth=6; x.lineCap='round'; x.strokeStyle=x.fillStyle; x.beginPath(); x.arc(X+84,Y+94,36,0,7); x.stroke();
    if(on){ x.beginPath(); x.moveTo(X+67,Y+95); x.lineTo(X+80,Y+108); x.lineTo(X+102,Y+81); x.stroke(); }
    x.font='600 41px Hanken'; const a=t[0].split(' '); x.fillText(a[0],X+44,Y+292); x.fillText(a.slice(1).join(' '),X+44,Y+340);
  }
  C?.page('tiles',sheet);
}

/* ---------- a hand on the copper ---------- */
function touch(x,y,much){ // waves run over the drop from where it is touched
  const o=now3; if(!o) return false; const s=o.real, X=((x-W/2)*unit-o.at[0])/s, Y=((H/2-y)*unit-o.at[1])/s, r=Math.hypot(X,Y); if(r>1.15) return false;
  const Z=Math.sqrt(Math.max(.02,1.3-r*r)), l=Math.hypot(X,Y,Z), v=[X/l,Y/l,Z/l]; poke.at=[0,1,2].map(i=>R[i]*v[0]+R[i+3]*v[1]+R[i+6]*v[2]); poke.t=0; poke.w=much; stir(much*9); return true;
}
let brushed=0;
addEventListener('pointermove',e=>{
  if(e.pointerType==='mouse'){ mouse.seen=true; mouse.tx=(e.clientX*2-W)/H; mouse.ty=1-e.clientY*2/H; const t=performance.now(); if((here==='home'||here==='contact')&&!flight&&t-brushed>900&&Math.hypot(e.movementX,e.movementY)>7&&touch(e.clientX,e.clientY,.022)) brushed=t; }
  if(here==='contact'){ wake.px=e.clientX; wake.py=e.clientY; wake.to=1; }
},{passive:true});
root.addEventListener('pointerleave',()=>{mouse.seen=false});
addEventListener('pointerdown',e=>{ if((here!=='home'&&here!=='contact')||flight||e.target.closest('a,button')) return; if(touch(e.clientX,e.clientY,.06)){ pressed=true; setTimeout(()=>{pressed=false},220); } if(here==='contact'){ wake.px=e.clientX; wake.py=e.clientY; wake.to=1.3; } },{passive:true});
// waves on the lake follow a mouse or a finger
function reach([x,level,,s],dt){
  const X=(wake.px-W/2)*unit/Copper.AWAY, Y=(H/2-wake.py)*unit/Copper.AWAY; if(Y>-.02) return; const far=level/Y; if(far<.5||far>16) return;
  const f=wake.on<.05?1:soon(7,dt); wake.x=mix(wake.x,(X*far-x)/s,f); wake.z=mix(wake.z,(Copper.AWAY-far)/s,f);
}

/* ---------- sound: a low chord that opens up as the copper moves ---------- */
const soundB=$('#sound'), bars=[...soundB.querySelectorAll('b')], NOTES={home:55,demo:55,studio:73.4,contact:82.4}, WORK=[49,65.4,58.3];
let audio=null,sounding=false,moved=0;
function stir(much){ moved=Math.min(1.1,Math.max(moved,much)+much*.2); }
function makeAudio(){
  const c=new (window.AudioContext||window.webkitAudioContext)(), out=c.createGain(), lp=c.createBiquadFilter(); out.gain.value=0; lp.type='lowpass'; lp.frequency.value=300; lp.Q.value=5; lp.connect(out).connect(c.destination);
  const osc=[1,1.5,2.01,2.99].map((r,i)=>{const o=c.createOscillator(),g=c.createGain();o.type=i%2?'triangle':'sawtooth';o.frequency.value=55*r;g.gain.value=.16/(i+1);o.connect(g).connect(lp);o.start();return[o,r]});
  return {c,out,lp,osc,note:55,open:300};
}
function setSound(on){
  if(on){ audio??=makeAudio(); audio.c.resume().catch(()=>{}); moved=0; }
  sounding=on; soundB.setAttribute('aria-pressed',on); soundB.lastElementChild.textContent=on?'Sound on':'Sound off'; if(!on) bars.forEach(b=>{b.style.transform=''});
  if(audio) audio.out.gain.setTargetAtTime(on?.5:0,audio.c.currentTime,on?.3:.12);
}
soundB.onclick=()=>{ try{ setSound(!sounding); }catch{ soundB.lastElementChild.textContent='No sound here'; } };
// sound carried over from the other look; if the browser wants a tap first, the button simply stays off
async function carrySound(){ try{ setSound(true); await rest(450); if(audio.c.state!=='running') setSound(false); }catch{ sounding=false; } }
function hum(dt,t){
  if(!sounding) return; moved*=Math.exp(-dt*3.5);
  const move=Math.min(1.25,Math.min(1,speed*.7)+moved+dive+(flight?Math.sin(Math.PI*flight.t)*.7:0)+(here==='contact'?wake.on*.2:0)), open=260+move*3200, note=here==='work'?WORK[tab]:NOTES[here]||55, n=audio.c.currentTime;
  if(Math.abs(open-audio.open)>3){ audio.open=open; audio.lp.frequency.setTargetAtTime(open,n,.12); }
  if(note!==audio.note){ audio.note=note; for(const [o,r] of audio.osc) o.frequency.setTargetAtTime(note*r,n,.35); }
  bars.forEach((b,i)=>{ b.style.transform=`scaleY(${clamp(.3+.16*Math.sin(t*2.2+i*1.3)+(.5+.3*Math.sin(t*7+i*2.1))*Math.min(1,move),.16,1).toFixed(3)})`; });
}
document.addEventListener('visibilitychange',()=>{ if(sounding) document.hidden?audio.c.suspend():audio.c.resume(); });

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
    if(live&&!calm.matches){ box.classList.add('dive'); diving=true; stir(1); await rest(850); } // through the ring
    await site.open();
  }catch(err){ say(err.message,err.field==='user'?user:pin); }
  box.classList.remove('dive'); diving=false; enter.disabled=false; enter.textContent='Go in';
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

/* ---------- switching looks: the drop swells until it fills the screen, the looks change places behind it, and it draws back ---------- */
const tell=(name,more)=>parent.postMessage({velita:name,...more},location.origin);
const bare={shape:DROP,turn:[0,0,0],tilt:0,light:0,lake:0,glow:0}; // the drop and nothing else
const dot=({x,y})=>({...bare,x:(x-W/2)*unit,y:(H/2-y)*unit,size:13*unit,calm:0});
function flood(){ const F=Copper.VIEW, D=1.14*Math.hypot(1,W/H), r=Copper.AWAY*D/Math.hypot(F,D); return {...bare,x:0,y:0,size:Math.min(5.3,r/.79),calm:1}; }
const slow=k=>k<.5?4*k*k*k:1-(2-2*k)**3/2;
function wakeUp(e){ awake=true; root.style.setProperty('--safe',e.safe+'px'); measure(); const i=Math.max(0,PARTS.findIndex(s=>s.id===e.at)); goTo(tops[i]); q=p=i; change=1; locate(); slide(); last=performance.now(); if(!raf) raf=requestAnimationFrame(frame); return i; }
async function arrive(i,time){ // from the flood, or from nothing, to its place
  veil=0; const f=fly(()=>poseAt(i),time,{fade:slow}); Object.assign(flight,{part:i,left:-1,jumped:true}); if(i===0){ root.classList.add('arriving'); setTimeout(()=>root.classList.remove('arriving'),2200); } await f; demonstrate();
}
let going=null; const went=()=>new Promise(r=>{going=r});
async function comeIn(e){
  const i=wakeUp(e), plain=!live||calm.matches; if(e.sound) carrySound();
  if(plain){ step(0); tell('covered'); return; }
  if(e.first){ now3={...dot({x:W/2,y:H/2}),size:.02,x:poseAt(i).x,y:poseAt(i).y,from:0,to:0,m:0}; step(0); tell('covered'); arrive(i,1.3); return; }
  crossing=true; root.classList.add('glass','flood'); veil=1; now3={...dot(e),from:0,to:0,m:0}; stir(1);
  await fly(flood,.62,{fade:k=>k*k*(1.6-.6*k),hold:true}); const go=went(); tell('covered'); await go;
  crossing=false; root.classList.remove('glass'); setTimeout(()=>root.classList.remove('flood'),420); arrive(i,1.15);
}
async function goOut(){
  if(leaving) return; leaving=true; const at=here, sound=sounding; tell('classic',{at,sound,plain:!live||calm.matches});
  if(live&&!calm.matches){
    const left=Math.round(q); flight=null; stir(1); root.classList.add('flood'); const f=fly(flood,.68,{hold:true}); Object.assign(flight,{part:-1,left,was:Math.max(0,seen[left]),shape:k=>ramp(0,.62,k)}); await f; veil=1;
    const go=went(); tell('covered'); const to=await go; crossing=true; root.classList.add('glass'); if(sounding) setSound(false);
    await fly(()=>dot(to),.8,{fade:k=>1-(1-k)*(1-k)*(1.6-.6*(1-k)),hold:true}); C.gl.clearColor(0,0,0,0); C.gl.clear(C.gl.COLOR_BUFFER_BIT); tell('gone');
  }
}
let leaving=false;
function sleep(){ awake=false; cancelAnimationFrame(raf); raf=0; flight=null; now3=null; crossing=false; leaving=false; veil=0; root.classList.remove('glass','leaping','flood'); if(sounding) setSound(false); }
$('#toClassic').onclick=goOut;
// The first look at the website slides the drawing in, which shows that the line can move.
function demonstrate(){ if(shown||!awake||tab||!live||calm.matches||Math.round(q)!==1) return; shown=true; nudge=1.5; }
addEventListener('scroll',()=>{ if(!shown&&Math.abs(progress()-1)<.01) setTimeout(demonstrate,350); },{passive:true});
addEventListener('message',e=>{
  if(e.source!==parent||e.origin!==location.origin||!e.data) return; const d=e.data;
  if(d.velita==='sleep') sleep(); else if(d.velita==='go') going?.(d); else if(d.velita==='enter') comeIn(d);
});

/* ---------- getting ready ---------- */
// Looks after the pace: one step softer when pictures come late, and back if that doesn't help (a phone in low power mode simply shows fewer).
let paces=[], trial=0, settled=0;
function steady(ms){
  if(ms>200||settled>2) return; paces.push(ms); if(paces.length<60) return;
  const m=paces.sort((a,b)=>a-b).slice(5,50).reduce((a,b)=>a+b)/45; paces=[];
  if(trial){ if(m>trial*.88){ C.sharp/=.75; settled=3; C.resize(); } else settled++; trial=0; } else if(m>19.5&&C.sharp>1){ trial=m; C.sharp=Math.max(1,Math.min(C.sharp,devicePixelRatio)*.75); C.resize(); } else settled+=.25;
}
const picture=async src=>{ const b=await (await fetch(src)).blob(); if(window.createImageBitmap) return createImageBitmap(b); const i=new Image(); i.src=URL.createObjectURL(b); await i.decode(); return i; };
const breath=()=>new Promise(r=>window.requestIdleCallback?requestIdleCallback(r,{timeout:200}):setTimeout(r,30));
async function prepare(){
  C=new Copper(canvas); while(!C.start()) await rest(20);
  const load=async n=>{ const pic=await picture(`media/${n[1]}.webp`); await breath(); C.page(n[0],pic); await C.done(); pic.close?.(); };
  const art=async()=>{ for(const n of [['site','house-page'],['drawing','drawing-page'],['phone','phone-page']]) await load(n); };
  await art(); await breath(); paintTiles(); C.onrestored=async()=>{ while(!C.start()) await rest(20); await art(); paintTiles(); };
  // every shape is drawn once beforehand, so that nothing has to be worked out later, and timed
  measure(); C.resize(); const px=new Uint8Array(4), look=(from,to,m)=>C.draw({from,to,m,melt:m?.5:0,at:[0,0,0],size:1,turn:turned([0,0,0]),tilt:0,t:4,glow:.3,light:1,lake:1,pool:[0,-1,0,1],bounce:0,wake:[0,0,0],beads:m,jump,open:.5,wipe:.6}), test=()=>{ const a=performance.now(); look(4,3,.5); C.gl.readPixels(0,0,1,1,C.gl.RGBA,C.gl.UNSIGNED_BYTE,px); return performance.now()-a; };
  for(const a of [[0,0,0],[1,2,.1],[2,3,.9],[4,5,.4],[4,3,.5]]){ look(...a); await C.done(); await breath(); }
  for(;;){ const ms=Math.min(test(),test()); prepare.ms=ms; if(ms<9||window.velitaAnyPace) break; if(C.sharp<=1){ if(ms>26) throw new Error('too slow to draw live'); break; } C.sharp=Math.max(1,Math.min(C.sharp,devicePixelRatio)*.75); C.resize(); await breath(); }
  live=true; canvas.addEventListener('webglcontextlost',()=>{ setTimeout(()=>{ if(!C.ready) pictures(); },4000); });
}
function pictures(){ live=false; document.body.classList.add('pics'); slots[1].style.visibility=''; for(const el of $$('.still')) el.src=el.dataset.src; words(); }
const fonts=['400 100px Instr','500 25px Hanken','600 25px Hanken','400 42px Signature'].map(f=>document.fonts.load(f));
Promise.race([Promise.allSettled(fonts),rest(2500)]).then(prepare).catch(e=>{ console.info('Velita shows pictures instead of live copper:',e.message); pictures(); }).then(()=>{ measure(); locate(); slide(); tell('ready',{plain:!live}); });
}
