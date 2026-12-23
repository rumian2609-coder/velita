/* Velita, Modern look. The homepage shows this page in a frame, and looks.js there does the switching. */
{
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const calm=matchMedia('(prefers-reduced-motion:reduce)');
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), mix=(a,b,k)=>a+(b-a)*k, ease=k=>k*k*(3-2*k), ramp=(a,b,x)=>ease(clamp((x-a)/(b-a)));
const PARTS=['home','work','demo','studio','contact'].map(id=>document.getElementById(id));

/* ---------- what the website, the phone and the tiles show ---------- */
const tasks=[['Approve homepage',1],['Check mobile layout',1],['Test enquiry form',0],['Connect domain',0],['Publish website',0]];
const FINE=innerWidth>800?1.6:1.25; // how much finer than their layout they are painted
const house=new Image(), sketch=new Image(); house.src='../assets/images/duinhuis.svg?v=2'; sketch.src='../assets/images/duinhuis-drawing.svg?v=2';
let wipe=1;
function site(x,W,H,picture){
  x.fillStyle='#f6f0e4'; x.fillRect(0,0,W,H); x.fillStyle='#1f2c2a'; x.textAlign='left'; x.font='700 48px Hanken'; x.fillText('kade.',44,70);
  x.font='500 25px Hanken'; x.textAlign='right'; x.fillText('Projects     Practice     Contact',W-44,67);
  if(picture.naturalWidth) x.drawImage(picture,0,106,W,W*394/800);
  x.textAlign='left'; x.font='400 50px Instr'; x.fillText('Duinhuis',44,765); x.textAlign='right'; x.font='500 25px Hanken'; x.fillText('Ouddorp, NL',W-44,762);
}
// Each is painted once and handed to the graphics card. The handle over the house and Vela's threads are drawn there (see copper.js).
const screens=[[1240,790,(x,W,H)=>site(x,W,H,house)],[1240,790,(x,W,H)=>site(x,W,H,sketch)],[540,1145,(x,W,H)=>{
  const g=x.createRadialGradient(W/2,H*.42,20,W/2,H*.42,H*.6);
  g.addColorStop(0,'#4a1407'); g.addColorStop(1,'#0c0302'); x.fillStyle=g; x.fillRect(0,0,W,H);
  x.fillStyle='#000'; x.beginPath(); x.roundRect(W/2-70,28,140,38,19); x.fill();
  x.fillStyle='#ffe9d6'; x.textAlign='center'; x.font='400 112px Instr'; x.fillText('Vela',W/2,890); x.font='500 30px Hanken'; x.fillText('In development',W/2,944); x.fillRect(W/2-90,H-34,180,7);
}],[1240,818,(x,W,H)=>{
  const w=W/3, h=H/2, done=tasks.filter(t=>t[1]).length; x.textAlign='left';
  for(let i=0;i<6;i++){
    const X=(i%3)*w, Y=(i/3|0)*h, t=tasks[i-1], on=t&&t[1];
    x.fillStyle=!t?'#ffe0c6':on?'#ff8a4a':'#2a0b07'; x.fillRect(X,Y,w,h); x.fillStyle=!t||on?'#2a0a04':'#ffe0c6';
    if(!t){ x.font='400 170px Instr'; x.fillText(done+'/5',X+42,Y+200); x.font='600 36px Hanken'; x.fillText('Website launch',X+44,Y+340); continue; }
    x.lineWidth=6; x.lineCap='round'; x.strokeStyle=x.fillStyle; x.beginPath(); x.arc(X+84,Y+94,36,0,7); x.stroke();
    if(on){ x.beginPath(); x.moveTo(X+67,Y+95); x.lineTo(X+80,Y+108); x.lineTo(X+102,Y+81); x.stroke(); }
    x.font='600 41px Hanken'; const p=t[0].split(' '); x.fillText(p[0],X+44,Y+292); x.fillText(p.slice(1).join(' '),X+44,Y+340);
  }
}]].map(([w,h,paint])=>({w,h,paint,dirty:true}));

