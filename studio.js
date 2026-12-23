(() => {
  'use strict';
  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const phone = matchMedia('(max-width: 700px)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const clamp = (n,low=0,high=1) => Math.min(high,Math.max(low,n));
  const mast=$('#mast'), menu=$('#menu'), toggle=$('#toggle'), hero=$('.hero'), studio=$('#studio'), work=$('#work'), demo=$('#demo'), contact=$('#contact');
  const sections=[work,demo,studio,contact];
  const links=$$('.desktop a');
  const clock=$('time');
  const localTime=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Amsterdam', hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'});
  function tick(){clock.textContent=localTime.format(new Date());}
  tick(); setInterval(tick,1000);
  $('#year').textContent=new Date().getFullYear();

  for(const flower of $$('.flower')){
    for(let i=0;i<8;i++){
      const petal=document.createElement('i');
      petal.style.transform='rotate('+i*22.5+'deg)';
      flower.append(petal);
    }
  }
  function showMenu(open) {
    mast.classList.toggle('expanded',open);
    toggle.setAttribute('aria-expanded',String(open));
    toggle.querySelector('span').textContent=open?'Close':'Menu';
    menu.inert=!open;
    $('main').inert=contact.inert=open;
  }
  toggle.onclick=()=>showMenu(menu.inert);
  mast.addEventListener('click',e=>{if(e.target.closest('a') && !menu.inert) showMenu(false)});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.inert){showMenu(false);toggle.focus()}});
  phone.addEventListener('change',()=>showMenu(false));

  const copy=$('#copy'), message=copy.querySelector('span');
  let toast;
  copy.onclick=async()=>{
    const email=$('.address a');
    let success=false;
    try{await navigator.clipboard.writeText(email.textContent);success=true;}
    catch{
      const range=document.createRange(),selection=getSelection();
      range.selectNodeContents(email);selection.removeAllRanges();selection.addRange(range);
      try{success=document.execCommand('copy')}catch{}
      if(success)selection.removeAllRanges();
    }
    message.textContent=success?'Copied':'Email selected';
    clearTimeout(toast);toast=setTimeout(()=>message.textContent='',2100);
  };

  if('IntersectionObserver' in window&&!reduced.matches){
    const observer=new IntersectionObserver(entries=>{
      entries.forEach(entry=>{
        if(entry.isIntersecting){
          entry.target.classList.add('seen');
          observer.unobserve(entry.target);
        }
      });
    },{rootMargin:'0px 0px -7% 0px'});
    $$('.reveal').forEach(block=>{block.classList.add('ready');observer.observe(block)});
  }
  let scrollPending=false,heroActive=true,velaActive=false;
  const paper=$('.paper'),closeup=$('.closeup');
  function layout(){
    scrollPending=false;
    const pos=Math.max(window.scrollY,0),h=innerHeight;
    const rects=sections.map(el=>el.getBoundingClientRect());
    const mark=mast.offsetHeight*.57;
    const active=rects.findIndex(r=>r.top<=h*.44&&r.bottom>h*.44);
    mast.classList.toggle('onLight',[0,2].some(i=>rects[i].top<=mark&&rects[i].bottom>mark));
    mast.classList.toggle('away',pos>60);
    links.forEach((link,i)=>{
      if(i===active)link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    });
    heroActive=rects[0].top>0;
    velaActive=!!$('.d0[open]');
    const progress=clamp(pos/hero.offsetHeight);
    hero.style.setProperty('--shift',(reduced.matches?0:progress*h*.24)+'px');
    hero.style.setProperty('--visibility',reduced.matches?'1':clamp(1-1.95*progress));
    hero.style.setProperty('--zoom',1+(reduced.matches?0:.18*progress));
    hero.style.setProperty('--foot',pos>70?'hidden':'visible');
    [null,null,paper,closeup].forEach((frame,i)=>{
      const travel=reduced.matches?0:clamp((h*.5-rects[i].top-rects[i].height*.5)/(h+rects[i].height),-.5,.5);
      if(frame)frame.style.setProperty('--pan',travel*10+'%');
      sections[i].style.setProperty('--turn',travel*155+'deg');
    });
    if(heroActive||velaActive)startFrame();
  }
  function queueLayout(){if(!scrollPending){scrollPending=true;requestAnimationFrame(layout)}}
  window.addEventListener('scroll',queueLayout,{passive:true});
  window.addEventListener('resize',queueLayout);
  window.addEventListener('pageshow',queueLayout);
  document.fonts.ready.then(queueLayout);

  // The light follows the pointer with the slower motion of a studio softbox.
  const camera=$('.camera'),glint=$('.glint');
  let tx=0,ty=0,mx=0,my=0,lightX=.7,lightY=.43,lx=.7,ly=.43,over=false;
  hero.addEventListener('pointermove',e=>{
    if(!fine.matches||reduced.matches)return;
    const r=hero.getBoundingClientRect();
    tx=(e.clientX/r.width-.5);ty=((e.clientY-r.top)/r.height-.5);
    lightX=tx+.465;lightY=ty+.5;over=true;
  },{passive:true});
  hero.addEventListener('pointerleave',()=>{tx=ty=0;over=false});

  // Turn the copper form by touch, mouse, or keyboard.
  const canvas=$('#vela'),ctx=canvas.getContext('2d'),spin=$('#spin');
  let parked=reduced.matches,drag=null,phi=0,yaw=0,tilt=0,vy=0,vx=0,auto=0,dirty=true;
  let previous=0,lastDraw=0,raf=0;
  function fit(){
    const size=Math.round(Math.min(1350,canvas.clientWidth*Math.min(devicePixelRatio||1,2.1)));
    if(size&&size!==canvas.width){canvas.width=canvas.height=size;dirty=true}
  }
  function paint(){
    if(!ctx)return;
    const s=canvas.width;
    drawVela(ctx,s,.4+auto*.17,.39+tilt+.18*Math.sin(auto*.25),-.31+yaw+.32*Math.sin(auto*.26),-.23+phi+auto*.057,phone.matches?96:125);
    dirty=false;
  }
  function spinState(){
    spin.classList.toggle('paused',parked);
    spin.setAttribute('aria-label',parked?'Play sculpture':'Pause sculpture');
    startFrame();
  }
  spin.onclick=()=>{parked=!parked;vx=vy=0;spinState()};
  $('#reset').onclick=()=>{phi=yaw=tilt=vx=vy=auto=0;dirty=true;startFrame()};
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||drag)return;
    drag={x:e.clientX,y:e.clientY,id:e.pointerId};
    canvas.setPointerCapture(e.pointerId);vx=vy=0;startFrame();
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    vx=clamp(dx*.009,-.15,.15);vy=clamp(dy*.008,-.15,.15);
    yaw+=vx;tilt-=vy;phi+=vx*.41;dirty=true;
    drag.x=e.clientX;drag.y=e.clientY;
    startFrame();
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null;if(parked||reduced.matches)vx=vy=0;startFrame()});
  canvas.addEventListener('keydown',e=>{
    if(e.key===' '){e.preventDefault();spin.click();return}
    const step={ArrowLeft:[-.19,0],ArrowRight:[.19,0],ArrowUp:[0,.19],ArrowDown:[0,-.19]}[e.key];
    if(!step)return;
    e.preventDefault();yaw+=step[0];tilt+=step[1];dirty=true;startFrame();
  });
  function animate(now){
    raf=0;
    const dt=Math.min(.05,(now-previous)/1000);
    previous=now;
    let more=false;
    if(heroActive&&!reduced.matches&&!document.querySelector("dialog[open],.view:not([hidden]),.modern-on")){
      more=true;
      const f=1-Math.exp(-4.4*dt);
      mx+=(tx-mx)*f;my+=(ty-my)*f;
      lx+=((over?lightX:.72+.18*Math.sin(now*.00032))-lx)*f;
      ly+=((over?lightY:.5+.24*Math.cos(now*.0004))-ly)*f;
      camera.style.setProperty('--x',(-mx*1.7+.35*Math.sin(now*.00038))+'%');
      camera.style.setProperty('--y',(-my*1.55+.45*Math.sin(now*.00055))+'%');
      glint.style.setProperty('--light',lx*100+'%');glint.style.setProperty('--height',ly*100+'%');
    }
    if(velaActive&&!document.documentElement.classList.contains('modern-on')){
      if(!parked&&!drag){
        auto+=dt;
        const m=dt*60;
        yaw+=vx*m;tilt-=vy*m;phi+=vx*m*.41;
        vy*=Math.pow(.935,m);vx*=Math.pow(.935,m);dirty=true;
      }
      if(dirty&&(now-lastDraw>=30||parked||drag)){paint();lastDraw=now}
      more=more||dirty||(!parked&&!drag);
    }
    if(more)startFrame();
  }
  function startFrame(){if(!raf&&!document.hidden)raf=requestAnimationFrame(animate)}
  reduced.addEventListener('change',()=>{
    parked=reduced.matches;spinState();layout();
    if(parked){camera.style.removeProperty('--x');camera.style.removeProperty('--y')}
  });
  window.addEventListener('resize',()=>{fit();startFrame()});
  fit();paint();spinState();layout();

  // Original quiet, slowly evolving four-chord loop. No audio until requested.
  const sound=$('.sound'), soundText=$('.soundText'), menuSound=$('.menuSound');
  let ac,bus,delay,loop,playing=false,beat=0;
  const chords=[[146.83,220,277.18,329.63,369.99],[123.47,185,220,293.66,369.99],[98,146.83,220,246.94,369.99],[110,164.81,220,277.18,329.63]];
  function voice(hz,start,length,gain,attack){
    const g=ac.createGain(),o=ac.createOscillator();
    o.type='sine';o.frequency.value=hz;
    g.gain.setValueAtTime(0,start);
    g.gain.linearRampToValueAtTime(gain,start+attack);
    g.gain.exponentialRampToValueAtTime(.0001,start+length);
    o.connect(g);g.connect(bus);g.connect(delay);o.start(start);o.stop(start+length+.05);
    o.onended=()=>{o.disconnect();g.disconnect()};
  }
  function bar(){
    const chord=chords[beat++%4],now=ac.currentTime+.05;
    chord.forEach((hz,index)=>{
      voice(hz,now,14,.077-index*.009,2.8);
      voice(hz*1.002,now+.03,14,.037,3.8);
    });
    [0,2,4,3].forEach((j,i)=>voice(chord[(j+beat)%5]*2,now+[.02,1.7,3.99,5.6][i],4,.029,.045));
  }
  function setSound(on){
    clearInterval(loop);
    playing=on;
    for(const b of [sound,menuSound])b.setAttribute('aria-pressed',String(on));
    soundText.textContent=menuSound.textContent=on?'Sound on':'Sound off';
    if(on){
      ac.resume().catch(()=>{setSound(false);soundText.textContent=menuSound.textContent='Unavailable'});
      bus.gain.cancelScheduledValues(ac.currentTime);bus.gain.setTargetAtTime(.38,ac.currentTime,.25);
      bar();loop=setInterval(bar,7600);
    }else if(ac){
      bus.gain.cancelScheduledValues(ac.currentTime);bus.gain.setTargetAtTime(0,ac.currentTime,.1);
      const old=ac;ac=null;setTimeout(()=>old.close(),490);
    }
  }
  sound.onclick=()=>{
    try{
      if(!ac){
        const AudioEngine=window.AudioContext||window.webkitAudioContext;
        ac=new AudioEngine();
        bus=ac.createGain();bus.gain.value=0;bus.connect(ac.destination);
        delay=ac.createDelay(2);delay.delayTime.value=.63;
        const echo=ac.createGain();echo.gain.value=.29;
        delay.connect(echo);echo.connect(delay);echo.connect(bus);
      }
      setSound(!playing);
    }catch{soundText.textContent=menuSound.textContent='Unavailable';sound.setAttribute('aria-label','Audio unavailable')}
  };
  menuSound.onclick=()=>sound.click();
  // Lets the sound carry over when the look changes. If the browser wants a tap first, it simply stays off.
  window.velitaSound={
    get on(){return playing},
    set(on){
      if(on!==playing)sound.click();
      if(on)setTimeout(()=>{if(playing&&ac&&ac.state!=='running')setSound(false)},500);
    }
  };
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden){startFrame();tick()}
    if(playing&&ac){if(document.hidden)ac.suspend();else ac.resume()}
  });
})();
