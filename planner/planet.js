// The planet behind every page. Its colours are painted once into a picture, so each
// frame only looks them up: no heavy maths while you scroll. Without WebGL the page
// keeps a plain painted planet from planner.css.
const Planet=(()=>{
const cv=document.getElementById('scene'),LOOK={plum:0,midnight:1,beige:2};
const calm=matchMedia('(prefers-reduced-motion:reduce)');
let gl,pMain,pPaint,U,buf,sets={},look='plum',old=null,mix=1,fade=0,job=null,ok=false,raf=0,last=0,shown=true,W=0,H=0,D=1;
const cam={x:0,y:0,r:1,dim:1,ring:0,tilt:-.14,spin:0,sun:0,done:0,pulse:0,wave:9},to={...cam};
let vel={},turn=.05,extra=0,set=false,still=false;

const NOISE=`
float h(vec3 p){p=fract(p*.3183099+vec3(.71,.113,.419));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*f*(f*(f*6.-15.)+10.);
return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
float rd(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*(1.-abs(2.*n(p)-1.));p=p*2.1+vec3(4.1,2.2,7.3);a*=.5;}return s;}`;
const VS='attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0,1);}';
// part 0: colour and height. part 1: clouds, night lights, fine grain
const PAINT=`precision highp float;varying vec2 v;uniform float k,part;${NOISE}
vec3 c3(float a,float b,float c){return vec3(a,b,c)/255.;}
void main(){float o=v.x*6.2831853,l=(v.y-.5)*3.14159265;vec3 p=vec3(cos(l)*cos(o),sin(l),cos(l)*sin(o));vec3 q=p*2.+7.;
vec3 w=vec3(fb(q*1.3),fb(q*1.3+5.2),fb(q*1.3+9.7))-.5;
if(part<.5){vec3 c;float e;
 if(k<.5){ // plum: a gas giant, soft bands and slow storms
  float y=p.y*5.2+w.x*1.5+(fb(q*3.+w*3.)-.5)*.75;
  float b=fb(vec3(y*1.25,w.y*1.4+2.,3.3)),b2=fb(vec3(y*3.4+w.z,w.x*2.+6.,8.1)),fine=fb(vec3(p.y*17.+w.x*6.,q.xz*1.7+w.yz*2.4));
  c=mix(c3(38.,10.,38.),c3(112.,36.,92.),smoothstep(.24,.46,b));c=mix(c,c3(196.,92.,154.),smoothstep(.42,.62,b));c=mix(c,c3(247.,188.,220.),smoothstep(.55,.78,b)*.9);
  c=mix(c,c3(120.,72.,190.),smoothstep(.5,.72,b2)*.55);c=mix(c,c3(255.,224.,238.),smoothstep(.58,.74,fine)*.32);
  vec3 s=normalize(vec3(.55,-.32,.77));float d=length((p-s)*vec3(1.,1.7,1.));float sw=fb(vec3(d*11.+atan(p.y-s.y,p.x-s.x)*1.1,d*5.,2.)+w);
  c=mix(c,mix(c3(150.,44.,104.),c3(255.,214.,232.),sw),smoothstep(.36,.2,d)*.9);
  c*=.86+.28*fine;e=.5+(b-.5)*.34+(fine-.5)*.16;}
 else if(k<1.5){ // midnight: deep ocean, violet land, ice
  float a=fb(q*1.15+w*1.5),r=rd(q*2.6+w);float land=smoothstep(.505,.53,a+(r-.5)*.07);
  vec3 sea=mix(c3(6.,14.,74.),c3(26.,70.,214.),smoothstep(.3,.52,a));sea=mix(sea,c3(70.,168.,255.),smoothstep(.47,.512,a)*.55);
  vec3 ld=mix(c3(44.,46.,150.),c3(124.,104.,232.),smoothstep(.45,.85,r));ld=mix(ld,c3(196.,186.,255.),smoothstep(.72,.95,r)*.8);
  c=mix(sea,ld,land);float ice=smoothstep(.8,.9,abs(p.y)+(a-.5)*.4);c=mix(c,c3(188.,212.,255.),ice);e=mix(.34,.4+r*.3,smoothstep(.49,.56,a+(r-.5)*.07))*(1.-ice)+ice*.5;}
 else{ // beige: warm dunes and pale plains
  float y=p.y*3.+w.x*2.2,d=rd(vec3(q.x*2.2+w.y*3.,y*2.6,q.z*2.2+w.x*3.)),a=fb(q*1.1+w*1.8),f=fb(vec3(q.x*6.,q.y*16.+w.x*8.,q.z*6.));
  c=mix(c3(190.,146.,104.),c3(224.,186.,142.),smoothstep(.32,.55,a));c=mix(c,c3(243.,220.,186.),smoothstep(.46,.66,a+(d-.5)*.3));c=mix(c,c3(250.,234.,206.),smoothstep(.62,.98,d)*.4);
  c=mix(c,c3(160.,110.,72.),smoothstep(.56,.36,a)*smoothstep(.5,.3,d)*.6);c*=.93+.14*f;e=d*.3+f*.16+a*.3;}
 gl_FragColor=vec4(c,clamp(e,0.,1.));
}else{float g=k<.5?0.:smoothstep(.5,.78,fb(q*vec3(1.7,2.5,1.7)+w*2.6))*(k<1.5?.95:.5);
 float a=fb(q*1.15+w*1.5);vec3 z=p*30.;vec3 id=floor(z);float s=h(id+3.),d=length(fract(z)-.5);
 float cl=smoothstep(.47,.6,fb(q*2.4+3.));float li=smoothstep(.36,.0,d)*step(.45,s)*cl*(.45+.55*h(id+9.))+cl*.05*fb(q*9.);
 gl_FragColor=vec4(g,li,fb(p*34.),1.);}}`;
const MAIN=`precision highp float;uniform vec2 res;uniform vec4 c;uniform vec4 s;uniform vec4 r;uniform vec4 g;uniform float mx,fa,ka,kb,tm;uniform sampler2D a0,a1,b0,b1;
const float PI=3.14159265;
vec3 glow(float k){return k<.5?vec3(1.,.5,.78):k<1.5?vec3(.36,.6,1.):vec3(1.,.93,.8);}
void main(){vec2 p=(gl_FragCoord.xy-c.xy)/c.z;float px=1./c.z,d=length(p);float dim=c.w,k=mix(kb,ka,step(.5,mx));
 vec3 L=normalize(vec3(sin(s.y)*.95,.34,cos(s.y)));vec3 gc=mix(glow(kb),glow(ka),mx);float light=k>1.5?1.:0.;
 vec4 o=vec4(0.);
 // the glow around it, strongest on the sunny side
 if(d>.985){vec2 u=p/d;float side=.42+.58*clamp(dot(u,normalize(L.xy+vec2(.0001)))*.7+.45,0.,1.);float x=max(d-1.,0.);
  float a=(exp(-x*13.)*.62+exp(-x*3.4)*.26)*side*(1.+s.w*1.1);a*=mix(1.,.8,light);o=vec4(gc*a,a*mix(.55,.85,light));}
 // the planet
 if(d<1.+px){float z=sqrt(max(0.,1.-d*d));vec3 N=vec3(p,z);float ct=cos(r.x),st=sin(r.x),cr=cos(r.y),sr=sin(r.y);
  vec3 Q=vec3(N.x*cr+N.y*sr,-N.x*sr+N.y*cr,N.z);Q=vec3(Q.x,Q.y*ct-Q.z*st,Q.y*st+Q.z*ct);
  float la=asin(clamp(Q.y,-1.,1.))/PI+.5,lo=atan(Q.x,Q.z)/(2.*PI);vec2 uv=vec2(-lo+s.x,la),e=vec2(1./2048.,0.);
  vec4 A=mix(texture2D(b0,uv),texture2D(a0,uv),mx),X=mix(texture2D(b0,uv+e*2.),texture2D(a0,uv+e*2.),mx),Y=mix(texture2D(b0,uv+e.yx*4.),texture2D(a0,uv+e.yx*4.),mx);
  vec2 cu=uv+vec2(s.x*.28,0.);vec4 C=mix(texture2D(b1,cu),texture2D(a1,cu),mx),B=mix(texture2D(b1,uv),texture2D(a1,uv),mx);
  vec3 N2=normalize(N+vec3(X.a-A.a,A.a-Y.a,0.)*vec3(1.,-1.,1.)*2.6*z);
  float nl=dot(N2,L),wr=smoothstep(-.22,.95,nl),day=smoothstep(-.12,.3,dot(N,L));
  float cs=mix(texture2D(b1,cu+vec2(L.x,-L.y)*.006),texture2D(a1,cu+vec2(L.x,-L.y)*.006),mx).r;
  vec3 col=A.rgb*(.88+.24*(B.b-.5)*2.);col*=1.-cs*.45;
  vec3 warm=mix(vec3(1.,.62,.5),vec3(1.),smoothstep(0.,.5,nl));vec3 nc=mix(mix(col,gc*.5,.35)*(.1+.3*pow(1.-z,1.5)),col*vec3(.74,.6,.49),light);vec3 lit=mix(nc,col*mix(1.42,1.14,light)*warm,wr);
  float sea=k>.5&&k<1.5?1.-smoothstep(.3,.36,A.a):0.;vec3 V=vec3(0.,0.,1.),Hh=normalize(L+V);lit+=vec3(.75,.88,1.)*pow(max(dot(N,Hh),0.),70.)*sea*.75;
  lit=mix(lit,mix(vec3(1.),gc,.12)*(.1+.9*smoothstep(-.15,.85,nl)),C.r*mix(.74*(.25+.75*day),.4*day,light));
  
  lit+=vec3(1.,.82,.5)*B.g*(1.-day)*(.12+1.9*s.z);
  float fr=pow(1.-z,2.6);lit+=gc*fr*(.26+1.*day)*mix(1.,.34,light);lit+=gc*s.w*(.16+fr*.6);
  float al=smoothstep(1.+px,1.-px,d);lit=pow(max(lit,0.),vec3(.94));o=mix(o,vec4(min(lit,1.),1.),al);}
 // the ring your plans travel on
 if(g.x>.01){float cr=cos(r.z),sr=sin(r.z);vec2 q=vec2(p.x*cr+p.y*sr,-p.x*sr+p.y*cr);float yy=q.y/r.w,rh=length(vec2(q.x,yy))+1e-4,gr=length(vec2(q.x/rh,yy/(rh*r.w)));
  float hid=q.y>0.?smoothstep(1.-px,1.+px*2.,d):1.;float dep=.5-.5*yy/rh;float dist=abs(rh-g.y)/gr;
  float line=smoothstep(px*1.9,px*.3,dist)*mix(.3,.95,dep);
  float du=smoothstep(g.y*.8,g.y*.9,rh)*smoothstep(g.y*1.2,g.y*1.04,rh);float gn=.5+.5*sin(rh*46.)*sin(rh*17.+1.);
  float dust=du*gn*mix(.04,.17,dep);
  float wv=smoothstep(.22,0.,abs(rh-g.z))*smoothstep(4.2,1.4,g.z)*.85;
  float a=clamp((line+dust+wv)*hid*g.x,0.,1.);vec3 rc=light>.5?mix(vec3(.46,.31,.18),vec3(1.,.97,.9),clamp(wv,0.,1.)):mix(gc,vec3(1.),.62);
  o=vec4(rc*a,a)+o*(1.-a);}
 gl_FragColor=o*dim*fa;}`;

function prog(f){const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,f]]){const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS)&&!gl.isContextLost())throw Error(gl.getShaderInfoLog(x));gl.attachShader(p,x)}
  gl.bindAttribLocation(p,0,'a');gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS)&&!gl.isContextLost())throw Error(gl.getProgramInfoLog(p));
  const u={};for(let i=0,c=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<c;i++){const n=gl.getActiveUniform(p,i).name;u[n]=gl.getUniformLocation(p,n)}return{p,u}}