/* ---------- liquid copper, one canvas for each scene ---------- */
const VERT='#version 300 es\nvoid main(){ gl_Position=vec4(vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.),0.,1.); }';
const CELL=8, LEVELS=[[1,1,7],[.85,1,8],[.72,1,11],[.6,0,12],[.5,0,14]]; // sharpness (1 is every pixel of the screen), whether edges get all their extra rays,
// and how many ms a picture may take the graphics card. There are 16.7, and scrolling and the rest of the page need some too.
const SMOOTH=1000/60;
let force=0, capped=0;
class Metal{
  constructor(canvas,kind,lost){
    const gl=this.gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,powerPreference:'high-performance'});
    if(!gl) throw new Error('no WebGL2');
    Object.assign(this,{canvas,kind,level:0,ready:false,W:1,H:1,part:1,cost:0,times:[],warm:1,trial:null});
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.ready=false});
    canvas.addEventListener('webglcontextrestored',()=>{try{this.build()}catch{lost()}});
    this.build();
  }
  build(){
    const gl=this.gl; this.par=gl.getExtension('KHR_parallel_shader_compile');
    const full=gl.getExtension('EXT_color_buffer_float'); this.ahead=this.kind===3?null:full?[gl.R32F,gl.FLOAT]:gl.getExtension('EXT_color_buffer_half_float')?[gl.R16F,gl.HALF_FLOAT]:null;
    const make=head=>{ const p=gl.createProgram(), defs=`#define KIND ${this.kind}\n#define HEAD ${head}\n#define SKIP ${this.ahead?1:0}\nconst int CELL=${CELL};`;
      p.parts=[[gl.VERTEX_SHADER,VERT],[gl.FRAGMENT_SHADER,COPPER.replace('/*DEFS*/',defs)]].map(([t,src])=>{const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);gl.attachShader(p,s);return s});
      gl.linkProgram(p); return p; };
    this.passes=this.ahead?[make(1),make(0)]:[make(0)];
  }
  // true once the graphics card has the programs; asking earlier would freeze the page
  start(){
    const gl=this.gl; if(this.ready) return true; if(gl.isContextLost()) return false;
    if(this.par&&!this.passes.every(p=>gl.getProgramParameter(p,this.par.COMPLETION_STATUS_KHR))) return false;
    for(const p of this.passes){
      if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(p.parts.map(s=>gl.getShaderInfoLog(s)).join()+gl.getProgramInfoLog(p));
      p.u={}; for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const {name,type}=gl.getActiveUniform(p,i);p.u[name.replace('[0]','')]=[gl.getUniformLocation(p,name),type]}
    }
    gl.enable(gl.SCISSOR_TEST);
    gl.activeTexture(gl.TEXTURE1); this.near=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,this.near);
    for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D,k,v);
    this.fbo=gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE0);
    this.ready=true; this.sized=false; this.resize(); this.started?.(); return true;
  }
  resize(){
    const {canvas:c,gl}=this; this.W=c.clientWidth||1; this.H=c.clientHeight||1;
    const d=(force||Math.max(.7,Math.min(devicePixelRatio||1,2)*LEVELS[this.level][0]))*this.part, w=Math.max(2,Math.round(this.W*d)), h=Math.max(2,Math.round(this.H*d));
    if(c.width!==w||c.height!==h||!this.sized){ c.width=w; c.height=h; this.sized=false; }
    if(!this.ready||!this.ahead||this.sized) return; this.sized=true;
    gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D,0,this.ahead[0],Math.ceil(w/CELL),Math.ceil(h/CELL),0,gl.RED,this.ahead[1],null); gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.near,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw new Error('no float target');
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  // cam: middle of the picture and half its height; box: the part worth drawing. Both in page pixels from the bottom left
  draw(cam,box,values){
    const {gl,canvas:c}=this, q=c.height/this.H;
    if(this.part===1){ // nothing far outside the window needs drawing
      const r=c.getBoundingClientRect(), more=innerHeight*.3; box=[box[0],Math.max(box[1],r.bottom-innerHeight-more),box[2],Math.min(box[3],r.bottom+more)];
    }
    const l=Math.max(0,Math.floor(box[0]*q)), b=Math.max(0,Math.floor(box[1]*q)), r=Math.min(c.width,Math.ceil(box[2]*q)), t=Math.min(c.height,Math.ceil(box[3]*q));
    const all={...values,uCam:cam.map(v=>v*q),uFine:force?1:LEVELS[this.level][1],uAhead:1,uScreen:0,uOver:2};
    gl.viewport(0,0,c.width,c.height); gl.scissor(0,0,c.width,c.height); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT);
    if(r<=l||t<=b) return;
    this.passes.forEach((p,i)=>{
      const small=this.ahead&&i===0, k=small?CELL:1;
      gl.bindFramebuffer(gl.FRAMEBUFFER,small?this.fbo:null); gl.useProgram(p);
      if(small){ gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,null); } else { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,this.near); } gl.activeTexture(gl.TEXTURE0);
      for(const n in p.u){ const [at,type]=p.u[n], v=all[n];
        if(type===gl.FLOAT) v.length?gl.uniform1fv(at,v):gl.uniform1f(at,v); else if(type===gl.FLOAT_VEC3) gl.uniform3fv(at,v); else if(type===gl.FLOAT_VEC4) gl.uniform4fv(at,v); else if(type===gl.FLOAT_MAT3) gl.uniformMatrix3fv(at,false,v); else gl.uniform1i(at,v); }
      const x0=Math.floor(l/k), y0=Math.floor(b/k), x1=Math.ceil(r/k), y1=Math.ceil(t/k);
      gl.viewport(0,0,Math.ceil(c.width/k),Math.ceil(c.height/k)); gl.scissor(x0,y0,x1-x0,y1-y0);
      gl.drawArrays(gl.TRIANGLES,0,3);
    });
  }
  // Times a small copy of the scene on this graphics card, and picks the sharpest picture that leaves it enough room.
  // Returns false when even the softest one is too much work.
  measure(draw){
    const {gl}=this, dot=new Uint8Array(4), done=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,dot);
    const time=(work,most)=>{ for(let n=1;;n*=2){ const a=performance.now(); for(let i=0;i<n;i++){ work(); done(); } const ms=performance.now()-a; if(ms>10||n>=most) return ms/n; } };
    this.level=0; this.part=.4; this.resize();
    draw(); done(); draw(); done(); // the first pictures are slower
    this.cost=Math.max(0,time(draw,16)-time(()=>{gl.clear(gl.COLOR_BUFFER_BIT)},16))/.16; this.part=1;
    const fits=LEVELS.findIndex(([d,,room])=>this.cost*d*d<=room); this.level=fits<0?LEVELS.length-1:fits; this.resize();
    return fits>=0;
  }
  // Keeps an eye on the pace while the page is in use. It goes one step softer when pictures come late, and only keeps that if it helps;
  // a screen that is merely held at fewer pictures, as in low power mode, stays sharp. Returns false when even the softest is too slow.
  tune(ms){
    if(ms>250||force) return true;
    this.times.push(ms); if(this.times.length<40) return true;
    const m=this.times.sort((a,b)=>a-b).slice(0,37).reduce((a,b)=>a+b)/37, T=this.trial; this.times=[]; this.trial=null;
    if(this.warm-->0) return true;
    const set=l=>{this.level=l;this.resize()};
    if(T){ if(m>T.m*.9){ capped=T.m*1.25; set(T.level); } return true; }
    if(m<=Math.max(SMOOTH*1.2,capped)) return true;
    if(this.level===LEVELS.length-1) return m<45;
    this.trial={level:this.level,m}; set(this.level+1); return true;
  }
}
const turned=(yaw,pit,rol)=>{ const [cy,sy,cx,sx,cz,sz]=[Math.cos(yaw),Math.sin(yaw),Math.cos(pit),Math.sin(pit),Math.cos(rol),Math.sin(rol)];
  return [cy*cz+sy*sx*sz,-cy*sz+sy*sx*cz,sy*cx, cx*sz,cx*cz,-sx, -sy*cz+cy*sx*sz,sy*sz+cy*sx*cz,cy*cx]; };

