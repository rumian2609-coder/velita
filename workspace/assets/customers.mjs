import {customerRules} from './customer-rules.mjs?v=1'

// The Customers page: logins, demo websites and the notes customers leave.
export function customersPage(ui,store,uid){
 const {esc,icon,heading,show,formButtons,notify,render,sidebar,modal,showing}=ui
 const minute=6e4,hour=36e5,day=864e5
 const rulesPage='https://console.firebase.google.com/project/velita-1d360/firestore/rules'
 const mostHtml=900000
 let list=[],picked=null,filter='open',opened=false,reveal=false
 let state='loading',loading=null,busy=false,seenHere=new Set(),readTimer,changes=0
 const pages=new Map()
 const current=()=>list.find(c=>c.id===picked)||list[0]
 const fresh=c=>c.notes.filter(n=>!n.read&&!n.done).length
 const freshTotal=()=>list.reduce((sum,c)=>sum+fresh(c),0)
 const isNew=n=>!n.done&&(!n.read||seenHere.has(n.id))
 const count=(n,word)=>`${n} ${word}${n===1?'':'s'}`
 const stamp=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
 function ago(t){
  const d=Date.now()-t
  if(d<2*minute)return 'just now'
  if(d<hour)return Math.round(d/minute)+' minutes ago'
  if(d<day){const h=Math.round(d/hour);return h===1?'1 hour ago':h+' hours ago'}
  return d<2*day?'yesterday':Math.floor(d/day)+' days ago'
 }
 const newPin=()=>{let p;do p=String(crypto.getRandomValues(new Uint32Array(1))[0]%10000).padStart(4,'0');while(/^(\d)\1+$/.test(p));return p}
 const slug=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,30)
 const initials=c=>esc(c.name.split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase())
 const tags={Change:'Change this',Like:'I like this',Question:'Question'}
 const status=c=>!c.active?'Access paused':!c.site?'No website yet':c.seen?'Opened '+ago(c.seen):'Not opened yet'
 const act=(name,label,cls='secondary',extra='')=>`<button type="button" class="${cls}" data-cust="${name}" ${extra}>${label}</button>`

 // An uploaded page gets a sandbox, so its code can't reach this workspace.
 async function fill(place,c,title){
  const f=document.createElement('iframe')
  f.title=title
  if(c.site.type==='link'){
   f.sandbox='allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox'
   f.src=c.site.url
  }else{
   const key=c.id+c.site.rev
   try{
    if(!pages.has(key))pages.set(key,URL.createObjectURL(new Blob([await store.html(c.id)],{type:'text/html;charset=utf-8'})))
   }catch{if(place.isConnected)place.insertAdjacentHTML('afterbegin','<p class="noload">Couldn’t load this website. Check your connection.</p>');return}
   f.sandbox='allow-scripts allow-forms allow-popups'
   f.src=pages.get(key)
  }
  if(place.isConnected)place.prepend(f)
  return f
 }
 function noteRow(n){
  return `<li class="${n.done?'finished':''}"><button type="button" class="tick" data-cust="tick" data-id="${esc(n.id)}" aria-pressed="${!!n.done}" aria-label="Done: ${esc(n.text)}"><span>${icon('check',13)}</span></button>
  <div><p>${esc(n.text)}</p><small><b class="tag is-${n.tag.toLowerCase()}">${tags[n.tag]}</b>${stamp.format(n.at)}${isNew(n)?' <em>New</em>':''}</small></div></li>`
 }
 function notesList(c){
  const shown=c.notes.filter(n=>filter==='all'||!!n.done===(filter==='done'))
  return shown.map(n=>noteRow(n)).join('')||`<li class="none">${!c.notes.length?`When ${esc(c.name)} leaves a note on their demo, it shows here.`:filter==='done'?'Nothing ticked off yet.':'All done. Nothing left to look at.'}</li>`
 }
 const person=p=>`<span class="avatar">${initials(p)}</span><span><b>${esc(p.name)}</b><small>${status(p)}</small></span>${fresh(p)?`<i class="fresh" aria-label="${count(fresh(p),'new note')}">${fresh(p)}</i>`:''}`
 const summary=()=>count(list.length,'customer')+(freshTotal()?` <i class="divider"></i> ${count(freshTotal(),'new note')}`:'')
 function detail(c){
  return `<div class="who"><button type="button" class="icon back" data-cust="list" aria-label="All customers">${icon('left',19)}</button>
   <div><h2>${esc(c.name)}</h2><p class="sub">${status(c)}</p></div>
   <div class="who-acts">${act('edit',icon('edit',16)+'Edit')}${c.site?act('view',icon('eye',17)+'View site','primary'):''}</div></div>
  ${c.site?`<div class="shot"><button type="button" data-cust="view" aria-label="View ${esc(c.name)} website"></button></div>`
   :`<div class="shot vacant"><p>No website yet.<br>Add one when the first version is ready.</p>${act('edit',icon('plus',16)+'Add website')}</div>`}
  <div class="pair">${pair(c)}</div>`
 }
 function pair(c){
  const open=c.notes.filter(n=>!n.done).length
  return `<section class="card box"><div class="capline"><h2>Notes</h2><div class="seg" role="group" aria-label="Show notes">${[['open','Open'+(open?' '+open:'')],['done','Done'],['all','All']].map(([k,l])=>`<button type="button" data-cust="filter" data-id="${k}" aria-pressed="${filter===k}">${l}</button>`).join('')}</div></div>
   <ul class="cnotes">${notesList(c)}</ul></section>
  <section class="card box"><h2>Their login</h2>
   <dl><div><dt>Username</dt><dd>${esc(c.username)}</dd></div>
   <div><dt>PIN</dt><dd><button type="button" class="pin" data-cust="reveal" aria-label="${reveal?'Hide':'Show'} PIN">${reveal?c.pin:'••••'}${icon('eye',16)}</button></dd></div>
   <div><dt>Website</dt><dd>${!c.site?'None yet':c.site.type==='link'?`<a href="${esc(c.site.url)}" target="_blank" rel="noopener noreferrer">${esc(c.site.url.replace(/^https?:\/\/(www\.)?/,''))}</a>`:esc(c.site.name)}</dd></div></dl>
   <label class="access"><input type="checkbox" data-cust-access ${c.active?'checked':''}><span>${esc(c.name)} can log in</span></label>
   ${act('invite',icon('copy',16)+'Copy invite','secondary wide',c.site&&c.active?'':'disabled')}</section>`
 }
 const box=(title,text,action)=>`<section class="card blank"><span class="blank-icon">${icon('customers',25)}</span><h2>${title}</h2><p>${text}</p>${action}</section>`
 const setup=()=>`<section class="card setup"><h2>One step to switch this on</h2>
  <p>Firebase needs to allow customer logins. You add these rules once, and everything already there stays as it is.</p>
  <ol><li><span>Copy the rules.</span>${act('rules',icon('copy',16)+'Copy rules')}</li>
  <li><span>Open your Firebase rules.</span><a class="secondary" href="${rulesPage}" target="_blank" rel="noopener noreferrer">Open Firebase ${icon('out',15)}</a></li>
  <li><span>Paste them just above the last two lines that hold only a <code>}</code>, then press Publish.</span></li>
  <li><span>Come back and check. New rules can take a minute.</span>${act('retry','Check again','primary')}</li></ol></section>`
 function page(){
  if(state==='loading')return heading('Your <em>customers</em>')+'<p class="empty">Loading your customers…</p>'
  if(state==='setup')return heading('Your <em>customers</em>')+setup()
  if(state==='error')return heading('Your <em>customers</em>')+box('Couldn’t load customers','Check your connection, then try again.',act('retry','Try again','primary'))
  const c=current()
  return heading('Your <em>customers</em>',list.length?summary():'',act('add',icon('plus',17)+'Add customer','primary'))+
  (c?`<div class="crm${opened?' opened':''}"><ul class="people">${list.map(p=>`<li><button type="button" data-cust="pick" data-id="${p.id}" ${p===c?'aria-current="true"':''}>${person(p)}</button></li>`).join('')}</ul>
  <div class="person">${detail(c)}</div></div>`
  :box('No customers yet','Add a customer to give them a login and a demo website.',act('sample','Add the sample flower shop')))
 }
 // Draw the page again and put the keyboard back where it was.
 const focus=selector=>selector&&document.querySelector(selector)?.focus({preventScroll:true})
 function draw(selector){if(!showing()){sidebar();return}render();sidebar();focus(selector)}
 // Notes and login only, so the preview above does not reload.
 function drawPair(selector){const el=document.querySelector('.pair');if(!el||!showing())return draw(selector);el.innerHTML=pair(current());drawCounts();focus(selector)}
 function drawCounts(){
  sidebar()
  document.querySelectorAll('.people [data-id]').forEach(b=>{const c=list.find(c=>c.id===b.dataset.id);if(c)b.innerHTML=person(c)})
  const sub=document.querySelector('.heading .sub');if(sub&&showing())sub.innerHTML=summary()
  const now=document.querySelector('.who .sub');if(now&&current())now.textContent=status(current())
 }

 // Preview: a desktop-size page scaled into the card.
 const fit=new ResizeObserver(all=>all.forEach(x=>x.target.style.setProperty('--s',x.contentRect.width/1360)))
 async function ready(){
  fit.disconnect()
  clearTimeout(readTimer)
  if(state==='loading'){load();return}
  if(state!=='ready'||!list.length)return
  const shot=document.querySelector('.shot:not(.vacant)'),c=current()
  if(document.querySelector('.person')?.offsetParent)readTimer=setTimeout(()=>markRead(c),4000)
  if(!shot)return
  fit.observe(shot)
  const f=await fill(shot,c,c.name+' website preview')
  if(f){f.tabIndex=-1;f.setAttribute('aria-hidden','true')}
 }
 // Seen notes stop counting as new, but keep their label until the next visit.
 async function markRead(c){
  const unread=c.notes.filter(n=>!n.read)
  if(!unread.length||!showing()||document.hidden)return
  changes++
  unread.forEach(n=>{n.read=true;seenHere.add(n.id)})
  drawCounts()
  try{await store.setNotes(c.id,unread.map(n=>n.id),{read:true})}catch{unread.forEach(n=>n.read=false)}
 }
 function load(){
  loading??=(async()=>{
   const before=JSON.stringify(list),was=state,mine=changes
   try{
    const next=await store.load()
    if(busy||mine!==changes)return // older than what is on screen
    list=next;state='ready'
   }catch(err){
    if(state==='ready')return // keep what is on screen and try again later
    state=err.code==='permission-denied'?'setup':'error'
   }
   if(state===was&&before===JSON.stringify(list))return
   if(!view.hidden){float();sidebar();return}
   if(was==='ready'&&showing()&&sites(before)===sites(JSON.stringify(list)))drawPair()
   else if(!modal.open)draw()
   else sidebar()
  })().finally(()=>{loading=null})
  return loading
 }
 // Customers come and go rarely. Only then is the whole page drawn again.
 const sites=json=>JSON.stringify(JSON.parse(json).map(c=>[c.id,c.name,c.site,c.active]))
 function refresh(){if(!busy&&!modal.open&&!document.hidden&&state!=='setup')load()}
 // Show a change straight away, and take it back if it could not be saved.
 async function change(apply,save,undo,selector,redraw=drawPair){
  busy=true;changes++;apply();redraw(selector)
  try{await save();return true}
  catch{undo();redraw(selector);notify('Not saved. Check your connection and try again.');return false}
  finally{busy=false}
 }

 // Add and edit
 let draftSite=null
 function editor(c,seed){
  draftSite=c?.site||null
  const type=(c?.site||seed)?.url?'link':'file'
  show(c?'Edit '+esc(c.name):'Add customer',`<form data-form="customer" data-id="${c?.id||''}" novalidate>
   <label>Customer or business name<input name="name" maxlength="60" autofocus autocomplete="off" value="${esc((c||seed)?.name||'')}"></label>
   <div class="fields"><label>Username<input name="username" maxlength="30" autocapitalize="none" autocomplete="off" spellcheck="false" value="${esc((c||seed)?.username||'')}"></label>
   <label>PIN<span class="pinline"><input name="pin" inputmode="numeric" maxlength="4" autocomplete="off" value="${c?.pin||newPin()}"><button type="button" class="icon" data-cust="pin" aria-label="Make a new PIN" title="New PIN">${icon('reset',16)}</button></span></label></div>
   <fieldset class="source"><legend>Demo website</legend><div class="seg">${[['file','Upload a file'],['link','Web address']].map(([k,l])=>`<label><input type="radio" name="type" value="${k}" ${type===k?'checked':''}><span>${l}</span></label>`).join('')}</div>
   <label class="drop" data-for="file" ${type==='file'?'':'hidden'}><input type="file" name="file" accept=".html,.htm,text/html">${icon('up',18)}<span id="fileName">${c?.site&&c.site.type!=='link'?esc(c.site.name)+' · choose another':'Choose an HTML file, or add it later'}</span></label>
   <label data-for="link" ${type==='link'?'':'hidden'}><input name="url" inputmode="url" autocapitalize="none" spellcheck="false" aria-label="Web address" placeholder="https://" value="${esc((c?.site||seed)?.url||'')}"></label></fieldset>
   <p class="formerror" role="alert"></p>
   ${c?`<div class="form-split">${act('remove','Remove customer','textlink danger')}${formButtons('Save')}</div>`:formButtons('Add customer')}</form>`)
 }
 function fail(form,text,field){form.querySelector('.formerror').textContent=text;if(field)form.elements[field].focus()}
 async function submit(form){
  if(busy)return
  const v=n=>form.elements[n].value.trim(),old=list.find(c=>c.id===form.dataset.id)
  const name=v('name'),username=v('username').toLowerCase(),pin=v('pin')
  if(!name)return fail(form,'Add the customer’s name.','name')
  if(v('type')==='file'&&form.elements.file.dataset.wait)return
  if(!/^[a-z0-9][a-z0-9-]*$/.test(username))return fail(form,'Use letters, numbers and dashes for the username.','username')
  if(list.some(c=>c!==old&&c.username===username))return fail(form,'Another customer already has this username.','username')
  if(!/^\d{4}$/.test(pin))return fail(form,'The PIN needs 4 numbers.','pin')
  let site=draftSite
  if(v('type')==='link'){
   let url=v('url');site=null
   if(url){
    if(!/^[a-z]+:/i.test(url))url='https://'+url
    try{const u=new URL(url);if(u.protocol!=='https:'||!u.hostname.includes('.'))throw 0;site={type:'link',url:u.href}}catch{return fail(form,'Enter a full address that starts with https://','url')}
   }
  }else if(site?.type==='link')site=null
  const button=form.querySelector('[type=submit]')
  button.disabled=busy=true;changes++;fail(form,'')
  try{
   const id=await store.save({name,username,pin,site},old)
   picked=id;opened=true
   if(!old)filter='open'
   list=await store.load().catch(()=>list)
  }catch{
   button.disabled=false
   return fail(form,'Not saved. Check your connection and try again.')
  }finally{busy=false}
  modal.close();draw(old?'[data-cust=edit]':'.who [data-cust=view]')
  notify(old?'Customer saved':esc(name)+' added')
 }
 function invite(c){
  return `Hi ${c.name},\n\nYour demo website is ready to look at.\n\nOpen: https://www.velita.co/#demo\nUsername: ${c.username}\nPIN: ${c.pin}\n\nYou can leave notes on it with the small Velita window in the corner.\n\nVelita`
 }

 // View the site at full size, with the customer's notes beside it.
 const view=document.createElement('div')
 view.className='siteview';view.hidden=true;view.setAttribute('role','dialog');view.setAttribute('aria-modal','true')
 let showNotes=true
 function float(){
  const c=current(),open=c.notes.filter(n=>!n.done)
  view.querySelector('.float').innerHTML=`<div class="float-top"><b>Velita</b><span>${esc(c.name)}</span></div>
  <div class="acts">${act('close',icon('left',17)+'Workspace','')}${act('phone',icon('phone',17)+'Phone','phonebtn',`aria-pressed="${view.dataset.size==='phone'}"`)}${act('notes',icon('notes',17)+'Notes'+(open.length?' '+open.length:''),'',`aria-expanded="${showNotes}"`)}</div>
  ${showNotes?`<ul class="cnotes">${c.notes.length?[...open,...c.notes.filter(n=>n.done)].map(n=>noteRow(n)).join(''):'<li class="none">No notes from this customer yet.</li>'}</ul>`:''}`
 }
 function openView(){
  const c=current()
  view.dataset.size='full';showNotes=innerWidth>700&&c.notes.length>0
  view.setAttribute('aria-label',c.name+' website')
  seenHere=new Set([...seenHere,...c.notes.filter(n=>!n.read).map(n=>n.id)]);readTimer=setTimeout(()=>markRead(c),4000)
  view.innerHTML='<div class="float"></div>'
  view.hidden=false;document.body.classList.add('viewing');float();fill(view,c,c.name+' website')
  document.querySelector('#page').inert=document.querySelector('#rail').inert=true
  view.querySelector('[data-cust=close]').focus()
 }
 function closeView(){
  if(view.hidden)return
  view.hidden=true;view.replaceChildren();document.body.classList.remove('viewing');document.querySelector('#page').inert=false
  drawPair('.who [data-cust=view]')
 }
 document.body.append(view)

 const does={
  add:()=>editor(),edit:()=>editor(current()),
  pick:id=>{picked=id;opened=true;filter='open';reveal=false;seenHere.clear();draw(`[data-cust=pick][data-id="${id}"]`);if(innerWidth<=960)scrollTo(0,0)},
  list:()=>{opened=false;draw(`[data-cust=pick][data-id="${picked}"]`)},
  view:openView,close:closeView,
  phone:()=>{view.dataset.size=view.dataset.size==='phone'?'full':'phone';float();view.querySelector('[data-cust=phone]').focus()},
  notes:()=>{showNotes=!showNotes;float();view.querySelector('[data-cust=notes]').focus()},
  filter:id=>{filter=id;drawPair(`[data-cust=filter][data-id=${id}]`)},
  reveal:()=>{reveal=!reveal;drawPair('.pin')},
  tick:id=>{
   const c=current(),n=c.notes.find(n=>n.id===id),was={done:n.done,read:n.read}
   const redraw=()=>{
    if(!view.hidden){float();view.querySelector(`[data-id="${CSS.escape(id)}"]`)?.focus();return}
    drawPair();focus(document.querySelector('.person .tick')?'.person .tick':'[data-cust=filter][aria-pressed=true]')
   }
   if(!busy)change(()=>{n.done=!n.done;n.read=true},()=>store.setNotes(c.id,[id],{done:n.done,read:true}),()=>Object.assign(n,was),'',redraw)
  },
  pin:()=>{modal.querySelector('[name=pin]').value=newPin()},
  invite:async()=>{
   const text=invite(current())
   try{await navigator.clipboard.writeText(text);notify('Invite copied')}
   catch{show('Invite',`<label>Copy this message<textarea rows="11" readonly autofocus>${esc(text)}</textarea></label>`);modal.querySelector('textarea').select()}
  },
  remove:()=>{const c=current();show('Remove '+esc(c.name)+'?',`<div class="about"><p>Their login stops working, and their website and notes are deleted. To keep everything and only stop the login, turn off “can log in” instead.</p><div class="form-buttons"><button type="button" class="secondary" data-action="close" autofocus>Keep customer</button>${act('removeNow','Remove','primary')}</div></div>`)},
  removeNow:async()=>{
   const c=current()
   if(busy)return
   busy=true;changes++;modal.querySelectorAll('button').forEach(b=>b.disabled=true)
   try{await store.remove(c)}
   catch{modal.close();notify('Not fully removed. Try again.');return}
   finally{busy=false}
   list=list.filter(x=>x!==c);picked=null;opened=false;modal.close();draw('[data-cust=add]');notify(esc(c.name)+' removed')
  },
  sample:()=>editor(null,{name:'Madelief',username:'madelief',url:'https://www.velita.co/demos/madelief.html'}),
  retry:async()=>{state='loading';draw();await load()},
  rules:async()=>{
   const text=customerRules(uid)
   try{await navigator.clipboard.writeText(text);notify('Rules copied')}
   catch{show('Copy the rules',`<label>Firestore rules<textarea rows="11" readonly autofocus>${esc(text)}</textarea></label>`);modal.querySelector('textarea').select()}
  }
 }
 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-cust]')
  if(b&&!b.disabled)does[b.dataset.cust]?.(b.dataset.id)
 })
 document.addEventListener('change',async e=>{
  const el=e.target
  if(el.matches('[data-cust-access]')){const c=current(),on=el.checked;if(await change(()=>{c.active=on},()=>store.setActive(c.id,on),()=>{c.active=!on},'[data-cust-access]'))notify(on?'Login is on':'Login paused')}
  if(el.name==='type'&&el.closest('[data-form=customer]'))modal.querySelectorAll('[data-for]').forEach(x=>x.hidden=x.dataset.for!==el.value)
  if(el.name==='file'&&el.closest('[data-form=customer]')){
   const file=el.files[0],form=el.form
   if(!file)return
   if(!/\.html?$/i.test(file.name))return fail(form,'Choose an HTML file.','file')
   if(file.size>mostHtml)return fail(form,'This file is too big. Keep it under 900 KB, or use a web address.','file')
   el.dataset.wait='1'
   const html=await file.text()
   delete el.dataset.wait
   if(new Blob([html]).size>mostHtml)return fail(form,'This file is too big. Keep it under 900 KB, or use a web address.','file')
   draftSite={type:'file',name:file.name,html}
   form.querySelector('.formerror').textContent='';form.querySelector('#fileName').textContent=file.name+' · ready'
  }
 })
 document.addEventListener('input',e=>{
  const form=e.target.closest('[data-form=customer]');if(!form)return
  const {name,username,pin}=form.elements
  if(e.target===username)username.dataset.typed='1'
  if(e.target===name&&!form.dataset.id&&!username.dataset.typed)username.value=slug(name.value)
  if(e.target===pin)pin.value=pin.value.replace(/\D/g,'')
 })
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!view.hidden)closeView()})
 return {page,ready,submit,freshTotal,refresh}
}
