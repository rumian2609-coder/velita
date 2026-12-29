import {checkLogins,loginKey} from '../../demo-store.mjs?v=1'

// velitaCustomers/{id}      name, username and PIN. Only the studio account reads it.
// velitaLogins/{hash}       points a username and PIN at a demo.
// velitaDemos/{id}          what the customer opens, with site/page and notes under it.
export async function openCustomers(app){
 const {getFirestore,collection,doc,getDoc,getDocs,updateDoc,writeBatch,deleteField,Timestamp}=await import('https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore-lite.js')
 const db=getFirestore(app)
 const customer=id=>doc(db,'velitaCustomers',id),demo=id=>doc(db,'velitaDemos',id),page=id=>doc(db,'velitaDemos',id,'site','page')
 const notes=id=>collection(db,'velitaDemos',id,'notes')
 const login=async c=>doc(db,'velitaLogins',await loginKey(c.username,c.pin))
 const millis=t=>t?.toMillis?.()??null
 let checked=false
 return {
  async load(){
   if(!checked){await checkLogins();checked=true}
   const [people,demos]=await Promise.all([getDocs(collection(db,'velitaCustomers')),getDocs(collection(db,'velitaDemos'))])
   const byId=new Map(demos.docs.map(d=>[d.id,d.data()]))
   const list=await Promise.all(people.docs.map(async p=>{
    const {name,username,pin,created}=p.data(),d=byId.get(p.id)||{}
    const kept=(await getDocs(notes(p.id))).docs.map(n=>({id:n.id,tag:n.data().tag,text:n.data().text,done:n.data().done===true,read:n.data().read===true,at:millis(n.data().at)}))
    return {id:p.id,name,username,pin,created,active:d.open===true,seen:millis(d.seen),
     site:d.type==='link'?{type:'link',url:d.url}:d.type==='file'?{type:'file',name:d.file,rev:d.rev}:null,
     notes:kept.sort((a,b)=>b.at-a.at)}
   }))
   return list.sort((a,b)=>b.created-a.created)
  },
  async html(id){return (await getDoc(page(id))).data()?.html||''},
  // Everything about a customer changes together, or not at all.
  async save(c,before){
   const id=before?.id||doc(collection(db,'velitaCustomers')).id
   const batch=writeBatch(db),was=before&&await login(before),now=await login(c)
   if(was&&was.id!==now.id)batch.delete(was)
   batch.set(now,{demo:id})
   batch.set(customer(id),{name:c.name,username:c.username,pin:c.pin,created:before?.created||Date.now()})
   const {site}=c,shown={name:c.name,open:before?before.active:true,type:site?.type||null,url:site?.type==='link'?site.url:null,file:site?.type==='file'?site.name:null}
   if(site?.html!=null){shown.rev=Date.now();batch.set(page(id),{html:site.html})}
   else if(site?.type!=='file'&&before?.site?.type==='file'){shown.rev=deleteField();batch.delete(page(id))}
   batch.set(demo(id),shown,{merge:true})
   await batch.commit()
   return id
  },
  // Adds a customer from a backup under its old ID. The login comes last and in one step with the customer,
  // so a restore that stops halfway leaves nothing that works, and running it again finishes the job.
  async restore(c){
   if((await getDoc(customer(c.id))).exists())return
   const time=t=>t===null?null:Timestamp.fromMillis(t)
   for(let i=0;i<c.notes.length;i+=400){
    const batch=writeBatch(db)
    for(const {id,tag,text,done,read,at} of c.notes.slice(i,i+400))batch.set(doc(notes(c.id),id),{tag,text,done,read,at:time(at)})
    await batch.commit()
   }
   const {site}=c,batch=writeBatch(db)
   if(site?.type==='file')batch.set(page(c.id),{html:site.html})
   const shown={name:c.name,open:c.active,type:site?.type||null,url:site?.type==='link'?site.url:null,file:site?.type==='file'?site.name:null}
   if(site?.type==='file')shown.rev=Date.now()
   if(c.seen!==null)shown.seen=time(c.seen)
   batch.set(demo(c.id),shown)
   batch.set(await login(c),{demo:c.id})
   batch.set(customer(c.id),{name:c.name,username:c.username,pin:c.pin,created:c.created})
   await batch.commit()
  },
  async setActive(id,open){await updateDoc(demo(id),{open})},
  async setNotes(id,ids,change){
   for(let i=0;i<ids.length;i+=400){
    const batch=writeBatch(db)
    for(const n of ids.slice(i,i+400))batch.update(doc(notes(id),n),change)
    await batch.commit()
   }
  },
  async remove(c){
   // Stop the login first, so nothing new arrives while the rest is deleted.
   const first=writeBatch(db)
   first.delete(await login(c));first.update(demo(c.id),{open:false})
   await first.commit()
   const {docs}=await getDocs(notes(c.id))
   for(let i=0;i<docs.length;i+=400){
    const batch=writeBatch(db)
    docs.slice(i,i+400).forEach(n=>batch.delete(n.ref))
    await batch.commit()
   }
   const last=writeBatch(db)
   last.delete(page(c.id));last.delete(demo(c.id));last.delete(customer(c.id))
   await last.commit()
  }
 }
}