/* ---------- the drop ---------- */
const canvas=$('#gl'), stage=$('#stage'), slotHome=$('#slotHome'), slotWork=$('#slotWork'), work=$('#work');
// size: how much room each shape needs. turn: yaw, pitch, roll
const SHAPES=[{w:3.55,h:2.6,turn:[-.34,.1,-.035],tint:[.75,.42,.28]},{w:1.7,h:2.45,turn:[-.42,.1,-.12],tint:[.8,.44,.3]},{w:3.6,h:2.7,turn:[-.4,.2,-.03],tint:[1,.42,.22]}];
let M=null, art=null; // the drop's own scene, once it runs, and the pictures it uses
function makeArt(){
  const gl=M.gl;
  const texture=()=>{ const t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t);
    for(const [k,v] of [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR]]) gl.texParameteri(gl.TEXTURE_2D,k,v);
    return t; };
  art={pages:screens.map(s=>{s.dirty=true;return texture()}),vela:texture(),frame:gl.createFramebuffer(),lines:gl.createProgram()};
  gl.texStorage2D(gl.TEXTURE_2D,11,gl.RGBA8,1024,1024);
  gl.bindFramebuffer(gl.FRAMEBUFFER,art.frame); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,art.vela,0); gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  THREADS.forEach((src,i)=>{ const s=gl.createShader(i?gl.FRAGMENT_SHADER:gl.VERTEX_SHADER); gl.shaderSource(s,src); gl.compileShader(s); gl.attachShader(art.lines,s); }); gl.linkProgram(art.lines);
}
function paintArt(){
  const gl=M.gl;
  screens.forEach((s,i)=>{ if(!s.dirty) return; s.dirty=false;
    const c=document.createElement('canvas'), x=c.getContext('2d'); c.width=s.w*FINE; c.height=s.h*FINE; x.scale(FINE,FINE); s.paint(x,s.w,s.h);
    gl.bindTexture(gl.TEXTURE_2D,art.pages[i]); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c); gl.generateMipmap(gl.TEXTURE_2D); });
}
function showScreen(i,t){
  const gl=M.gl; paintArt();
  if(i===1){ // Project Vela's threads keep turning
    gl.bindFramebuffer(gl.FRAMEBUFFER,art.frame); gl.viewport(0,0,1024,1024); gl.scissor(0,0,1024,1024); gl.clearColor(0,0,0,1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(art.lines); gl.uniform4f(gl.getUniformLocation(art.lines,'uTurn'),t*.45,.5+.2*Math.sin(t*.3),t*.16,t*.08); gl.uniform1f(gl.getUniformLocation(art.lines,'uThin'),1.01);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE); gl.drawArraysInstanced(gl.LINE_STRIP,0,233,70); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.bindTexture(gl.TEXTURE_2D,art.vela); gl.generateMipmap(gl.TEXTURE_2D);
  }
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D,i===0?art.pages[1]:art.vela); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,art.pages[[0,2,3][i]]);
}
let W=1,H=1;
const resize=()=>{ W=canvas.clientWidth; H=canvas.clientHeight; for(const s of scenes) if(s.m?.part===1) s.m.resize(); };
let pictures=false;
function usePictures(){ pictures=true; M=null; scenes[0].m=null; document.body.classList.add('pics'); for(const el of $$('.still')){ if(el.dataset.poster) el.poster=el.dataset.poster; else el.src=el.dataset.src; } films(); }

