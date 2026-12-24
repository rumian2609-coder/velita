/* Two looks of one page. Every word keeps its place; only what is around the words changes.
   The new look opens out of the switch like a drop, with a rim of liquid copper around it. */
(() => {
  'use strict';
  const $=sel=>document.querySelector(sel), root=document.documentElement, buttons={classic:$('#toClassic'),modern:$('#toModern')}, rim=$('#rim');
  const calm=matchMedia('(prefers-reduced-motion:reduce)'), rest=ms=>new Promise(done=>setTimeout(done,ms));
  const remember=look=>{try{localStorage.setItem('velita-look',look)}catch{}};
  let look='classic',busy=false,world;

  // The living copper of Modern, fetched as soon as this page has nothing else to do.
  const script=src=>new Promise((done,fail)=>{const s=document.createElement('script');s.src=src;s.onload=done;s.onerror=()=>fail(Error(src+' did not load'));document.head.append(s)});
  const load=()=>world??=script('modern/copper.js?v=64d399a2a7').then(()=>script('modern/modern.js?v=a797bc4dd6')).then(()=>window.velitaModern.load()).catch(()=>{root.classList.add('pictures');return false});
  for(const type of ['pointerenter','touchstart','focus'])buttons.modern.addEventListener(type,load,{passive:true});
  if(!navigator.connection?.saveData)addEventListener('load',()=>setTimeout(()=>(window.requestIdleCallback??setTimeout)(load),2500));

  function dress(to,fresh){
    look=to;const modern=to==='modern';
    root.classList.toggle('modern',modern);
    for(const name in buttons)buttons[name].setAttribute('aria-pressed',String(name===to));
    if(modern){window.velitaModern?.enter(fresh);root.classList.toggle('living',!!window.velitaModern?.live)}
    else{window.velitaModern?.leave();root.classList.remove('living')}
    dispatchEvent(new Event('velita-look'));
  }

  // The edge of the opening: a circle that wobbles like a drop. The page and its rim use the same numbers.
  const TIME=1050,edge=(a,k)=>1+(1-k)*(.10*Math.sin(3*a+k*5)+.06*Math.sin(5*a-k*7)+.03*Math.sin(8*a+k*9));
  const grow=k=>{const e=k<.5?2*k*k:1-(2-2*k)**2/2;return .15*k+.85*e};
  let lip;
  function makeLip(){
    const gl=rim.getContext('webgl',{premultipliedAlpha:true,antialias:false});if(!gl)return null;
    const p=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'],[gl.FRAGMENT_SHADER,`precision highp float;uniform vec3 at;uniform vec2 band;uniform float k,flip;
float edge(float a){return 1.+(1.-k)*(.10*sin(3.*a+k*5.)+.06*sin(5.*a-k*7.)+.03*sin(8.*a+k*9.));}
vec3 room(vec3 r){float s=.12*sin(r.x*3.+k*4.);return mix(vec3(.02,.005,.002),vec3(.16,.05,.02),smoothstep(-.6,.8,r.y))+vec3(2.8,2.,1.35)*smoothstep(.2,.02,abs(r.y-.5-s))+vec3(1.9,.6,.18)*smoothstep(.3,.0,abs(r.y+.36+s))+vec3(1.,1.05,1.2)*smoothstep(.14,.0,abs(r.x-.7+.2*r.y));}
void main(){vec2 d=vec2(gl_FragCoord.x,flip-gl_FragCoord.y)-at.xy;float r=length(d),a=atan(d.y,d.x),w=band.x*(1.+.45*sin(a*4.+k*11.)*sin(a*2.-k*6.)),x=(r-at.z*edge(a))/w;
if(abs(x)>=1.9){gl_FragColor=vec4(0.);return;}float dark=.42*(1.-smoothstep(.6,1.9,abs(x)));if(abs(x)>=1.){gl_FragColor=vec4(0.,0.,0.,dark*band.y);return;}
vec2 o=d/max(r,1.);vec3 n=normalize(vec3(o.x*x,-o.y*x,sqrt(1.-x*x)*.9)),l=reflect(vec3(0.,0.,-1.),n);float f=pow(1.-n.z,4.);vec3 c=room(l)*mix(vec3(1.,.5,.3),vec3(1.),f*.6);
c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));float s=(1.-smoothstep(1.-2./w,1.,abs(x)))*band.y;gl_FragColor=vec4(c*s,s+(1.-s)*dark*band.y);}`]]){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);gl.attachShader(p,s)}
    gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))return null;gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.bindAttribLocation(p,0,'a');gl.vertexAttribPointer(gl.getAttribLocation(p,'a'),2,gl.FLOAT,false,0,0);
    const u=n=>gl.getUniformLocation(p,n),at=u('at'),band=u('band'),k=u('k'),flip=u('flip');
    return (x,y,far,t)=>{const d=rim.width/innerWidth,g=grow(t);gl.viewport(0,0,rim.width,rim.height);gl.uniform3f(at,x*d,y*d,far*g*d);gl.uniform2f(band,Math.max(3,Math.min(innerWidth,innerHeight)*.045*Math.sin(Math.PI*Math.min(1,.12+t*.95))**.6)*d,Math.min(1,t*14));gl.uniform1f(k,g);gl.uniform1f(flip,rim.height);gl.drawArrays(gl.TRIANGLES,0,3)};
  }
  async function change(to){
    if(busy||look===to)return;
    busy=true;const button=buttons[to];
    try{
      if(to==='modern'){button.setAttribute('aria-busy','true');await Promise.race([load(),rest(9000)])}
      if(document.querySelector('#mast.expanded'))$('#toggle').click();
      remember(to);
      if(calm.matches||!document.startViewTransition){dress(to);return}
      const b=button.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2,far=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y))*1.12;
      const sharp=Math.min(devicePixelRatio||1,1.5);rim.width=innerWidth*sharp;rim.height=innerHeight*sharp;lip??=makeLip()??(()=>{});
      root.classList.add('turning');lip(x,y,far,0);
      const turn=document.startViewTransition(()=>dress(to));await turn.ready;
      const shape=t=>{const k=grow(t),out=[];for(let i=0;i<72;i++){const a=i/72*2*Math.PI,r=far*k*edge(a,k);out.push(`${(x+Math.cos(a)*r).toFixed(1)}px ${(y+Math.sin(a)*r).toFixed(1)}px`)}return `polygon(${out.join()})`};
      const show=root.animate({clipPath:Array.from({length:33},(_,i)=>shape(i/32))},{duration:TIME,pseudoElement:'::view-transition-new(root)',fill:'both'});
      (function follow(){const t=(show.currentTime??TIME)/TIME;if(t<1&&show.playState!=='finished')requestAnimationFrame(follow);lip(x,y,far,Math.min(1,t))})();
      await turn.finished;
    }catch(e){if(look!==to)dress(to)}
    finally{root.classList.remove('turning');button.removeAttribute('aria-busy');busy=false}
  }
  for(const to in buttons)buttons[to].onclick=()=>change(to);
  // Someone who chose Modern before gets it straight away; its copper follows as soon as it is ready.
  if(root.classList.contains('modern')){
    for(const name in buttons)buttons[name].setAttribute('aria-pressed',String(name==='modern'));look='modern';
    load().then(()=>{if(look==='modern')dress('modern',true)});
  }
})();