function setup(){
  gl=cv.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,powerPreference:'low-power'});
  if(!gl)return false;
  pPaint=prog(PAINT);pMain=prog(MAIN);buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  sets={};job=null;return true}
// paint a planet in narrow strips, a few per frame, so the page never freezes
const TW=2048,TH=1024;
function paint(name){const tex=()=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,TW,TH,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.REPEAT],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);return t};
  const t=[tex(),tex()],f=gl.createFramebuffer();return{name,t,f,y:0,part:0,step:16,ms:0}}
function strip(j){
  gl.useProgram(pPaint.p);gl.bindFramebuffer(gl.FRAMEBUFFER,j.f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,j.t[j.part],0);
  gl.viewport(0,0,TW,TH);gl.disable(gl.BLEND);gl.enable(gl.SCISSOR_TEST);gl.scissor(0,j.y,TW,j.step);gl.uniform1f(pPaint.u.k,LOOK[j.name]);gl.uniform1f(pPaint.u.part,j.part);gl.drawArrays(gl.TRIANGLES,0,3);
  j.y+=j.step;if(j.y>=TH){j.y=0;j.part++}
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  if(j.part>1){gl.deleteFramebuffer(j.f);sets[j.name]=j.t;return true}
}
function size(){D=Math.min(window.devicePixelRatio||1,2);W=cv.clientWidth;H=cv.clientHeight;const w=Math.round(W*D),h=Math.round(H*D);if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}}
function draw(now){
  const T=sets[look],O=sets[old]||T;if(!T)return;
  const r=cam.r*D,cx=cam.x*D,cy=(H-cam.y)*D;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.SCISSOR_TEST);gl.viewport(0,0,cv.width,cv.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  const R=r*2.7,x0=Math.max(0,Math.floor(cx-R)),y0=Math.max(0,Math.floor(cy-R)),x1=Math.min(cv.width,Math.ceil(cx+R)),y1=Math.min(cv.height,Math.ceil(cy+R));if(x1<=x0||y1<=y0)return;
  gl.enable(gl.SCISSOR_TEST);gl.scissor(x0,y0,x1-x0,y1-y0);gl.disable(gl.BLEND);
  const u=pMain.u;gl.useProgram(pMain.p);gl.uniform2f(u.res,cv.width,cv.height);gl.uniform4f(u.c,cx,cy,r,cam.dim);gl.uniform4f(u.s,cam.spin,cam.sun,cam.done,cam.pulse);gl.uniform4f(u.r,-.32,.2,cam.tilt,INC);gl.uniform4f(u.g,cam.ring,A,cam.wave,0);
  gl.uniform1f(u.mx,mix);gl.uniform1f(u.fa,fade);gl.uniform1f(u.ka,LOOK[look]);gl.uniform1f(u.kb,LOOK[sets[old]?old:look]);gl.uniform1f(u.tm,now/1000%1000);
  [[T[0],'a0'],[T[1],'a1'],[O[0],'b0'],[O[1],'b1']].forEach(([t,n],i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(u[n],i)});gl.activeTexture(gl.TEXTURE0);
  gl.drawArrays(gl.TRIANGLES,0,3)}