const mouse={x:0,y:0,tx:0,ty:0,on:0,seen:false}, hop=[0,0,0,0,0,0], jump=[0,1,1,0,0,0].map(v=>v*.35), spin={x:0,y:0,vx:0,vy:0,held:false};
let tab=0,shape=0,change=1,press=0,pressed=false,k=0,R=null,place=null,seenWork=false,nudge=0;
function measure(){
  const c=canvas.getBoundingClientRect(), u=2*5/2.4/H; // u: world units for one pixel
  const spot=(el,w,h)=>{const r=el.getBoundingClientRect();return{x:(r.left+r.width/2-c.left-W/2)*u,y:-(r.top+r.height/2-c.top-H/2)*u,s:Math.min(r.width*u/w,r.height*u/h)}};
  return {a:spot(slotHome,2.1,2.05),b:spot(slotWork,SHAPES[shape].w,SHAPES[shape].h),drop:spot(slotWork,2.6,2.7),u};
}
function draw(t,dt){
  const goal=ramp(.12,.86,-stage.getBoundingClientRect().top/Math.max(1,work.offsetTop));
  k=mix(k,goal,1-Math.exp(-dt*11)); if(Math.abs(k-goal)<.0008) k=goal;
  if(goal>.9&&!seenWork){ seenWork=true; nudge=1.6; } // the first look slides the drawing in by itself
  if(nudge>0&&k>.97){ nudge=Math.max(0,nudge-dt); wipe=mix(.56,1,ease(nudge/1.6)); wipeEl.value=wipe*100; }
  change=Math.min(1,change+dt/1.05);
  if(change>.45&&shape!==tab) shape=tab;
  const melt=Math.max(1-k,ramp(0,.4,change)*(1-ramp(.52,1,change))), P=measure(), S=SHAPES[shape], f=1-Math.exp(-dt*6);
  mouse.x=mix(mouse.x,mouse.tx,f); mouse.y=mix(mouse.y,mouse.ty,f); mouse.on=mix(mouse.on,mouse.seen&&k<.3?1:0,f);
  press=mix(press,pressed&&k<.5?1:0,1-Math.exp(-dt*(pressed?9:3)));
  for(let i=0;i<6;i++){ hop[i]+=((i&&tasks[i-1][1]?.35:0)-jump[i])*dt*90-hop[i]*dt*9; jump[i]+=hop[i]*dt; }
  if(!spin.held){ spin.x+=spin.vx*dt; spin.y+=spin.vy*dt; spin.vx=mix(spin.vx,-spin.x*1.4,1-Math.exp(-dt*3)); spin.vy=mix(spin.vy,-spin.y*1.4,1-Math.exp(-dt*3)); }
  const solid=1-melt, inWork=mix(P.b.s,P.drop.s*.95,ramp(0,1,melt)), x=mix(P.a.x,P.b.x,k), y=mix(P.a.y,P.b.y,k), size=mix(P.a.s,inWork,k)*(1+.05*press);
  const yaw=S.turn[0]+mouse.x*.14+Math.sin(t*.45)*.05+spin.x+Math.sin(change*Math.PI)*1.1, pit=S.turn[1]-mouse.y*.1+spin.y, rol=S.turn[2];
  R=turned(yaw,pit,rol); place={x,y,size};
  const scr=clamp(1-melt*6); if(scr>0) showScreen(shape,t);
  // only the part of the canvas around the shape is worked on
  const bead=mouse.on*.15, rad=(melt>.995&&bead<.002?1.62:2.35)*size/P.u, X=W/2+x/P.u, Y=H/2+y/P.u, bx=mouse.x*5/2.4, by=mouse.y*5/2.4, away=Math.hypot(bx-x,by-y)/size;
  M.draw([W/2,H/2,H/2],[X-rad,Y-rad,X+rad,Y+rad],{uT:t,uMelt:melt,uPress:press+(1-solid)*Math.sin(Math.min(1,change)*Math.PI)*.6*(k>.5?1:0),uScl:size,uScr:scr,uShape:shape+1,
    uRot:R,uPos:[x,y,0],uTint:S.tint.map((v,i)=>mix(v,[1,.5,.3][i],melt)),uBead:[bx,by,.5*size,bead*clamp((1.75-away)*4)],uJump:jump,uWipe:wipe});
  if(shape===2&&solid>.98) placeTiles(P.u);
}
// real buttons follow the tiles, so they can be tapped, tabbed to and read out
function placeTiles(u){
  const c=canvas.getBoundingClientRect(), r=slotWork.getBoundingClientRect(), {x,y,size}=place;
  const at=(a,b,z)=>{const X=(R[0]*a+R[1]*b+R[2]*z)*size+x,Y=(R[3]*a+R[4]*b+R[5]*z)*size+y,Z=(R[6]*a+R[7]*b+R[8]*z)*size,p=5/(5-Z);return[c.left-r.left+W/2+X*p/u,c.top-r.top+H/2-Y*p/u]};
  [...tilesEl.children].forEach((el,n)=>{ const i=n+1,cx=(i%3-1)*1.04,cy=(.5-(i/3|0))*1.04,z=.16+jump[i]*.5,[l,t]=at(cx-.46,cy+.46,z),[q,b]=at(cx+.46,cy-.46,z);
    if(Math.abs(l-el.l)+Math.abs(t-el.t)+Math.abs(q-el.q)+Math.abs(b-el.b)<1.5) return;
    Object.assign(el,{l,t,q,b}); el.style.width=q-l+'px'; el.style.height=b-t+'px'; el.style.transform=`translate(${l}px,${t}px)`; });
}

