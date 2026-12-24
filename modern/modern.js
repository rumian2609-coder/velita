/* The Modern look. It is the same page as Classic, word for word and in the same places; this file puts a living world of copper behind it.
   copper.js draws, this file decides what is where: every scene is tied to the place where Classic has its picture. */
window.velitaModern=(()=>{
'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const root=document.documentElement, calm=matchMedia('(prefers-reduced-motion:reduce)');
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), mix=(a,b,k)=>a+(b-a)*k, ease=k=>k*k*(3-2*k), ramp=(a,b,x)=>ease(clamp((x-a)/(b-a))), rest=ms=>new Promise(r=>setTimeout(r,ms)), soon=(rate,dt)=>1-Math.exp(-dt*rate), blend=(a,b,k)=>a.map((v,i)=>mix(v,b[i],k));
const DROP=0, SITE=1, PHONE=2, BOARD=3, RIBBON=4, ICON=5, ARCHES=6;
const SECTIONS=['home','work','demo','studio','contact'].map(id=>document.getElementById(id)), hero=$('.hero'), cards=$$('.triptych .visual'), row=$('.triptych'), exhibit=$('.exhibit'), model=$('.model'), hallway=$('.hall picture'), studio=$('#studio'), canvas=$('#gl');
let C=null, live=false, awake=false, W=1, H=1, unit=1, tall=false, tops=[], ends=[], feet=[], stick=0, slots=[], icon={}; // unit: how much of the copper's world one pixel is

/* ---------- where Classic has its pictures ---------- */
const from=el=>{ let x=0,y=0,e=el; while(e){ x+=e.offsetLeft; y+=e.offsetTop; e=e.offsetParent; } return {x,y,w:el.offsetWidth,h:el.offsetHeight}; }; // without the moves that only fade things in
function measure(){
  W=root.clientWidth; H=canvas.clientHeight||innerHeight; const V=innerHeight; unit=2*Copper.AWAY/Copper.VIEW/H; tall=W<=950; const y0=scrollY, last=root.scrollHeight-V;
  SECTIONS.forEach((s,i)=>{ const r=s.getBoundingClientRect(), top=i?r.top+y0:0, foot=i?r.bottom+y0:hero.offsetHeight; tops[i]=Math.min(top,last); ends[i]=clamp(foot-V,tops[i],last); feet[i]=foot; });
  stick=SECTIONS[0].offsetHeight-hero.offsetHeight; ends[0]=0; slots=cards.map(from); const e=exhibit.getBoundingClientRect(); icon={x:e.left+e.width/2,y:e.top+y0+e.height/2,side:model.offsetWidth};
}
// how far we are: 0 is the opening, 1 the work, 1.5 halfway between the work and your demo
function progress(){ const y=scrollY; for(let i=0;i<5;i++) if(y<=ends[i]+1) return i&&y<tops[i]-1?i-1+clamp((y-ends[i-1])/Math.max(1,tops[i]-ends[i-1])):i; return 4; }
const X=x=>x/W*2-1, Y=y=>1-y/H*2; // from the screen to the lens
const place=(x,y,shift,z=0)=>{ const w=(Copper.AWAY-z)/Copper.VIEW; return [(X(x)-shift[0])*w*W/H,(Y(y)-shift[1])*w,z]; };

/* ---------- the air and the water of each screen ---------- */
// horizon: how far down the section the water ends; glow: where the light is, and how small; all measured on the screen when the section fills it
const AIR=()=>[
  {vx:.62,horizon:tall?.80:.70,glow:tall?[.8,.62,1.6]:[.88,.34,1.1],tint:[.42,.15,.036],haze:[.085,.024,.007],lake:1},
  {vx:.5,horizon:.42,glow:[.6,.55,.35],tint:[.10,.032,.01],haze:[.03,.009,.003],lake:0},
  {vx:tall?.515:.65,horizon:tall?.70:.57,glow:tall?[.52,.66,2.4]:[.67,.55,2.2],tint:[.36,.12,.03],haze:[.08,.024,.007],lake:1},
  {vx:tall?.5:.62,horizon:.70,glow:[tall?.5:.73,tall?.7:.46,1.2],tint:[.32,.11,.03],haze:[.085,.024,.007],lake:1},
  {vx:tall?.6:.66,horizon:tall?.70:.57,glow:tall?[.75,.6,1.7]:[.76,.48,1.5],tint:[.42,.15,.036],haze:[.10,.03,.009],lake:1}];
let air=[];
function rise(i,y){ // how far section i has moved up from where it fills the screen, in pixels
  return i===0?Math.max(0,y-stick):y-(tall&&i>1?feet[i]-H:tops[i]); }

/* ---------- moving ---------- */
let q=0, speed=0, clock=4, last=0, raf=0, intro=1, dive=0, diving=false, wheel=0;
const mouse={x:0,y:0,tx:0,ty:0,px:-1,py:-1,seen:false}, poke={w:0,t:9,at:[0,0,1]}, wake={x:0,z:0,on:0,to:0}, hover=[0,0,0]; let press=0, pressed=false, open=0, ball=null;
function turned([yaw,pit,rol]){ const [cy,sy,cx,sx,cz,sz]=[Math.cos(yaw),Math.sin(yaw),Math.cos(pit),Math.sin(pit),Math.cos(rol),Math.sin(rol)];
  return [cy*cz+sy*sx*sz,-cy*sz+sy*sx*cz,sy*cx, cx*sz,cx*cz,-sx, -sy*cz+cy*sx*sz,sy*sz+cy*sx*cz,cy*cx]; }
function frame(now){
  raf=awake?requestAnimationFrame(frame):0; const ms=now-last; if(ms<3) return; last=now;
  hum(Math.min(ms/1000,.05)); if(document.hidden||$('dialog[open],.view:not([hidden])')) return; // something covers the page
  if(live){ steady(ms); step(Math.min(ms/1000,.034)); }
}
const LOOKS=[{k:PHONE,s:.373,turn:[-.40,.12,-.15],screen:'vela',tint:[.68,.21,.08]},{k:SITE,s:.268,turn:[-.30,.12,-.03],screen:'site',tint:[.33,.32,.21]},{k:BOARD,s:.262,turn:[-.27,.13,-.02],screen:'board',tint:[.76,.40,.17]}];
function step(dt,y=scrollY,p=progress()){
  if(!live) return; if(!calm.matches) clock+=dt; const before=q; q=calm.matches||Math.abs(p-q)>1.5?p:mix(q,p,soon(10,dt)); if(Math.abs(p-q)<.0004) q=p; speed=mix(speed,Math.abs(q-before)/Math.max(dt,.004),soon(8,dt));
  const near=soon(5,dt); mouse.x=mix(mouse.x,mouse.seen?mouse.tx:0,near); mouse.y=mix(mouse.y,mouse.seen?mouse.ty:0,near); intro=Math.min(1,intro+dt/1.5); press=mix(press,pressed?1:0,soon(pressed?9:3,dt)); poke.t+=dt; poke.w*=Math.exp(-dt*1.5);
  open=mix(open,studio.classList.contains('open')?1:0,soon(4.2,dt)); dive=diving?Math.min(1,dive+dt/1.25):0; wake.on=mix(wake.on,wake.to,soon(3,dt)); wake.to*=Math.exp(-dt*.9);
  const items=[], i=Math.min(3,Math.floor(q)), f=q-i, lean=[mouse.x*.16+Math.sin(clock*.45)*.05,-mouse.y*.11+Math.sin(clock*.37)*.025], mild=k=>[lean[0]*k,lean[1]*k,0], add=(a,b)=>a.map((v,n)=>v+b[n]);

  // the air: from one section's light to the next
  const S=n=>{ const a=air[n], up=2*rise(n,y)/H; return {shift:[X(a.vx*W),1-2*a.horizon+up],glow:[X(a.glow[0]*W),1-2*a.glow[1]+up,a.glow[2]]}; }, here=S(i), next=S(i+1), k=ramp(.15,.85,f), wet=f<.5?i:i+1, W1=f<.5?here:next, on=air[wet].lake*(1-Math.sin(Math.PI*clamp(f))**2*(air[i].lake&&air[i+1].lake?1:.55))*(air[wet].lake?f<.5?1-ramp(.2,.62,f):ramp(.4,.8,f):0);
  const sky={shift:W1.shift,glow:blend(here.glow,next.glow,k),tint:blend(air[i].tint,air[i+1].tint,k),haze:blend(air[i].haze,air[i+1].haze,k).map(v=>v*mix(.35,1,on)),base:[.0045,.0013,.0007],fog:[.02,.006,.003]};
  let level=-1.1, ring=[1.2,0,0,1], gate=null;

  // the opening: a ribbon that winds from far away towards you. As you leave it runs together, and falls apart into the three pieces of work
  const first=S(0).shift, up0=rise(0,y), hh=hero.offsetHeight, big=tall?Math.min(W/H*1.62,hh/H*1.05):1.2*Math.min(1,W/H/1.5)*(hh/H), home={x:tall?.80*W:W-.19*H*Math.min(1,W/H/1.5),y:(tall?.79:.51)*hh-up0};
  const mid=n=>{ const s=slots[n]; return {x:s.x+s.w/2-row.scrollLeft,y:s.y+s.h/2-y,w:s.w}; }, centre=mid(tall?0:1), together={x:mix(home.x,centre.x,ramp(.05,.6,q)),y:mix(home.y,centre.y,ramp(.1,.6,q))}, small=centre.w*unit*(tall?.27:.24);
  if(q<.52&&home.y>-H){ const drift=Math.sin(clock*.16)*.1-q*1.4, m=Math.max(ramp(.06,.48,q),(1-ease(intro))*.45), at=ramp(.05,.5,q);
    items.push({from:RIBBON,to:DROP,m,melt:.9*m*(1-m),at:place(together.x,together.y,first),size:mix(big,small,at),turn:turned(add(blend(tall?[-.3,.42,-.5]:[-.38,.7,-.46],[.2,0,0],at),mild(1+at))),shift:first,bend:tall?[drift,10.6,.42,1.9]:[.5+drift,12.6,.44,1.75],wet:1,fog:.07,beads:mix(1,.35,at),press}); }
  const water0=-1.02*Math.min(1,W/H/1.2)-.12;
  // the work: each piece stands in a window with a room behind it
  const niches=[]; if(q>.3&&q<2.2) for(let n=0;n<3;n++){ const c=mid(n), L=LOOKS[n], s=slots[n]; if(c.y<-s.h||c.y>H+s.h*1.2||c.x<-s.w||c.x>W+s.w) continue; const t=ramp(.42,.86+.03*n,q), m=ramp(.5+.03*n,.94+.02*n,q), over=mouse.seen&&Math.abs(mouse.px-c.x)<s.w/2&&mouse.py>c.y-s.h/2&&mouse.py<c.y+s.h; hover[n]=mix(hover[n],over?1:0,soon(6,dt)); const h=hover[n];
    const flat=[0,0], o=place(c.x,c.y,flat), z=mix(0,.42+.32*h,m), at=place(mix(together.x,c.x,t),mix(together.y,c.y+Math.sin(clock*.8+n*1.7)*s.h*.012,t),flat,z), wide=c.w*unit;
    niches.push({mid:o.slice(0,2),half:[wide/2,s.h*unit/2],round:parseFloat(getRound())*unit,tint:L.tint,on:ramp(.35,.8,q),shade:[wide*.03,-s.h*unit*.02,wide*.42,s.h*unit*.4],hot:h});
    if(q>=.52) items.push({from:DROP,to:L.k,m,melt:.6*m*(1-m),at,size:mix(small,wide*L.s,t),turn:turned(add(blend([.2,0,0],L.turn,t),[lean[0]*1.5+h*(mouse.px-c.x)/s.w*.7,lean[1]*1.5+h*(mouse.py-c.y)/s.h*.4,0])),shift:flat,screen:L.screen,shown:clamp(1-(1-m)*3.4),beads:(1-t)*.35}); }

  // your demo: arches of copper in the water, one behind the other, with light at the end
  if(q>1.05&&q<2.95){ const sh=S(2).shift, up=rise(2,y), w=tall?.70*W:Math.min(.462*W,.80*H), R=w/2*unit/1.12, x=(tall?.515:.724)*W, foot=tall?feet[2]-y-(hallway.offsetHeight-.98*W)/2:.905*H-up, grow=ramp(.3,.98,q-1), at=place(x,foot,sh), z=dive**2*10.5; at[1]+=1.12*R; level=at[1]-1.1*R; const N=8*.56*R;
    at[0]=mix(at[0],0,ramp(0,.5,dive)); const lit=ramp(.35,1,grow)*(1+dive*1.5);
    items.push({from:ARCHES,to:ARCHES,m:0,at:[at[0],at[1]-dive*.3*R,z],size:R,turn:turned([0,0,0]),shift:sh,wet:q<2.5,lamp:[at[0],at[1]-.3*R,z-N*.93,2.5*lit],open:1,grow,bright:.8,mirror:1});
    gate={shift:sh,at:[at[0],at[1]+(-1.12+1.0)*R,z-N-.02],half:[.9*R,1.2*R],on:lit>1?1:lit};
    // a drop falls into the water in front of it
    const drop=ramp(.55,1,q-1), t=ramp(.25,.85,q-2), bob=Math.sin(clock*1.1)*.03, bx=at[0]-(tall?0:.17)*R, by=level+.235*R+bob*R+(1-drop)**2*3; ball={at:[bx,by,.55*R],size:.2*R}; ring=[bx,5-.55*R,drop*(1-t),.32*R];
    if(q<2.02&&!dive) items.push({from:DROP,to:DROP,m:0,calm:1,at:ball.at,size:ball.size,turn:turned(mild(2)),shift:sh,wet:1,poke:[...poke.at,poke.w],pokeT:poke.t}); }

  // the studio: the icon, which comes apart in layers
  if(q>=2.02&&q<3.98){ const sh=S(3).shift, t=ramp(.12,.86,q-2), out=ramp(.14,.8,q-3), side=icon.side*unit/2, iy=icon.y-y, flat=[0,0], a=q<3?ball:null, m=q<3?ramp(.2,.86,q-2):1-out, at1=place(icon.x,iy+Math.sin(clock*.9)*icon.side*.012,sh);
    // it leaves the arches as a drop, and goes on to the lake as a drop
    const lakeAt=contactDrop(y), s2=q<3?S(2).shift:S(4).shift, start=q<3?(a?screen(a.at,s2):{x:icon.x,y:iy}):{x:lakeAt.x,y:lakeAt.y}, w=q<3?t:1-out, pos={x:mix(start.x,icon.x,w),y:mix(start.y,iy,w)}, at=q>=3&&out===0||q<3&&w===1?at1:place(pos.x,pos.y,sh), size=mix(q<3?(a?a.size:.2):lakeAt.size,side*mix(1,.86,open),w);
    items.push({from:DROP,to:ICON,m,melt:.8*m*(1-m),calm:q<3?1-t:0,at,size,turn:turned(add(blend([0,0,0],blend([-.4,-.28,-.2],[-.23,-.92,.36],open),w),mild(1.6))),shift:sh,wet:q<3?.6:1,mirror:.8,open,screen:'silk',over:'V',shown:clamp(1-(1-m)*3.4),finish:['copper','pearl','ink'].indexOf(studio.dataset.finish),beads:Math.sin(Math.PI*m)*.8});
    if(q>2.5&&q<3.5){ level=place(0,(tall?.90:.90)*H-rise(3,y),sh)[1]*.5-.35; ring=[at1[0],5,.25,1]; } }

  // say hello: the drop hangs over the lake and the water answers
  if(q>3.5){ const sh=S(4).shift, d=contactDrop(y), at=place(d.x,d.y,sh); level=at[1]-d.size*1.3; const b=Math.max(0,-Math.sin(clock*1.35-.5))**3; ring=[at[0],5,1.1+.9*b,d.size*.8];
    if(q>=3.98) items.push({from:DROP,to:DROP,m:0,at:[at[0],at[1]+Math.sin(clock*1.35)*.16*d.size,0],size:d.size*(1+.04*press),turn:turned(mild(1.5)),shift:sh,wet:1,beads:.9,press,poke:[...poke.at,poke.w],pokeT:poke.t}); }
  if(wet===0) level=water0;

  // waves follow a mouse or a finger on the water
  const [sx,sy]=W1.shift, wx=(X(mouse.px)-sx)*W/H/Copper.VIEW, wy=(Y(mouse.py)-sy)/Copper.VIEW; if(wy<-.02&&on>.3){ const far=level/wy, g=wake.on<.05?1:soon(7,dt); wake.x=mix(wake.x,wx*far,g); wake.z=mix(wake.z,far,g); }
  held=items.find(o=>o.from===DROP&&o.to===DROP&&o.size>.1&&(q<1||q>1.5));
  const deep={shift:W1.shift,level,on:on*(1-ramp(.5,1,dive)),end:Y(feet[wet]-y)-.38,ring,wake:[wake.x,wake.z,wake.on]};
  C.draw({t:clock,sky,lake:deep,items,niches,gate,motes:1,scroll:y/H,lean:[-mouse.x,-mouse.y],bloom:1+dive*2});
}
let held=null, rounding='';
const getRound=()=>rounding||=getComputedStyle(cards[0]).borderRadius;
const contactDrop=y=>{ const up=rise(4,y); return tall?{x:.72*W,y:.655*H-up,size:.235*W*unit}:{x:.745*W,y:.385*H-up,size:Math.min(.27*H,.17*W)*unit}; };
const screen=(at,sh)=>{ const w=Copper.AWAY-at[2]; return {x:((at[0]*Copper.VIEW*H/W/w+sh[0])+1)/2*W,y:(1-(at[1]*Copper.VIEW/w+sh[1]))/2*H}; };

/* ---------- a hand on the copper ---------- */
let brushed=0;
function touch(x,y,much){ // waves run over the drop from where it is touched
  if(!held) return false; const c=screen(held.at,held.shift), r=held.size/unit*Copper.AWAY/(Copper.AWAY-held.at[2]), a=(x-c.x)/r, b=(c.y-y)/r, l=a*a+b*b; if(l>1.2) return false;
  const z=Math.sqrt(Math.max(.02,1.3-l)), n=Math.hypot(a,b,z), v=[a/n,b/n,z/n], R=held.turn; poke.at=[0,1,2].map(i=>R[i]*v[0]+R[i+3]*v[1]+R[i+6]*v[2]); poke.t=0; poke.w=much; stir(much*9); return true;
}
addEventListener('pointermove',e=>{ if(!awake) return;
  mouse.px=e.clientX; mouse.py=e.clientY; wake.to=.8; if(e.pointerType!=='mouse') return; mouse.seen=true; mouse.tx=(e.clientX*2-W)/H; mouse.ty=1-e.clientY*2/H;
  const t=performance.now(); if(t-brushed>900&&Math.hypot(e.movementX,e.movementY)>7&&touch(e.clientX,e.clientY,.022)) brushed=t; },{passive:true});
root.addEventListener('pointerleave',()=>{mouse.seen=false;mouse.px=mouse.py=-1});
addEventListener('pointerdown',e=>{ if(!awake||e.target.closest?.('a,button,input,dialog')) return; mouse.px=e.clientX; mouse.py=e.clientY; wake.to=1.4; if(touch(e.clientX,e.clientY,.06)){ pressed=true; setTimeout(()=>{pressed=false},220); } },{passive:true});
for(const b of $$('.tools button,.layer-btn,.model,.fill,.edge,.triptych button')) b.addEventListener('click',()=>stir(.7));

/* ---------- sound: a low chord that opens up as the copper moves ---------- */
const NOTES=[55,49,55,73.4,82.4]; let audio=null, sounding=false, moved=0;
function stir(much){ moved=Math.min(1.1,Math.max(moved,much)+much*.2); }
function makeAudio(){
  const c=new (window.AudioContext||window.webkitAudioContext)(), out=c.createGain(), lp=c.createBiquadFilter(); out.gain.value=0; lp.type='lowpass'; lp.frequency.value=300; lp.Q.value=5; lp.connect(out).connect(c.destination);
  const osc=[1,1.5,2.01,2.99].map((r,i)=>{const o=c.createOscillator(),g=c.createGain();o.type=i%2?'triangle':'sawtooth';o.frequency.value=55*r;g.gain.value=.16/(i+1);o.connect(g).connect(lp);o.start();return[o,r]});
  return {c,out,lp,osc,note:55,open:300};
}
function sound(on){
  if(on===sounding) return; if(on){ audio??=makeAudio(); audio.c.resume().catch(()=>{}); moved=0; }
  sounding=on; if(audio) audio.out.gain.setTargetAtTime(on?.5:0,audio.c.currentTime,on?.3:.12);
}
function hum(dt){
  if(!sounding) return; moved*=Math.exp(-dt*3.5);
  const move=Math.min(1.25,Math.min(1,speed*.9)+moved+dive+(q>3.6?wake.on*.2:0)), cut=260+move*3200, note=NOTES[Math.round(q)], n=audio.c.currentTime;
  if(Math.abs(cut-audio.open)>3){ audio.open=cut; audio.lp.frequency.setTargetAtTime(cut,n,.12); }
  if(note!==audio.note){ audio.note=note; for(const [o,r] of audio.osc) o.frequency.setTargetAtTime(note*r,n,.35); }
}
document.addEventListener('visibilitychange',()=>{ if(sounding) document.hidden?audio.c.suspend():audio.c.resume(); });

/* ---------- getting ready ---------- */
function resized(){ if(!awake) return; rounding=''; measure(); air=AIR(); if(live){ C.resize(); step(0); } }
addEventListener('resize',resized); new ResizeObserver(()=>{ if(awake&&root.scrollHeight!==resized.was){ resized.was=root.scrollHeight; measure(); } }).observe($('#main'));
// Looks after the pace: one step softer when pictures come late, and back if that doesn't help (a phone in low power mode simply shows fewer).
let paces=[], trial=0, settled=0;
function steady(ms){
  if(ms>200||settled>2) return; paces.push(ms); if(paces.length<60) return;
  const m=paces.sort((a,b)=>a-b).slice(5,50).reduce((a,b)=>a+b)/45; paces=[];
  if(trial){ if(m>trial*.88){ C.sharp/=.75; settled=3; C.resize(); } else settled++; trial=0; } else if(m>19.5&&C.sharp>1){ trial=m; C.sharp=Math.max(1,Math.min(C.sharp,devicePixelRatio)*.75); C.resize(); } else settled+=.25;
}
const picture=async src=>{ const b=await (await fetch(src)).blob(); if(window.createImageBitmap) return createImageBitmap(b); const i=new Image(); i.src=URL.createObjectURL(b); await i.decode(); return i; };
const breath=()=>new Promise(r=>window.requestIdleCallback?requestIdleCallback(r,{timeout:200}):setTimeout(r,30));
const sheet=(w,h,paint)=>{ const c=document.createElement('canvas'); c.width=w; c.height=h; paint(c.getContext('2d')); return c; };
const letter=()=>sheet(1024,1024,x=>{ x.fillRect(0,0,1024,1024); x.fillStyle='#fff'; x.font='400 640px Signature'; x.textAlign='center'; x.fillText('V',430,735); });
const board=()=>sheet(1400,990,x=>{
  const box=(c,...r)=>{x.fillStyle=c;x.fillRect(...r)}, say=(t,X,Y,font,c='#ffe8d6',a='left')=>{x.fillStyle=c;x.font=font;x.textAlign=a;x.fillText(t,X,Y)};
  box('#1f0d08',0,0,1400,990); box('#140704',0,0,1400,128); say('Velita',80,90,'400 72px Signature'); say('Studio  /  Projects',1320,76,'500 28px Manrope','#c99a7c','right'); say('Website launch',80,262,'400 92px Instrument'); say('2 / 5',1320,254,'600 34px Manrope','#ffe8d6','right'); box('#4a2415',80,308,1240,10); box('#ff9a5a',80,308,496,10);
  $$('.art2 .task').slice(0,5).forEach((t,i)=>{ const Y=402+i*112, on=t.dataset.done==='true'; x.lineWidth=4; x.beginPath(); x.arc(108,Y-13,25,0,7); if(on){ x.fillStyle='#ff9a5a'; x.fill(); x.strokeStyle='#1f0d08'; x.lineWidth=6; x.lineCap=x.lineJoin='round'; x.beginPath(); x.moveTo(97,Y-13); x.lineTo(105,Y-4); x.lineTo(120,Y-22); x.stroke(); } else { x.strokeStyle='#b0785a'; x.stroke(); } say(t.children[1].textContent,164,Y,'500 40px Manrope',on?'#a5806c':'#ffe8d6'); if(i<4) box('#3a1a10',80,Y+42,1240,2); });
});
async function prepare(){
  C=new Copper(canvas); while(!C.start()) await rest(20); await Promise.race([Promise.allSettled(['400 100px Signature','400 92px Instrument','500 40px Manrope'].map(f=>document.fonts.load(f))),rest(2500)]);
  const art=async()=>{ await C.room(breath); await breath(); await C.weaveThreads(breath); await breath(); for(const [n,src] of [['site','modern/media/house-page.webp'],['phone','modern/media/phone-page.webp'],['silk','assets/images/copper.jpg']]){ const pic=await picture(src); await breath(); C.page(n,pic); await C.done(); pic.close?.(); } C.page('V',letter()); await breath(); C.page('board',board()); await breath(); };
  await art(); C.onrestored=async()=>{ live=false; while(!C.start()) await rest(20); await art(); live=true; };
  // every shape is drawn once beforehand, so that nothing has to be worked out later, and timed
  live=true; measure(); air=AIR(); C.resize(); const px=new Uint8Array(4), now=q, time=n=>{ const a=performance.now(); q=n; still(n); C.gl.readPixels(0,0,1,1,C.gl.RGBA,C.gl.UNSIGNED_BYTE,px); return performance.now()-a; };
  for(const n of [0,.3,.8,1,1.7,2.4,3,3.5,4]){ still(n); await C.done(); await breath(); }
  for(;;){ const ms=Math.min(time(0),time(0)); if(ms<9||window.velitaAnyPace) break; if(C.sharp<=1){ if(ms>30) throw new Error('too slow to draw live'); break; } C.sharp=Math.max(1,Math.min(C.sharp,devicePixelRatio)*.75); C.resize(); await breath(); }
  q=now;
}
// a picture of moment n, whatever the page shows
function still(n){ q=n; step(0,mix(n%1?ends[Math.floor(n)]:tops[n],tops[Math.ceil(n)],n%1),n); }
let ready; // tells whether the copper is live
function load(){ return ready??=prepare().then(()=>{ canvas.addEventListener('webglcontextlost',()=>setTimeout(()=>{ if(!C.ready) pictures(); },4000)); return true; }).catch(e=>{ console.info('Velita shows pictures instead of live copper:',e.message); pictures(); return false; }); }
function pictures(){ live=false; root.classList.add('pictures'); }
return {
  load, sound, get live(){return live},
  // called while the looks change places: from here on the world is awake
  enter(fresh){ awake=true; measure(); air=AIR(); q=progress(); intro=calm.matches?1:fresh?0:.35; diving=false; if(live){ C.resize(); step(0); } last=performance.now(); raf||=requestAnimationFrame(frame); },
  leave(){ awake=false; cancelAnimationFrame(raf); raf=0; sound(false); },
  async walk(){ if(!live||calm.matches) return; diving=true; stir(1); await rest(1050); setTimeout(()=>{diving=false},900); } // through the arches into the light
};
})();
