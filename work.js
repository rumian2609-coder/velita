(() => {
 'use strict';
 const q=s=>document.querySelector(s), qa=s=>Array.from(document.querySelectorAll(s));
 const panels=qa('.detail'), board=q('.d2 .board');
 function update(){window.dispatchEvent(new Event('resize'))}
 function dismiss(){panels.forEach(d=>{if(d.open)d.close()})}
 qa('[data-show]').forEach(btn=>btn.onclick=()=>{
   dismiss();
   const panel=panels[Number(btn.dataset.show)];
   panel.showModal(); panel.scrollTop=0; update();
 });
 panels.forEach(d=>{
   d.querySelector('.exit').onclick=()=>d.close();
   d.onclose=()=>{
     if(d===panels[0] && q('#vela').width){
       const pic=q('#still').getContext('2d');
       pic.setTransform(1,0,0,1,0,0);pic.globalCompositeOperation='copy';
       pic.drawImage(q('#vela'),0,0,640,640);
     }
     update();
   };
   d.onclick=e=>{
     if(e.target!==d)return;
     const rect=d.getBoundingClientRect();
     if(e.clientX<rect.left||e.clientY<rect.top||e.clientX>rect.right||e.clientY>rect.bottom)d.close();
   };
 });
 drawVela(q('#still').getContext('2d'),640,.7,.52,.5,.2);
 // Keep both layouts on the same part of the drawing.
 const media=matchMedia('(prefers-reduced-motion: reduce)');
 const compare=q('#compare'), screen=q('#viewport');
 function compareAt(position,animate){
    compare.value=position;
    compare.setAttribute('aria-valuetext',position+'% drawing, '+(100-position)+'% illustration');
    screen.classList.toggle('slide',animate);
    screen.style.setProperty('--cut',position+'%');
    qa('[data-pos]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pos===String(position))));
 }
 compare.oninput=()=>compareAt(compare.value,false);
 qa('[data-pos]').forEach(b=>b.onclick=()=>compareAt(b.dataset.pos,true));
 qa('[data-view]').forEach(b=>b.onclick=()=>{
    screen.dataset.size=b.dataset.view;
    qa('[data-view]').forEach(o=>o.setAttribute('aria-pressed',String(o===b)));
 });
 compareAt(32,false);

 // The full board and the small card share the same temporary state.
 const initial=qa('.triptych .art2 [data-done]').map((row,id)=>({id,text:row.querySelector('span').textContent,done:row.dataset.done==='true'}));
 let tasks=initial.slice(),filter='all',serial=initial.length;
 const undo=[],rows=q('#rows'),input=q('#taskName'),thumb=q('.triptych .board');
 function remember(){
    undo.push({items:tasks,filter});if(undo.length>40)undo.shift();
 }
 function line(t,i,mini){
    const el=document.createElement(mini?'div':'button');
    el.className='task';el.dataset.key=t.id;
    el.setAttribute(mini?'data-done':'aria-pressed',String(t.done));
    const icon=document.createElement('i'),text=document.createElement('span'),index=document.createElement('small');
    text.textContent=t.text;index.textContent=String(i+1).padStart(2,'0');index.setAttribute('aria-hidden','true');
    el.append(icon,text,index);
    if(!mini)el.onclick=()=>{
      remember();let keyboard=el.matches(':focus-visible');
      tasks=tasks.map(o=>o.id===t.id?{...o,done:!o.done}:o);
      render(t.id);
      if(keyboard)(rows.querySelector('[data-key="'+t.id+'"]')||rows.querySelector('button')||q('#filters [aria-pressed=true]')).focus({preventScroll:true});
    };
    return el;
 }
 function render(changed){
    const done=tasks.filter(t=>t.done).length,open=tasks.length-done;
    const count=done+' / '+tasks.length,percent=100*done/tasks.length+'%';
    board.querySelector('output').textContent=count;
    q('#remaining').textContent=open===0?'All done':open+(open===1?' task left':' tasks left');
    for(const panel of [board,thumb])panel.querySelector('.track div').style.width=percent;
    thumb.querySelector('.dashline span').textContent=count;
    thumb.querySelectorAll('.task').forEach(el=>el.remove());
    tasks.slice(0,5).forEach((t,i)=>thumb.querySelector('.dashmain').append(line(t,i,true)));
    qa('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));
    q('#undo').disabled=undo.length===0;
    const previous=new Map([...rows.children].map(el=>[el.dataset.key,el.getBoundingClientRect().top]));
    const scroll=rows.scrollTop;
    rows.replaceChildren();
    tasks.forEach((t,i)=>{
      if(filter==='all'||(filter==='done')===t.done)rows.append(line(t,i,false));
    });
    if(!rows.children.length){
      const message=document.createElement('p');
      message.textContent=filter==='done'?'No completed tasks yet.':'Everything is done.';
      rows.append(message);
    }
    rows.scrollTop=scroll;
    if(!media.matches&&q('.d2').open && Element.prototype.animate){
      for(const el of rows.children){
        const was=previous.get(el.dataset.key),dy=was-el.getBoundingClientRect().top;
        if(was===undefined||Math.abs(dy)>1)el.animate([{opacity:was===undefined?0:.55,transform:'translateY('+(was===undefined?6:dy)+'px)'},{opacity:1,transform:'none'}],{duration:285,easing:'cubic-bezier(.18,.75,.28,1)'});
        else if(String(changed)===el.dataset.key)el.querySelector('i').animate([{scale:'.74'},{scale:'1.2'},{scale:'1'}],{duration:290});
      }
    }
 }
 qa('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;rows.scrollTop=0;render()});
 q('#addTask').onsubmit=e=>{
    e.preventDefault();const name=input.value.trim();
    if(!name){input.focus();return}
    remember();tasks=[{id:serial++,text:name,done:false},...tasks];
    if(filter==='done')filter='all';
    rows.scrollTop=0;input.value='';render();input.blur();
 };
 q('#undo').onclick=()=>{
    const old=undo.pop();if(!old)return;
    tasks=old.items;filter=old.filter;render();
 };
 q('#resetDemo').onclick=()=>{
    remember();tasks=initial.slice();filter='all';input.value='';rows.scrollTop=0;render();
 };
 render();

 // Project details stay in this tab and go into the email only on request.
 const dlg=q('#enquiry'),kind=q('#kind'),goal=q('#goal'),timing=q('#timing');
 const topics=[
  {question:'What should visitors be able to do?',placeholder:'For example, see our work and request a quote.',options:['Portfolio','Enquiry form','Booking','Multiple languages','Monthly care'],intro:'I’d like to discuss a website.'},
  {question:'What takes your team too long?',placeholder:'Tell us how you do it today and who’s involved.',options:['Dashboard','Client portal','Approvals','Automation','Integrations'],intro:'I’d like to discuss custom software.'},
  {question:'Which Velita site would you like us to look after?',placeholder:'Share your URL and the changes you have in mind.',options:['Content updates','New projects','Form checks','Small edits'],intro:'I’d like to discuss ongoing website care.'},
  {question:'What are you working on?',placeholder:'A few lines about the idea are enough.',options:['Website','Custom software','Ongoing support'],intro:'I’d like to explore a project with Velita.'}
 ];
 const briefs=topics.map(()=>({picks:new Set(),goal:'',timing:''}));
 let selected=3,body='',savedTimer;
 function draft(){
   const entry=briefs[selected];entry.goal=goal.value;entry.timing=timing.value;
   body=['Hi Velita,',topics[selected].intro,goal.value.trim(),entry.picks.size?'Here’s what I have in mind.\n'+[...entry.picks].map(o=>'• '+o).join('\n'):'',timing.value.trim()?'Timing and budget — '+timing.value.trim():''].filter(Boolean).join('\n\n');
   const subject='Project enquiry — '+['Website','Custom software','Website care','New project'][selected];
   // Browsers can truncate a textarea in the middle of a UTF-16 pair.
   const safeBody=body.replace(/[\uD800-\uDFFF]/gu, '\uFFFD');
   q('#compose').href='mailto:hello@velita.co?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(safeBody);
   q('#manual').value='';q('#manual').hidden=true;q('#copied').textContent='';
 }
 function setKind(i){
   selected=kind.selectedIndex=i;
   const topic=topics[i],data=briefs[i];
   q('#prompt').textContent=topic.question;goal.placeholder=topic.placeholder;
   goal.value=data.goal;timing.value=data.timing;q('#choices').replaceChildren();
   for(const option of topic.options){
     const chip=document.createElement('button');chip.type='button';chip.textContent=option;
     chip.setAttribute('aria-pressed',String(data.picks.has(option)));
     chip.onclick=()=>{
       if(data.picks.has(option))data.picks.delete(option);else data.picks.add(option);
       chip.setAttribute('aria-pressed',String(data.picks.has(option)));draft()
     };
     q('#choices').append(chip);
   }
   draft();
 }
 kind.onchange=()=>setKind(kind.selectedIndex);
 goal.oninput=timing.oninput=draft;
 qa('.brief').forEach(btn=>btn.onclick=()=>{
    dismiss();let i=Number(btn.dataset.kind);setKind(i===3?selected:i);dlg.showModal();dlg.scrollTop=0;
 });
 q('#copyBrief').onclick=async()=>{
   clearTimeout(savedTimer);
   try{
     await navigator.clipboard.writeText(body);
     q('#copied').textContent='Brief copied.';savedTimer=setTimeout(()=>q('#copied').textContent='',2800);
   }catch{
     const manual=q('#manual');manual.value=body;manual.hidden=false;manual.focus();manual.select();
     let ok=false;try{ok=document.execCommand('copy')}catch{}
     if(ok){q('#copyBrief').focus();manual.hidden=true}
     q('#copied').textContent=ok?'Brief copied.':'Select and copy your brief below.';
   }
 };
 q('#shut').onclick=()=>dlg.close();
 dlg.addEventListener('click',e=>{if(e.target===dlg&&e.clientX<dlg.getBoundingClientRect().left)dlg.close()});
 dlg.addEventListener('close',update);
 // Expand a gallery tile from its own on-screen position.
 qa('.triptych button[data-show]').forEach(b=>b.addEventListener('click',()=>{
   const panel=panels[Number(b.dataset.show)];if(media.matches||!panel.open||!panel.animate)return;
   const first=b.closest('article').querySelector('.visual').getBoundingClientRect(),last=panel.getBoundingClientRect();
   const dx=first.x+first.width/2-(last.x+last.width/2),dy=first.y+first.height/2-(last.y+last.height/2);
   if(Math.abs(dy)>innerHeight)return;
   const scale=Math.max(.37,Math.min(.91,first.width/last.width));
   panel.animate([{opacity:.48,transform:'translate('+dx+'px,'+dy+'px) scale('+scale+')',borderRadius:'18px'},{opacity:1,transform:'translate(0,0) scale(1)',borderRadius:0}],{duration:500,easing:'cubic-bezier(.19,.86,.26,1)'});
 }));

 // Pointer tilt is local to the selected gallery tile.
 qa('.triptych article').forEach(card=>{
   const frame=card.querySelector('.visual');
   card.addEventListener('pointermove',e=>{
     if(media.matches||e.pointerType!=='mouse')return;
     const r=frame.getBoundingClientRect(),a=(e.clientX-r.left)/r.width,b=Math.min(1,(e.clientY-r.top)/r.height);
     frame.style.cssText='--ax:'+((.5-b)*12)+'deg;--ay:'+((a-.5)*14)+'deg;--px:'+a*100+'%;--py:'+b*100+'%';
   },{passive:true});
   card.addEventListener('pointerleave',()=>frame.removeAttribute('style'));
 });
})();