/* ---------- the ring, the layers and the lake ---------- */
const small=matchMedia('(max-width:800px)'), aim={x:0,y:0}, wake={x:0,z:0,to:0,on:0,px:0,py:0};
let dive=0,diving=false;
const scenes=[
  {el:canvas,kind:0,draw:(m,t,dt)=>draw(t,dt)},
  {el:$('.ring canvas'),kind:2,draw(m,t,dt){
    dive=diving?Math.min(1,dive+dt/1.15):0;
    const size=small.matches?clamp(innerWidth*1.9,700,900):Math.max(innerHeight*1.18,840);
    m.draw([m.W/2,m.H/2,size/2*(1+4*dive**3)],[0,0,m.W,m.H],{uT:t,uScl:1.5125,uRot:turned(Math.sin(t*.4)*.07+aim.x*.1,-aim.y*.08,0),uPos:[0,0,0]});
  }},
  {el:$('.film canvas'),kind:1,draw(m,t){
    m.draw([m.W/2,m.H/2,m.H/2],[0,0,m.W,m.H],{uT:t,uScl:1.281,uRot:turned(.2+Math.sin(t*.4)*.07+aim.x*.22,.42-aim.y*.12,.16),uPos:[0,0,0],uOpen:.5-.5*Math.cos(t*Math.PI/3)});
  }},
  {el:$('.lake canvas'),kind:3,draw(m,t,dt){
    const phone=small.matches, half=(phone?Math.max(m.H,m.W/1.444):Math.max(m.H,m.W*.983))/2, r=m.canvas.getBoundingClientRect(), X=phone?m.W/2:m.W*.71;
    // ripples follow a mouse or a finger
    const sx=(wake.px-r.left-X)/half, sy=(r.top+m.H/2-wake.py)/half, way=.87/clamp(-sy,.16,2); wake.on=mix(wake.on,wake.to,1-Math.exp(-dt*3)); wake.to*=Math.exp(-dt*.9);
    if(sy<-.1){ const f=wake.on<.05?1:1-Math.exp(-dt*7); wake.x=mix(wake.x,sx*way,f); wake.z=mix(wake.z,5-2.4*way,f); }
    m.draw([X,m.H/2,half],[0,0,m.W,m.H],{uT:t,uScl:1,uRot:turned(0,-.02,0),uPos:[0,.25,0],uWake:[wake.x,wake.z,wake.on]});
  }}];