const A=1.95,INC=.27;
// a spring for every camera value, so any change can be interrupted and still feels smooth
function spring(k,dt,w){const v=vel[k]||0,x=cam[k]-to[k],n=1+w*dt,det=n*n,nv=(v-w*w*x*dt)/det;vel[k]=nv;cam[k]+=nv*dt;if(Math.abs(cam[k]-to[k])<1e-4&&Math.abs(nv)<1e-4){cam[k]=to[k];vel[k]=0}}
let skip=0;
function frame(now){
  raf=0;if(!ok||!shown||document.hidden)return;
  const dt=Math.min(.05,(now-last)/1000||.016);last=now;
  if(job){const n=job.first?4:2;for(let i=0;i<n&&job;i++)if(strip(job)){job=null;if(queue.length)job=paint(queue.shift())}}
  for(const k of['x','y','r','dim','ring','sun','done','tilt'])spring(k,dt,k==='sun'||k==='done'?3:7);
  if(sets[look]){fade=Math.min(1,fade+dt*1.6);if(mix<1&&(sets[old]||!old))mix=Math.min(1,mix+dt*1.5)}
  cam.pulse*=Math.exp(-dt*2.6);if(cam.wave<8)cam.wave+=dt*2.6;extra*=Math.exp(-dt*2.2);
  if(!calm.matches)cam.spin=(cam.spin+dt*(turn*.12+extra))%1000;
  const busy=job||fade<1||mix<1||cam.pulse>.01||cam.wave<5||Math.abs(extra)>.002||['x','y','r','dim','ring','sun','done','tilt'].some(k=>cam[k]!==to[k]);
  skip=(skip+1)%2;if(busy||skip||calm.matches)draw(now); // a resting planet needs half the frames
  if(busy||!calm.matches)ask()}
