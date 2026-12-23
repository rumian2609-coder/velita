/* Two looks. Classic is this page. Modern lives in /modern/ and is shown over it in a frame, so switching keeps your place.
   The two talk through messages: Modern says when it is ready, awake or wants to switch, and is told to wake or sleep. */
(() => {
  'use strict';
  const $=sel=>document.querySelector(sel);
  const root=document.documentElement, frame=$('#modern'), rim=$('#rim'), button=$('#toModern');
  const classic=[$('#mast'),$('#main'),$('#contact')];
  const parts=['home','work','demo','studio','contact'].map(id=>document.getElementById(id));
  const calm=matchMedia('(prefers-reduced-motion: reduce)');
  const remember=look=>{try{localStorage.setItem('velita-look',look)}catch{}};
  const tell=message=>frame.contentWindow.postMessage(message,location.origin);
  const here=()=>{let at='home';for(const part of parts)if(part.getBoundingClientRect().top<=innerHeight*.45)at=part.id;return at};
  let look='classic',busy=false,when={};

  // Modern is only fetched once someone is likely to want it.
  function load(){if(!frame.getAttribute('src'))frame.src='modern/?v=cf96c2004a'}
  for(const type of ['pointerenter','touchstart','focus'])button.addEventListener(type,load,{passive:true});
  const heard={},hear=name=>heard[name]??=new Promise(done=>{when[name]=done});
  const within=(promise,ms)=>Promise.race([promise,new Promise((_,late)=>setTimeout(late,ms,Error('Modern did not load')))]);

  /* The spill */
  const edge=rim.querySelector('.edge'),shine=rim.querySelector('.shine');
  const beads=Array.from({length:7},(_,i)=>{
    const circle=document.createElementNS('http://www.w3.org/2000/svg','circle');rim.querySelector('g').append(circle);
    return {circle,angle:i*.9+.4,size:5+(i*37%13),reach:34+(i*53%46)};
  });
  // A closed, wobbling outline around the point that was pressed.
  function blob(x,y,radius,t){
    const n=36,wobble=Math.min(1,radius/160)*Math.min(34,radius*.09),p=[];
    for(let i=0;i<n;i++){
      const a=i/n*Math.PI*2,r=Math.max(0,radius+wobble*(Math.sin(a*3+t*2.1)+.7*Math.sin(a*5-t*2.8)+.45*Math.sin(a*9+t*3.7)));
      p.push([x+Math.cos(a)*r,y+Math.sin(a)*r]);
    }
    let d='M'+p[0].map(v=>v.toFixed(1));
    for(let i=0;i<n;i++){
      const [a,b,c,e]=[-1,0,1,2].map(k=>p[(i+k+n)%n]);
      d+='C'+[b[0]+(c[0]-a[0])/6,b[1]+(c[1]-a[1])/6,c[0]-(e[0]-b[0])/6,c[1]-(e[1]-b[1])/6,c[0],c[1]].map(v=>v.toFixed(1));
    }
    return d+'Z';
  }
  function outline({x,y},radius,t,burst){
    edge.setAttribute('d',blob(x,y,radius,t));shine.setAttribute('d',blob(x,y,Math.max(0,radius-6),t));
    for(const bead of beads){
      const r=radius+bead.reach*Math.sin(Math.min(1,burst*1.5)*Math.PI*.9)+10,a=bead.angle+burst*.25;
      bead.circle.setAttribute('cx',x+Math.cos(a)*r);bead.circle.setAttribute('cy',y+Math.sin(a)*r);
      bead.circle.setAttribute('r',burst?bead.size*Math.min(1,radius/90):0);
    }
  }
  // A drop gathers under the finger while Modern gets ready. Returns a function that lets go of it.
  function gather(at){
    let held=true,start=0;
    rim.classList.add('on');
    requestAnimationFrame(function step(now){
      if(!held)return;
      start||=now;const t=(now-start)/1000;
      outline(at,Math.min(1,t*4)*(13+2*Math.sin(t*6)),t,0);requestAnimationFrame(step);
    });
    return ()=>{held=false};
  }
  // Opens Modern's frame from the pressed point, or opens a hole in it to show Classic.
  function spill(at,hole){
    const w=innerWidth,h=innerHeight,far=Math.hypot(Math.max(at.x,w-at.x),Math.max(at.y,h-at.y))+70,left=frame.offsetLeft;
    rim.classList.add('on');
    return new Promise(done=>{
      let start=0;
      requestAnimationFrame(function step(now){
        start||=now;
        const k=Math.min(1,(now-start)/1250),eased=k<.5?4*k*k*k:1-(-2*k+2)**3/2,radius=far*(.02+.98*eased);
        const shape=blob(at.x-left,at.y,radius,k*3);
        frame.style.clipPath=hole?`path(evenodd,"M-9 -9H${w+9}V${h+9}H-9Z${shape}")`:`path("${shape}")`;
        outline(at,radius,k*3,k);
        if(k<1)return requestAnimationFrame(step);
        rim.classList.remove('on');done();
      });
    });
  }

  async function toModern(at){
    if(busy||look==='modern')return;
    busy=true;load();
    const letGo=at&&!calm.matches?gather(at):()=>{},sound=!!window.velitaSound?.on,place=at?here():location.hash.slice(1);
    try{
      // On a first visit to the page in Modern its text can show at once; a switch waits for the copper too.
      await within(hear(at?'ready':'loaded'),at?15000:6000);
      heard.awake=null;const awake=hear('awake');
      tell({velita:'wake',at:parts.some(p=>p.id===place)?place:'home',sound,safe:parseFloat(getComputedStyle(rim).paddingBottom)||0});
      await within(awake,6000);
      if($('#mast').classList.contains('expanded'))$('#toggle').click();
      letGo();if(sound)window.velitaSound.set(false);
      if(at&&!calm.matches){frame.style.clipPath='circle(0)';frame.classList.add('shown');await spill(at,false);frame.style.clipPath=''}
      frame.classList.add('shown');rim.classList.remove('on');
      look='modern';root.classList.add('modern-on');classic.forEach(el=>{el.inert=true});
      remember('modern');if(!frame.inert)frame.focus();
    }catch{letGo();rim.classList.remove('on');tell({velita:'sleep'})}
    root.classList.remove('modern-first');busy=false;
  }
  async function toClassic({x,y,at,sound}){
    if(busy||look==='classic')return;
    busy=true;look='classic';
    root.classList.remove('modern-on');classic.forEach(el=>{el.inert=false});
    const part=document.getElementById(at);
    scrollTo({top:!part||at==='home'?0:part.getBoundingClientRect().top+scrollY,behavior:'instant'});
    dispatchEvent(new Event('resize'));
    tell({velita:'sleep'});if(sound)window.velitaSound?.set(true);
    if(!calm.matches)await spill({x:x+frame.offsetLeft,y},true);
    frame.classList.remove('shown');frame.style.clipPath='';
    remember('classic');button.focus({preventScroll:true});busy=false;
  }
  button.onclick=()=>{const r=button.getBoundingClientRect();toModern({x:r.left+r.width/2,y:r.top+r.height/2})};
  addEventListener('message',e=>{
    if(e.origin!==location.origin||e.source!==frame.contentWindow||!e.data?.velita)return;
    if(e.data.velita==='classic')toClassic(e.data);
    else{hear(e.data.velita);when[e.data.velita]()}
  });
  if(root.classList.contains('modern-first'))toModern();
})();