const stir=e=>{ wake.px=e.clientX; wake.py=e.clientY; wake.to=1; };
$('#contact').addEventListener('pointermove',stir,{passive:true}); $('#contact').addEventListener('pointerdown',stir,{passive:true});

/* ---------- sound: a low chord that opens up as the copper moves ---------- */
const soundB=$('#sound'), bars=[...soundB.querySelectorAll('b')], NOTES={home:55,demo:55,studio:73.4,contact:82.4}, WORK=[49,65.4,58.3];
let audio=null,sounding=false,glide=0,pluck=0;
function makeAudio(){
  const c=new (window.AudioContext||window.webkitAudioContext)(), out=c.createGain(), lp=c.createBiquadFilter(); out.gain.value=0; lp.type='lowpass'; lp.frequency.value=300; lp.Q.value=5; lp.connect(out).connect(c.destination);
  const osc=[1,1.5,2.01,2.99].map((r,i)=>{const o=c.createOscillator(),g=c.createGain();o.type=i%2?'triangle':'sawtooth';o.frequency.value=55*r;g.gain.value=.16/(i+1);o.connect(g).connect(lp);o.start();return[o,r]});
  return {c,out,lp,osc,note:55,open:300};
}
function setSound(on){
  sounding=on; soundB.setAttribute('aria-pressed',on); soundB.lastElementChild.textContent=on?'Sound on':'Sound off'; if(!on) bars.forEach(b=>{b.style.transform=''});
  if(on){ audio??=makeAudio(); audio.c.resume().catch(()=>{}); glide=scrollY/innerHeight; }
  if(audio) audio.out.gain.setTargetAtTime(on?.5:0,audio.c.currentTime,on?.3:.12);
}
soundB.onclick=()=>{ try{ setSound(!sounding); }catch{ soundB.lastElementChild.textContent='No sound here'; } };
// sound carried over from the other look; if the browser wants a tap first, the button simply stays off
async function carrySound(){ try{ setSound(true); await rest(450); if(audio.c.state!=='running') setSound(false); }catch{ sounding=false; } }
function hum(dt,t){
  if(!sounding) return;
  const at=scrollY/innerHeight; glide=mix(glide,at,1-Math.exp(-dt*9)); pluck*=Math.exp(-dt*5);
  const turning=here==='work'||here==='home'?Math.sin(Math.min(1,change)*Math.PI)*.55*(k>.5?1:0)+Math.min(.5,Math.hypot(spin.vx,spin.vy)*.09):0;
  const move=Math.min(1.25,Math.abs(at-glide)+turning+pluck+(here==='contact'?wake.on*.22:0)+dive*1.1), open=260+move*3200+press*1400, note=here==='work'?WORK[shape]:NOTES[here]||55, n=audio.c.currentTime;
  if(Math.abs(open-audio.open)>3){ audio.open=open; audio.lp.frequency.setTargetAtTime(open,n,.12); }
  if(note!==audio.note){ audio.note=note; for(const [o,r] of audio.osc) o.frequency.setTargetAtTime(note*r,n,.35); }
  bars.forEach((b,i)=>{ b.style.transform=`scaleY(${clamp(.3+.16*Math.sin(t*2.2+i*1.3)+(.5+.3*Math.sin(t*7+i*2.1))*Math.min(1,move+press*.4),.16,1).toFixed(3)})`; });
}
document.addEventListener('visibilitychange',()=>{ if(sounding) document.hidden?audio.c.suspend():audio.c.resume(); });

