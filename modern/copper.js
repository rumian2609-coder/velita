/* One piece of liquid copper that can be a drop, a website, a phone, six tiles, a ring or five layers, and flows from one into the other.
   It is a net of points: the graphics card works out where each point lies in two of those shapes and draws it somewhere in between.
   That is a small fraction of the work of following a ray for every pixel, so it stays smooth on phones too. */
class Copper{
  static VIEW=2.4; static AWAY=5; // the lens, and how far away the viewer is
  constructor(canvas){
    const gl=this.gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:true,depth:true,stencil:false,powerPreference:'high-performance'});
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
    this.p={metal:make(S.liquid+S.metalV,S.room+S.metalF),lake:make(S.water+S.lakeV,S.room+S.water+S.lakeF),glow:make(S.flatV,S.glowF),light:make(S.flatV,S.lightF),lines:make(S.linesV,S.linesF)};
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
    // nets of points: a fine one, one for shapes in several parts, one for beads, and one for the lake
    this.net={fine:this.weave(168,96),parts:this.weave(96,72),bead:this.weave(20,24),lake:this.weave(110,150)};
    this.none=gl.createVertexArray(); this.pages={}; this.blank=this.texture(); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));
    this.vela=this.texture(); gl.texStorage2D(gl.TEXTURE_2D,11,gl.RGBA8,1024,1024); this.frame=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.frame); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.vela,0); gl.bindFramebuffer(gl.FRAMEBUFFER,null);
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
  texture(){
    const gl=this.gl, t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t);
    for(const [k,v] of [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR]]) gl.texParameteri(gl.TEXTURE_2D,k,v);
    if(this.fine) gl.texParameterf(gl.TEXTURE_2D,this.fine.TEXTURE_MAX_ANISOTROPY_EXT,8);
    return t;
  }
  // hands a picture to the graphics card
  page(name,picture){ const gl=this.gl, t=this.pages[name]; if(t) gl.bindTexture(gl.TEXTURE_2D,t); else this.pages[name]=this.texture(); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,picture); gl.generateMipmap(gl.TEXTURE_2D); }
  resize(){
    const c=this.canvas; this.W=c.clientWidth||1; this.H=c.clientHeight||1;
    const d=Math.min(devicePixelRatio||1,this.sharp,Math.sqrt(5.6e6/(this.W*this.H))), w=Math.round(this.W*d), h=Math.round(this.H*d);
    if(c.width!==w||c.height!==h){ c.width=w; c.height=h; }
  }
  set(p,values){
    const gl=this.gl; gl.useProgram(p);
    for(const n in values){ if(!p.u[n]) continue; const [at,type]=p.u[n], v=values[n];
      if(type===gl.FLOAT) v.length?gl.uniform1fv(at,v):gl.uniform1f(at,v); else if(type===gl.FLOAT_VEC2) gl.uniform2fv(at,v); else if(type===gl.FLOAT_VEC3) gl.uniform3fv(at,v); else if(type===gl.FLOAT_VEC4) gl.uniform4fv(at,v); else if(type===gl.FLOAT_MAT3) gl.uniformMatrix3fv(at,false,v); else gl.uniform1i(at,v); }
  }
  weft(net,copies){ const gl=this.gl; gl.bindVertexArray(net.vao); gl.drawElementsInstanced(gl.TRIANGLES,net.n,gl.UNSIGNED_SHORT,0,copies); }
  // Project Vela's threads, drawn into the picture on the phone
  threads(t){
    const gl=this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER,this.frame); gl.viewport(0,0,1024,1024); gl.clearColor(0,0,0,1); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.DEPTH_TEST);
    this.set(this.p.lines,{uTurn:[t*.45,.5+.2*Math.sin(t*.3),t*.16,t*.08],uThin:1.01});
    gl.bindVertexArray(this.none); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE); gl.drawArraysInstanced(gl.LINE_STRIP,0,233,70); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.bindTexture(gl.TEXTURE_2D,this.vela); gl.generateMipmap(gl.TEXTURE_2D);
  }
  /* s: from, to: the two shapes (0 drop, 1 website, 2 phone, 3 tiles, 4 ring, 5 layers), m: how far between them, melt: how liquid,
     at: its middle, size, turn: how it is turned, tilt: tipped onto its side, clear: see-through where there is no copper,
     pool: the middle of the lake and its scale, and what each shape needs */
  draw(s){
    const turn=[0,3,6,1,4,7,2,5,8].map(i=>s.turn[i]);
    const gl=this.gl, c=this.canvas, aspect=c.width/c.height, lens=[Copper.VIEW/aspect,Copper.VIEW], P=this.p;
    const screen=s.m<.5?s.from:s.to, shown=screen>=1&&screen<=3?clamp01(1-(s.m<.5?s.m:1-s.m)*3.4):0;
    if(shown&&screen===2) this.threads(s.t);
    gl.viewport(0,0,c.width,c.height); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    if(s.clear) gl.clearColor(0,0,0,0); else gl.clearColor(18/255,6/255,4/255,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const quad=(p,values)=>{ this.set(p,values); gl.bindVertexArray(this.none); gl.drawArrays(gl.TRIANGLE_STRIP,0,4); };
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    if(!s.clear&&s.glow>.004){ gl.disable(gl.DEPTH_TEST); quad(P.glow,{uLens:lens,uRot:[1,0,0,0,1,0,0,0,1],uPos:[s.at[0],s.at[1],0],uSize:2.35*s.size,uGlow:s.glow}); gl.enable(gl.DEPTH_TEST); }
    const parts=k=>k===3?6:k===5?5:1, many=s.m<.001?parts(s.from):s.m>.999?parts(s.to):Math.max(parts(s.from),parts(s.to)), net=many>1?this.net.parts:this.net.fine;
    [gl.TEXTURE0,gl.TEXTURE1].forEach((unit,i)=>{ gl.activeTexture(unit); gl.bindTexture(gl.TEXTURE_2D,(i?screen===2?this.vela:this.pages.drawing:this.pages[['','site','phone','tiles'][screen]])||this.blank); }); gl.activeTexture(gl.TEXTURE0);
    const metal={uLens:lens,uRot:turn,uPos:s.at,uSize:s.size,uTime:s.t,uFrom:s.from,uTo:s.to,uM:s.m,uMelt:s.melt,uTilt:s.tilt,uPress:s.press||0,uCalm:s.calm||0,uPoke:s.poke||[0,0,1,0],uPokeT:s.pokeT||0,uJump:s.jump,uOpen:s.open,
      uShown:shown,uScreen:0,uOver:1,uWipe:s.wipe,uPage:screen,uBead:0,uMirror:0,uLevel:0,uDim:1};
    if(s.pool&&s.lake>.004){ // the drop again, upside down in the water
      this.set(P.metal,{...metal,uMirror:1,uLevel:s.pool[1],uDim:.62*s.lake}); this.weft(net,many);
      gl.clear(gl.DEPTH_BUFFER_BIT); gl.depthMask(false);
      this.set(P.lake,{uLens:lens,uTime:s.t,uLake:s.pool,uBounce:s.bounce,uWake:s.wake,uLakeOn:s.lake}); this.weft(this.net.lake,1); gl.depthMask(true);
    }
    gl.disable(gl.BLEND); this.set(P.metal,metal); this.weft(net,many);
    if(s.beads>.004){ this.set(P.metal,{uBead:s.beads,uShown:0}); this.weft(this.net.bead,16); }
    if(s.light>.004){ gl.enable(gl.BLEND); quad(P.light,{uLens:lens,uRot:turn,uPos:s.at,uSize:1.14*s.size,uTime:s.t,uGlow:s.light}); gl.disable(gl.BLEND); }
  }
}
const clamp01=x=>Math.min(1,Math.max(0,x));
Copper.SHADERS={
// where a point (u around, v from front to back) lies in each shape
liquid:`
layout(location=0) in vec2 at;
uniform vec2 uLens; uniform mat3 uRot; uniform vec3 uPos; uniform float uSize,uTime,uM,uMelt,uTilt,uPress,uCalm,uPokeT,uOpen,uBead,uLevel,uShown; uniform int uFrom,uTo,uPage,uMirror; uniform vec4 uPoke; uniform float uJump[6];
const float PI=3.14159265, W=.5235988;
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
void shape(int k,float i,vec2 uv,out vec3 p,out vec3 n){
  if(k==1) slab(vec3(1.55,1.,.065),.09,.05,uv,p,n);
  else if(k==2) slab(vec3(.54,1.1,.085),.155,.06,uv,p,n);
  else if(k==3){ slab(vec3(.49,.49,.16),.12,.075,uv,p,n); p+=vec3((mod(i,3.)-1.)*1.04,(.5-floor(i/3.))*1.04,uJump[int(i)]*.5); }
  else if(k==4){
    vec2 q,d; outline(vec2(.24,.105),.05,.5-uv.y,q,d); float a=uv.x*2.*PI; mat2 T=rot(a*2.+uTime*W*.5); q=q*T; d=d*T;
    q*=1.+.09*sin(a*3.-uTime*W*2.); vec3 c=vec3(cos(a),sin(a),0.); p=c*(1.12+q.x)+vec3(0.,0.,q.y); n=c*d.x+vec3(0.,0.,d.y);
  } else if(k==5){
    float f=i-2., y=f*.36, r=sqrt(max(1.2-y*y*1.25,.05)), gap=.33+.23*uOpen, a=uv.x*2.*PI, back=uv.y>.5?-1.:1., v=.5-abs(uv.y-.5), k=min(v*3.,1.), b=clamp((v-1./3.)*8.,0.,1.)*PI*.5; const float e=.06, h=.135;
    vec2 d=vec2(cos(a),sin(a)); p=vec3(d*((r-e)*k+e*sin(b)),h-e+e*cos(b)); if(v>11./24.) p.z=(h-e)*(.5-v)*24.; n=vec3(d*sin(b),cos(b)); p.z*=back; n.z*=back;
    p+=vec3(.07*sin(uTime*W+f)*uOpen,0.,f*gap);
  } else { p=vec3(0.); n=vec3(0.,0.,1.); }
}
// the drop, as a hill around every point
float swell(vec3 p){
  vec3 e=p; e.xy*=rot(.35+.12*sin(uTime*W)); float amp=(.075+.16*uPress)*(1.-uCalm*.72);
  float far=acos(clamp(dot(normalize(p),uPoke.xyz),-1.,1.));
  float ring=uPoke.w*sin(far*13.-uPokeT*11.)*exp(-far*1.5)*smoothstep(0.,.35,uPokeT*1.5-far*.35+.2);
  return (length(e*vec3(.82,1.04,1.))-.86)*.9-amp*wob(p*1.15,uTime*W)-ring;
}
void drop(vec3 d,out vec3 p,out vec3 n){
  float r=.9; for(int i=0;i<4;i++) r-=swell(d*r)/.86; p=d*r;
  const float E=.012; float o=swell(p); n=normalize(vec3(swell(p+vec3(E,0.,0.)),swell(p+vec3(0.,E,0.)),swell(p+vec3(0.,0.,E)))-o);
}
vec3 tip(vec3 p){ p.yz=vec2(p.y*cos(uTilt)-p.z*sin(uTilt),p.y*sin(uTilt)+p.z*cos(uTilt)); return p; }
float chance(float n){ return fract(sin(n*127.1)*43758.5453); }
`,
metalV:`
centroid out vec3 vP,vN,vSpot; flat out float vPart; out float vDrop;
void main(){
  float i=float(gl_InstanceID), a=at.x*2.*PI, b=at.y*PI; vec3 dir=vec3(sin(b)*cos(a),sin(b)*sin(a),cos(b)), p,n; vPart=i; vSpot=vec3(0.); vDrop=1.;
  if(uBead>0.){ // beads that fly off while it changes, and fall back in
    float h=chance(i+3.), k=chance(i+17.), up=acos(1.-2.*chance(i+41.)), spin=i*2.39996+uTime*(.5+h);
    vec3 way=vec3(sin(up)*cos(spin),cos(up),sin(up)*sin(spin)*.7); float late=clamp(uBead*(1.25+.5*k)-.5*k,0.,1.);
    p=way*(.45+(1.05+.75*k)*late)+dir*(.035+.1*h*h)*smoothstep(0.,.35,late)*(1.+.2*sin(uTime*7.+i+dir.y*3.)); n=dir;
  } else {
    float wa=uFrom==0?0.:1.-uM, wb=uTo==0?0.:uM; wa*=1.-uMelt; wb*=1.-uMelt; float wd=1.-wa-wb; p=n=vec3(0.); vec3 q,m;
    if(wa>0.){ shape(uFrom,i,at,q,m); p+=q*wa; n+=m*wa; if(uPage==uFrom) vSpot.z=m.z; }
    if(wb>0.){ shape(uTo,i,at,q,m); p+=q*wb; n+=m*wb; if(uPage==uTo) vSpot.z=m.z; }
    p=tip(p); n=tip(n);
    if(wd>0.){ drop(tip(dir),q,m); p+=q*wd; n+=m*wd; }
    // the picture stays flat and in its place while the copper under it starts to flow
    vSpot.xy=p.xy+(uPage==3?vec2(mod(i,3.)-1.,.5-floor(i/3.))*1.04*(1.-(uPage==uFrom?wa:wb)):vec2(0.));
    n=normalize(n+n*1e-5); vDrop=wd;
    float loose=min(wd,1.-wd)*2.; p+=n*.075*loose*sin(p.x*3.1+uTime*2.6)*sin(p.y*3.4-uTime*2.2);
  }
  vP=uRot*p*uSize+uPos; vN=uRot*n;
  if(uMirror==1){ vP.y=2.*uLevel-vP.y; vN.y=-vN.y; float deep=max(0.,uLevel-vP.y)/uSize; vP.x+=uSize*(.05+.05*deep)*sin(vP.y/uSize*13.+uTime*2.2)*smoothstep(0.,.25,deep); }
  gl_Position=vec4(vP.xy*uLens,((5.-vP.z)*40.05-4.)/39.95,5.-vP.z);
}`,
// the room the copper reflects: two warm strips, a cool one and a lamp
room:`
const float W=.5235988;
vec3 room(vec3 d,vec3 low,vec3 high,float t){
  vec3 c=mix(low,high,smoothstep(-.7,.75,d.y+.15*d.x)); float bend=.12*sin(d.x*2.6+t*W);
  c+=vec3(2.6,1.75,1.15)*smoothstep(.2,.0,abs(d.y-.52-bend))*smoothstep(-.9,.3,d.x+d.z*.4);
  c+=vec3(1.9,.62,.2)*smoothstep(.34,.0,abs(d.y+.34+bend))*smoothstep(.6,-.7,d.x);
  c+=vec3(.55,.85,1.35)*smoothstep(.16,.0,abs(d.x-.78+.2*d.y))*smoothstep(-.6,.4,d.y);
  c+=vec3(3.2,2.4,1.8)*smoothstep(.93,.985,dot(d,normalize(vec3(-.5,.75,.45))));
  return c;
}
vec3 tone(vec3 c){ c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.),vec3(1./2.2)); }
float grain(){ return (fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5)/255.; }
`,
metalF:`
centroid in vec3 vP,vN,vSpot; flat in float vPart; in float vDrop; out vec4 frag;
uniform float uTime,uM,uShown,uWipe,uDim,uLevel; uniform int uFrom,uTo,uPage,uMirror; uniform sampler2D uScreen,uOver;
vec3 tint(int k){ return k==1?vec3(.75,.42,.28):k==2?vec3(.8,.44,.3):k==3?vec3(1.,.42,.22):k==5?(vPart<.5?vec3(.16,.07,.05):vPart<1.5?vec3(1.,.42,.2):vPart<2.5?vec3(1.,.9,.8):vPart<3.5?vec3(.62,.75,.95):vec3(1.,.55,.34)):vec3(1.,.5,.3); }
float deep(int k){ return k==4||k==5?1.:0.; }
void main(){
  if(uMirror==1&&vP.y>uLevel) discard;
  vec3 d=normalize(vP-vec3(0.,0.,5.)), n=normalize(vN); if(!gl_FrontFacing&&dot(n,d)>0.) n=-n; n=normalize(n-d*max(dot(n,d),0.));
  float dark=mix(deep(uFrom),deep(uTo),uM)*(1.-vDrop), thick=max(dot(n,-d),0.), fr=min(pow(1.-thick,4.),.7);
  vec3 low=mix(vec3(.0058,.0013,.0009),vec3(.0029,.0002,.0001),dark), high=mix(vec3(.105,.0123,.0040),vec3(.0659,.0059,.0010),dark);
  vec3 light=vec3(0.), nx=dFdx(n), ny=dFdy(n);
  if(dot(nx,nx)+dot(ny,ny)>.012){ // a sharp bend within one pixel: look at a few places of it, so that its shine doesn't break into dots
    for(int i=0;i<8;i++){ float k=float(i)/7.-.5; light+=min(room(reflect(d,normalize(n+nx*k+ny*(fract(float(i)*.618)-.5))),low,high,uTime),vec3(1.8)); } light*=.125;
  } else light=room(reflect(d,n),low,high,uTime);
  vec3 mine=mix(mix(tint(uFrom),tint(uTo),uM),vec3(1.,.5,.3),vDrop);
  vec3 c=light*mix(mine,vec3(1.),fr)*(.85+.15*n.y)+vec3(1.1,.3,.07)*pow(1.-thick,1.6)*.13*vDrop; // light caught in the rim of the drop
  c=tone(c);
  if(uShown>0.&&vSpot.z>.5){ // what the website, the phone and the tiles show
    vec2 h=uPage==1?vec2(1.515,.965):uPage==2?vec2(.5,1.06):vec2(1.53,1.01), k=abs(vSpot.xy)-h; float e=uPage==2?.12:.06; k+=e;
    float edge=length(max(k,0.))+min(max(k.x,k.y),0.)-e, soft=max(fwidth(edge),1e-4), inside=1.-smoothstep(-soft,soft*.4,edge);
    if(uPage==3){ vec2 g=vec2(1.04)*(vec2(mod(vPart,3.)-1.,.5-floor(vPart/3.))); vec2 q=abs(vSpot.xy-g)-.45+.06; float t=length(max(q,0.))+min(max(q.x,q.y),0.)-.06, w=max(fwidth(t),1e-4); inside=1.-smoothstep(-w,w,t); }
    vec2 s=vec2(vSpot.x/h.x*.5+.5,.5-vSpot.y/h.y*.5); vec3 y=texture(uScreen,s).rgb;
    if(uPage==1&&uWipe<.995){ // the drawing, and the handle that uncovers it
      vec2 z=vec2((s.x-uWipe)*1240.,s.y*790.-411.); float a=max(fwidth(z.x),fwidth(z.y)), m=abs(z.y);
      y=mix(y,texture(uOver,s).rgb,smoothstep(-a,a,z.x)); y=mix(y,vec3(1.),max((1.-smoothstep(3.-a,3.+a,abs(z.x)))*step(m,305.),1.-smoothstep(34.-a,34.+a,length(z))));
      float arrow=abs(abs(z.x)-17.+m); y=mix(y,vec3(.12,.17,.165),(1.-smoothstep(3.4-a,3.4+a,arrow))*(1.-smoothstep(9.,10.+a,m)));
    }
    if(uPage==2){ vec2 v=(s*vec2(540.,1145.)-vec2(20.,230.))/500.; vec3 lit=texture(uOver,v).rgb; if(all(greaterThan(v,vec2(0.)))&&all(lessThan(v,vec2(1.)))) y=min(y+lit,1.); }
    c=mix(c,min(y+tone(light*(.02+.5*fr))*.16,1.),inside*uShown*smoothstep(.6,.95,vSpot.z));
  }
  frag=vec4((c+grain())*uDim,uMirror==1?uDim:1.);
}`,
// a flat square: the glow behind the copper, and the light inside the ring
flatV:`
uniform vec2 uLens; uniform mat3 uRot; uniform vec3 uPos; uniform float uSize; out vec2 vAt;
void main(){ vAt=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec3 p=uRot*vec3(vAt*uSize,0.)+uPos; gl_Position=vec4(p.xy*uLens,((5.-p.z)*40.05-4.)/39.95,5.-p.z); }`,
glowF:`
in vec2 vAt; uniform float uGlow; out vec4 frag;
void main(){ float a=uGlow*pow(max(1.-length(vAt),0.),1.5); float g=(fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5)/255.; frag=vec4(vec3(122.,44.,16.)/255.*a+g*step(.002,a),a); }`,
lightF:`
in vec2 vAt; uniform float uGlow,uTime; out vec4 frag; const float W=.5235988;
vec3 tone(vec3 c){ c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.),vec3(1./2.2)); }
void main(){
  float r=length(vAt)*1.14; if(r>1.12) discard; float open=smoothstep(0.,1.,uGlow), a=(1.-smoothstep(.98,1.12,r))*min(open*2.5,1.);
  float sw=.5+.5*sin(r*11.-uTime*W*3.+2.*smoothstep(0.,.7,r)*sin(atan(vAt.y,vAt.x)*2.+uTime*W));
  vec3 g=tone(mix(vec3(2.6,1.7,1.05),vec3(1.5,.42,.1),smoothstep(.1,1.05,r))*(.72+.28*sw)*mix(vec3(.12,.03,.008),vec3(1.),open*open)); frag=vec4(g*a,a); // it heats up from a dark red

}`,
// the lake: a level sheet with rings of waves, darker with distance until it melts into the page
water:`
uniform float uTime,uBounce; uniform vec3 uWake; uniform vec4 uLake;
float water(vec2 q){ // measured from below the drop, in sizes of the drop
  float t=uTime*.5235988, r=length(q), h=.06*sin(r*4.1-t*5.)*exp(-r*.34)+.03*sin(q.x*1.+t*2.)*sin(q.y*.8-t);
  h+=uBounce*.42*exp(-r*r*7.);
  if(uWake.z>.001){ float m=length(q-uWake.xy); h+=.09*uWake.z*sin(m*5.6-uTime*5.)*exp(-m*.8); }
  return h;
}`,
lakeV:`
layout(location=0) in vec2 at; uniform vec2 uLens; out vec3 vP; out vec2 vQ;
void main(){
  float s=uLake.w, x=at.x*2.-1., near=4.3-uLake.z; x*=.3+.7*abs(x); // finest around the drop, and all the way to the viewer
  float v=at.y, z=v<.3?mix(near,1.4*s,v/.3):v<.7?mix(1.4*s,-1.6*s,(v-.3)/.4):-1.6*s-(v-.7)*(v-.7)/.09*(11.+3.*s);
  vec2 w=vec2(uLake.x+x*((5.-z)/uLens.x+abs(uLake.x)+.6),z); // as wide as the screen at every distance
  vQ=(w-vec2(uLake.x,0.))/s; vP=vec3(w.x,uLake.y+water(vQ)*s,w.y+uLake.z);
  gl_Position=vec4(vP.xy*uLens,((5.-vP.z)*40.05-4.)/39.95,5.-vP.z);
}`,
lakeF:`
in vec3 vP; in vec2 vQ; uniform float uLakeOn; out vec4 frag;
void main(){
  vec3 d=normalize(vP-vec3(0.,0.,5.)); float far=length(vP-vec3(0.,0.,5.)), e=max(.006,far*.0016), f=e/max(-d.y,.1), h=water(vQ);
  vec3 n=normalize(vec3((h-water(vQ+vec2(e,0.)))/e,1.,(h-water(vQ+vec2(0.,f)))/f)), r=reflect(d,n); r.y=max(r.y,0.);
  float thick=max(dot(n,-d),0.), fr=min(pow(1.-thick,4.),.7);
  vec3 c=tone(room(r,vec3(.259,.0242,.0020),vec3(.0029,.0003,.0001),uTime)*mix(vec3(1.,.62,.45),vec3(1.),fr)*.8);
  float a=(1.-smoothstep(5.2,16.,far))*uLakeOn, see=.72+.28*max(c.r*.6,c.g); frag=vec4((c+grain())*a,a*see); // what is bright hides the drop's reflection
}`,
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