const ask=()=>{if(!raf&&ok&&shown&&!document.hidden){raf=requestAnimationFrame(frame)}};
let queue=[];
function want(n){if(!ok||sets[n]||job?.name===n||queue.includes(n))return;if(job)queue.push(n);else{job=paint(n);job.first=!Object.keys(sets).length}}
const api={A,INC,cam,
  start(n){look=n;try{ok=setup()}catch(e){ok=false;console.warn('Planet: '+e.message)}
    if(!ok){document.documentElement.classList.add('nogl');return}
    size();want(n);
    cv.addEventListener('webglcontextlost',e=>{e.preventDefault();ok=false;fade=0;document.documentElement.classList.add('nogl')});
    cv.addEventListener('webglcontextrestored',()=>{try{ok=setup();queue=[];if(ok){document.documentElement.classList.remove('nogl');want(look);ask()}}catch{}});
    new IntersectionObserver(e=>{shown=e[e.length-1].isIntersecting;last=performance.now();ask()}).observe(cv);
    document.addEventListener('visibilitychange',()=>{last=performance.now();ask()});ask()},
  resize(){if(ok){size();ask()}},
  look(n){if(n===look)return;if(sets[look]){old=look;mix=0}look=n;want(n);ask()},
  aim(o,jump){Object.assign(to,o);if(!set||jump||calm.matches){Object.assign(cam,o);for(const k in o)vel[k]=0;set=true}
    const s=document.documentElement.style;s.setProperty('--px',to.x+'px');s.setProperty('--py',to.y+'px');s.setProperty('--pr',to.r+'px');s.setProperty('--pd',to.dim);ask()},
  spin(v){extra+=v;ask()},pulse(v=1,wave){cam.pulse=Math.min(1.4,cam.pulse+v);if(wave)cam.wave=1;ask()}};
return api})();
