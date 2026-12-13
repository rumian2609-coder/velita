(() => {
  const section = document.querySelector('#studio');
  const tabs = [...section.querySelectorAll('[role=tab]')];
  const parts = tabs.map(button => document.getElementById(button.getAttribute('aria-controls')));
  const strip = section.querySelector('.chapters');
  const model = section.querySelector('.model');
  const display = section.querySelector('.exhibit');
  const split = section.querySelector('.layer-btn');
  const colors = section.querySelector('.choices');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = matchMedia('(hover: hover) and (pointer: fine)');
  let selected = 0, separated = false;
  function fit() {
    const b = tabs[selected];
    strip.style.setProperty('--pos',b.offsetLeft + 'px');
    strip.style.setProperty('--length',b.offsetWidth + 'px');
  }
  function compose(open){
    separated=open;
    section.classList.toggle('open',open);
    model.setAttribute('aria-expanded',String(open));
    split.setAttribute('aria-expanded',String(open));
    model.setAttribute('aria-label',open?'Bring the icon layers together':'Separate the icon layers');
    split.querySelector('span').textContent=open?'Reassemble':'Explore layers';
  }
  function select(index, focus=false) {
    selected=index;
    section.dataset.part=index;
    tabs.forEach((tab,i)=>{
      tab.setAttribute('aria-selected',String(index===i));
      tab.tabIndex=index===i?0:-1;
      parts[i].hidden=i!==index;
    });
    split.hidden=index===2;
    colors.hidden=index!==2;
    compose(index===1);
    fit();
    if(focus) tabs[index].focus({preventScroll:true});
  }
  tabs.forEach((tab,index)=>{
    tab.addEventListener('click',()=>select(index));
    tab.addEventListener('keydown',e=>{
      const target = {ArrowRight:(index+1)%3,ArrowLeft:(index+2)%3,Home:0,End:2}[e.key];
      if (target!==undefined) {e.preventDefault();select(target,true)}
    });
  });
  [split,model].forEach(b=>b.addEventListener('click',()=>{
    if(selected===0&&!separated) select(1);
    else compose(!separated);
  }));
  [...colors.querySelectorAll('button')].forEach(button=>{
    button.addEventListener('click',()=>{
      section.dataset.finish=button.dataset.color;
      colors.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      colors.querySelector('span').textContent=button.title;
      if(separated)compose(false);
    });
  });
  let frame=0, tiltX=0, tiltY=0;
  function tilt(x,y){
    tiltX=x;tiltY=y;
    if(frame)return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      display.style.setProperty('--rx', -9*tiltY + 'deg');
      display.style.setProperty('--ry', 15*tiltX + 'deg');
      display.style.setProperty('--dx', (48+tiltX*75) + '%');
      display.style.setProperty('--dy', (30+tiltY*85) + '%');
    });
  }
  display.addEventListener('pointermove',e=>{
    if(motion.matches||!pointer.matches||e.pointerType!=='mouse')return;
    const rect=display.getBoundingClientRect();
    tilt((e.clientX-rect.left)/rect.width-.5,(e.clientY-rect.top)/rect.height-.5);
  });
  display.addEventListener('pointerleave',()=>tilt(0,0));
  fit();
  document.fonts.ready.then(fit);
  window.addEventListener('resize',fit);
  if('IntersectionObserver' in window){
    const show = new IntersectionObserver(items=>{
      if(!items[0].isIntersecting)return;
      section.classList.add('presented');
      show.disconnect();
    },{threshold:.12});
    show.observe(section);
  }else section.classList.add('presented');
})();
