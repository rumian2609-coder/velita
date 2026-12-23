/* Two looks. Classic is this page. Modern lives in /modern/ and is shown over it in a frame, so switching keeps your place.
   The two talk through messages: Modern says when it is ready, awake or wants to switch, and is told to wake or sleep. */
(() => {
  'use strict';
  const $=sel=>document.querySelector(sel);
  const root=document.documentElement, frame=$('#modern'), over=$('#over'), rim=$('#rim'), button=$('#toModern');
  const classic=[$('#mast'),$('#main'),$('#contact')];
  const parts=['home','work','demo','studio','contact'].map(id=>document.getElementById(id));
  const calm=matchMedia('(prefers-reduced-motion: reduce)');
  const remember=look=>{try{localStorage.setItem('velita-look',look)}catch{}};
  const tell=message=>frame.contentWindow.postMessage(message,location.origin);
  const here=()=>{let at='home';for(const part of parts)if(part.getBoundingClientRect().top<=innerHeight*.45)at=part.id;return at};
  let look='classic',busy=false,when={};

  // Modern is only fetched once someone is likely to want it.
  function load(){if(!frame.getAttribute('src'))frame.src='modern/?v=6710e263a7'}
  for(const type of ['pointerenter','touchstart','focus'])button.addEventListener(type,load,{passive:true});
  const heard={},hear=name=>heard[name]??=new Promise(done=>{when[name]=done});
  const within=(promise,ms)=>Promise.race([promise,new Promise((_,late)=>setTimeout(late,ms,Error('Modern did not load')))]);

  /* The spill */
  const paint=rim.getContext('2d'),wait=n=>new Promise(done=>requestAnimationFrame(()=>n>1?wait(n-1).then(done):done()));
  const beads=Array.from({length:7},(_,i)=>({angle:i*.9+.4,size:5+(i*37%13),reach:34+(i*53%46)}));
  let copper,bead;
  function ready(){
    const d=Math.min(devicePixelRatio||1,1.5),w=innerWidth,h=innerHeight;
    rim.width=w*d;rim.height=h*d;paint.scale(d,d);
    copper=paint.createLinearGradient(0,0,w,h);
    ['#ffd9b5','#c4561f','#ffb582','#5c1c08','#f08a4a','#ffe2c4'].forEach((c,i)=>copper.addColorStop([0,.25,.45,.62,.8,1][i],c));
    bead=paint.createRadialGradient(-.3,-.4,0,-.3,-.4,1.6);
    ['#fff0df','#f08a4a','#4a1406'].forEach((c,i)=>bead.addColorStop([0,.3,1][i],c));
    rim.classList.add('on');
  }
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
    paint.clearRect(0,0,innerWidth,innerHeight);
    paint.lineWidth=22;paint.strokeStyle=copper;paint.stroke(new Path2D(blob(x,y,radius,t)));
    paint.lineWidth=2.5;paint.strokeStyle='#fff1e0bf';paint.stroke(new Path2D(blob(x,y,Math.max(0,radius-6),t)));
    if(burst)for(const one of beads){
      const r=radius+one.reach*Math.sin(Math.min(1,burst*1.5)*Math.PI*.9)+10,a=one.angle+burst*.25,size=one.size*Math.min(1,radius/90);
      paint.save();paint.translate(x+Math.cos(a)*r,y+Math.sin(a)*r);paint.scale(size,size);
      paint.fillStyle=bead;paint.beginPath();paint.arc(0,0,1,0,7);paint.fill();paint.restore();
    }
  }
  // Runs step(seconds) for every picture until it returns true. A late picture never makes the movement jump ahead.
  function play(step){
    return new Promise(done=>{
      let t=0,last=0;
      requestAnimationFrame(function next(now){
        t+=last?Math.min(now-last,34)/1000:0;last=now;
        step(t)?done():requestAnimationFrame(next);
      });
    });
  }
  // A drop gathers under the finger while Modern gets ready. Returns a function that lets go of it.
  function gather(at){
    let held=true;
    ready();
    play(t=>{if(held)outline(at,Math.min(1,t*4)*(13+2*Math.sin(t*6)),t,0);return !held});
    return ()=>{held=false};
  }
  // Opens Modern's frame from the pressed point, or opens a hole in it to show Classic.
  function spill(at,hole){
    const w=innerWidth,h=innerHeight,far=Math.hypot(Math.max(at.x,w-at.x),Math.max(at.y,h-at.y))+70,left=over.offsetLeft;
    ready();
    return play(t=>{
      const k=Math.min(1,t/1.25),eased=k<.5?4*k*k*k:1-(-2*k+2)**3/2,radius=far*(.02+.98*eased),shape=blob(at.x-left,at.y,radius,k*3);
      over.style.clipPath=hole?`path(evenodd,"M-9 -9H${w+9}V${h+9}H-9Z${shape}")`:`path("${shape}")`;
      outline(at,radius,k*3,k);
      return k===1;
    }).then(()=>rim.classList.remove('on'));
  }

  async function toModern(at){
    if(busy||look==='modern')return;
    busy=true;load();
    const letGo=at&&!calm.matches?gather(at):()=>{},sound=!!window.velitaSound?.on,place=at?here():location.hash.slice(1);
    try{
      // On a first visit to the page in Modern its text can show at once; a switch waits for the copper too.
      await within(hear(at?'ready':'loaded'),at?15000:6000);
      heard.awake=null;const awake=hear('awake');
      tell({velita:'wake',at:parts.some(p=>p.id===place)?place:'home',sound,safe:parseFloat(getComputedStyle(rim).scrollMarginBottom)||0});
      await within(awake,6000);
      if($('#mast').classList.contains('expanded'))$('#toggle').click();
      if(sound)window.velitaSound.set(false);
      // both pages are given a moment to be painted before anything moves
      if(at&&!calm.matches){root.classList.add('switching');over.style.clipPath='circle(1px at 0 0)';over.classList.add('shown');await wait(3);letGo();await spill(at,false);over.style.clipPath=''}
      over.classList.add('shown');rim.classList.remove('on');
      look='modern';root.classList.add('modern-on');classic.forEach(el=>{el.inert=true});
      remember('modern');if(!frame.inert)frame.focus();
    }catch{letGo();rim.classList.remove('on');tell({velita:'sleep'})}
    root.classList.remove('modern-first','switching');busy=false;
  }
  async function toClassic({x,y,at,sound}){
    if(busy||look==='classic')return;
    busy=true;look='classic';
    root.classList.add('switching');root.classList.remove('modern-on');classic.forEach(el=>{el.inert=false});
    const part=document.getElementById(at);
    scrollTo({top:!part||at==='home'?0:part.getBoundingClientRect().top+scrollY,behavior:'instant'});
    dispatchEvent(new Event('resize'));
    tell({velita:'sleep'});if(sound)window.velitaSound?.set(true);
    if(!calm.matches){await wait(3);await spill({x:x+over.offsetLeft,y},true)}
    over.classList.remove('shown');over.style.clipPath='';root.classList.remove('switching');dispatchEvent(new Event('resize'));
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
