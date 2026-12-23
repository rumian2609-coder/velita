/* The shader that draws the liquid copper. modern.js fills in DEFS for each scene. */
const COPPER=`#version 300 es
precision highp float;
precision highp int;
/*DEFS*/
// Liquid copper, drawn by ray marching. KIND picks the scene: 0 the drop and the shapes it sets into, 1 layers, 2 ring, 3 lake.
// HEAD 1 is a small first pass: one wide ray for every block of CELL pixels finds how far it is safe to skip ahead,
// so the full-size pass (HEAD 0) needs only a few steps and has time left to smooth every edge.
out vec4 frag;
uniform vec3 uCam;             // middle of the picture and half its height, in pixels
uniform float uT, uScl;
uniform mat3 uRot;
uniform vec3 uPos;
#if KIND==0
uniform float uMelt, uPress, uScr;
uniform int uShape;            // 1 website, 2 phone, 3 tiles
uniform vec3 uTint;
uniform vec4 uBead;            // the small bead that follows a mouse: world x, y, z and radius
uniform float uJump[6];
#elif KIND==1
uniform float uOpen;
#elif KIND==3
uniform vec3 uWake;            // where a finger or mouse disturbs the lake, and how much
#endif
#if HEAD==0
uniform float uFine;           // extra rays along edges: 4 for 1, 2 for 0
#if SKIP==1
uniform highp sampler2D uAhead;
#endif
#if KIND==0
uniform sampler2D uScreen;
#endif
#endif
const float F=2.4, CAM=5., NONE=900.;
#if KIND==0
const vec3 LOW=vec3(.0058,.0013,.0009), HIGH=vec3(.105,.0123,.0040);
#elif KIND==3
const vec3 LOW=vec3(.259,.0242,.0020), HIGH=vec3(.0029,.0003,.0001), TINT=vec3(1.,.62,.45);
#else
const vec3 LOW=vec3(.0029,.0002,.0001), HIGH=vec3(.0659,.0059,.0010), TINT=vec3(1.,.5,KIND==1?.3:.28);
#endif

mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float slab(vec3 p, vec3 b, float r, float e){
  vec2 q=abs(p.xy)-b.xy+r;
  float d=length(max(q,0.))+min(max(q.x,q.y),0.)-r;
  vec2 w=vec2(d+e,abs(p.z)-b.z+e);
  return min(max(w.x,w.y),0.)+length(max(w,0.))-e;
}
float wob(vec3 p, float t){
  return sin(p.x*2.1+t)*sin(p.y*2.4-t*.8)*sin(p.z*1.9+t*.6)
       + .45*sin(p.x*4.3-t*1.3+p.y*2.)*sin(p.y*3.7+t+p.z*3.);
}

#if KIND==0
float solid(vec3 p){
  if(uShape==1) return slab(p,vec3(1.55,1.,.065),.09,.05);
  if(uShape==2) return slab(p,vec3(.54,1.1,.085),.155,.06);
  float d=1e3;
  for(int i=0;i<6;i++){
    vec2 c=vec2(float(i%3)-1.,.5-float(i/3))*1.04;
    d=min(d,slab(p-vec3(c,.07*sin(uT*.9+float(i)*1.9)+uJump[i]*.5),vec3(.49,.49,.16),.12,.075));
  }
  return d;
}
float drop(vec3 p){
  vec3 e=p; e.xy*=rot(.35+.12*sin(uT*.3));
  return (length(e*vec3(.82,1.04,1.))-.86)*.9-(.075+.16*uPress)*wob(p*1.15,uT*.75);
}
float map(vec3 w){
  vec3 p=uRot*((w-uPos)/uScl);
  float d;
  if(uMelt>.995) d=drop(p);
  else if(uMelt<.005) d=solid(p);
  else d=(mix(solid(p),drop(p),uMelt)+.1*wob(p*1.5,uT*1.6)*uMelt*(1.-uMelt)*4.)*.8;
  d*=uScl;
  if(uBead.w>.001) d=smin(d,length(w-uBead.xyz)-uBead.w,.5);
  return d;
}
float bound(){ return mix(2.05,1.5,step(.995,uMelt)*step(uBead.w,.001))*uScl; }
#else
#if KIND==3
float gap, reach;              // height above the water and distance from its middle, kept from the last call of map
vec3 ball(){ return vec3(0.,.02+.2*sin(uT*.9),-.4); }
#endif
float map(vec3 w){
  vec3 p=uRot*((w-uPos)/uScl);
#if KIND==1
  float d=1e3;
  for(int i=0;i<5;i++){
    float f=float(i)-2., y=f*.36, r=sqrt(max(1.2-y*y*1.25,.05));
    vec3 q=p-vec3(.07*sin(uT*.6+f)*uOpen,f*(.33+.23*uOpen),0.);
    vec2 e=vec2(length(q.xz)-r+.06,abs(q.y)-.135+.06);
    d=min(d,min(max(e.x,e.y),0.)+length(max(e,0.))-.06);
  }
#elif KIND==2
  float a=atan(p.y,p.x);
  vec2 q=vec2(length(p.xy)-1.12,p.z);
  q*=rot(a*1.5+uT*.35);
  q=abs(q)-vec2(.19,.055);
  float d=(length(max(q,0.))+min(max(q.x,q.y),0.)-.05+.012*sin(a*6.-uT*2.))*.8;
#else
  float r=length(p.xz-vec2(0.,-.4));
  float h=-1.12+.05*sin(r*7.-uT*2.4)*exp(-r*.55)+.025*sin(p.x*1.7+uT)*sin(p.z*1.3-uT*.7);
  if(uWake.z>.001){ float m=length(p.xz-uWake.xy); h+=.06*uWake.z*sin(m*9.-uT*5.)*exp(-m*1.3); }
  float b=length(p-ball())-.58-.05*wob(p*1.6,uT);
  gap=p.y-h; reach=r;
  float d=smin(gap,b,.55)*.85;
#endif
  return d*uScl;
}
#if KIND==3
// The lake is almost flat, so away from the drop a ray can safely go much further than the plain distance.
float leap(vec3 w,vec3 d){
  vec3 p=uRot*(w-uPos), v=p-ball(); d=uRot*d;
  float b=dot(v,d), q=b*b-dot(v,v)+1.5625, drop=1e3;
  if(dot(v,v)<1.6) return 0.;
  if(q>0.&&b<0.) drop=-b-sqrt(q)+.01;
  float fall=max(-d.y,0.), steep=.38*exp(-reach*.27)+.07+.5*uWake.z, top=-1.04+.06*uWake.z;
  float near=min(gap/(steep+fall),.3+.5*reach), high=p.y>top?(p.y-top)/max(fall,1e-4):0.;
  return min(drop,max(near,high));
}
#endif
float bound(){ return (KIND==1?1.75:1.46)*uScl; }
#endif

vec3 look(vec2 at){ return normalize(vec3((at-uCam.xy)/uCam.z,-F)); }
// where a ray enters and leaves the space the shape can be in
bool span(vec3 o,vec3 d,out float t,out float far){
#if KIND==3
  t=2.; far=26.; return true;
#else
  vec3 c=o-uPos; float R=bound(), b=dot(c,d), q=b*b-dot(c,c)+R*R;
  if(q<0.) return false;
  q=sqrt(q); t=max(.05,-b-q); far=-b+q; return true;
#endif
}

#if HEAD==1
void main(){
  vec3 o=vec3(0.,0.,CAM), d=look(gl_FragCoord.xy*float(CELL));
  float w=(.7072*float(CELL)+2.)/(uCam.z*F), t, far;
  // the block is wider than its middle ray, so the space around the shape is entered a little early
  vec3 c=o-uPos; float R=bound()+w*6.5, b=dot(c,d), q=b*b-dot(c,c)+R*R;
  if(q<0.){ frag=vec4(1000.); return; }
  q=sqrt(q); t=max(.05,-b-q); far=-b+q;
  bool found=false;
  for(int i=0;i<90;i++){
    float h=map(o+d*t)*.9, r=w*t;
    if(h<r*1.03){ found=true; break; }
    t+=max(sqrt(h*h-r*r)*.95,r*.2);
    if(t>far) break;
  }
  frag=vec4(!found&&t>far?1000.:t*.997-w*t*.35);
}
#else

vec3 normal(vec3 p,float e){
  vec2 k=vec2(1.,-1.);
  return normalize(k.xyy*map(p+k.xyy*e)+k.yyx*map(p+k.yyx*e)+k.yxy*map(p+k.yxy*e)+k.xxx*map(p+k.xxx*e));
}
// the room the copper reflects: two warm strips, a cool one and a lamp
vec3 room(vec3 d){
  vec3 c=mix(LOW,HIGH,smoothstep(-.7,.75,d.y+.15*d.x));
  float bend=.12*sin(d.x*2.6+uT*.15);
  c+=vec3(2.6,1.75,1.15)*smoothstep(.2,.0,abs(d.y-.52-bend))*smoothstep(-.9,.3,d.x+d.z*.4);
  c+=vec3(1.9,.62,.2)*smoothstep(.34,.0,abs(d.y+.34+bend))*smoothstep(.6,-.7,d.x);
  c+=vec3(.55,.85,1.35)*smoothstep(.16,.0,abs(d.x-.78+.2*d.y))*smoothstep(-.6,.4,d.y);
  c+=vec3(3.2,2.4,1.8)*smoothstep(.93,.985,dot(d,normalize(vec3(-.5,.75,.45))));
  return c;
}
vec3 tone(vec3 c){ c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.),vec3(1./2.2)); }

// one ray. edge comes back as 1 where a single ray isn't enough for a smooth picture
vec4 ray(vec2 at,float skip,out float edge){
  edge=0.;
  vec3 o=vec3(0.,0.,CAM), d=look(at);
  float px=.8/(uCam.z*F), t=0., far=0., near=1e3, tn=0., last=1e3, th=1e3; bool hit=false;
  bool in_=skip<NONE&&span(o,d,t,far);
  if(in_){
    t=max(t,skip); tn=t;
    for(int i=0;i<80;i++){
      float h=map(o+d*t);
      if(h<px*t*.35){ hit=true; break; }
      if(h/t<near){ near=h/t; tn=t; }
      if(h>last&&last<px*t*3.) edge=1.;   // it slid past something on the way
      last=h;
      float s=max(h*.92,px*t*.3);
#if KIND==3
      s=max(s,leap(o+d*t,d)*.96);
#endif
      t+=s;
      if(t>far) break;
    }
  }
  float cover=hit?1.:clamp(1.-near/px,0.,1.);
  if(!hit&&near<px*3.) edge=1.;
  vec3 col=vec3(0.);
  if(cover>0.){
    th=hit?t:tn;
    vec3 p=o+d*th, n=normal(p,max(.0012,px*th*1.6)), q=uRot*((p-uPos)/uScl), nl=uRot*n, r=reflect(d,n);
    float thick=max(dot(n,-d),0.), fr=min(pow(1.-thick,4.),.7);
    if(thick<.4) edge=1.;
#if KIND==0
    vec3 tint=uTint;
    if(uMelt<.5&&nl.z<.9995) edge=1.;
#elif KIND==1
    float id=floor(q.y/(.33+.23*uOpen)+2.5);
    vec3 tint=id<.5?vec3(.16,.07,.05):id<1.5?vec3(1.,.42,.2):id<2.5?vec3(1.,.9,.8):id<3.5?vec3(.62,.75,.95):vec3(1.,.55,.34);
    if(abs(nl.y)<.9995&&abs(nl.y)>.02) edge=1.;
#else
    vec3 tint=TINT;
    if(KIND==2||th>6.5) edge=1.;
#endif
    col=room(r)*mix(tint,vec3(1.),fr)*(.85+.15*n.y);
#if KIND==0
    col+=vec3(1.1,.3,.07)*pow(1.-thick,1.6)*.13*uMelt;               // light caught in the rim of the drop
    if(uScr>.01&&nl.z>.6){                                           // live screens on the solid shapes
      vec2 h=uShape==1?vec2(1.515,.965):uShape==2?vec2(.5,1.06):vec2(1.53,1.01);
      float e=uShape==2?.12:.06, soft=max(px*th/uScl,.0015);
      vec2 u=q.xy/h, k=abs(q.xy)-h+e;
      float inside=1.-smoothstep(-soft,soft,length(max(k,0.))+min(max(k.x,k.y),0.)-e);
      // how far the next pixel to the right and above lands on the screen, so its picture is sampled at the right size
      vec3 X=vec3(px*th*1.1,0.,0.), Y=X.yxz; float v=dot(n,d);
      vec2 gx=(uRot*(X-d*(dot(n,X)/v))).xy/uScl/h*vec2(.5,-.5), gy=(uRot*(Y-d*(dot(n,Y)/v))).xy/uScl/h*vec2(.5,-.5);
      vec3 y=min(pow(textureGrad(uScreen,vec2(u.x*.5+.5,.5-u.y*.5),gx,gy).rgb,vec3(2.2)),.97);
      y=(.03-.59*y-sqrt(max(1.3702*y+.0009-1.0127*y*y,0.)))/(2.*(2.43*y-2.51)); // cancels tone() so screens keep their colours
      col=mix(col,y+room(r)*(.03+.5*fr),inside*uScr*smoothstep(.6,.95,nl.z));
    }
#elif KIND==3
    cover*=1.-smoothstep(5.5,17.,th);                                // the far shore melts into the dark
#endif
  }
  vec4 c=vec4(tone(col)*cover,cover);
#if KIND==2
  // the light inside the ring
  vec3 lo=uRot*((o-uPos)/uScl), ld=uRot*d;
  float tf=-lo.z/ld.z; vec3 f=lo+ld*tf; tf*=uScl; float rr=length(f.xy);
  if(rr<1.12){
    float a=1.-smoothstep(1.,1.12,rr);
    if(hit&&tf>=th) a=0.;
    float sw=.5+.5*sin(rr*11.-uT*1.6+2.*sin(atan(f.y,f.x)*2.+uT*.4));
    vec3 g=tone(mix(vec3(2.6,1.7,1.05),vec3(1.5,.42,.1),smoothstep(.1,1.05,rr))*(.72+.28*sw));
    c=tf<th?vec4(g*a,a)+c*(1.-a):c+vec4(g*a,a)*(1.-c.a);
  }
#endif
  return c;
}

void main(){
#if SKIP==1
  float skip=texelFetch(uAhead,ivec2(gl_FragCoord.xy)/CELL,0).r;
#else
  float skip=0.;
#endif
#if KIND!=2
  if(skip>NONE){ frag=vec4(0.); return; }
#endif
  float e,x; vec4 c=ray(gl_FragCoord.xy,skip,e);
  if(e>.5){
    c+=ray(gl_FragCoord.xy+vec2(.125,.375),skip,x)+ray(gl_FragCoord.xy+vec2(-.125,-.375),skip,x);
    if(uFine>.5) c=(c+ray(gl_FragCoord.xy+vec2(-.375,.125),skip,x)+ray(gl_FragCoord.xy+vec2(.375,-.125),skip,x))*.2;
    else c/=3.;
  }
  // a grain finer than the eye sees keeps dark blends free of bands
  float g=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
  frag=vec4(clamp(c.rgb+g/255.*c.a,0.,c.a),c.a);
}
#endif`;
