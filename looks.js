/* Two looks. Classic is this page. Modern lives in /modern/ and is shown over it in a frame, so switching keeps your place.
   A sheet of copper slides over the screen, the looks change places behind it, and it slides away.
   The two talk through messages: Modern says when it is ready, awake or wants to switch, and is told to wake or sleep. */
(() => {
  'use strict';
  const $=sel=>document.querySelector(sel);
  const root=document.documentElement, frame=$('#modern'), over=$('#over'), sheet=$('#sheet'), button=$('#toModern');
  const classic=[$('#mast'),$('#main'),$('#contact')];
  const parts=['home','work','demo','studio','contact'].map(id=>document.getElementById(id));
  const calm=matchMedia('(prefers-reduced-motion: reduce)');
  const remember=look=>{try{localStorage.setItem('velita-look',look)}catch{}};
  const tell=message=>frame.contentWindow.postMessage(message,location.origin);
  const here=()=>{let at='home';for(const part of parts)if(part.getBoundingClientRect().top<=innerHeight*.45)at=part.id;return at};
  let look='classic',busy=false,when={};

  // Modern is light, so it is fetched as soon as this page has nothing else to do. Its films wait until it is shown.
  function load(){if(!frame.getAttribute('src'))frame.src='modern/?v=7015d673e6';sheet.classList.add('near')}
  for(const type of ['pointerenter','touchstart','focus'])button.addEventListener(type,load,{passive:true});
  if(!navigator.connection?.saveData)addEventListener('load',()=>setTimeout(()=>(window.requestIdleCallback??setTimeout)(load),2500));
  const heard={},hear=name=>heard[name]??=new Promise(done=>{when[name]=done});
  const within=(promise,ms)=>Promise.race([promise,new Promise((_,late)=>setTimeout(late,ms,Error('Modern did not load')))]);
  const wait=n=>new Promise(done=>requestAnimationFrame(()=>n>1?wait(n-1).then(done):done()));

  // The sheet only ever moves as a whole, which the graphics card does by itself, however busy the page is.
  const slide=async(from,to,duration,easing)=>{
    if(calm.matches)return;
    sheet.classList.add('near');
    const move=sheet.animate({transform:[`translateY(${from}%)`,`translateY(${to}%)`]},{duration,easing,fill:'forwards'});
    await move.finished;
    if(to)move.cancel();
  };
  const cover=from=>slide(from,0,460,'cubic-bezier(.55,0,.25,1)');
  const uncover=to=>slide(0,to,600,'cubic-bezier(.6,0,.2,1)');

  async function toModern(first){
    if(busy||look==='modern')return;
    busy=true;load();
    const sound=!!window.velitaSound?.on,place=first?location.hash.slice(1):here(),covered=first?0:cover(100);
    try{
      await within(Promise.all([hear('ready'),covered]),first?6000:9000);
      if($('#mast').classList.contains('expanded'))$('#toggle').click();
      over.classList.add('shown');
      heard.awake=null;const awake=hear('awake');
      tell({velita:'wake',at:parts.some(p=>p.id===place)?place:'home',sound,safe:parseFloat(getComputedStyle(sheet).scrollMarginBottom)||0});
      await within(awake,4000);
      if(sound)window.velitaSound.set(false);
      look='modern';root.classList.add('modern-on');classic.forEach(el=>{el.inert=true});
      remember('modern');if(!frame.inert)frame.focus();
      if(!first){await wait(3);await uncover(-100)}
    }catch{over.classList.remove('shown');tell({velita:'sleep'});if(!first){await covered;await uncover(100)}}
    root.classList.remove('modern-first');busy=false;
  }
  async function toClassic({at,sound}){
    if(busy||look==='classic')return;
    busy=true;load();
    await cover(-100);
    look='classic';root.classList.remove('modern-on');classic.forEach(el=>{el.inert=false});
    const part=document.getElementById(at);
    scrollTo({top:!part||at==='home'?0:part.getBoundingClientRect().top+scrollY,behavior:'instant'});
    over.classList.remove('shown');tell({velita:'sleep'});if(sound)window.velitaSound?.set(true);
    dispatchEvent(new Event('resize'));
    remember('classic');button.focus({preventScroll:true});
    if(!calm.matches){await wait(3);await uncover(100)}
    busy=false;
  }
  button.onclick=()=>toModern();
  addEventListener('message',e=>{
    if(e.origin!==location.origin||e.source!==frame.contentWindow||!e.data?.velita)return;
    if(e.data.velita==='classic')toClassic(e.data);
    else{hear(e.data.velita);when[e.data.velita]()}
  });
  if(root.classList.contains('modern-first'))toModern(true);
})();