/* ---------- running, resting ---------- */
let awake=false,last=0,clock=4,raf=0,busy=0; // busy: something is being moved or scrolled until then
const seen=s=>{const r=s.el.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight};
const rest=ms=>new Promise(r=>setTimeout(r,ms));
let calmAt=0; // a switch of looks is under way until then
const giveUp=(s,e)=>{ if(e) console.warn(e); s.m=null; s.failed=true; if(s.el===canvas) usePictures(); else { s.el.parentNode.classList.remove('live'); films(); } };
// Prepares a scene: waits for its programs, times it and draws it. Its still picture shows until then.
async function prepare(s){
  if(s.failed) return;
  try{
    while(!s.m.start()) await rest(20);
    if(s.el===canvas){ await Promise.race([inked,rest(1500)]); showScreen(1,0); } // everything the drop turns into is ready beforehand
    if(!s.m.measure(()=>s.draw(s.m,clock,0))) return giveUp(s);
    s.draw(s.m,clock,.001); s.el.parentNode.classList.add('live'); s.live=true;
  }catch(e){ giveUp(s,e); }
}
function loop(now){
  raf=requestAnimationFrame(loop);
  const ms=now-last, quick=now<busy&&scenes.every(s=>!s.m||s.m.cost<4);
  if(ms<(quick?0:10.5)) return; // 60 pictures a second are enough on faster screens, unless something has to follow a hand
  last=now;
  if(!awake||document.hidden) return;
  hum(Math.min(ms/1000,.05),now/1000);
  if($('dialog[open]')||frameElement.inert) return; // something covers the page
  const on=scenes.filter(s=>s.live&&s.m?.start()&&seen(s)), dt=Math.min(ms/1000,.05), f=1-Math.exp(-dt*4); clock+=dt;
  aim.x=mix(aim.x,mouse.seen?mouse.tx:0,f); aim.y=mix(aim.y,mouse.seen?mouse.ty:0,f);
  if(on.length===1&&now>calmAt&&!on[0].m.tune(ms)) return giveUp(on[0]); // before drawing, because a change of sharpness empties the canvas
  for(const s of on) s.draw(s.m,clock,dt);
}
const shownFilms=new Set();
const watch=new IntersectionObserver(es=>{ for(const e of es){ e.isIntersecting?shownFilms.add(e.target):shownFilms.delete(e.target); } films(); },{rootMargin:'25% 0px'});
$$('video').forEach(v=>watch.observe(v));
// the films only play where the live version can't
function films(){ for(const v of $$('video')){ const s=scenes.find(s=>s.el===v.parentNode.querySelector('canvas')), go=awake&&!calm.matches&&shownFilms.has(v)&&(v.className==='still'?pictures:s.failed);
  if(go){ if(!v.src) v.src=v.dataset.src; v.muted=true; v.play().catch(()=>{}); } else v.pause(); } }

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
addEventListener('scroll',()=>{busy=performance.now()+300;locate()},{passive:true});
addEventListener('resize',()=>{resize();slide()});

