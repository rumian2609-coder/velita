/* The world of the Modern look: liquid copper over a dark lake, drawn live behind the page.
   Every shape is a net of points that the graphics card puts in place. That is a small fraction of the work of following a ray for every pixel,
   so it stays smooth on phones too. modern.js says where everything is; this file only draws it. */
class Copper{
  static VIEW=2.4; static AWAY=5; // the lens, and how far away the viewer is
  constructor(canvas){
    const gl=this.gl=canvas.getContext('webgl2',{alpha:false,antialias:true,depth:true,stencil:false,powerPreference:'high-performance'});
    if(!gl) throw new Error('no WebGL2');
    this.canvas=canvas; this.ready=false; this.W=this.H=1; this.sharp=2;
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.ready=false});
    canvas.addEventListener('webglcontextrestored',()=>{this.build();this.onrestored?.()});
    this.build();
  }
  build(){
    const gl=this.gl; this.par=gl.getExtension('KHR_parallel_shader_compile'); this.fine=gl.getExtension('EXT_texture_filter_anisotropic');
    const make=(vert,frag)=>{ const p=gl.createProgram(); p.parts=[[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]].map(([t,src])=>{const s=gl.createShader(t);gl.shaderSource(s,'#version 300 es\nprecision highp float;\nprecision highp int;\n'+src);gl.compileShader(s);gl.attachShader(p,s);return s}); gl.linkProgram(p); return p; };
    const S=Copper.SHADERS;
    this.p={metal:make(S.onto+S.liquid+S.metalV,S.light+S.metalF),cut:make(S.onto+S.liquid+S.metalV,'#define CUT\n'+S.light+S.metalF),sky:make(S.fullV,S.light+S.sky+S.skyF),lake:make(S.fullV,S.light+S.sky+S.lakeF),niche:make(S.onto+S.nicheV,S.light+S.nicheF),
      gate:make(S.onto+S.gateV,S.light+S.gateF),mote:make(S.onto+S.moteV,S.moteF),blur:make(S.fullV,S.blurF),lay:make(S.fullV,S.light+S.layF),lines:make(S.linesV,S.linesF)};
  }
  // true once the graphics card has the programs; asking earlier would hold up the page
  start(){
    const gl=this.gl; if(this.ready) return true; if(gl.isContextLost()) return false;
    const all=Object.values(this.p);
    if(this.par&&!all.every(p=>gl.getProgramParameter(p,this.par.COMPLETION_STATUS_KHR))) return false;
    for(const p of all){
      if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(p.parts.map(s=>gl.getShaderInfoLog(s)).join()+gl.getProgramInfoLog(p));
      p.u={}; for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const {name,type}=gl.getActiveUniform(p,i);p.u[name.replace('[0]','')]=[gl.getUniformLocation(p,name),type]}
    }
    // nets of points: for the ribbon and the drop, for slabs, for the arches and for beads
    this.net={fine:this.weave(220,64),slab:this.weave(96,72),hall:this.weave(72,128),bead:this.weave(20,24)};
    this.none=gl.createVertexArray(); this.pages={}; this.blank=this.texture(); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));
    this.vela=this.texture(); gl.texStorage2D(gl.TEXTURE_2D,11,gl.RGBA8,1024,1024); this.frame=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.frame); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.vela,0); gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    this.soft=[0,1].map(()=>({t:this.texture(false),f:gl.createFramebuffer()})); this.back={t:this.texture(false),f:gl.createFramebuffer(),many:gl.createFramebuffer(),paint:gl.createRenderbuffer(),deep:gl.createRenderbuffer()}; this.deep=gl.createRenderbuffer(); this.sw=this.bw=0;
    gl.depthFunc(gl.LEQUAL); this.ready=true; this.resize(); return true;
  }
  // resolves once the graphics card has done everything it was given, without holding up the page
  async done(){ const gl=this.gl, s=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0); gl.flush(); for(let i=0;i<300&&gl.getSyncParameter(s,gl.SYNC_STATUS)!==gl.SIGNALED;i++) await new Promise(r=>setTimeout(r,12)); gl.deleteSync(s); }
  weave(nu,nv){
    const gl=this.gl, at=new Float32Array((nu+1)*(nv+1)*2), tri=new Uint16Array(nu*nv*6); let n=0;
    for(let j=0;j<=nv;j++) for(let i=0;i<=nu;i++){ at[n++]=i/nu; at[n++]=j/nv; }
    n=0; for(let j=0;j<nv;j++) for(let i=0;i<nu;i++){ const a=j*(nu+1)+i,b=a+nu+1; tri.set([a,b,a+1,a+1,b,b+1],n); n+=6; }
    const vao=gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER,at,gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,tri,gl.STATIC_DRAW); gl.bindVertexArray(null);
    return {vao,n};
  }
  texture(mips=true,wrap){
    const gl=this.gl, t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t); wrap??=gl.CLAMP_TO_EDGE;
    for(const [k,v] of [[gl.TEXTURE_WRAP_S,wrap],[gl.TEXTURE_WRAP_T,wrap],[gl.TEXTURE_MIN_FILTER,mips?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D,k,v);
    if(this.fine&&mips) gl.texParameterf(gl.TEXTURE_2D,this.fine.TEXTURE_MAX_ANISOTROPY_EXT,8);
    return t;
  }
  // hands a picture to the graphics card
  page(name,picture){ const gl=this.gl, t=this.pages[name]; if(t) gl.bindTexture(gl.TEXTURE_2D,t); else this.pages[name]=this.texture(); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,picture); gl.generateMipmap(gl.TEXTURE_2D); }

  /* ---------- what the copper reflects ---------- */
  // A dark studio with lamps, worked out once. Smaller and softer copies serve rough copper and sharp bends.
  async room(pause){ // pause: lets the page do something in between
    const gl=this.gl, w=512, h=256, a=new Float32Array(w*h*3), soft=(x,e0,e1)=>{const k=Math.min(1,Math.max(0,(x-e0)/(e1-e0)));return k*k*(3-2*k)};
    const box=(az,el,az0,el0,aw,eh,s)=>{ let d=Math.abs(az-az0); d=Math.min(d,2*Math.PI-d); return soft(d,aw+s,aw-s)*soft(Math.abs(el-el0),eh+s,eh-s); };
    // where, how wide and high, how soft, colour. az: 0 right, 90 behind the viewer, 180 left, 270 in front of them
    const D=Math.PI/180, lamps=[[96,10,64,22,16,[.34,.16,.085]],[128,46,26,15,5,[5.4,3.9,2.7]],[62,24,5,34,2.5,[3.4,3.3,3.5]],[205,16,30,7,6,[4.2,1.9,.75]],[335,20,24,18,12,[3.6,1.35,.42]],[98,70,60,5,3,[4.6,3.2,2.2]],[160,-26,46,8,7,[1.25,.3,.08]],[20,-20,30,7,6,[.95,.2,.05]],
      ...[0,1,2,3].map(i=>[238+i*9,20,2,22,1.2,[2.3,1.25,.62]]),[275,38,16,3,2,[3.2,2.2,1.5]]].map(([x,y,aw,eh,s,c])=>[x*D,y*D,aw*D,eh*D,s*D,c]);
    for(let j=0,n=0;j<h;j++){ if(j%24===23) await pause(); const el=Math.PI*(.5-(j+.5)/h);
      for(let i=0;i<w;i++,n+=3){ const az=((i+.5)/w-.5)*2*Math.PI, A=az<0?az+2*Math.PI:az, up=Math.max(0,Math.sin(el)), low=Math.max(0,-Math.sin(el)), line=Math.exp(-Math.abs(el)*7);
        let r=.022+.05*up+.10*line+.02*low, g=.0075+.018*up+.030*line+.0022*low, b=.004+.010*up+.010*line+.0006*low;
        for(const [x,y,aw,eh,s,c] of lamps){ const k=box(A,el,x,y,aw,eh,s); if(k>0){ r+=c[0]*k; g+=c[1]*k; b+=c[2]*k; } }
        a[n]=r; a[n+1]=g; a[n+2]=b; } }
    const copies=[]; let W=w,H=h,px=a; for(let l=0;;l++){
      copies.push([W,H,px]); if(W===1&&H===1) break;
      const nw=Math.max(1,W>>1), nh=Math.max(1,H>>1), q=new Float32Array(nw*nh*3);
      for(let y=0;y<nh;y++) for(let x=0;x<nw;x++) for(let c=0;c<3;c++){ let s=0,k=0; for(let v=-1;v<3;v++) for(let u=-1;u<3;u++){ const m=(u<0||u>1?.35:1)*(v<0||v>1?.35:1), Y=Math.min(H-1,Math.max(0,y*2+v)), X=(x*2+u+W)%W; s+=m*px[(Y*W+X)*3+c]; k+=m; } q[(y*nw+x)*3+c]=s/k; }
      W=nw;H=nh;px=q; if(l<3) await pause();
    }
    this.env=this.texture(); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT); copies.forEach(([W,H,px],l)=>gl.texImage2D(gl.TEXTURE_2D,l,gl.RGB9_E5,W,H,0,gl.RGB,gl.FLOAT,px));
  }
  // fine threads for the ribbon, and clouds for the mist; both repeat without a seam
  async weaveThreads(pause){
    const gl=this.gl; let seed=7; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
    const w=512,h=64, rows=[...Array(5)].map(()=>{ const v=new Float32Array(w); for(const [f,a] of [[16,.5],[48,.6],[128,.8],[256,.7]]){ const k=[...Array(f)].map(()=>rnd()-.5); for(let x=0;x<w;x++){ const p=x/w*f,i=p|0,t=p-i; v[x]+=a*(k[i]*(1-t)+k[(i+1)%f]*t); } } return v; });
    const px=new Uint8Array(w*h*4); await pause(); for(let y=0;y<h;y++){ const p=y/h*5,i=p|0,t=p-i,e=t*t*(3-2*t),A=rows[i],B=rows[(i+1)%5]; for(let x=0;x<w;x++){ const v=A[x]*(1-e)+B[x]*e, n=(x+1)%w, s=(A[n]*(1-e)+B[n]*e)-v, o=(y*w+x)*4; px[o]=128+s*120; px[o+1]=128+v*110; px[o+3]=255; } }
    this.threads1=this.texture(true,gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,px); gl.generateMipmap(gl.TEXTURE_2D);
    await pause(); const m=128, c=new Uint8Array(m*m*4), f=new Float32Array(m*m); for(const [g,a] of [[4,.5],[8,.28],[16,.15],[32,.07]]){ const k=[...Array(g*g)].map(rnd); for(let y=0;y<m;y++) for(let x=0;x<m;x++){ const X=x/m*g,Y=y/m*g,i=X|0,j=Y|0,u=X-i,v=Y-j,U=u*u*(3-2*u),V=v*v*(3-2*v),i1=(i+1)%g,j1=(j+1)%g; f[y*m+x]+=a*((k[j*g+i]*(1-U)+k[j*g+i1]*U)*(1-V)+(k[j1*g+i]*(1-U)+k[j1*g+i1]*U)*V); } }
    for(let i=0;i<m*m;i++){ c[i*4]=f[i]*255; c[i*4+3]=255; } this.mist=this.texture(true,gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,m,m,0,gl.RGBA,gl.UNSIGNED_BYTE,c); gl.generateMipmap(gl.TEXTURE_2D);
  }

  resize(){
    const c=this.canvas; this.W=c.clientWidth||1; this.H=c.clientHeight||1;
    const d=Math.min(devicePixelRatio||1,this.sharp,Math.sqrt(5.6e6/(this.W*this.H))), w=Math.round(this.W*d), h=Math.round(this.H*d);
    if(c.width!==w||c.height!==h){ c.width=w; c.height=h; }
    // air and water are soft, so they are drawn with fewer dots and laid under the sharp copper
    const gl=this.gl, k=Math.min(1,1/d), bw=Math.round(w*k), bh=Math.round(h*k); if(this.ready&&(bw!==this.bw||bh!==this.bh)){ this.bw=bw; this.bh=bh; const b=this.back, many=Math.min(4,gl.getParameter(gl.MAX_SAMPLES));
      gl.bindTexture(gl.TEXTURE_2D,b.t); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,bw,bh,0,gl.RGBA,gl.UNSIGNED_BYTE,null); gl.bindFramebuffer(gl.FRAMEBUFFER,b.f); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,b.t,0);
      gl.bindFramebuffer(gl.FRAMEBUFFER,b.many); for(const [r,form,at] of [[b.paint,gl.RGBA8,gl.COLOR_ATTACHMENT0],[b.deep,gl.DEPTH_COMPONENT16,gl.DEPTH_ATTACHMENT]]){ gl.bindRenderbuffer(gl.RENDERBUFFER,r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER,many,form,bw,bh); gl.framebufferRenderbuffer(gl.FRAMEBUFFER,at,gl.RENDERBUFFER,r); }
      gl.bindFramebuffer(gl.FRAMEBUFFER,null); }
    const sw=Math.round(Math.sqrt(52000*this.W/this.H)), sh=Math.round(52000/sw); if(!this.ready||sw===this.sw&&sh===this.sh) return; this.sw=sw; this.sh=sh;
    gl.bindRenderbuffer(gl.RENDERBUFFER,this.deep); gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,sw,sh);
    this.soft.forEach((s,i)=>{ gl.bindTexture(gl.TEXTURE_2D,s.t); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,sw,sh,0,gl.RGBA,gl.UNSIGNED_BYTE,null); gl.bindFramebuffer(gl.FRAMEBUFFER,s.f); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,s.t,0); if(!i) gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,this.deep); }); gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  set(p,values){
    const gl=this.gl; if(this.now!==p){ gl.useProgram(p); this.now=p; }
    for(const n in values){ if(!p.u[n]) continue; const [at,type]=p.u[n], v=values[n];
      if(type===gl.FLOAT) gl.uniform1f(at,v); else if(type===gl.FLOAT_VEC2) gl.uniform2fv(at,v); else if(type===gl.FLOAT_VEC3) gl.uniform3fv(at,v); else if(type===gl.FLOAT_VEC4) gl.uniform4fv(at,v); else if(type===gl.FLOAT_MAT3) gl.uniformMatrix3fv(at,false,v); else gl.uniform1i(at,v); }
  }
  weft(net,copies){ const gl=this.gl; gl.bindVertexArray(net.vao); gl.drawElementsInstanced(gl.TRIANGLES,net.n,gl.UNSIGNED_SHORT,0,copies); }
  quad(p,values,copies=1){ const gl=this.gl; this.set(p,values); gl.bindVertexArray(this.none); gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,copies); }
  bind(unit,t){ const gl=this.gl; gl.activeTexture(gl.TEXTURE0+unit); gl.bindTexture(gl.TEXTURE_2D,t); }
  // Project Vela's threads, drawn into the picture on the phone
  threads(t){
    const gl=this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER,this.frame); gl.viewport(0,0,1024,1024); gl.clearColor(0,0,0,1); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.DEPTH_TEST);
    this.set(this.p.lines,{uTurn:[t*.45,.5+.2*Math.sin(t*.3),t*.16,t*.08],uThin:1.01});
    gl.bindVertexArray(this.none); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE); gl.drawArraysInstanced(gl.LINE_STRIP,0,233,70); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null); this.bind(0,this.vela); gl.generateMipmap(gl.TEXTURE_2D);
  }

  /* s.sky: shift (where straight ahead is on the screen), glow (where, how small), tint, mist, base
     s.lake: shift, level, on, end (where the section ends), ring (where something touches it), wake
     s.items: from, to (0 drop, 1 website, 2 phone, 3 board, 4 ribbon, 5 icon, 6 arches), m (how far between them), melt, at, size, turn, shift, and what each shape needs
     s.niches: the three windows of the work; s.gate: the light at the end of the arches */
  draw(s){
    const gl=this.gl, c=this.canvas, aspect=c.width/c.height, lens=[Copper.VIEW/aspect,Copper.VIEW], P=this.p, ID=[1,0,0,0,1,0,0,0,1]; this.now=null;
    if(s.items.some(o=>o.screen==='vela'&&o.shown>0)&&(this.odd=!this.odd)) this.threads(s.t);
    this.bind(2,this.env); this.bind(3,this.threads1); this.bind(4,this.mist);
    const units={uEnv:2,uThreads:3,uMist:4,uScreen:0,uOver:1}, L=s.lake&&s.lake.on>.004?s.lake:null, k=s.sky;
    const sky={...units,uLens:lens,uTime:s.t,uShift:k.shift,uGlow:k.glow,uTint:k.tint,uHaze:k.haze,uBase:k.base,uLevel:L?L.level:-9,uEnd:L?L.end:-9,uOn:L?L.on:0,uRing:L?L.ring:[0,0,0,1],uWake:L?L.wake:[0,0,0]};
    const item=(o,mirror,bloom)=>{
      const turn=[0,3,6,1,4,7,2,5,8].map(i=>o.turn[i]), kind=o.m<.5?o.from:o.to, copies=kind===5||o.from===5||o.to===5?3:1;
      this.bind(0,this.pages[o.screen]||this.blank); this.bind(1,o.screen==='vela'?this.vela:this.pages[o.over]||this.blank); if(o.screen==='vela') this.bind(0,this.pages.phone||this.blank);
      const metal=mirror?P.cut:P.metal; this.set(metal,{...units,uLens:lens,uTime:s.t,uRot:turn,uPos:o.at,uSize:o.size,uShift:o.shift,uFrom:o.from,uTo:o.to,uM:o.m,uMelt:o.melt||0,uPress:o.press||0,uPoke:o.poke||[0,0,1,0],uPokeT:o.pokeT||0,uOpen:o.open||0,uCalm:o.calm||0,uGrow:o.grow??1,uBend:o.bend||[0,0,0,0],
        uShown:o.shown||0,uPage:kind,uBead:0,uMirror:+mirror,uWater:mirror?L.level:-99,uDim:mirror?o.mirror??1:1,uBloom:+!!bloom,uLamp:o.lamp||[0,0,0,0],uFog:o.fog||0,uFogTint:k.fog,uFinish:o.finish||0,uBright:o.bright??1});
      const net=kind===6?this.net.hall:o.from===4||o.to===4||kind===0?this.net.fine:this.net.slab;
      if(kind===5&&!mirror){ gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); } this.weft(net,copies); if(!mirror) gl.disable(gl.BLEND);
      if(o.beads>.004&&!mirror){ this.set(metal,{uBead:o.beads,uShown:0}); this.weft(this.net.bead,18); }
    };
    const gate=(g,mirror,bloom)=>{ gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); this.quad(P.gate,{uLens:lens,uShift:g.shift,uPos:g.at,uHalf:g.half,uTime:s.t,uMirror:+mirror,uWater:L?L.level:-99,uGlow:g.on*(mirror?.8:1),uBloom:+!!bloom}); gl.disable(gl.BLEND); };

    // what shines, small and blurred: it is laid over the picture at the end as a soft glow
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.bindFramebuffer(gl.FRAMEBUFFER,this.soft[0].f); gl.viewport(0,0,this.sw,this.sh); gl.clearColor(0,0,0,1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    for(const o of s.items) if(o.size>.001) item(o,false,true); if(s.gate?.on>.004) gate(s.gate,false,true);
    gl.disable(gl.DEPTH_TEST); for(const [to,from,way] of [[1,0,[1.6/this.sw,0]],[0,1,[0,1.6/this.sh]],[1,0,[3.6/this.sw,0]],[0,1,[0,3.6/this.sh]]]){ gl.bindFramebuffer(gl.FRAMEBUFFER,this.soft[to].f); this.bind(0,this.soft[from].t); this.quad(P.blur,{uPic:0,uWay:way,uMuch:1}); }

    // the air, everything that stands in the water upside down, and the water over it
    gl.viewport(0,0,this.bw,this.bh); gl.bindFramebuffer(gl.FRAMEBUFFER,this.back.many); gl.clear(gl.DEPTH_BUFFER_BIT); this.quad(P.sky,sky);
    if(L){
      gl.enable(gl.DEPTH_TEST); if(s.gate?.on>.004) gate(s.gate,true); for(const o of s.items) if(o.wet&&o.size>.001) item(o,true);
      gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); this.quad(P.lake,{...sky,uShift:L.shift}); gl.disable(gl.BLEND);
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,this.back.many); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,this.back.f); gl.blitFramebuffer(0,0,this.bw,this.bh,0,0,this.bw,this.bh,gl.COLOR_BUFFER_BIT,gl.NEAREST); gl.invalidateFramebuffer?.(gl.READ_FRAMEBUFFER,[gl.COLOR_ATTACHMENT0,gl.DEPTH_ATTACHMENT]);

    gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.viewport(0,0,c.width,c.height); gl.clear(gl.DEPTH_BUFFER_BIT); gl.depthMask(false);
    this.bind(0,this.back.t); this.quad(P.lay,{uPic:0}); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    if(s.niches.length){ gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); for(const n of s.niches) this.quad(P.niche,{uLens:lens,uShift:[0,0],uTime:s.t,uMid:n.mid,uHalf:n.half,uRound:n.round,uTint:n.tint,uOn:n.on,uShade:n.shade,uHot:n.hot,...units}); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); }
    if(s.gate?.on>.004) gate(s.gate,false);
    for(const o of s.items) if(o.size>.001) item(o,false);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE);
    if(s.motes>.004) this.quad(P.mote,{uLens:lens,uShift:s.sky.shift,uTime:s.t,uOn:s.motes,uScroll:s.scroll||0,uLean:s.lean||[0,0]},46);
    this.bind(0,this.soft[0].t); this.quad(P.blur,{uPic:0,uWay:[0,0],uMuch:.85*(s.bloom??1)}); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
  }
}
Copper.SHADERS={
onto:`
uniform vec2 uLens,uShift; // uShift: where straight ahead lies on the screen
vec4 onto(vec3 p){ float w=5.-p.z; return vec4(p.xy*uLens+uShift*w,(w*40.05-4.)/39.95,w); }
`,
fullV:`out vec2 vAt; void main(){ vAt=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; gl_Position=vec4(vAt,0.,1.); }`,
// where a point of the net lies in each shape
liquid:`
layout(location=0) in vec2 at;
uniform mat3 uRot; uniform vec3 uPos; uniform float uSize,uTime,uM,uMelt,uPress,uCalm,uPokeT,uOpen,uBead,uWater,uGrow,uShown; uniform int uFrom,uTo,uPage,uMirror; uniform vec4 uPoke,uBend;
const float PI=3.14159265;
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
float wob(vec3 p,float t){ return sin(p.x*2.1+t)*sin(p.y*2.4-t)*sin(p.z*1.9+t+1.)+.45*sin(p.x*4.3-t*2.+p.y*2.)*sin(p.y*3.7+t+p.z*3.); }
// a rectangle with round corners, walked around once; most points go to the corners
void outline(vec2 b,float r,float u,out vec2 p,out vec2 n){
  u=fract(u)*4.; float q=min(floor(u),3.), f=u-q; bool odd=mod(q,2.)>.5; if(odd) f=1.-f;
  const float A=.2; float a=clamp((f-A)/(1.-2.*A),0.,1.)*PI*.5; n=vec2(cos(a),sin(a));
  p=f<A?vec2(b.x,(b.y-r)*f/A):f>1.-A?vec2((b.x-r)*(1.-f)/A,b.y):b-r+r*n;
  vec2 s=vec2(q<.5||q>2.5?1.:-1.,q<1.5?1.:-1.); p*=s; n*=s;
}
void slab(vec3 b,float r,float e,vec2 uv,out vec3 p,out vec3 n){
  vec2 o,d; outline(b.xy-e,r-e,uv.x,o,d); float back=uv.y>.5?-1.:1., v=.5-abs(uv.y-.5);
  float k=min(v*3.,1.), a=clamp((v-1./3.)*8.,0.,1.)*PI*.5;
  p=vec3(o*k+d*e*sin(a),b.z-e+e*cos(a)); if(v>11./24.) p.z=(b.z-e)*(.5-v)*24.;
  n=vec3(d*sin(a),cos(a)); p.z*=back; n.z*=back;
}
// the ribbon: a band that winds down from far away towards the viewer. uBend: where it starts, how far it winds, how wide, how high
vec3 band(float s,float v){
  float a=uBend.x+s*uBend.y, r=1.02+.2*sin(a*.8+.6)+.34*s, near=smoothstep(-1.2,1.5,-sin(a)*r), T=uTime*.3;
  vec3 o=vec3(cos(a),0.,-sin(a)), c=vec3(cos(a)*r,(.5-s)*uBend.w+.1*sin(a*1.6+T*1.3),-sin(a)*r*1.25);
  float f=.62*sin(a*1.05+.5+.35*sin(T))+.2, w=uBend.z*(.52+.62*near)*smoothstep(0.,.1,s)*smoothstep(1.,.86,s);
  return c+(vec3(0.,cos(f),0.)+o*sin(f))*v*w+o*(.2*v*v*w-.05*sin(v*2.6+a*2.1+T*2.)*(1.-.5*v*v));
}
vec3 gA; vec2 gThread; float gShade; // the way across the ribbon, the place in its threads, and how much light reaches it
void ribbon(vec2 uv,out vec3 p,out vec3 n){
  const float E=.012; float s=mix(.004,.99,uv.x), f=uv.y*2.*PI, v=cos(f); vec3 m=band(s,v), ds=band(s+E,v)-m, dv=band(s,v+(v>0.?-E:E))-m; if(v>0.) dv=-dv;
  vec3 N=normalize(cross(ds,dv)+1e-6), A=normalize(dv+1e-6); float w=max(length(dv)/E,.02), h=min(.034,.4*w)*(1.+.7*sin(s*40.-uTime*1.4)*smoothstep(.2,.9,abs(v)));
  p=m+N*h*sin(f); n=normalize(N*sin(f)*w+A*v*h); gA=A; gThread=vec2(v*.36,s*2.2);
  float a=uBend.x+s*uBend.y; vec3 o=vec3(cos(a),0.,-sin(a)); gShade=mix(.34,1.,smoothstep(-.75,.35,dot(n,o)))*mix(.42,1.,smoothstep(-1.5,.7,m.z));
}
// seven arches, one inside the other, as one staircase drawn along an arch
void arches(vec2 uv,out vec3 p,out vec3 n){
  const float N=8., D=.56, I=.075; float q=uv.y*N-1., i=floor(min(q,N-1.001)), f=q-i, d, z; vec2 g; // g: outwards along the arch, towards the viewer
  if(i<0.){ d=0.; z=.5*I+(1.-f)*D*(N-1.); g=vec2(1.,0.); }
  else if(f<.56){ float a=f/.56*PI; d=(i+.5-.44*cos(a))*I; z=i*D+.5*I*(1.-sin(a)); g=vec2(cos(a),sin(a)); } // round in front, like a moulding
  else { d=(i+1.)*I; z=i*D+.5*I+(D-.5*I)*(f-.56)/.44; g=vec2(-1.,0.); }
  float late=clamp(uGrow*1.9-i*.12,0.,1.); late=late*late*(3.-2.*late);
  d+=.02*sin(z*3.2-uTime*1.7)*uOpen; float r=1.12-d, h=mix(-1.9,.35,late), u=uv.x; vec2 o; 
  if(u<.22){ o=vec2(-1.,0.); p=vec3(-r,mix(-1.12,h-.0,u/.22),-z); } else if(u>.78){ o=vec2(1.,0.); p=vec3(r,mix(h,-1.12,(u-.78)/.22),-z); }
  else { float a=PI*(1.-(u-.22)/.56); o=vec2(cos(a),sin(a)); p=vec3(o*r+vec2(0.,h),-z); }
  n=vec3(o*g.x,g.y); gShade=mix(.3,1.,smoothstep(-.3,3.4,z));
}
void shape(int k,float i,vec2 uv,out vec3 p,out vec3 n){
  if(k==1) slab(vec3(1.55,1.,.075),.1,.055,uv,p,n);
  else if(k==2) slab(vec3(.54,1.1,.085),.155,.06,uv,p,n);
  else if(k==3) slab(vec3(1.5,1.06,.075),.1,.055,uv,p,n);
  else if(k==4) ribbon(uv,p,n);
  else if(k==5){ slab(vec3(1.,1.,i<.5?.085:i<1.5?.05:.035),.48,.03,uv,p,n); p.z+=mix(i<.5?-.125:i<1.5?.012:.1,(i-1.)*.98,uOpen); }
  else if(k==6) arches(uv,p,n);
  else { p=vec3(0.); n=vec3(0.,0.,1.); }
}
// the drop, as a hill around every point
float swell(vec3 p){
  vec3 e=p; e.xy*=rot(.35+.12*sin(uTime*.52)); float amp=(.075+.16*uPress)*(1.-uCalm);
  float far=acos(clamp(dot(normalize(p),uPoke.xyz),-1.,1.));
  float ring=uPoke.w*sin(far*13.-uPokeT*11.)*exp(-far*1.5)*smoothstep(0.,.35,uPokeT*1.5-far*.35+.2);
  return (length(e*mix(vec3(.82,1.04,1.),vec3(1.),uCalm))-.86)*.9-amp*wob(p*1.15,uTime*.52)-ring;
}
void drop(vec3 d,out vec3 p,out vec3 n){
  float r=.9; for(int i=0;i<4;i++) r-=swell(d*r)/.86; p=d*r;
  const float E=.012; float o=swell(p); n=normalize(vec3(swell(p+vec3(E,0.,0.)),swell(p+vec3(0.,E,0.)),swell(p+vec3(0.,0.,E)))-o);
}
float chance(float n){ return fract(sin(n*127.1)*43758.5453); }
`,
metalV:`
centroid out vec3 vP,vN,vSpot; out vec3 vA; out vec2 vThread; flat out float vPart; out float vDrop,vShade,vBand;
void main(){
  float i=float(gl_InstanceID), a=at.x*2.*PI, b=at.y*PI; vec3 dir=vec3(sin(b)*cos(a),cos(b),sin(b)*sin(a)), p,n; vPart=i; vSpot=vec3(0.); vDrop=1.; vShade=1.; vBand=0.; gA=vec3(0.); gThread=vec2(0.); gShade=1.;
  if(uBead>0.){ // beads around the copper
    float h=chance(i+3.), k=chance(i+17.), up=acos(1.-2.*chance(i+41.)), spin=i*2.39996+uTime*(.12+.2*h);
    vec3 way=vec3(sin(up)*cos(spin),cos(up)*.62,sin(up)*sin(spin)); way.xy*=vec2(way.x<0.?.55:1.,way.y>0.?.5:1.); float late=clamp(uBead*(1.25+.5*k)-.5*k,0.,1.);
    p=way*(.45+(1.15+.95*k)*late)+dir*(.022+.085*h*h*h)*smoothstep(0.,.35,late)*(1.+.12*sin(uTime*2.+i+dir.y*3.)); n=dir;
  } else {
    float wa=uFrom==0?0.:1.-uM, wb=uTo==0?0.:uM; wa*=1.-uMelt; wb*=1.-uMelt; float wd=1.-wa-wb; p=n=vec3(0.); vShade=0.; vec3 q,m;
    if(wa>0.){ gShade=1.; shape(uFrom,i,at,q,m); p+=q*wa; n+=m*wa; vShade+=gShade*wa; if(uPage==uFrom) vSpot=vec3(q.xy,m.z); if(uFrom==4) vBand=wa; }
    if(wb>0.){ gShade=1.; shape(uTo,i,at,q,m); p+=q*wb; n+=m*wb; vShade+=gShade*wb; if(uPage==uTo) vSpot=vec3(q.xy,m.z); if(uTo==4) vBand=wb; }
    if(wd>0.){ drop(dir,q,m); p+=q*wd; n+=m*wd; vShade+=wd; }
    if(uShown>0.) vSpot.xy=p.xy; // the picture stays flat while the copper under it starts to flow
    n=normalize(n+n*1e-5); vDrop=wd;
    float loose=min(wd,1.-wd)*2.; p+=n*.075*loose*sin(p.x*3.1+uTime*2.6)*sin(p.y*3.4-uTime*2.2);
  }
  vThread=gThread; vP=uRot*p*uSize+uPos; vN=uRot*n; vA=uRot*gA;
  if(uMirror==1){ vP.y=2.*uWater-vP.y; vN.y=-vN.y; vA.y=-vA.y; float deep=max(0.,uWater-vP.y); vP.x+=(.008+.022*deep)*sin(vP.y*7.+uTime*1.9+vP.z*.6)*smoothstep(0.,.3,deep); }
  gl_Position=onto(vP);
}`,
light:`
uniform sampler2D uEnv; uniform float uTime;
vec3 room(vec3 r,float soft){ return textureLod(uEnv,vec2(atan(r.z,r.x)*.15915494+.5,acos(clamp(r.y,-1.,1.))*.31830989),soft).rgb; }
vec3 tone(vec3 c){ c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.),vec3(1./2.2)); }
float grain(){ return (fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5)/255.; }
`,
metalF:`
centroid in vec3 vP,vN,vSpot; in vec3 vA; in vec2 vThread; flat in float vPart; in float vDrop,vShade,vBand; out vec4 frag;
uniform float uM,uShown,uDim,uWater,uBloom,uFog,uOpen,uBright; uniform int uFrom,uTo,uPage,uMirror,uFinish; uniform sampler2D uScreen,uOver,uThreads; uniform vec4 uLamp; uniform vec3 uFogTint;
vec3 tint(int k){ return k==1?vec3(.78,.44,.29):k==2?vec3(.8,.44,.3):k==3?vec3(.62,.3,.18):k==4?vec3(1.,.47,.27):k==5?(vPart<.5?vec3(1.,.55,.34):vPart<1.5?(uFinish==1?vec3(1.,.86,.72):uFinish==2?vec3(.2,.21,.3):vec3(.75,.3,.15)):vec3(1.,.9,.8)):k==6?vec3(.92,.42,.22):vec3(1.,.5,.3); }
void main(){
#ifdef CUT
  if(vP.y>uWater) discard; // only for what is mirrored: anywhere else this would slow down the card
#endif
  vec3 eye=vP-vec3(0.,0.,5.); float far=length(eye); vec3 d=eye/far, n=normalize(vN); if(uPage!=6&&!gl_FrontFacing&&dot(n,d)>0.) n=-n;
  // the picture of the room gets softer where many of its places meet in one pixel, so that sharp bends don't break into dots
  float soft=clamp(log2(max(length(fwidth(reflect(d,n))),1e-5)*70.),0.,6.), line=0.; if(vBand>.02){ vec4 t=texture(uThreads,vThread*vec2(.55,.8),.4), u=texture(uThreads,vThread*vec2(1.15,1.1)+.3,.8); line=t.g+u.g-1.; n=normalize(n+vA*(t.r+u.r-1.)*.62*vBand); }
  n=normalize(n-d*max(dot(n,d),0.)); float thick=max(dot(n,-d),0.), fr=min(pow(1.-thick,5.),.8); vec3 r=reflect(d,n);
  vec3 light;
  if(vBand>.02){ light=vec3(0.); for(int i=0;i<3;i++){ float k=float(i)-1.; light+=room(reflect(d,normalize(n+vA*k*.095*vBand)),max(soft,2.1*vBand)); } light*=.3333*(1.+.55*line*vBand); }
  else light=uPage==6?mix(room(r,1.4),room(n,6.),.3)*(1.-.5*smoothstep(.5,0.,n.z)):room(r,soft);
  vec3 mine=mix(mix(tint(uFrom),tint(uTo),uM),vec3(1.,.5,.3),vDrop), c=light*mix(mine,vec3(1.),fr)*uBright;
  c*=mix(mine,vec3(1.),.35+.65*vShade)*vShade; // light that went around a corner is redder and weaker
  c+=vec3(1.,.28,.07)*pow(1.-thick,2.)*.1*vShade;
  if(uLamp.w>0.){ vec3 l=uLamp.xyz-vP; float q=length(l); l/=q; float k=max(dot(n,l)*.6+.4*max(-l.z,0.)*max(n.z,0.)*0.+.12,0.)/(.35+q*q*.22); c+=uLamp.w*k*(uPage==6?vec3(.95,.30,.08)*(1.-.6*smoothstep(.5,1.,n.z)):vec3(1.25,.4,.115)*(.6+.4*mine)); c+=uLamp.w*(uPage==6?.32:.5)*pow(max(dot(r,l),0.),24.)*(uPage==6?vec3(1.8,.72,.27):vec3(1.8,1.,.55))/(1.+q*.4); }
  float mist=1.-exp(-max(0.,far-4.6)*uFog); c=mix(c,uFogTint,mist); vec3 hot=max(c-.95,0.); float a=1.;
  if(uPage==5&&uShown>0.&&vSpot.z>.5){ // the icon: guides on the base, a picture on the middle, and glass with the letter on top
    vec2 s=vSpot.xy*.5+.5; s.y=1.-s.y;
    if(vPart<.5){ vec2 g=abs(fract(s*8.6-.3)-.5); float w=fwidth(s.x)*8.6, o=length(vSpot.xy), l=max(smoothstep(w,0.,min(g.x,g.y)-0.)*.35,max(smoothstep(.012,.004,abs(o-.84)),smoothstep(.012,.004,abs(o-.52)))); c=mix(c*.8,vec3(3.,2.1,1.4),l*.5*uOpen); }
    else if(vPart<1.5){ vec3 y=texture(uScreen,s*vec2(.5,.8)+vec2(.42,.1)).rgb; y*=y; if(uFinish==1) y=vec3(.50,.39,.29)+(y-.12)*.5; if(uFinish==2) y=vec3(dot(y,vec3(.35)))*vec3(.55,.6,.9); c=y*1.25+light*(uFinish==1?.02+.3*fr:.05+.5*fr)*.5; }
    else { float v=textureLod(uOver,s,max(0.,log2(fwidth(s.x)*512.))).r, edge=smoothstep(.93,1.,max(abs(vSpot.x),abs(vSpot.y))); vec3 gold=uFinish==1?vec3(.36,.1,.04):vec3(1.,.8,.56); vec3 g=light*(.1+.8*fr)*(uFinish==1?.4:1.)+vec3(.5,.3,.18)*edge*.4; a=mix(.1+.75*fr+.25*edge+.2*uOpen*.4,1.,v); c=mix(g,gold*(.42+light*.6),v); hot*=v; }
  } else if(uShown>0.&&vSpot.z>.5){ // what the website, the phone and the board show
    vec2 h=uPage==1?vec2(1.505,.955):uPage==2?vec2(.5,1.06):vec2(1.455,1.015), k=abs(vSpot.xy)-h; float e=uPage==2?.12:.06; k+=e;
    float edge=length(max(k,0.))+min(max(k.x,k.y),0.)-e, w=max(fwidth(edge),1e-4), inside=1.-smoothstep(-w,w*.4,edge);
    vec2 s=vec2(vSpot.x/h.x*.5+.5,.5-vSpot.y/h.y*.5); vec3 y=texture(uScreen,s).rgb;
    if(uPage==2){ vec2 v=(s*vec2(540.,1145.)-vec2(20.,230.))/500.; vec3 lit=texture(uOver,v).rgb; if(all(greaterThan(v,vec2(0.)))&&all(lessThan(v,vec2(1.)))) y=min(y+lit,1.); }
    y=pow(y,vec3(2.2)); vec3 glass=light*(.035+.5*fr); float on=inside*uShown*smoothstep(.6,.95,vSpot.z);
    if(uBloom>.5) c=mix(hot,y*(uPage==2?.55:.06),on)+hot*0.; else { vec3 t=mix(tone(c),min(pow(y,vec3(1./2.2))+tone(glass)*.22,1.),on); frag=vec4((t+grain())*uDim,1.); return; }
    frag=vec4(sqrt(min(c,1.)),1.); return;
  }
  if(uBloom>.5){ frag=vec4(sqrt(min(hot*.35,1.)),1.)*a; return; }
  frag=vec4((tone(c)+grain())*uDim*a,a);
}`,
// the air behind everything: a glow on one side, and mist that drifts along the horizon
sky:`
uniform vec2 uLens,uShift; uniform vec3 uGlow,uTint,uHaze,uBase; uniform sampler2D uMist;
vec3 sky(vec2 q,float blur){
  float wide=uLens.y/uLens.x; vec2 p=(q-uGlow.xy)*vec2(wide,1.); float g=dot(p,p)*uGlow.z, e=q.y-uShift.y, t=uTime*.006;
  float m=textureLod(uMist,vec2(q.x*wide*.17+t,e*.42-t*.6),blur).r, k=textureLod(uMist,vec2(q.x*wide*.36-t*2.1,e*.9+t),blur).r, cloud=smoothstep(.28,.78,m*.65+k*.35);
  vec3 c=uBase+uTint*(.75*exp(-g*1.7)+.16*exp(-g*.4))*(.4+.9*cloud);
  return c+uHaze*(exp(-abs(e)*6.5)*(.35+.9*cloud)+.07*cloud)*(.22+.78*smoothstep(-1.3,.5,q.x-uGlow.x+.5));
}
`,
skyF:`in vec2 vAt; out vec4 frag; void main(){ frag=vec4(tone(sky(vAt,1.))+grain(),1.); }`,
// the lake: dark liquid that reflects the air above it
lakeF:`
in vec2 vAt; out vec4 frag; uniform float uLevel,uOn,uEnd; uniform vec4 uRing; uniform vec3 uWake;
float water(vec2 q){
  float t=uTime, r=length(q-uRing.xy)/uRing.w, h=.012*sin(q.x*1.3+t*.7)*sin(q.y*1.1-t*.5)+.006*sin(q.x*3.1-q.y*2.3+t*1.1);
  h+=uRing.z*uRing.w*.045*sin(r*5.2-t*2.6)*exp(-r*.42)*smoothstep(.0,.5,r);
  if(uWake.z>.001){ float m=length(q-uWake.xy); h+=.05*uWake.z*sin(m*8.-t*6.)*exp(-m*1.3); }
  return h;
}
void main(){
  vec2 s=vAt-uShift; if(s.y>-.0015) discard; vec3 v=vec3(s/uLens,-1.); float k=uLevel/v.y, far=k; vec2 q=vec2(v.x*k,5.-k); // where the water lies under this pixel
  float e=max(.01,k*.004), h=water(q); vec3 n=normalize(vec3((h-water(q+vec2(e,0.)))/e,1.,(h-water(q+vec2(0.,e)))/e)), d=normalize(v); n=normalize(mix(n,vec3(0.,1.,0.),smoothstep(6.,26.,far)));
  vec3 r=reflect(d,n); r.y=max(r.y,.002); vec2 look=clamp(r.xy/max(-r.z,.05)*uLens+uShift,-2.5,2.5);
  float fr=.1+.9*pow(1.-max(dot(n,-d),0.),4.); vec3 c=sky(vec2(look.x,uShift.y+abs(look.y-uShift.y)),1.5)*mix(vec3(.75,.42,.28),vec3(.95,.8,.68),fr)*(.5+.6*fr);
  c+=room(r,3.6)*vec3(1.,.5,.3)*.035*smoothstep(12.,2.,far)*fr; // the lamps of the room, faintly
  float a=uOn*smoothstep(uEnd-.02,uEnd+.34,vAt.y), see=mix(.34,.8,clamp((1.-fr)*1.1,0.,1.)); see=mix(see,1.,smoothstep(5.5,22.,far));
  vec3 lit=tone(c); if(a<.998){ lit=mix(tone(sky(vAt,1.)),lit,a); see=mix(1.,see,a); } // where the lake ends there is only air, and nothing is mirrored
  frag=vec4((lit+grain())*see,see);
}`,
// a window in the page with a small room behind it
nicheV:`uniform vec2 uMid,uHalf; out vec2 vAt; void main(){ vAt=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; gl_Position=onto(vec3(uMid+vAt*(uHalf+.01),0.)); }`,
nicheF:`
in vec2 vAt; out vec4 frag; uniform vec2 uMid,uHalf; uniform float uRound,uOn,uHot; uniform vec3 uTint; uniform vec4 uShade; uniform sampler2D uMist;
void main(){
  vec2 p=vAt*(uHalf+.01), k=abs(p)-uHalf+uRound; float edge=length(max(k,0.))+min(max(k.x,k.y),0.)-uRound, w=fwidth(edge), a=(1.-smoothstep(-w,0.,edge))*uOn; if(a<=0.) discard;
  vec3 o=vec3(p,0.), d=normalize(vec3(uMid+p,-5.)); float D=uHalf.x*1.5; vec3 t=vec3((sign(d.x)*uHalf.x-o.x)/d.x,(sign(d.y)*uHalf.y-o.y)/d.y,-D/d.z); if(abs(d.x)<1e-4) t.x=99.; if(abs(d.y)<1e-4) t.y=99.;
  float m=min(t.x,min(t.y,t.z)); vec3 q=o+d*m, n=m==t.z?vec3(0.,0.,1.):m==t.y?vec3(0.,-sign(d.y),0.):vec3(-sign(d.x),0.,0.);
  vec3 b=vec3(uHalf,D), lamp=vec3(-.35*b.x,b.y*.98,-.42*D), l=lamp-q; float dist=length(l); l/=dist;
  float lit=max(dot(n,l),0.)*.9/(.25+dist*dist/(b.x*b.x)*.7)+.08, corner=smoothstep(0.,.55*b.x,min(m==t.z?9.:q.z+D,min(m==t.x?9.:b.x-abs(q.x),m==t.y?9.:b.y-abs(q.y))));
  lit*=.35+.65*corner; vec2 u=(q.xy-uShade.xy)/uShade.zw; if(m==t.z) lit*=1.-.72*exp(-dot(u,u)*1.4); if(m==t.y&&d.y<0.){ vec2 f=vec2((q.x-uShade.x)/uShade.z,(q.z+D*.45)/(D*.4)); lit*=1.-.7*exp(-dot(f,f)*1.2); }
  float beam=smoothstep(.32,.0,abs(q.x*.62+q.y*.5+.05*b.x)/b.x-.12)*.55*step(m,t.z+.001)*(m==t.z?1.:.25); vec3 c=uTint*(lit+beam*.35)*(1.+.35*uHot);
  if(m==t.y&&d.y<0.) c+=room(reflect(d,n),2.5)*uTint*.25;
  c+=uTint*(1.-smoothstep(0.,.03,-edge))*(.6+.9*smoothstep(-.2,1.,vAt.y))*1.3; // light on the rim
  frag=vec4((tone(c)+grain())*a,a);
}`,
// the light at the end of the arches
gateV:`uniform vec3 uPos; uniform vec2 uHalf; uniform int uMirror; uniform float uWater; out vec2 vAt; out float vY; void main(){ vAt=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec3 p=vec3(uPos.xy+vAt*uHalf,uPos.z); vY=p.y; if(uMirror==1) p.y=2.*uWater-p.y; gl_Position=onto(p); }`,
gateF:`in vec2 vAt; in float vY; uniform float uGlow,uBloom,uWater; out vec4 frag; uniform int uMirror; void main(){ if(vY<uWater) discard; float r=length((vAt-vec2(0.,.05))*vec2(1.36,1.07)); vec3 c=mix(vec3(6.,4.6,3.4),vec3(2.1,.98,.42),smoothstep(.1,1.15,r))*uGlow; if(uMirror==1) c*=vec3(.95,.5,.27); if(uBloom>.5) frag=vec4(sqrt(min(c*.16,1.)),1.); else frag=vec4(tone(c)*uGlow,uGlow); }`,
// dust in the light, and a few drops close to the viewer that are out of focus
moteV:`
uniform float uTime,uScroll; uniform vec2 uLean; out vec2 vAt; out float vBig; float chance(float n){ return fract(sin(n*91.7)*47453.5453); }
void main(){ float i=float(gl_InstanceID), big=step(39.5,i), a=chance(i), b=chance(i+50.), c=chance(i+99.); vAt=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vBig=big;
  float z=mix(-5.+7.*c,2.+1.7*c,big), w=5.-z; vec3 p=vec3((a*2.-1.)*w/uLens.x*1.1,0.,z); p.y=(fract(b+uTime*(.004+.008*c)+uScroll*(.12+.1*c+big*.3))*2.4-1.2)*w/uLens.y; p.xy+=uLean*(z+1.)*.05; p.x+=.12*sin(uTime*.2+i);
  p.xy+=vAt*mix(.006+.012*c,.10+.16*c,big); gl_Position=onto(p-vec3(uShift*w/uLens,0.)); }`,
moteF:`in vec2 vAt; in float vBig; uniform float uOn,uTime; out vec4 frag; void main(){ float r=length(vAt), a=mix(exp(-r*r*3.5)*.5,(1.-smoothstep(.74,1.,r))*(.022+.03*smoothstep(.2,1.,r)),vBig); if(r>1.) discard; frag=vec4(vec3(1.,.55,.28)*a*uOn,0.); }`,
layF:`in vec2 vAt; uniform sampler2D uPic; out vec4 frag; void main(){ frag=vec4(texture(uPic,vAt*.5+.5).rgb+grain(),1.); }`,
blurF:`in vec2 vAt; uniform sampler2D uPic; uniform vec2 uWay; uniform float uMuch; out vec4 frag;
void main(){ vec2 s=vAt*.5+.5; if(uWay==vec2(0.)){ vec3 c=texture(uPic,s).rgb; frag=vec4(c*c*uMuch,0.); return; }
  vec3 c=texture(uPic,s).rgb*.2042; c+=(texture(uPic,s+uWay*1.407).rgb+texture(uPic,s-uWay*1.407).rgb)*.3044; c+=(texture(uPic,s+uWay*3.294).rgb+texture(uPic,s-uWay*3.294).rgb)*.0935; frag=vec4(c,1.); }`,
// Project Vela's threads as plain lines, the same shape as drawVela in vela.js
linesV:`
uniform vec4 uTurn; uniform float uThin; out vec4 tint; // phase, pitch, yaw, roll
void main(){
  const float PI=3.14159265;
  float a=2.*PI*float(gl_VertexID%232)/232., p=float(gl_InstanceID)/69., v=4.55*p, f=uTurn.x, wave=5.*a+f, b=3.*a+f;
  float hot=pow(.5+.5*cos(v*3.1+f),3.), glow=pow(.5+.5*sin(p*PI*2.-f),2.);
  float r=.596+.13*cos(wave)+(.25+.027*sin(wave))*cos(b+v), x=cos(a)*r, y=sin(a)*r, z=.19*sin(wave)+.29*sin(b+v);
  float gy=y*cos(uTurn.y)-z*sin(uTurn.y), gz=y*sin(uTurn.y)+z*cos(uTurn.y), gx=x*cos(uTurn.z)+gz*sin(uTurn.z);
  float near=3.8/(3.8+x*sin(uTurn.z)-gz*cos(uTurn.z));
  gl_Position=vec4(vec2(gx*cos(uTurn.w)-gy*sin(uTurn.w),gx*sin(uTurn.w)+gy*cos(uTurn.w))*near*.896,0.,1.);
  tint=vec4(1.,.427+hot*.298,.196+hot*.298,1.)*min(1.,(.27+.27*hot+.13*glow)*1.857)*uThin;
}`,
linesF:`in vec4 tint; out vec4 frag; void main(){ frag=tint; }`};
