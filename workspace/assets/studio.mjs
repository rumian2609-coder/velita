import {createBackup,openBackup,parseBackup,planRestore,attachFiles,nextExpenseId} from './studio-restore.mjs?v=3';
import {parseCustomers,planCustomers,attachSites} from './customer-backup.mjs?v=1';
import {customersPage} from './customers.mjs?v=2';

export function mount(user,store,signOut,customerStore){
'use strict'
// Keep attachment edits in a draft until the parent expense is saved.
const financeDocs=(()=>{

 const types=['Invoice','Receipt','Credit note','Statement','Contract','Other']
 const accept='.pdf,.jpg,.jpeg,.png,.webp,.txt,.csv'
 const supported='PDF, JPG, PNG, WebP, TXT or CSV · Up to 20 MB each'
 const shapes={
  upload:'M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4M12 16V3m-5 5 5-5 5 5',
  download:'M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4M12 3v13m-5-5 5 5 5-5',
  remove:'M3 6h18M9 6V3h6v3m4 0-1.3 13q-.1 2-2 2H8q-1.6 0-1.8-2L5 6m5 4v7m4-7v7',
  paper:'M5 3a1 1 0 0 1 1-1h8l6 6v12a2 2 0 0 1-2 2H6a1 1 0 0 1-1-1ZM14 2v6h6M9 13h7m-7 4h5',
  clip:'M20 11l-9 9a5.7 5.7 0 0 1-8-8l9-9a4 4 0 0 1 6 6l-9 9a2 2 0 0 1-3-3l8-8',
  minus:'M5 12h14',back:'m15 6-6 6 6 6'
 }
 const glyph=(key,size=17)=>shapes[key]?`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${shapes[key]}"/></svg>`:icon(key,size)
 let draft=[], preview=null
 const entry=id=>expenses.flatMap(e=>e.attachments).find(d=>d.id===id)
 const expense=id=>expenses.find(e=>e.id===id)
 const extension=file=>file.name.split('.').pop().toLowerCase()
 const size=f=>f.size>=1000000?(f.size/1e6).toFixed(1)+' MB':Math.max(1,Math.ceil(f.size/1000))+' KB'
 const format=f=>extension(f).toUpperCase()+' · '+size(f)
 const classify=f=>/invoice|factuur|фактура/i.test(f.name)?'Invoice':/receipt|bonnetje|касова/i.test(f.name)?'Receipt':/credit.?note/i.test(f.name)?'Credit note':/statement/i.test(f.name)?'Statement':/contract/i.test(f.name)?'Contract':'Other'
 const docButton=(action,id,ic,desc,label='',cls='icon')=>`<button type="button" class="${cls}" data-doc="${action}" data-id="${id}" title="${esc(desc)}" aria-label="${esc(desc)}">${glyph(ic)}${label}</button>`

 function ledger(){
  const rows=expenses.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(e=>{
   const files=e.attachments.map(d=>`<button type="button" data-doc="view" data-id="${d.id}" aria-label="View ${esc(d.title)}" title="${esc(d.kind+' · '+d.file.name)}">${glyph('paper',14)}<span>${esc(d.title)}</span></button>`).join('')
   const detail=billingLine(e)
   return `<li class="expense-line">
     <div class="expense-info"><div class="expense-title">${glyph(e.schedule?'reset':'finance',16)}<b>${esc(e.title)}</b></div>
      <small>${detail}</small>
      ${files?`<div class="file-links">${files}</div>`:''}</div>
     <time datetime="${e.date}">${formatDate(e.date)}</time>
     <span class="paid-vat">${euros(e.vat)}<span> VAT</span></span>
     <div class="expense-amount"><strong>${euros(e.amount)}</strong>${e.currency?`<small>${displayMoney(e.original,e.currency)}</small>`:""}</div>
     ${docButton('editExpense',e.id,'edit','Edit expense '+e.title,'<span>Edit</span>','icon edit-row')}
    </li>`
  }).join('')
  return `<section class="card finance-panel ledger" aria-labelledby="expense-list-title">
   <div class="capline"><h2 id="expense-list-title">Expenses</h2>${expenses.length?`<span class="order-hint">Newest first</span>`:''}</div>
   <div class="ledger-head" aria-hidden="true"><span>Description</span><span>Date</span><span>VAT</span><span>Amount</span></div>
   ${rows?`<ul class="ledger-rows">${rows}</ul>`:`<div class="ledger-empty"><b>No expenses yet</b><p>Add your first expense above. You can attach its invoice or receipt as you go.</p></div>`}

  </section>`
 }


 function accepted(files){
  const list=Array.from(files)
  return list.length&&list.every(f=>f.size>0&&f.size<=20000000&&f.name.includes('.')&&accept.split(',').includes('.'+extension(f)))
 }
 function prepare(files,id=''){
  return Array.from(files, file=>({file,title:file.name.replace(/\.[^.]+$/,'').slice(0,120),kind:classify(file),link:id}))
 }

 function fields(d,i,allowRemove=false){
  return `<div class="file-edit">
   <div class="file-summary">${glyph('paper',17)}<span>${esc(d.file.name)}</span><small>${esc(size(d.file))}</small>
    ${allowRemove?docButton('discard',i,'close','Remove '+d.file.name):''}</div>
   <div class="fields"><label>File label<input name="label-${i}" maxlength="120" pattern=".*\\S.*" type="text" required value="${esc(d.title)}" placeholder="e.g. Hosting invoice"></label>
   <label>File type<select name="kind-${i}">${options(types,d.kind)}</select></label></div></div>`
 }
 function manage(list,editing=false){
  stopPreview()
  draft=list
  const parent=expense(list[0].link)
  show(editing?'Edit attachment':'Attach files',`<form data-form="docs"><p class="reference">${esc(parent.title)} · ${formatDate(parent.date)} · ${euros(parent.amount)}</p>${draft.map((d,i)=>fields(d,i)).join('')}
   <p class="hint">Attachments are saved with this expense.</p>${formButtons(editing?'Save changes':list.length===1?'Attach file':'Attach files')}</form>`,'doc-editor')
 }


 function expenseField(){
  return `<div class="expense-pick">
  <input hidden type="file" id="expense-picker" multiple accept="${accept}" aria-label="Attach expense files">
  <button type="button" class="attach" data-doc="expenseFiles">${glyph('clip')}Attach files <small>(optional)</small></button>
  <div id="pending-files">${draft.map((d,i)=>fields(d,i,true)).join("")}</div><p role="alert" class="file-warning"></p></div>`
 }
 function updateExpenseFiles(input,discard){
  const host=$('#pending-files')
  const form=host.closest('form')
  const error=form.querySelector('.file-warning')
  error.textContent=''
  if(input&&!input.files.length)return
  if(input&&!accepted(input.files)){
   error.textContent='Choose nonempty files. '+supported
   input.value=''
   return
  }
  draft.forEach((d,i)=>{
   d.title=form.elements['label-'+i].value
   d.kind=form.elements['kind-'+i].value
  })
  if(input){
   draft.push(...prepare(input.files))
   input.value=''
  }else draft.splice(discard,1)
  host.innerHTML=draft.map((d,i)=>fields(d,i,true)).join('')
 }
 function commit(form,items,parent){
  const values=new FormData(form)
  items.forEach((d,i)=>{
   const data={title:values.get('label-'+i).trim(),kind:values.get('kind-'+i)}
   if(d.id){Object.assign(d,data);if(!parent.attachments.some(f=>f.id===d.id))parent.attachments.push(d)}
   else parent.attachments.push({id:'doc-'+crypto.randomUUID(),file:d.file,link:parent.id,...data})
  })
 }
 function submit(form){
  const editing=!!draft[0].id
  const parent=expense(draft[0].link)
  commit(form,draft,parent)
  draft=[]
  log(editing?'Attachment updated':'Files attached',parent.title)
  modal.close();render();changed(editing?'Attachment updated':'Attached to expense')
 }


 async function storedFile(d){
  if(d.file instanceof File)return d.file
  const blob=await store.file(d.id,d.file.size)
  if(!blob)throw Error('Attachment not available')
  if(blob.size!==d.file.size)throw Error('Incomplete file')
  const mime={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',pdf:'application/pdf',txt:'text/plain',csv:'text/csv'}
  return new File([blob],d.file.name,{type:mime[extension(d.file)]||'application/octet-stream'})
 }
 async function download(d){
  try{
   const url=URL.createObjectURL(await storedFile(d))
   const a=document.createElement('a')
   a.href=url
   a.download=d.file.name
   document.body.append(a);a.click();a.remove()
   setTimeout(()=>URL.revokeObjectURL(url),30000)
  }catch{if(preview)preview.body.textContent='Download failed. Please try again.'}
 }
 function remove(d){
  stopPreview()
  show('Delete attachment?',`<p class="question">Remove <b>${esc(d.title)}</b> from ${esc(expense(d.link).title)}? The expense and original file will stay intact.</p>
   <div class="form-buttons"><button class="secondary" data-action="close">Cancel</button><button class="primary danger" data-doc="confirm" data-id="${d.id}">Delete attachment</button></div>`)
 }
 function confirm(d){
  const parent=expense(d.link)
  parent.attachments=parent.attachments.filter(f=>f.id!==d.id)
  log('Attachment deleted',parent.title)
  modal.close();render();changed('Attachment deleted')
 }
 function stopPreview(){
  const view=preview
  preview=null
  if(!view)return
  view.renderTask?.cancel()
  view.loading?.destroy().catch(()=>{})
  if(view.url)URL.revokeObjectURL(view.url)
 }
 function fail(v){
  if(v!==preview)return
  v.body.textContent='This file cannot be previewed. Download it to open it on your device.'
  $('#page-tools').hidden=true
 }
 async function page(v,number){
  if(preview!==v||number<1||number>v.pdf.numPages)return
  const serial=++v.serial
  v.renderTask?.cancel()
  v.page=number
  $('#page-number').textContent=number+' / '+v.pdf.numPages
  $('[data-doc=prev]').disabled=number===1
  $('[data-doc=next]').disabled=number===v.pdf.numPages
  try{
   const p=await v.pdf.getPage(number)
   if(preview!==v||serial!==v.serial)return
   const natural=p.getViewport({scale:1})
   const scale=Math.min(2100/natural.width,2900/natural.height)
   const vp=p.getViewport({scale})
   const canvas=document.createElement('canvas')
   canvas.width=Math.ceil(vp.width)
   canvas.height=Math.ceil(vp.height)
   canvas.setAttribute('aria-label','PDF page '+number)
   v.renderTask=p.render({canvasContext:canvas.getContext('2d'),viewport:vp})
   await v.renderTask.promise
   if(preview===v&&serial===v.serial){v.body.replaceChildren(canvas);v.body.scrollTo(0,0)}
  }catch{if(v.serial===serial)fail(v)}
 }
 async function viewFile(d){
  stopPreview()
  const ext=extension(d.file), exp=expense(d.link)
  show(esc(d.title),`<div class="file-meta"><span>${esc(d.kind)} · ${esc(format(d.file))}${exp?' · '+esc(exp.title):''}</span><small>${esc(d.file.name)}</small></div>
  <div id="doc-preview">Opening preview…</div>
  <div id="page-tools" hidden>${docButton('prev',d.id,'back','Previous page')}<span id="page-number" aria-live="polite"></span>${docButton('next',d.id,'chevron','Next page')}</div>
  <div class="form-buttons">
    ${docButton('remove',d.id,'remove','Delete file','Delete','secondary danger-text')}
    ${docButton('edit',d.id,'edit','Edit attachment','Edit','secondary')}
    ${docButton('download',d.id,'download','Download original','Download','primary')}
  </div>`,'file-view')
  const v=preview={body:$('#doc-preview'),serial:0}
  try{
   const file=await storedFile(d)
   if(v!==preview)return
   if(ext==='pdf'){
    const pdfjs=await import('./pdf/pdf-5.6.205.js')
    if(v!==preview)return
    const base=new URL('./assets/pdf/',document.baseURI).href
    pdfjs.GlobalWorkerOptions.workerSrc=base+'worker-5.6.205.js'
    const bytes=await file.arrayBuffer()
    if(v!==preview)return
    v.loading=pdfjs.getDocument({data:bytes,useSystemFonts:true,useWasm:false,isEvalSupported:false})
    v.pdf=await v.loading.promise
    if(v!==preview)return
    $('#page-tools').hidden=v.pdf.numPages<2
    await page(v,1)
   }else if(ext==='txt'||ext==='csv'){
    const pre=document.createElement('pre')
    pre.textContent=await file.text()
    if(v===preview)v.body.replaceChildren(pre)
   }else{
    const img=new Image()
    img.alt=d.title
    v.url=URL.createObjectURL(file)
    img.src=v.url
    await img.decode()
    if(v===preview)v.body.replaceChildren(img)
   }
  }catch{fail(v)}
 }
 document.addEventListener('click',e=>{
  const target=e.target.closest('button[data-doc]')
  if(!target)return
  const {doc,id}=target.dataset
  const d=entry(id)
  const actions={
   editExpense:()=>expenseForm(id),
   expenseFiles:()=>$('#expense-picker').click(),
   discard:()=>updateExpenseFiles(null,+id),
   view:()=>viewFile(d),edit:()=>manage([d],true),remove:()=>remove(d),
   confirm:()=>confirm(d),download:()=>download(d),
   prev:()=>page(preview,preview.page-1),next:()=>page(preview,preview.page+1)
  }
  actions[doc]?.()
 })
 document.addEventListener('change',e=>{
  const input=e.target

  if(input.id==='expense-picker')updateExpenseFiles(input)
 })
 document.addEventListener('close',e=>{
  if(e.target!==modal||modal.open)return
  draft=[]
  stopPreview()
  if(modal.querySelector('#expense-picker,#doc-preview,form[data-form=docs]'))modal.replaceChildren()
 },true)



 // The bank debit and VAT use euro cents. Store invoice amounts in that currency's minor units.
 const currencyFormats=new Map()
 function currencyFormat(code){
  if(!currencyFormats.has(code))currencyFormats.set(code,new Intl.NumberFormat('nl-NL',{style:'currency',currency:code,currencyDisplay:'code'}))
  return currencyFormats.get(code)
 }
 const places=code=>code==='EUR'?2:currencyFormat(code).resolvedOptions().maximumFractionDigits
 const decimal=(n,code='EUR')=>n==null?'':(n/10**places(code)).toFixed(places(code)).replace('.',',')
 const displayMoney=(n,code='EUR')=>code==='EUR'?euros(n):currencyFormat(code).format(n/10**places(code))
 function minorUnits(text,code='EUR'){
  const digits=places(code)
  let s=String(text??'').trim().replace(/[\u00a0\u202f ]/g,'')
  if((digits!==3||s.includes(',')||s.split('.').length>2)&&/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s))s=s.replaceAll('.','')
  if(!/^(?:\d{1,12}(?:[,.]\d*)?|[,.]\d+)$/.test(s))return null
  const [whole,frac='']=s.split(/[,.]/)
  if(frac.length>digits)return null
  const value=Number(whole)*10**digits+Number(frac.padEnd(digits,'0'))
  return Number.isSafeInteger(value)&&value<=(code==='EUR'?100000000:999999999999999)?value:null
 }
 const cents=text=>minorUnits(text,'EUR')
 const common=['USD','GBP']
 const supportedCodes=[...new Set(['CHF','CAD','AUD','JPY','DKK','NOK','SEK','PLN','BGN','RON','INR','CNY','NZD','TRY','BRL','AED','HKD','KWD','KRW','SGD','ZAR','MXN','XCG','ZWG',...(Intl.supportedValuesOf?.('currency')||[])])].filter(code=>code!=='EUR'&&!common.includes(code))
 const currencyNames=Intl.DisplayNames?new Intl.DisplayNames('en',{type:'currency'}):null
 function currencyPanel(e){
  const code=e?.currency||'USD'
  return `<div class="fx-setting">${toggle('foreign','Paid in another currency',!!e?.currency)}
    <div id="foreign-fields" hidden>
     <input type="hidden" name="currency" value="${code}">
     <div class="fx-pick"><span id="curr-label">Currency</span>
      <div role="group" aria-labelledby="curr-label" class="fx-quick">
       ${common.map(c=>`<button type="button" data-fx="${c}">${c}</button>`).join('')}
       <button type="button" id="more-fx" aria-expanded="false" aria-controls="fx-menu" aria-label="More currencies"><span>More</span>${icon('chevron',13)}</button>
      </div>
     </div>
     <label><span id="original-label">Original amount</span>${money('original',decimal(e?.original,code),'required disabled')}</label>
     <div id="fx-menu" hidden>
      <label class="inline-search">${icon('search',16)}<input type="search" aria-label="Search currencies" placeholder="Currency name or code" autocomplete="off" id="fx-query"></label>
      <div id="fx-results" role="group" aria-label="Currency results"></div>
     </div>
     <small id="fx-hint"></small>
    </div>
   </div>`
 }
 function currencyResults(){
  const q=$('#fx-query').value.toLowerCase().trim()
  const items=[...supportedCodes,...common].map(code=>[code,currencyNames?.of(code)||code]).filter(([code,label])=>(code+' '+label).toLowerCase().includes(q))
  if(q)items.sort(([a],[b])=>Number(b.toLowerCase().startsWith(q))-Number(a.toLowerCase().startsWith(q)))
  $('#fx-results').innerHTML=items.map(([code,label])=>`<button type="button" data-fx="${code}"><b>${code}</b><span>${esc(label)}</span>${code===$('#more-fx').form.elements.currency.value?icon('check',15):''}</button>`).join('')||'<p role="status">No currencies found</p>'
  $('#fx-results').scrollTop=0
 }
 function showCurrencyList(open){
  $('#more-fx').setAttribute('aria-expanded',String(open))
  $('#fx-menu').hidden=!open
  if(open){
   $('#fx-query').value=''
   currencyResults()
   $('#fx-query').focus()
   $('#fx-menu').scrollIntoView({block:'nearest'})
  }
 }
 document.addEventListener('click',ev=>{
  const btn=ev.target.closest('#more-fx,[data-fx]')
  if(btn?.id==='more-fx')return showCurrencyList($('#fx-menu').hidden)
  if(btn?.dataset.fx){
   const f=btn.form.elements
   f.currency.value=btn.dataset.fx
   showCurrencyList(false)
   update(btn.form,'currency')
   f.original.focus()
  }else if($('#fx-menu')&&!$('#fx-menu').hidden&&!ev.target.closest('#fx-menu'))showCurrencyList(false)
 })
 document.addEventListener('keydown',ev=>{
  if(!$('#fx-menu')||$('#fx-menu').hidden)return
  if(ev.key==='Escape'){
   ev.preventDefault()
   showCurrencyList(false)
   $('#more-fx').focus()
   return
  }
  if(!ev.target.closest('#fx-menu'))return
  const query=$('#fx-query')
  if(ev.key==='Enter'&&ev.target===query){ev.preventDefault();$('#fx-results button')?.click()}
  if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){
   ev.preventDefault()
   const targets=[query,...document.querySelectorAll('#fx-results button')]
   targets[targets.indexOf(ev.target)+(ev.key==='ArrowUp'?-1:1)]?.focus()
  }
 })
 // Keep drafts separate when switching currencies. Never reinterpret an existing price as a different currency.
 const draftsByCurrency=new WeakMap()
 function switchMoney(input,code){
  const previous=input.dataset.code
  if(code===previous)return
  if(previous){
   let drafts=draftsByCurrency.get(input)
   if(!drafts)draftsByCurrency.set(input,drafts=new Map())
   drafts.set(previous,[input.value,input.dataset.custom||''])
   const [value,custom]=drafts.get(code)||['','']
   input.value=value
   input.dataset.custom=custom
   input.setCustomValidity('')
  }
  input.dataset.code=code
  input.placeholder=decimal(0,code)
  input.inputMode=places(code)?'decimal':'numeric'
 }
 function syncCurrency(form,isSub){
  const f=form.elements, enabled=f.foreign.checked, code=f.currency.value
  $('#foreign-fields').hidden=f.original.disabled=!enabled
  if(!enabled&&!$('#fx-menu').hidden)showCurrencyList(false)
  const more=!common.includes(code)
  for(const button of form.querySelectorAll('.fx-quick button'))button.setAttribute('aria-pressed',String(button.id==='more-fx'?more:button.dataset.fx===code))
  $('#more-fx span').textContent=more?code:'More'
  $('#more-fx').setAttribute('aria-label',more?code+' · More currencies':'More currencies')
  $('#original-label').textContent=`Original amount (${code})`
  $('#fx-hint').textContent=isSub?`Renewals and price changes use ${code}. Only the euro amount paid counts towards totals.`:'Enter the bank charge in euros above. Only euros count towards totals.'
  switchMoney(f.original,code)
  const billing=enabled?code:'EUR'
  form.querySelectorAll('.billing-code').forEach(el=>el.textContent=billing==='EUR'?'€':billing)
  form.querySelectorAll('[name=renewal],[name=newPrice]').forEach(input=>switchMoney(input,billing))
  return billing
 }
 function included(total,rate){
  if(total==null)return null
  const r=parseInt(rate,10)
  return Math.round(total*r/(100+r))
 }
 const schedules={Weekly:[1,'week'],Monthly:[1,'month'],Quarterly:[3,'month'],Yearly:[1,'year']}
 const units=['day','week','month','year']
 function today(){
  return (new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'})).format(new Date())
 }
 const formatDate=s=>new Date(s+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
 const intervalLabel=(n,u)=>`${n} ${u}${n===1?'':'s'}`
 function rhythm(item){
  if(item.type!=='Subscription')return null
  const [count,unit]=schedules[item.frequency]||[Number(item.period),item.unit]
  return {count,unit,frequency:item.frequency,label:item.frequency==='Custom'?`Every ${count===1?unit:intervalLabel(count,unit)}`:item.frequency}
 }
 // Preserve the original calendar day across short months. Treat a special first term
 // separately so annual payments can start after e.g. a two-year introductory period.
 function shift(date,period,cycles=1){
  const dt=new Date(date+'T00:00:00Z')
  const count=period.count*cycles
  if(period.unit==='day'||period.unit==='week')dt.setUTCDate(dt.getUTCDate()+count*(period.unit==='day'?1:7))
  else{
   const month=dt.getUTCMonth()+count*(period.unit==='year'?12:1)
   const last=new Date(Date.UTC(dt.getUTCFullYear(),month+1,0)).getUTCDate()
   dt.setUTCMonth(month,Math.min(dt.getUTCDate(),last))
  }
  return dt.toISOString().slice(0,10)
 }
 function renewalOnOrAfter(e,day){
  const s=e.schedule
  const first=shift(e.date,e.intro||s)
  if(first>=day)return first
  const same=!e.intro||(e.intro.unit===s.unit&&e.intro.count===s.count)
  const start=same?e.date:first
  const ref=new Date(day+'T00:00:00Z'), anchor=new Date(start+'T00:00:00Z')
  let n
  if(s.unit==='day'||s.unit==='week'){
   n=Math.ceil((ref-anchor)/(86400000*s.count*(s.unit==='day'?1:7)))
  }else{
   const months=(ref.getUTCFullYear()-anchor.getUTCFullYear())*12+ref.getUTCMonth()-anchor.getUTCMonth()
   n=Math.floor(months/(s.count*(s.unit==='year'?12:1)))
  }
  const due=shift(start,s,n)
  return due<day?shift(start,s,n+1):due
 }
 function rateOn(e,day){
  let amount=e.renewal
  for(const change of e.changes)if(change.date<=day)amount=change.price
  return amount
 }
 function forecast(e,asOf=today()){
  const due=renewalOnOrAfter(e,asOf)
  const later=e.changes.find(change=>change.date>due)
  const following=later?renewalOnOrAfter(e,later.date):null
  return {due,price:rateOn(e,due),following,after:following?rateOn(e,following):null}
 }
 function billingLine(e){
  if(!e.schedule)return 'Purchase'
  const f=forecast(e)
  return `${esc(e.schedule.label)} · ${displayMoney(f.price,e.currency||"EUR")} on ${formatDate(f.due)}`+(f.following?`<span class="later-price">${displayMoney(f.after,e.currency||"EUR")} from ${formatDate(f.following)}</span>`:'')
 }
 function money(name,value='',opts=''){
  return `<input name="${name}" class="money" type="text" inputmode="decimal" lang="nl" placeholder="0,00" autocomplete="off" maxlength="16" value="${esc(value)}" ${opts}>`
 }
 function choices(name,values,selected,label,icons=[]){
  return `<div role="radiogroup" aria-label="${label}" class="switch switch-${name}">${values.map((text,i)=>`<label><input type="radio" name="${name}" value="${text}" ${text===selected?'checked':''}><span>${icons[i]?glyph(icons[i],17):''}${units.includes(text)?text[0].toUpperCase()+text.slice(1)+'s':text}</span></label>`).join('')}</div>`
 }
 function toggle(name,text,on){
  return `<label class="setting"><input type="checkbox" name="${name}" ${on?'checked':''}><i aria-hidden="true"></i><span>${text}</span></label>`
 }
 function changeRow(date='',price=null,code='EUR'){
  return `<div class="price-row"><label>Effective from<input name="effective" type="date" min="1900-01-01" max="9500-12-31" required value="${esc(date)}"></label><label><span>New price (<span class="billing-code">€</span>)</span>${money('newPrice',decimal(price,code),'required')}</label>
   <button class="icon" type="button" data-bill="remove" title="Remove price change" aria-label="Remove price change">${icon('close',17)}</button><small class="effective-hint"></small></div>`
 }
 function expenseForm(id=''){
  const e=expense(id)
  const sub=e?.schedule
  const intro=e?.intro
  const extra=!!intro
  const standard=sub||{count:1,unit:'month',frequency:'Monthly'}
  draft=e?e.attachments.map(d=>({...d})):[]
  show(e?'Edit expense':'Add expense',`<form data-form="expense" data-id="${e?.id||''}">
   ${choices('type',['Purchase','Subscription'],e?.type||'Purchase','Expense type',['finance','reset'])}
   <label>Description<input name="title" required autofocus maxlength="80" placeholder="e.g. Studio software" value="${esc(e?.title||'')}"></label>
   <div class="rate-bar"><span>VAT rate</span>${choices('vatRate',['21%','9%','0%','Other'],e?.vatRate||'21%','VAT rate')}</div>
   <div class="fields">
    <label><span id="amount-title">Amount paid (€)</span>${money('amount',decimal(e?.amount),'required')}</label>
    <label>Included VAT (€)${money('vat',decimal(e?.vat))}</label>
   </div>
   ${currencyPanel(e)}
   <label>Expense date<input type="date" name="date" value="${e?.date||today()}" required min="1900-01-01" max="9500-12-31"></label>
   <fieldset id="recurrence" hidden disabled><legend>Renewal frequency</legend>
     ${choices('frequency',[...Object.keys(schedules),'Custom'],standard.frequency,'Renewal frequency')}
     <div id="custom-cycle" hidden><label>Every<input name="period" type="number" required disabled min="1" max="365" step="1" value="${standard.frequency==='Custom'?standard.count:2}"></label>
     ${choices('unit',units,standard.unit,'Interval unit')}</div>
     ${toggle('special','Different first payment or first term',extra)}
     <div id="first-term" hidden>
      <div class="fields">
       <label><span>Renewal price (<span class="billing-code">€</span>)</span>${money('renewal',extra?decimal(e.renewal,e.currency||'EUR'):'','disabled required')}</label>
       <label>First term length<input type="number" name="term" required min="1" max="365" step="1" value="${intro?.count||standard.count}" disabled></label>
      </div>
      ${choices('termUnit',units,intro?.unit||standard.unit,'First term unit')}
      <p class="term-summary"></p>
     </div>
     <div id="changes">${(e?.changes||[]).map(c=>changeRow(c.date,c.price,e.currency||"EUR")).join('')}</div>
     <button type="button" data-bill="add" class="textlink">${icon('plus',15)}Schedule price change</button>
     <div class="renewal" aria-live="polite">${icon('calendar',16)}<span id="due"></span></div>
   </fieldset>
   ${expenseField()}${formButtons(e?'Save changes':'Add expense')}</form>`,'expense-form')
  const form=modal.querySelector('form')
  form.dataset.manual=e?.vatRate==='Other'?decimal(e.vat):''
  if(extra)form.elements.renewal.dataset.custom='yes'
  form.dataset.introSet=extra?'yes':''
  update(form)
 }
 function checkAmount(input,min=1){
  input.setCustomValidity('')
  const code=input.dataset.code||'EUR'
  const n=minorUnits(input.value,code)
  if(input.value&&(n==null||n<min))input.setCustomValidity(!places(code)?'Enter a positive whole number.':min?'Enter a positive amount, e.g. '+decimal(12*10**places(code)+5,code)+'.':'Enter an amount with at most two decimals.')
  return n
 }
 function update(form,changed=''){
  const f=form.elements
  const isSub=f.type.value==='Subscription'
  $('#amount-title').textContent=isSub?'First payment (€)':'Amount paid (€)'
  const gross=checkAmount(f.amount)
  if(changed==='vat'){
   f.vatRate.value='Other'
   form.dataset.manual=f.vat.value
  }
  const manual=f.vatRate.value==='Other'
  if(!manual)f.vat.value=decimal(included(gross,f.vatRate.value))
  else if(changed==='vatRate')f.vat.value=form.dataset.manual
  f.vat.required=manual
  const tax=checkAmount(f.vat,0)
  if(tax!=null&&gross!=null&&tax>gross)f.vat.setCustomValidity('Included VAT cannot exceed the amount paid.')
  const code=syncCurrency(form,isSub)
  const billed=f.foreign.checked?checkAmount(f.original):gross
  if(changed==='renewal')f.renewal.dataset.custom='yes'
  $('#recurrence').hidden=$('#recurrence').disabled=!isSub
  if(!isSub)return
  const custom=f.frequency.value==='Custom'
  $('#custom-cycle').hidden=f.period.disabled=!custom
  const special=f.special.checked
  $('#first-term').hidden=f.renewal.disabled=f.term.disabled=!special
  const schedule=rhythm({type:'Subscription',frequency:f.frequency.value,period:f.period.value,unit:f.unit.value})
  if(special&&!form.dataset.introSet){
   f.term.value=schedule.count||1
   f.termUnit.value=schedule.unit
   form.dataset.introSet='yes'
  }
  const intro=special?{count:Number(f.term.value),unit:f.termUnit.value}:null
  if(special&&!f.renewal.dataset.custom)f.renewal.value=decimal(billed,code)
  const renewal=special?checkAmount(f.renewal):billed
  const valid=f.date.validity.valid&&(!custom||f.period.validity.valid)&&(!special||f.term.validity.valid)
  const e={date:f.date.value,schedule,intro,renewal,changes:[]}
  const first=valid?shift(e.date,intro||schedule):''
  $('.term-summary').textContent=special&&valid?`First payment covers ${intervalLabel(intro.count,intro.unit)}. First renewal on ${formatDate(first)}.`:''
  const dates=new Set()
  form.querySelectorAll('.price-row').forEach(row=>{
   const date=row.querySelector('[name=effective]'), price=row.querySelector('[name=newPrice]')
   const n=checkAmount(price)
   date.setCustomValidity('')
   if(valid&&date.value){
    if(date.value<=e.date)date.setCustomValidity('Choose a date after the first payment.')
    if(dates.has(date.value))date.setCustomValidity('Use one price change per date.')
    dates.add(date.value)
   }
   const hint=row.querySelector('small')
   hint.textContent=''
   if(valid&&date.validity.valid&&n>0){
    const effective=renewalOnOrAfter(e,date.value)
    hint.textContent=`Applies from the renewal on ${formatDate(effective)}.`
    e.changes.push({date:date.value,price:n})
   }
  })
  e.changes.sort((a,b)=>a.date.localeCompare(b.date))
  $('#due').textContent=valid?`Next renewal on ${formatDate(forecast(e).due)}${renewal>0?' · '+displayMoney(forecast(e).price,code):''}`:'Choose a date and billing frequency'
  return e
 }
 document.addEventListener('input',ev=>{
  const el=ev.target,form=el.form
  if(form?.dataset.form!=='expense')return
  if(el.id==='fx-query')return currencyResults()
  update(form,el.name)
 })
 document.addEventListener('focusin',ev=>{
  const el=ev.target
  if(el.name==='vat'&&el.form?.dataset.form==='expense'&&el.form.elements.vatRate.value!=='Other')el.select()
 })
 document.addEventListener('focusout',ev=>{
  const el=ev.target
  if(!el.classList?.contains('money')||el.form?.dataset.form!=='expense')return
  const code=el.dataset.code||'EUR'
  const n=minorUnits(el.value,code)
  if(n!=null)el.value=decimal(n,code)
 })
 document.addEventListener('click',ev=>{
  const btn=ev.target.closest('button[data-bill]')
  if(!btn)return
  const form=btn.form
  if(btn.dataset.bill==='add'){
   $('#changes').insertAdjacentHTML('beforeend',changeRow())
   $('#changes .price-row:last-child input').focus()
  }else btn.closest('.price-row').remove()
  update(form)
 })
 function saveExpense(form,item){
  const prev=expense(form.dataset.id)
  const subscription=update(form)
  if(!form.reportValidity())return false
  const f=form.elements
  const data={id:prev?.id||nextExpenseId(expenses),title:item.title,type:item.type,date:item.date,
   amount:cents(f.amount.value),vat:cents(f.vat.value),vatRate:f.vatRate.value,
   currency:f.foreign.checked?f.currency.value:null,original:f.foreign.checked?minorUnits(f.original.value,f.currency.value):null,schedule:null,changes:[],...subscription,attachments:[]}
  if(draft.length)commit(form,draft,data)
  draft=[]
  if(prev)expenses[expenses.indexOf(prev)]=data
  else expenses.unshift(data)
  return true
 }
 return {ledger,submit,expenseForm,saveExpense,originalFile:id=>storedFile(entry(id))}
})()


'use strict'
const $ = s=>document.querySelector(s)
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const paths={
 exit:'M10 4H4v16h6M10 12h11m-5-5 5 5-5 5',
 links:'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 4a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
 copy:'M8 8h13v13H8zM15 5V3H3v12h2',
 overview:'M4 3.5h5.5q1 0 1 1V10H4q-1 0-1-1V4.5q0-1 1-1ZM14 3.5h6q1 0 1 1V10h-7ZM3 14h7.5v6.5H4q-1 0-1-1ZM14 14h7v5.5q0 1-1 1h-6Z',
 projects:'M3 7V5.5Q3 4 4.5 4H10l2 2h7q2 0 2 2v10q0 2-2 2H5q-2 0-2-2ZM3 9h18',
 tracker:'m3 6 1.7 1.7L8.6 4m-5.6 8 1.7 1.7L8.6 10m-5.6 8 1.7 1.7L8.6 16M12 6h9m-9 6h9m-9 6h9',
 customers:'M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM3 20.5c0-8 16-8 16 0M16.5 4.2a4 4 0 0 1 0 7.6M19 14.5q3 1.7 3 5.5',
 left:'M20.5 12h-17M10 5.5 3.5 12l6.5 6.5',
 phone:'M8 2.5h8q1.5 0 1.5 1.5v16q0 1.5-1.5 1.5H8q-1.5 0-1.5-1.5V4Q6.5 2.5 8 2.5ZM10.5 18.5h3',
 up:'M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4M12 16V3m-5 5 5-5 5 5',
 notes:'M6 3.5h12a2 2 0 0 1 2 2v10l-5 5H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2ZM14.5 20.5V15H20M8 8h8m-8 4h5',
 business:'M4 7h16q1.5 0 1.5 1.5v10Q21.5 20 20 20H4q-1.5 0-1.5-1.5v-10Q2.5 7 4 7ZM8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 11q9 5 18 0M12 12.5v3',
 finance:'M20 7H5a2 2 0 1 1 0-4h13v4M3 5v13a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-3m0-5V8a1 1 0 0 0-1-1m1 4h-4a2.5 2.5 0 0 0 0 5h4Zm-3.5 2.5h.2',
 activity:'M2 12h5l3-9 4.5 18 3-9H22',
 planner:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM7.2 13.6C3.9 15.800 2 17.600 2.500 18.500c.8 1.400 5.700-.4 11-3.500s8.900-6.700 8.100-8.100c-.5-.9-3-.4-6.400 1',
 panel:'M4 4h16q1.5 0 1.5 1.5v13Q21.5 20 20 20H4q-1.5 0-1.5-1.5v-13Q2.5 4 4 4ZM9 4v16',
 menu:'M3 5h18M3 12h18M3 19h18', chevron:'m9 6 6 6-6 6', right:'M3.5 12h17M14 5.5l6.5 6.5-6.5 6.5',
 search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Zm-2.2 5.3L21 21',
 eye:'M2 12Q12-3 22 12 12 27 2 12Zm13.5 0a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
 plus:'M12 4v16M4 12h16', close:'m5 5 14 14M19 5 5 19', out:'M5 19 19 5M6 5h13v13', check:'m4 12 5 5L20 6',
 flag:'M5 21V4c4-5 9 5 15 0v10c-6 5-11-5-15 0',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 6.5v5.8l4 2',
 calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 10h18M8 3v4m8-4v4',
 globe:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18M12 3q8 9 0 18-8-9 0-18Z',
 sort:'M5 4v16M2 7l3-3 3 3m11 13V4m3 13-3 3-3-3',
 edit:'M16 5 19 2l3 3-3 3M16 5 4 17l-1 4 4-1L19 8ZM16 5l3 3',
 lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM7 10V7a5 5 0 0 1 10 0v3M12 14v3',
 reset:'M4 4v6h6M4 10a8.6 8.6 0 1 1 .8 6',
 addnote:'M5 3h10l5 5v11q0 2-2 2H5q-1 0-1-1V4q0-1 1-1Zm9 0v6h6m-12 5h7m-3.5-3v6',
 settings:'M3 8h4m4 0h10M3 16h10m4 0h4M11 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm6 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z'
}
const icon = (k,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`
const pages={overview:'Overview',projects:'Projects',tracker:'Launch tracker',notes:'Notes',customers:'Customers',business:'Business',finance:'Finance',links:'Links',activity:'Activity'}
const firstName=(user.displayName||"Velita").trim().split(/\s+/)[0]
const initials=esc((user.displayName||"V").trim().split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase())
const phases=["Business","Product","Content","Monetization","Legal & security","Testing","Store release","Launch"]
const statuses=['To do','Verify','Done'], priorities=['Critical','Recommended','If applicable','After launch']
const statusLabel=s=>s==='Verify'?'To verify':s
const tasks=[], notes=[], historyLog=[], expenses=[]
const $main=$('#content'), modal=$('#panel')
const isMobile=()=>window.matchMedia('(max-width: 960px)').matches
let route='overview', toastId, filters={}, compact=false, priorState=new Map()
const clock=(opts)=>new Date().toLocaleString('en-GB',{...opts,timeZone:'Europe/Amsterdam'})
const time=()=>clock({hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const greeting=()=>{let h=parseInt(time());return h<5?'Good evening':h<12?'Good morning':h<18?'Good afternoon':'Good evening'}
function sidebar(){
 const links=keys=>keys.map(k=>`<button data-action="go" data-value="${k}" ${route===k?'aria-current="page"':''}>${icon(k)}${pages[k]}${k==='customers'&&customers.freshTotal()?`<i class="fresh" aria-label="${customers.freshTotal()} new">${customers.freshTotal()}</i>`:''}</button>`).join('')
 $('#rail').innerHTML=`<div class="brandline"><button class="brand" data-action="go" data-value="overview" aria-label="Velita overview">Velita</button>
 <button class="icon closeMenu" data-action="sidebar" aria-label="Close navigation">${icon('close')}</button></div>
 <nav aria-label="Main"><h2 class="caps">Workspace</h2>${links(['overview','projects','tracker','notes','customers'])}
 <h2 class="caps">Studio</h2>${links(['business','finance','links','activity'])}
 <h2 class="caps">Personal</h2><a href="/planner/" target="_blank" rel="noopener">${icon('planner')}Planner${icon('out',14)}</a></nav>
 <div class="silk" aria-hidden="true"></div>
 <button class="user" aria-label="Workspace preferences" data-action="profile"><span class="avatar">${initials}</span><span>${esc(user.displayName||"Velita")}<small>Workspace account</small></span>${icon('settings',17)}</button>`
 $('#top').innerHTML=`<button class="icon" data-action="sidebar" aria-label="Toggle navigation" aria-controls="rail">${icon(isMobile()?'menu':'panel',19)}</button>
 <div class="crumb"><button class="homeWord" aria-label="Workspace home" data-action="go" data-value="overview">Velita</button><span>Workspace</span>${icon('chevron',13)} <b>${pages[route]}</b></div>
 <div class="tools"><button class="quickSearch" data-action="find" aria-label="Search workspace">${icon('search',17)}<span>Search</span><kbd>⌘ K</kbd></button>
 <button class="preview" id="save-badge" title="Workspace storage" data-action="storage">Private</button></div>`
 saveBadge();updateSidebar()
}
function updateSidebar(){
 const opened=document.body.classList.contains('expanded')
 let shown=isMobile()?opened:!document.body.classList.contains('collapsed')
 $('#rail').inert=!shown
 $('#top button').setAttribute('aria-expanded',shown)
 $('#page').inert=opened && isMobile()
}
const newTask=()=>`<button class="primary" data-action="add">${icon('plus',17)}New task</button>`
function heading(title,sub='',action=''){
 return `<div class="heading"><div><h1>${title}</h1>${sub?`<div class="sub">${sub}</div>`:''}</div>${action}</div>`
}
const arrow=(action,text,value='')=>`<button class="textlink" data-action="${action}" data-value="${esc(value)}">${text} ${icon('right',15)}</button>`
const doneCount=list=>list.filter(t=>t.status==='Done').length
const openCritical=()=>tasks.filter(t=>t.priority==='Critical'&&t.status!=='Done')
function hero(){
 const count=doneCount(tasks), progress=Math.round(count/Math.max(1,tasks.length)*100)
 return `<button class="hero" data-action="go" data-value="tracker" aria-label="Open Going Dutch launch tracker">
 <span class="caps"><i class="live"></i> Active project</span>
 <span class="heroHeading">Going <em>Dutch</em><span class="circle">${icon('out',16)}</span></span>
 <span class="progress"><span><span><b>${count}</b> of ${tasks.length} tasks complete</span><strong>${progress}%</strong></span>
 <span class="track"><span style="width:${progress}%"></span></span></span></button>`
}
function statusCard(){
 let offset=0
 const segments=statuses.map((s,i)=>{
  let n=tasks.filter(t=>t.status===s).length, len=n/Math.max(1,tasks.length)*100
  let chunk=`<circle class="piece c${i}" cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="${Math.max(0,len-(len===100?0:1))} 100" stroke-dashoffset="${-offset}"/>`
  offset+=len
  return {chunk,n}
 })
 return `<section class="card status-card">
 <div class="capline"><h2>Launch status</h2><button class="icon" data-action="go" data-value="projects" aria-label="See progress by phase">${icon('out',17)}</button></div>
 <div class="stats">
 <button class="ring" data-action="go" data-value="tracker" aria-label="View all ${tasks.length} tasks"><svg viewBox="0 0 120 120" aria-hidden="true">${segments.map(o=>o.chunk).join('')}</svg>
 <span>${tasks.length}<small>Total tasks</small></span></button>
 <div class="legend">${statuses.map((s,i)=>`<button data-action="status" data-value="${s}"><i class="dot c${i}"></i>${statusLabel(s)}<strong>${segments[i].n}</strong></button>`).join('')}</div>
 </div>
 <button class="urgent" data-action="critical">${icon('flag',17)}<span><b>${openCritical().length}</b> critical tasks open</span>${icon('right',16)}</button></section>`
}
function row(t,full=false){
 let done=t.status==='Done'
 return `<div class="task${done?' done':''}">
 <button class="toggle" role="checkbox" aria-checked="${done}" aria-label="Complete ${esc(t.title)}" data-action="check" data-value="${t.id}"><span>${done?icon('check',13):''}</span></button>
 <button class="rowOpen" data-action="task" data-value="${t.id}">
 <span class="taskname">${esc(t.title)}</span>
 <span class="phase p${phases.indexOf(t.phase)}">${esc(t.phase)}</span>
 ${full?`<span class="priority">${esc(t.priority)}</span><span class="state"><i class="dot c${statuses.indexOf(t.status)}"></i>${esc(statusLabel(t.status))}</span>`:''}
 ${icon('chevron',14)}</button></div>`
}
function overview(){
 const list=tasks.filter(t=>t.status!=='Done').sort((a,b)=>priorities.indexOf(a.priority)-priorities.indexOf(b.priority)).slice(0,5)
 const date=`<span id="date">${clock({weekday:'long',day:'numeric',month:'long'})}</span><i class="divider"></i><span class="place">${icon('clock',14)}<span id="localTime">${time()}</span> Rotterdam</span>`
 return `${heading(`<span id="hello">${greeting()}</span>${firstName?', <em>'+esc(firstName[0].toUpperCase()+firstName.slice(1))+'.</em>':'.'}`,date,newTask())}
 ${hero()}
 <div class="overview-grid"><section class="card next"><div class="capline"><h2>Up next</h2>${arrow('go','View all','tracker')}</div>
 <div class="rows">${list.map(t=>row(t)).join('')||(tasks.length?'<p class="empty">You’ve finished your priority tasks.</p>':importIntro())}</div>
 </section>${statusCard()}</div>`
}
function projects(){
 return heading('Projects','One active project across the studio.',newTask())+hero()+`
 <div class="capline section-title"><h2>Launch phases</h2>${arrow('go','Full tracker','tracker')}</div>
 <div class="phase-grid">${phases.map((p,i)=>{
 const all=tasks.filter(t=>t.phase===p),done=doneCount(all)
 return `<button class="card phasecard" data-action="phase" data-value="${esc(p)}"><span class="phase p${i}">${esc(p)}</span>${icon('out',17)}<span class="total">${done} of ${all.length} complete</span><span class="track"><span style="width:${done/Math.max(1,all.length)*100}%"></span></span></button>`
 }).join('')}</div>`
}
function options(arr,selected){return arr.map(v=>`<option value="${esc(v)}"${selected===v?' selected':''}>${esc(statusLabel(v))}</option>`).join('')}
function select(name,arr,text){
 return `<select name="${name}" aria-label="${text}"><option value="">${text}</option>${options(arr,filters[name])}</select>`
}
const matches=(t,s)=>[t.title,t.phase,t.priority,'GD-'+t.id].join(' ').toLowerCase().includes(s.trim().toLowerCase())
function filterTasks(){
 return tasks.filter(t=>Object.entries(filters).every(([key,v])=>!v||(key==='q'?matches(t,v):key==='status'&&v==='Open'?t.status!=='Done':t[key]===v)))
}
function visibleRows(){
 const list=filterTasks()
 return `<div class="t-head"><b>${list.length} ${list.length===1?'task':'tasks'}</b><span>Phase</span><span>Priority</span><span>Status</span><i></i></div>`+(list.map(t=>row(t,true)).join('')||`<div class="empty">No tasks match these filters. ${arrow('clear','Clear filters')}</div>`)
}
function tracker(){
 const business=route==='business'
 return heading(business?'Business':'Launch <em>tracker</em>',business?'Registration, accounts and studio setup.':`Going Dutch <i class="divider"></i> ${doneCount(tasks)} of ${tasks.length} complete`,newTask())+
 `<section class="card directory"><div class="filters">
 <label class="inline-search">${icon('search',17)}<input type="search" aria-label="Filter tasks" name="q" placeholder="Find a task…" value="${esc(filters.q||'')}"></label>
 ${business?'':select('phase',phases,'All phases')}${select('status',['Open',...statuses],'All statuses')}${select('priority',priorities,'All priorities')}<button class="icon" data-action="clear" title="Clear filters" aria-label="Clear filters">${icon('reset',16)}</button></div>
 <div class="rows full">${visibleRows()}</div></section>`
}

function blank(iconName,title,desc,action){
 return `<section class="card blank"><span class="blank-icon">${icon(iconName,25)}</span><h2>${title}</h2><p>${desc}</p>${action||''}</section>`
}

const siteBase='https://www.velita.co/'
const destinations=[
 ['Home','','Velita'],['Modern homepage','modern/','Velita'],['Studio','studio','Velita'],['Work','work','Velita'],['Your demo','demo','Velita'],['Contact','contact','Velita'],['404 page','404.html','Velita'],
 ['App privacy policy','app-privacy/','App & legal'],['Delete account','delete-account/','App & legal'],
 ['Workspace sign-in','workspace/','Workspace access'],['Previous records','workspace/archive/','Workspace access'],
 ['Planner','planner/','Personal']
]
function pageLink(item,copy=true){
 const [title,path]=item,url=siteBase+path
 return `<div class="page-link"><a href="${url}" target="_blank" rel="noopener noreferrer"><span>${esc(title)}<small>velita.co/${path}</small></span>${icon('out',16)}</a>${copy?`<button class="icon" data-action="copy" data-value="${url}" aria-label="Copy ${esc(title)} link" title="Copy link">${icon('copy',16)}</button>`:''}</div>`
}
function linksPage(){
 const section=(name,more='')=>`<section class="card link-section"><h2>${name}</h2>${destinations.filter(d=>d[2]===name).map(d=>pageLink(d)).join('')}${more}</section>`
 const termsTask=tasks.find(t=>t.phase==="Legal & security"&&/draft terms/i.test(t.title))
 const terms=`<button class="terms-task" data-action="${termsTask?"task":"addTerms"}" data-value="${termsTask?.id||""}"><span>Terms &amp; conditions<small>Unpublished · ${termsTask?"Open draft task":"Create draft task"}</small></span>${icon('chevron',16)}</button>`
 const internal=Object.keys(pages).filter(k=>k!=='links').map(k=>`<button data-action="go" data-value="${k}">${icon(k,17)}${pages[k]}${icon('chevron',15)}</button>`).join('')
 return heading('Studio <em>links</em>','Open a page or copy its address.')+`<div class="links-grid"><div>${section('Velita')}</div><div>${section('App & legal',terms)}${section('Workspace access')}${section('Personal')}</div></div><section class="card link-section shortcuts"><h2>Workspace</h2><div>${internal}</div></section>`
}
async function copyLink(url){
 try{await navigator.clipboard.writeText(url);notify('Link copied')}
 catch{show('Copy link',`<label>Page address<input autofocus readonly value="${esc(url)}"></label>`);modal.querySelector('input').select()}
}

function notebook(){
 const add=`<button class="primary" data-action="note">${icon('plus',17)}New note</button>`
 return heading('Studio <em>notes</em>','A space for ideas, decisions and loose ends.',notes.length?add:'')+(notes.length?`<div class="notegrid">${notes.map((n,i)=>`<button class="card note" data-action="note" data-value="${i}"><span class="caps">Going Dutch ${icon('edit',16)}</span><h2>${esc(n.title)}</h2><p>${esc(n.text)}</p></button>`).join('')}</div>`:blank('notes','A blank page','Jot down an idea for Going Dutch.',add))
}
function activity(){
 return heading('Activity','Recent changes in your workspace.')+(historyLog.length?`<div class="card activity">${historyLog.map(h=>`<div><span class="avatar">${initials}</span><div><small>${esc(h.type)}</small><p>${esc(h.name)}</p></div><time>${esc(h.time)}</time></div>`).join('')}</div>`:blank('activity','No changes yet','Try checking off a task to see what the activity feed will look like.',arrow('go','Open tracker','tracker')))
}
const euroFormat=new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'})
const euros=cents=>euroFormat.format(cents/100)
const formatDay=s=>new Date(s+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
function finance(){
 let add=`<button class="primary" data-action="expense">${icon('plus',17)}Add expense</button>`
 return heading('Finance','Paid expenses in euros · Renewals shown in the billing currency.',add)+`<div class="totals">${['Expenses','Subscriptions','VAT included'].map((name,i)=>`<div class="card"><small>${name}</small><h2>${expenses.length?euros(expenses.reduce((s,e)=>s+(i===2?e.vat:i===1&&e.type!=='Subscription'?0:e.amount),0)):'—'}</h2></div>`).join('')}</div>`+
 financeDocs.ledger()
}
function render(){
 document.title=pages[route]+' · Velita'
 $main.innerHTML=({overview,projects,tracker,notes:notebook,customers:customers.page,business:tracker,finance,links:linksPage,activity})[route]()
 document.body.classList.toggle('compact',compact)
 if(route==='customers')customers.ready()
}
function navigate(page,f={},push=true){
 modal.close()
 document.body.classList.remove('expanded')
 route=Object.hasOwn(pages,page)?page:'overview'
 filters=route==='business'?{...f,phase:'Business'}:f
 if(push&&location.hash!=='#'+route)history.pushState(null,'','#'+route)
 sidebar();render();window.scrollTo(0,0)
 $main.focus({preventScroll:true})
}
function show(title,contents,klass=''){
 modal.className=klass
 modal.innerHTML=`<div class="capline"><h2 id="modal-heading">${title}</h2><button class="icon" data-action="close" aria-label="Close dialog">${icon('close',20)}</button></div>${contents}`
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
 modal.querySelector('[autofocus]')?.focus()
}
const formButtons=label=>`<div class="form-buttons"><button type="button" class="secondary" data-action="close">Cancel</button><button type="submit" class="primary">${label}</button></div>`
const hint=''
function editTask(id,seed){
 const t=tasks.find(t=>t.id===+id)||seed||{phase:filters.phase||'Product',priority:filters.priority||'Recommended',title:'',status:'To do'}
 show(id?`Task details`:'New task',
 `<form data-form="task" data-id="${id||''}">
 <p class="reference">Going Dutch ${id?' / GD-'+String(id).padStart(3,'0'):''}</p>
 <label>Task name<textarea name="title" rows="2" maxlength="160" required ${id?'':'autofocus'}>${esc(t.title)}</textarea></label>
 <div class="fields"><label>Status<select name="status">${options(statuses,t.status)}</select></label>
 <label>Priority<select name="priority">${options(priorities,t.priority)}</select></label></div>
 <label>Phase<select name="phase">${options(phases,t.phase)}</select></label>
 ${t.effort&&t.effort!=='—'?`<div class="estimate"><div><small>Hands-on effort</small>${esc(t.effort)}</div><div><small>Estimated duration</small>${esc(t.time)}</div></div>`:''}
 ${hint}${formButtons(id?'Apply changes':'Add task')}</form>`)
}
function editNote(value){
 const n=notes[value]
 show(n?'Edit note':'New note',`<form data-form="note" data-id="${value}">
 <label>Title<input name="title" required maxlength="70" autofocus value="${esc(n?.title||'')}"></label><label>Note<textarea name="text" rows="6" maxlength="20000" required>${esc(n?.text||'')}</textarea></label>${hint}${formButtons(n?'Apply changes':'Add note')}</form>`)
}
function editExpense(){financeDocs.expenseForm()}
function searchResults(q){
 const views=Object.keys(pages).filter(k=>pages[k].toLowerCase().includes(q.toLowerCase()))
 const list=tasks.filter(t=>matches(t,q))
 const urls=q.trim()?destinations.filter(d=>d.join(" ").toLowerCase().includes(q.trim().toLowerCase())).map(d=>pageLink(d,false)).join(""):""
 const matchedNotes=notes.map((n,i)=>({...n,i})).filter(n=>(n.title+' '+n.text).toLowerCase().includes(q.toLowerCase()))
 return views.map(k=>`<button data-action="go" data-value="${k}">${icon(k)}${pages[k]}</button>`).join('')+urls+matchedNotes.map(n=>`<button data-action="note" data-value="${n.i}">${icon('notes')}${esc(n.title)}</button>`).join('')+(list.length?`<small>Going Dutch · ${list.length} tasks</small>`:'')+list.map(t=>`<button data-action="task" data-value="${t.id}">${icon('tracker')}${esc(t.title)}</button>`).join('')||'<p class="empty">No results found.</p>'
}
function find(){
 show('Search workspace',`<label class="inline-search">${icon('search')}<input type="search" autofocus id="query" aria-label="Search workspace" placeholder="Tasks, notes or pages…"></label><div class="results">${searchResults('')}</div>`,'find')
}

function olderSummary(plan){
 const parts=[[plan.tasks,'task'],[plan.notes,'note'],[plan.expenses,'expense'],[plan.files,'attached file']].filter(([items])=>items.length).map(([items,word])=>plural(items.length,word))
 return parts.length>1?parts.slice(0,-1).join(', ')+' and '+parts.at(-1):parts[0]||''
}
function olderNotice(){
 const box=$('#older-records'),plan=store.older&&!store.older.hidden?store.older.compare(allRecords()):null
 box.hidden=!plan?.count
 if(plan?.count)box.innerHTML=`<span>This browser has older records that aren’t in your synced workspace: ${olderSummary(plan)}.</span><button data-action="olderDownload">Download</button><button data-action="olderReview">Add to workspace</button><button data-action="olderHide">Hide</button>`
}
async function olderDownload(){
 try{
  const {name,blob,lost}=await store.older.download()
  const a=document.createElement('a')
  a.download=name
  a.href=URL.createObjectURL(blob)
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  notify(lost?`Downloaded without ${plural(lost,'file')} this browser no longer has`:'Older records downloaded')
 }catch{notify('Couldn’t read the older records. Try again.')}
}
async function olderHide(){
 await store.older.hide()
 olderNotice()
 notify('Hidden. Find them again in Workspace storage.')
}
function olderReview(){
 const plan=store.older.compare(allRecords())
 const group=(name,items)=>items.length?`<h3>${name}</h3><ul>${items.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`:''
 show('Add older records',`<div class="about"><p>These are saved only in this browser. They will be added next to your synced records, and nothing already synced will change.</p>
 <div class="older-list">${group('Tasks',plan.tasks.map(t=>t.title))}${group('Notes',plan.notes.map(n=>n.title))}${group('Expenses',plan.expenses.map(e=>`${e.title} · ${formatDay(e.date)} · ${euros(e.amount)}`))}${group('Attached files',plan.files.map(f=>`${f.attachment.title} · for ${f.title}`))}</div>
 ${plan.changed?`<p>${plural(plan.changed,'other record')} here ${plan.changed===1?'differs':'differ'} from the synced version. The synced version stays. Download to keep the older one too.</p>`:''}
 <p role="alert" id="older-status"></p>
 <div class="form-buttons"><button class="secondary" data-action="olderDownload">Download</button><button class="primary" id="older-add" data-action="olderAdd">Add to workspace</button></div></div>`)
}
async function olderAdd(){
 const button=$('#older-add'),status=$('#older-status')
 if(button.disabled)return
 if(busy||reading||localChanges!==savedChanges){status.textContent='Wait for your other changes to save, then try again.';return}
 button.disabled=busy=true
 status.textContent='Adding…'
 const start=localChanges
 try{
  const {record,added,lost}=await store.older.merge(count=>({type:'Older records added',name:plural(count,'record'),time:clock({day:'numeric',month:'short'})+' · '+time()}))
  const missing=lost?`${plural(lost,'attached file')} could not be read from this browser.`:''
  if(!added&&lost){status.textContent=missing;return}
  store.older=null
  olderNotice()
  // An edit made meanwhile stays in this tab and goes through the usual conflict warning.
  if(start===localChanges){updateFromServer(record);render()}
  if(status.isConnected)modal.close()
  if(missing)show('Older records added',`<div class="about"><p>${plural(added,'record')} added. ${missing}</p></div>`)
  else notify(added?plural(added,'older record')+' added':'These records are already in your workspace')
 }catch(err){
  status.textContent=err.code==='size'?'Your workspace is too full to add these records. Nothing was changed. You can still download them.':err.code==='conflict'?'Your workspace changed on another device. Nothing was changed. Try again.':'Couldn’t add the records. Check your connection and try again.'
 }finally{
  button.disabled=busy=false
  flush()
 }
}

async function leave(){
 if(localChanges!==savedChanges||busy){
  show('Changes not saved',`<div class="about"><p>Wait for your changes to save before signing out. You can also download the unsaved records.</p><button class="secondary" data-action="backup">Download records</button></div>`)
  return
 }
 try{await signOut()}catch{notify('Unable to sign out. Try again.')}
}
function importIntro(){
 return `<div class="empty"><p>Start with your Going Dutch checklist or add a new task.</p><button class="textlink" data-action="importList">Import checklist ${icon('right',15)}</button> <button class="textlink" data-action="restore">Restore a backup ${icon('right',15)}</button></div>`
}
function importList(){
 show('Import checklist',`<div class="about"><p>Choose your Velita checklist JSON file. Existing tasks, expenses and notes stay as they are.</p><label>Checklist file<input type="file" id="list-file" accept=".json,application/json"></label><p role="status" id="list-status"></p><div class="form-buttons"><button class="secondary" data-action="close">Cancel</button><button class="primary" id="list-import" disabled>Import tasks</button></div></div>`)
 const picker=$('#list-file'),button=$('#list-import'),status=$('#list-status')
 let items=[]
 picker.onchange=async()=>{
  items=[]
  button.disabled=true
  try{
   const file=picker.files[0]
   if(!file||file.size>3000000)throw Error()
   const json=JSON.parse(await file.text())
   const list=json.tasks||json.data?.tasks
   if(!Array.isArray(list)||list.length>2000)throw Error()
   const ids=new Set(tasks.map(t=>t.id)),names=new Set(tasks.map(t=>t.title.toLowerCase().trim()))
   let nextId=Math.max(83,...ids)
   for(const t of list){
    if(!Number.isSafeInteger(t.id)||t.id<1||t.id>1000000||typeof t.title!=='string'||!t.title.trim()||t.title.length>180||!phases.includes(t.phase)||!priorities.includes(t.priority)||!statuses.includes(t.status))throw Error()
    const title=t.title.trim()
    if(names.has(title.toLowerCase()))continue
    names.add(title.toLowerCase())
    const id=ids.has(t.id)?++nextId:t.id
    nextId=Math.max(nextId,id)
    ids.add(id)
    items.push({id,title,status:t.status,phase:t.phase,priority:t.priority,effort:String(t.effort||'—').slice(0,100),time:String(t.time||'—').slice(0,100)})
   }
   status.textContent=items.length?`${items.length} new tasks ready to import.`:'These tasks are already in your workspace.'
   button.disabled=!items.length
  }catch{items=[];status.textContent='Choose a valid Velita checklist JSON file.'}
 }
 button.onclick=()=>{
  if(!items.length||button.disabled)return
  button.disabled=true
  tasks.push(...items)
  log('Checklist imported',items.length+' tasks')
  modal.close();render();changed('Checklist imported')
 }
}

const plural=(n,word)=>`${n} ${word}${n===1?'':'s'}`
const planCount=plan=>[[plan.tasks,'task'],[plan.notes,'note'],[plan.expenses,'expense']].filter(([list])=>list.length).map(([list,word])=>plural(list.length,word)).join(', ')
const nameList=list=>`<ul>${list.map(text=>`<li>${esc(text)}</li>`).join('')}</ul>`
function restorePreview(plan){
 const people=plan.customers,fileCount=plan.attachments.length-plan.missing.length,active=people.added.filter(c=>c.active)
 const total=[planCount(plan),people.added.length&&plural(people.added.length,'customer')].filter(Boolean).join(', ')
 return `<p><b>${total?`${total}${fileCount?` and ${plural(fileCount,'attached file')}`:''} ready to restore.`:'There is nothing new to restore from this file.'}</b></p>`
  +(plan.same?`<p>${plural(plan.same,'record')} already in your workspace.</p>`:'')
  +(plan.kept.length?`<p>${plural(plan.kept.length,'record')} changed since this backup. Your current version stays:</p>${nameList(plan.kept)}`:'')
  +(plan.missing.length?`<p>${plural(plan.missing.length,'attached file')} not included in the backup. Attach again from your own copies:</p>${nameList(plan.missing.map(f=>f.name+' · '+f.owner))}`:'')
  +(people.problem?`<p>${esc(people.problem)}</p>`:'')
  +(people.here?`<p>${plural(people.here,'customer')} already here ${people.here===1?'stays':'stay'} as ${people.here===1?'it is':'they are'}.</p>`:'')
  +(active.length?`<p>${active.length===1?'This customer':'These customers'} will be able to log in to their demo again:</p>${nameList(active.map(c=>c.name))}`:'')
  +(people.missing.length?`<p>${plural(people.missing.length,'demo website')} not included in the backup. Upload again from your own copies:</p>${nameList(people.missing.map(f=>f.name+' · '+f.owner))}`:'')
}
// Customers live outside the workspace record, so they are compared with what is stored right now.
async function customerPlan(opened){
 const none={added:[],here:0,missing:[],problem:''}
 if(!opened.customers)return none
 const saved=parseCustomers(opened.customers)
 if(!saved.length)return none
 let existing
 try{existing=await customerStore.load()}
 catch(err){return {...none,problem:`The ${plural(saved.length,'customer')} in this backup can’t be restored right now. ${err.code==='permission-denied'?'Switch on the Customers page first.':'Check your connection and choose the file again.'}`}}
 const plan=planCustomers(saved,existing)
 return {...plan,problem:'',missing:await attachSites(plan.added,opened.readSite)}
}
function restore(){
 show('Restore a backup',`<div class="about"><p>Choose a Velita-backup.zip or Velita-workspace.json file. Its tasks, notes and expenses are added to this workspace, with attached files and customers if the backup has them. Records already here are not changed.</p><label>Backup file<input type="file" id="backup-file" accept=".zip,.json,application/zip,application/json"></label><div role="status" id="backup-status"></div><p class="hint">Activity and preferences are not restored.</p><div class="form-buttons"><button class="secondary" data-action="close">Cancel</button><button class="primary" id="backup-restore" disabled>Restore records</button></div></div>`)
 const picker=$('#backup-file'),button=$('#backup-restore'),status=$('#backup-status')
 let plan=null
 picker.onchange=async()=>{
  const file=picker.files[0]
  const current=()=>file===picker.files[0]&&picker.isConnected&&modal.open
  plan=null
  button.disabled=true
  status.replaceChildren()
  if(!file)return
  let message
  try{
   status.innerHTML='<p>Checking the backup…</p>'
   const opened=await openBackup(file)
   if(!current())return
   const next=planRestore(parseBackup(opened.text,{phases,priorities}),{tasks,notes,expenses})
   await attachFiles(next,async d=>current()?opened.read(d):null,(n,total)=>{if(current())status.innerHTML=`<p>Checking file ${n} of ${total}…</p>`})
   if(!current())return
   const merged=JSON.stringify({...allRecords(),tasks:[...tasks,...next.tasks],notes:[...notes,...next.notes],expenses:[...expenses,...next.expenses]},(key,value)=>value instanceof File?fileInfo(value):value)
   // Same limit as a cloud save, with room for the activity entry.
   if(store.cloud&&new TextEncoder().encode(merged).length>990000)throw Object.assign(Error('These records and the ones already here are too large to sync together. Nothing was restored.'),{code:'backup'})
   next.customers=await customerPlan(opened)
   if(!current())return
   plan=next
   status.innerHTML=restorePreview(plan)
   button.disabled=!planCount(plan)&&!plan.customers.added.length
   return
  }catch(err){message=err.code==='backup'?err.message:'Couldn’t read this file. Try choosing it again.'}
  if(current())status.innerHTML=`<p>${esc(message)}</p>`
 }
 button.onclick=async()=>{
  if(!plan||button.disabled)return
  button.disabled=picker.disabled=true
  const records=planCount(plan),people=plan.customers.added
  if(records){
   tasks.push(...plan.tasks)
   notes.push(...plan.notes)
   expenses.push(...plan.expenses)
   log('Backup restored',records)
   render()
   changed('Backup restored')
  }
  if(!people.length){modal.close();return}
  const failed=[]
  restoring=true
  for(const [i,c] of people.entries()){
   if(status.isConnected)status.innerHTML=`<p>Adding customer ${i+1} of ${people.length}…</p>`
   try{await customerStore.restore(c)}catch{failed.push(c.name)}
  }
  restoring=false
  if(status.isConnected)modal.close()
  customers.refresh()
  if(!failed.length)notify('Backup restored')
  else if(!modal.open)show('Some customers were not restored',`<div class="about"><p>Check your connection, then restore the same backup again. What is already back will be skipped.</p>${nameList(failed)}</div>`)
  else notify('Some customers were not restored. Restore the same backup again.')
 }
}

function storage(){
 show('Private workspace',`<div class="about"><p>${store.cloud?"Your tasks, notes, expenses and files sync to your Velita account. Changes appear on return or within 30 seconds.":"Records are saved in this browser under your Velita login. Sync is not connected yet. Keep this browser’s data and download a backup before moving devices."}</p><p>Excel and the previous dashboard stay separate. Open Previous records from Studio links to find the old dashboard.</p><button class="textlink" data-action="importList">Import checklist</button><button class="secondary" data-action="fullBackup">${icon('notes',16)} Download backup</button> <button class="secondary" data-action="restore">${icon('reset',16)} Restore</button>${store.older?.compare(allRecords()).count?'<p>This browser also has older records that aren’t in your synced workspace.</p><button class="textlink" data-action="olderReview">See older records</button>':''}<p class="hint">The backup is one ZIP file with your tasks, notes, expenses, attached files and customers.</p><button class="textlink" data-action="backup">Download records only</button><p class="hint">Quicker and smaller. Includes file names and labels, not the files themselves or your customers.</p></div>`)
}
function settings(){
 show('Workspace preferences',`<div class="about"><p>${esc(user.email||user.displayName||"Velita")}</p><p>Studio time follows Rotterdam.</p><label class="compact-toggle"><input type="checkbox" name="compact" ${compact?'checked':''}>Compact task rows</label>${hint}${arrow('storage','Workspace storage')}<div class="account-exit"><a href="https://www.velita.co/" rel="noreferrer">Back to Velita ${icon('out',14)}</a><button class="textlink" data-action="exit">Sign out ${icon('exit',16)}</button></div></div>`)
}
function notify(msg,id){
 clearTimeout(toastId)
 $('#alerts').innerHTML=`<div>${icon('check',16)}${msg}${id?`<button data-action="undo" data-value="${id}">Undo</button>`:''}</div>`
 toastId=setTimeout(()=>$('#alerts').replaceChildren(),3800)
}
function log(type,name){historyLog.unshift({type,name,time:clock({day:'numeric',month:'short'})+' · '+time()});historyLog.splice(200)}
function changeStatus(id,undo=false){
 const t=tasks.find(t=>t.id===+id)
 if(t.status==='Done')t.status=priorState.get(t.id)||'To do'
 else{priorState.set(t.id,t.status);t.status='Done'}
 log(statusLabel(t.status),t.title)
 render()
 changed(undo?'Change undone':t.status==='Done'?'Task completed':'Task reopened',undo?null:id)
}
document.addEventListener('submit',e=>{
 e.preventDefault()
 const form=e.target, {form:k,id}=form.dataset
 if(!ready)return
 if(k==='customer'){customers.submit(form);return}
 if(k==='docs'){financeDocs.submit(form);return}
 const item=Object.fromEntries(new FormData(form))
 item.title=item.title.trim()
 if(!item.title){form.elements.title.value='';form.elements.title.reportValidity();return}
 if(k==='task'){
  if(id)Object.assign(tasks.find(t=>t.id===+id),item)
  else tasks.unshift({...item,id:Math.max(83,...tasks.map(t=>t.id))+1})
  log(id?'Task updated':'Task added',item.title)
 }else if(k==='note'){
  if(id!=='')notes[+id]=item
  else notes.unshift(item)
  log(id!==''?'Note updated':'Note added',item.title)
 }else{
  if(!financeDocs.saveExpense(form,item))return
  log(id?'Expense updated':'Expense added',item.title)
 }
 modal.close()
 if(!id&&k==='task'&&['tracker','business'].includes(route)){
   if(route==='business'&&item.phase!=='Business')navigate('tracker')
   else navigate(route)
 }else render()
 changed(id!==''?'Changes saved':'Saved')
})
document.addEventListener('input',e=>{
 const el=e.target
 if(el.id==='query')$('.results').innerHTML=searchResults(el.value.trim())
 if(el.closest('.filters')){filters[el.name]=el.value;$('.full').innerHTML=visibleRows()}
 if(el.name==='compact'){compact=el.checked;render();changed('Preferences saved')}

})
function toggleMenu(){
 const mobile=isMobile()
 document.body.classList.toggle(mobile?'expanded':'collapsed')
 updateSidebar()
 if(mobile)(document.body.classList.contains('expanded')?$('.closeMenu'):$('#top button')).focus()
}
document.addEventListener('click',e=>{
 const target=e.target.closest('[data-action]')
 if(!target)return
 const {action,value:v=''}=target.dataset
 const actions={
 go:()=>navigate(v),sidebar:toggleMenu,close:()=>modal.close(),find,profile:settings,storage,backup,fullBackup,restore,importList,olderDownload,olderReview,olderAdd,olderHide,exit:leave,retryRead:refreshWorkspace,retrySave:flush,copy:()=>copyLink(v),reload:()=>location.reload(),
 addTerms:()=>editTask('',{title:'Draft terms and informational disclaimer',phase:'Legal & security',priority:'Critical',status:'To do'}),task:()=>editTask(v),check:()=>changeStatus(v),undo:()=>changeStatus(v,true),add:()=>editTask(),note:()=>editNote(v),expense:editExpense,
 status:()=>navigate('tracker',{status:v}),phase:()=>navigate('tracker',{phase:v}),critical:()=>navigate('tracker',{status:'Open',priority:'Critical'}),clear:()=>navigate(route)
 }
 actions[action]?.()
})
modal.addEventListener('click',e=>{
 if(e.target!==modal)return
 const {left,top,right,bottom}=modal.getBoundingClientRect()
 if(e.clientX<left||e.clientX>right||e.clientY<top||e.clientY>bottom)modal.close()
})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!modal.open&&document.body.classList.contains('expanded'))toggleMenu()
 if(!ready)return
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'&&!modal.open){e.preventDefault();document.body.classList.remove('expanded');updateSidebar();find()}
 if(e.target.id==='query'){
 if(e.key==='Enter')$('.results button,.results a')?.click()
 if(e.key==='ArrowDown'){e.preventDefault();$('.results button,.results a')?.focus()}
 }else if(e.target.closest('.results')&&['ArrowUp','ArrowDown'].includes(e.key)){
  e.preventDefault()
  const els=[...document.querySelectorAll('.results button,.results a')]
  ;(els[els.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)]||$('#query')).focus()
 }
})
setInterval(()=>{if($('#localTime')){$('#localTime').textContent=time();$('#hello').textContent=greeting();$('#date').textContent=clock({weekday:'long',day:'numeric',month:'long'})}},15000)
window.addEventListener('popstate',()=>{if(ready&&location.hash!=='#content')navigate(location.hash.slice(1),{},false)})
matchMedia('(max-width: 960px)').addEventListener('change',()=>{if(ready){document.body.classList.remove('expanded');sidebar()}})

let version=0,localChanges=0,savedChanges=0,busy=false,reading=false,syncState='ok',toastOnSave=null,ready=false
function saveBadge(){
 const badge=$('#save-badge')
 if(!badge)return
 badge.dataset.state=syncState
 const labels={ok:store.cloud?'Synced':'This browser',busy:'Saving…',error:'Unsaved',offline:'Offline'}
 badge.innerHTML=icon(syncState==='ok'?'lock':'clock',15)+labels[syncState]
}
function warnSync(message,retry,conflict=false){
 const box=$('#sync-warning')
 syncState=localChanges!==savedChanges?'error':'offline'
 saveBadge()
 box.hidden=false
 box.innerHTML=`<span>${esc(message)}</span>`+(conflict?`<button data-action="backup">Download unsaved records</button><button data-action="reload">Load latest</button>`:`<button data-action="${retry}">Try again</button>`)
}
function allRecords(){
 return {tasks,notes,expenses,compact,historyLog:historyLog.slice(0,200)}
}
const uploadCache=new Set()
const fileInfo=file=>({name:file.name,size:file.size})
function snapshot(){
 const records=allRecords()
 const uploads=[]
 const data=JSON.stringify({rev:version,data:records},function(key,value){
  if(key==='file'&&value instanceof File){
   if(!uploadCache.has(this.id))uploads.push([this.id,value])
   return fileInfo(value)
  }
  return value
 })
 return {data,uploads}
}
let restoring=false
function saveFile(blob,name){
 const a=document.createElement('a')
 a.download=name
 a.href=URL.createObjectURL(blob)
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
// Records only. Works without a connection, so it also covers unsaved changes.
function backup(){
 saveFile(new Blob([snapshot().data],{type:'application/json'}),'Velita-workspace.json')
}
async function fullBackup(){
 show('Download backup',`<div class="about"><div role="status" id="backup-status"><p>Preparing your backup…</p></div><p class="hint">Keep this window open. Large files can take a few minutes.</p><div class="form-buttons"><button class="secondary" data-action="close">Cancel</button><button class="primary" id="backup-save" disabled>Save again</button></div></div>`)
 const status=$('#backup-status'),button=$('#backup-save')
 const current=()=>status.isConnected&&modal.open
 try{
  let people=null,problem=''
  try{people=await customerStore.load()}
  catch(err){problem=err.code==='permission-denied'?'Your Customers page is not switched on, so it is not included.':'Your customers could not be read and are not in this backup. Check your connection and try again.'}
  if(!current())return
  const {blob,count,missing}=await createBackup(snapshot().data,async d=>{
   if(!current())throw Error('Cancelled')
   return financeDocs.originalFile(d.id)
  },(n,total)=>{if(current())status.innerHTML=`<p>Collecting file ${n} of ${total}…</p>`},people,id=>{
   if(!current())throw Error('Cancelled')
   return customerStore.html(id)
  })
  if(!current())return
  const save=()=>saveFile(blob,'Velita-backup.zip')
  status.innerHTML=`<p><b>Your backup is ready with your records${people?.length?',':' and'} ${plural(count,'attached file')}${people?.length?` and ${plural(people.length,'customer')}`:''}.</b></p>`
   +(people?.length?'<p>It holds your customers’ usernames and PINs, so keep the file private.</p>':'')
   +(problem?`<p>${problem}</p>`:'')
   +(missing.length?`<p>${plural(missing.length,'file')} could not be read and ${missing.length===1?'is':'are'} not in this backup. Check your connection and try again:</p>${nameList(missing.map(f=>f.name+' · '+f.owner))}`:'')
  modal.querySelector('.hint').remove()
  modal.querySelector('.form-buttons .secondary').textContent='Close'
  button.onclick=save
  button.disabled=false
  save()
 }catch(err){if(current())status.innerHTML=`<p>${esc(err.code==='backup'?err.message:'Couldn’t make the backup. Try again, or download records only.')}</p>`}
}
function updateFromServer(record){
 if(record.data){
  compact=record.data.compact===true
  document.body.classList.toggle("compact",compact)
  for(const [name,list] of Object.entries({tasks,notes,expenses,historyLog})){
   list.splice(0,list.length,...record.data[name])
  }
 }
 version=record.rev
 priorState.clear()
}
async function refreshWorkspace(){
 if(reading||busy||localChanges!==savedChanges||modal.open||document.hidden)return
 reading=true
 const start=localChanges
 try{
  const fresh=await store.load()
  const record=ready&&fresh.rev===version?null:fresh
  if(start!==localChanges||modal.open)return
  if(record){
   if(!Number.isInteger(record.rev)||record.rev<version)throw Error()
   updateFromServer(record)
  }
  $('#sync-warning').hidden=true
  syncState='ok'
  if(!ready){
   ready=true
   navigate(location.hash.slice(1),{},false)
  }else if(record)render()
  olderNotice()
  saveBadge()
 }catch{
  if(!ready){$main.innerHTML='<button class="secondary" data-action="exit">Sign out</button>';$("#top").textContent="Velita"}
  if(start===localChanges)warnSync(ready?'Couldn’t check for updates.':'Couldn’t open your private workspace. Check your connection and sign-in.','retryRead')
 }finally{reading=false}
}
function changed(message,undoId){
 localChanges++
 toastOnSave=[message,undoId]
 flush()
}
async function flush(){
 if(busy||savedChanges===localChanges)return
 busy=true
 syncState='busy'
 saveBadge()
 $('#sync-warning').hidden=true
 try{
  while(savedChanges!==localChanges){
   const change=localChanges,{data,uploads}=snapshot()
   const newRev=await store.save(JSON.parse(data).data,version,uploads,true)
   for(const [id] of uploads)uploadCache.add(id)
   version=newRev
   savedChanges=change
  }
  syncState='ok'
  saveBadge()
  if(toastOnSave)notify(...toastOnSave)
 }catch(err){
  if(err.code==='conflict')warnSync('Newer records exist. Your edits are still in this tab. The download includes records only.','',true)
  else warnSync(err.code==='size'?'Records are too large to save. Keep this tab open.':'Not saved. Keep this tab open and check your connection and free space.','retrySave')
 }finally{busy=false}
}
window.addEventListener('beforeunload',event=>{
 if(savedChanges!==localChanges||restoring){event.preventDefault();event.returnValue=true}
})
window.addEventListener('online',()=>localChanges!==savedChanges?flush():refreshWorkspace())
window.addEventListener('focus',refreshWorkspace)
document.addEventListener('visibilitychange',refreshWorkspace)
setInterval(refreshWorkspace,store.cloud?30000:60000)
const customers=customersPage({esc,icon,heading,show,formButtons,notify,render,sidebar,modal,showing:()=>ready&&route==='customers'},customerStore,user.uid)
window.addEventListener('focus',customers.refresh)
setInterval(customers.refresh,30000)
refreshWorkspace().then(customers.refresh)



}
