/* Two looks. Classic is this page. Modern lives in /modern/ and is shown over it in a frame, so switching keeps your place.
   The copper drop of Modern does the switching: it swells out of the switch until it fills the screen, the looks change places behind it, and it draws back.
   The two talk through messages. To Modern: enter, go (the looks have changed places) and sleep. From Modern: ready, covered, classic and gone. */
(() => {
  'use strict';
  const $=sel=>document.querySelector(sel);
  const root=document.documentElement, frame=$('#modern'), over=$('#over'), button=$('#toModern'), looks=button.parentNode;
  const classic=[$('#mast'),$('#main'),$('#contact')];
  const parts=['home','work','demo','studio','contact'].map(id=>document.getElementById(id));
  const remember=look=>{try{localStorage.setItem('velita-look',look)}catch{}};
  const tell=(name,more)=>frame.contentWindow.postMessage({velita:name,...more},location.origin);
  const here=()=>{let at='home';for(const part of parts)if(part.getBoundingClientRect().top<=innerHeight*.45)at=part.id;return at};
  const rest=ms=>new Promise(done=>setTimeout(done,ms));
  let look='classic',busy=false,when={};

  // Modern is light, so it is fetched as soon as this page has nothing else to do.
  function load(){if(!frame.getAttribute('src'))frame.src='modern/?v=df3df8c3a5'}
  for(const type of ['pointerenter','touchstart','focus'])button.addEventListener(type,load,{passive:true});
  if(!navigator.connection?.saveData)addEventListener('load',()=>setTimeout(()=>(window.requestIdleCallback??setTimeout)(load),2500));
  const heard={},hear=name=>heard[name]??=new Promise(done=>{when[name]=done});
  const next=name=>{heard[name]=null;return hear(name)};
  const within=(promise,ms)=>Promise.race([promise,new Promise((_,late)=>setTimeout(late,ms,Error('Modern did not answer')))]);
  const fade=async faint=>{over.classList.add('fades');over.getBoundingClientRect();over.classList.toggle('faint',faint);await rest(320);over.classList.remove('fades')};
  // where the button is, inside Modern's frame
  const spot=el=>{const b=el.getBoundingClientRect(),o=over.getBoundingClientRect();return{x:b.left+b.width/2-o.left,y:b.top+b.height/2-o.top}};

  async function toModern(first){
    if(busy||look==='modern')return;
    busy=true;load();button.setAttribute('aria-busy','true');
    const sound=!!window.velitaSound?.on,place=first?location.hash.slice(1):here();
    try{
      const {plain}=await within(hear('ready'),first?6000:9000);
      if($('#mast').classList.contains('expanded'))$('#toggle').click();
      over.classList.add('shown');over.classList.toggle('faint',!!plain&&!first);
      const covered=next('covered');
      tell('enter',{first:!!first,at:parts.some(p=>p.id===place)?place:'home',sound,safe:parseFloat(getComputedStyle(over).scrollMarginBottom)||0,...spot(button)});
      await within(covered,5000);
      if(plain&&!first)await fade(false);
      if(sound)window.velitaSound.set(false);
      look='modern';root.classList.add('modern-on');classic.forEach(el=>{el.inert=true});
      remember('modern');tell('go');if(!frame.inert)frame.focus();
    }catch{over.classList.remove('shown','faint');tell('sleep')}
    root.classList.remove('modern-first');button.removeAttribute('aria-busy');busy=false;
  }
  // Modern has already begun when it says so
  async function toClassic({at,sound,plain}){
    if(busy||look==='classic')return;
    busy=true;const covered=next('covered'),gone=next('gone');
    if(!plain)await within(covered,3000).catch(()=>{plain=true});
    look='classic';root.classList.add('turning');root.classList.remove('modern-on');classic.forEach(el=>{el.inert=false});
    const part=document.getElementById(at);
    scrollTo({top:!part||at==='home'?0:part.getBoundingClientRect().top+scrollY,behavior:'instant'});
    dispatchEvent(new Event('resize'));if(sound)window.velitaSound?.set(true);
    if(plain)await fade(true);
    else{tell('go',spot(looks.firstElementChild));await within(gone,3000).catch(()=>{});looks.classList.add('caught');setTimeout(()=>looks.classList.remove('caught'),600)}
    over.classList.remove('shown','faint');root.classList.remove('turning');tell('sleep');
    remember('classic');button.focus({preventScroll:true});busy=false;
  }
  button.onclick=()=>toModern();
  addEventListener('message',e=>{
    if(e.origin!==location.origin||e.source!==frame.contentWindow||!e.data?.velita)return;
    if(e.data.velita==='classic')toClassic(e.data);
    else{hear(e.data.velita);when[e.data.velita](e.data)}
  });
  if(root.classList.contains('modern-first'))toModern(true);
})();
