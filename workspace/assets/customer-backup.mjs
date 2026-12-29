// Customers in a workspace backup: their login, demo website and notes.
// A restore only adds customers. One with the same username, or the same ID, stays as it is.
const invalid=message=>Object.assign(Error(message),{code:'backup'})
const mostHtml=900000
const isObject=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
const isText=(v,max)=>typeof v==='string'&&!!v.trim()&&v.length<=max
const isId=v=>typeof v==='string'&&/^[A-Za-z0-9]{1,64}$/.test(v)
const isTime=v=>Number.isSafeInteger(v)&&v>=0&&v<=8e12
const maybeTime=v=>v===null||isTime(v)

function customersText(list){
 return JSON.stringify({customers:list.map(({id,name,username,pin,created,active,seen,site,notes})=>({id,name,username,pin,created,active,seen,
  site:site&&(site.type==='link'?{type:'link',url:site.url}:{type:'file',name:site.name}),
  notes:notes.map(({id,tag,text,done,read,at})=>({id,tag,text,done,read,at}))}))})
}
function readSite(site){
 if(site===null)return null
 if(!isObject(site))return undefined
 if(site.type==='file')return isText(site.name,1000)?{type:'file',name:site.name}:undefined
 if(site.type!=='link'||!isText(site.url,5000))return undefined
 try{const url=new URL(site.url);return url.protocol==='https:'?{type:'link',url:url.href}:undefined}catch{return undefined}
}
function readCustomer(c){
 if(!isObject(c))return 'format'
 if(!isId(c.id))return 'ID'
 if(!isText(c.name,200))return 'name'
 if(typeof c.username!=='string'||!/^[a-z0-9][a-z0-9-]{0,29}$/.test(c.username))return 'username'
 if(typeof c.pin!=='string'||!/^\d{4}$/.test(c.pin))return 'PIN'
 if(typeof c.active!=='boolean'||!isTime(c.created)||!maybeTime(c.seen))return 'login'
 const site=readSite(c.site)
 if(site===undefined)return 'website'
 if(!Array.isArray(c.notes)||!c.notes.every(n=>isObject(n)&&isId(n.id)&&['Change','Like','Question'].includes(n.tag)&&isText(n.text,600)&&typeof n.done==='boolean'&&typeof n.read==='boolean'&&maybeTime(n.at))||new Set(c.notes.map(n=>n.id)).size!==c.notes.length)return 'note'
 return {id:c.id,name:c.name,username:c.username,pin:c.pin,created:c.created,active:c.active,seen:c.seen,site,
  notes:c.notes.map(({id,tag,text,done,read,at})=>({id,tag,text,done,read,at}))}
}
function parseCustomers(text){
 let list
 try{list=JSON.parse(text).customers}catch{}
 if(!Array.isArray(list))throw invalid('This backup file is damaged or incomplete.')
 const customers=list.map((c,i)=>{
  const result=readCustomer(c)
  if(typeof result==='string')throw invalid(`Customer ${i+1} in this file has an invalid ${result}. Nothing was restored.`)
  return result
 })
 for(const key of ['id','username'])if(new Set(customers.map(c=>c[key])).size!==customers.length)throw invalid(`Two customers in this file share the same ${key==='id'?'ID':key}. Nothing was restored.`)
 return customers
}
function planCustomers(saved,existing){
 const ids=new Set(existing.map(c=>c.id)),usernames=new Set(existing.map(c=>c.username))
 const added=saved.filter(c=>!ids.has(c.id)&&!usernames.has(c.username))
 return {added,here:saved.length-added.length}
}
// Puts the uploaded pages held by the backup on the customers being restored. A customer whose page is missing
// comes back without a website, and the page is listed.
async function attachSites(customers,read){
 const missing=[]
 for(const c of customers)if(c.site?.type==='file'){
  const bytes=await read(c.id,mostHtml)
  if(bytes)c.site.html=new TextDecoder().decode(bytes)
  else{missing.push({name:c.site.name,owner:c.name});c.site=null}
 }
 return missing
}

export {customersText,parseCustomers,planCustomers,attachSites}