/* ---------- the work ---------- */
const tabs=$$('[role=tab]'), panels=$$('[role=tabpanel]'), wipeEl=$('#wipe'), turnEl=$('#turn'), tilesEl=$('#tiles'), pics=$$('#work .still');
function pick(i,focus){
  if(i===tab) return; tab=i; change=pictures||k<.05?1:change<1&&change>.45?1-change:0; if(change===1) shape=i;
  tabs.forEach((b,n)=>{b.setAttribute('aria-selected',n===i);b.tabIndex=n===i?0:-1}); panels.forEach((p,n)=>p.hidden=n!==i); pics.forEach((p,n)=>p.classList.toggle('on',n===i));
  wipeEl.hidden=i!==0; turnEl.hidden=i!==1; tilesEl.hidden=i!==2; spin.x=spin.y=spin.vx=spin.vy=0; if(focus) tabs[i].focus();
}
tabs.forEach((b,i)=>{ b.onclick=()=>pick(i); b.onkeydown=e=>{ const d={ArrowRight:1,ArrowDown:1,ArrowLeft:2,ArrowUp:2}[e.key]; if(d){e.preventDefault();pick((i+d)%3,true)} }; });
wipeEl.oninput=()=>{ nudge=0; pluck=Math.min(.5,pluck+Math.abs(wipeEl.value/100-wipe)*1.6); wipe=wipeEl.value/100; };
turnEl.onpointerdown=e=>{ spin.held={x:e.clientX,y:e.clientY}; turnEl.setPointerCapture(e.pointerId); };
turnEl.onpointermove=e=>{ if(!spin.held) return; busy=performance.now()+300; const dx=(e.clientX-spin.held.x)*.011,dy=(e.clientY-spin.held.y)*.006; spin.x=clamp(spin.x+dx,-1,1.6); spin.y=clamp(spin.y+dy,-.6,.6); spin.vx=dx*30; spin.vy=dy*30; spin.held={x:e.clientX,y:e.clientY}; };
turnEl.onlostpointercapture=()=>{spin.held=false};
turnEl.onkeydown=e=>{ const d={ArrowLeft:-1,ArrowRight:1}[e.key]; if(d){e.preventDefault();spin.vx+=d*2.4} };
const tileText=()=>[...tilesEl.children].forEach((b,i)=>{b.setAttribute('aria-pressed',!!tasks[i][1])});
tilesEl.innerHTML=tasks.map(t=>`<button type="button" aria-label="${t[0]}"></button>`).join(''); tileText();
tilesEl.onclick=e=>{ const i=[...tilesEl.children].indexOf(e.target.closest('button')); if(i<0) return; tasks[i][1]=tasks[i][1]?0:1; screens[3].dirty=true; hop[0]+=1.2; pluck=.45; tileText(); };
addEventListener('pointermove',e=>{ if(e.pointerType!=='mouse') return; mouse.seen=true; mouse.tx=(e.clientX*2-W)/H; mouse.ty=1-e.clientY*2/H; },{passive:true});
document.documentElement.addEventListener('pointerleave',()=>{mouse.seen=false});
slotHome.addEventListener('pointerdown',()=>{pressed=true;setTimeout(()=>{pressed=false},220)});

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
    if(!calm.matches){ box.classList.add('dive'); diving=true; await rest(650); }
    await site.open();
  }catch(err){ say(err.message,err.field==='user'?user:pin); }
  box.classList.remove('dive'); diving=false; dive=0; enter.disabled=false; enter.textContent='Go in';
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
$('#toClassic').onclick=e=>{ const r=e.currentTarget.getBoundingClientRect(); tell({velita:'classic',x:r.left+r.width/2,y:r.top+r.height/2,at:here,sound:sounding}); };
addEventListener('message',e=>{
  if(e.source!==parent||e.origin!==location.origin||!e.data) return;
  if(e.data.velita==='sleep'){ awake=false; if(sounding) setSound(false); films(); }
  if(e.data.velita==='wake'){
    awake=true; calmAt=performance.now()+1800; document.documentElement.style.setProperty('--safe',e.data.safe+'px');
    resize(); for(const s of scenes) if(s.m) Object.assign(s.m,{warm:1,times:[]});
    scrollTo({top:e.data.at==='home'?0:document.getElementById(e.data.at).offsetTop,behavior:'instant'});
    k=ramp(.12,.86,-stage.getBoundingClientRect().top/Math.max(1,work.offsetTop)); if(M) draw(clock,.001);
    locate(); films(); slide(); if(e.data.sound) carrySound(); tell({velita:'awake'});
  }
});

/* ---------- start ---------- */
const inked=Promise.allSettled([house.decode(),sketch.decode(),...['400 100px Instr','500 25px Hanken','700 48px Hanken'].map(f=>document.fonts.load(f))]).then(()=>{for(const s of screens) s.dirty=true});
(async()=>{
  const start=performance.now(); let told=false;
  const ready=()=>{ if(!told){ told=true; tell({velita:'ready'}); } };
  resize(); locate(); slide(); tell({velita:'loaded'});
  raf=requestAnimationFrame(n=>{last=n;loop(n)});
  // every scene's programs are made at the same time, before the page is uncovered, so nothing has to stop for them later
  for(const s of scenes){
    if(calm.matches){ giveUp(s); continue; }
    try{ s.m=new Metal(s.el,s.kind,()=>giveUp(s)); s.m.started=()=>{ if(s.el===canvas){ M=s.m; makeArt(); } }; }catch(e){ giveUp(s,e); }
  }
  for(const s of scenes){
    // whatever takes longer than that is done later, while nothing moves
    if(s.el!==canvas&&performance.now()-start>2200){ ready(); while(performance.now()<Math.max(calmAt,busy+400)) await rest(150); }
    await prepare(s); await rest(0);
  }
  ready();
})();
}
