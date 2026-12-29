// The whole flow in a real browser: the workspace and velita.co pages, the Firebase
// SDK from npm, and the emulator with the rules that the Customers page hands out.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {chromium} from 'playwright'

const root=new URL('../../../',import.meta.url),sdk=new URL('node_modules/firebase/',import.meta.url)
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.ttf':'font/ttf','.mp4':'video/mp4','.webm':'video/webm'}
const shots=process.env.SHOTS
let server,base,browser
test.before(async()=>{
 server=createServer(async(q,r)=>{
  let path=new URL(q.url,'http://x').pathname.slice(1);if(!path||path.endsWith('/'))path+='index.html';else if(!extname(path))path+='.html' // as GitHub Pages does
  try{const body=await readFile(new URL(path,root));r.writeHead(200,{'content-type':types[extname(path)]||'application/octet-stream'}).end(body)}catch{r.writeHead(404).end()}
 })
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
 base='http://127.0.0.1:'+server.address().port
 browser=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{})
})
test.after(async()=>{await browser?.close();server?.close()})

const auth=`let cb;const auth={currentUser:{uid:globalThis.testUid,displayName:'Test',email:'t@example.test'}};
export const getAuth=()=>auth,onAuthStateChanged=(a,f)=>{cb=f;setTimeout(()=>f(auth.currentUser))},signInWithEmailAndPassword=async()=>{},sendPasswordResetEmail=async()=>{},signOut=async()=>{auth.currentUser=null;cb(null)}`
const lite=`import * as real from 'https://www.gstatic.com/firebasejs/12.17.1/real-lite.js'
export * from 'https://www.gstatic.com/firebasejs/12.17.1/real-lite.js'
const known=new Map()
export function getFirestore(app){
 if(!known.has(app)){const db=real.getFirestore(app);real.connectFirestoreEmulator(db,'127.0.0.1',8080,app.name==='demo'?{}:{mockUserToken:{sub:globalThis.testUid}});known.set(app,db)}
 return known.get(app)
}`
async function open(path,uid,size={width:1440,height:900}){
 const context=await browser.newContext({viewport:size,permissions:['clipboard-read','clipboard-write']}),errors=[]
 await context.addInitScript(id=>{globalThis.testUid=id},uid)
 await context.route('https://**',r=>r.abort())
 await context.route('https://www.velita.co/**',async r=>r.fulfill({contentType:'text/html',body:await readFile(new URL(new URL(r.request().url()).pathname.slice(1),root))}))
 await context.route('https://www.gstatic.com/firebasejs/**',async r=>{
  const name=r.request().url().split('/').pop(),js=body=>r.fulfill({contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body})
  if(name==='firebase-auth.js')return js(auth)
  if(name==='firebase-firestore-lite.js')return js(lite)
  const text=await readFile(new URL(name==='real-lite.js'?'firebase-firestore-lite.js':name,sdk),'utf8')
  return js(text.replaceAll('velita-1d360','demo-velita'))
 })
 // The emulator only serves its own project name.
 for(const f of ['workspace/assets/access.mjs','demo-store.mjs'])await context.route('**/'+f+'*',async r=>r.fulfill({contentType:'text/javascript',body:(await readFile(new URL(f,root),'utf8')).replaceAll('velita-1d360','demo-velita')}))
 const page=await context.newPage();page.setDefaultTimeout(9000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto(base+path)
 return {page,errors,context,shot:name=>shots&&page.screenshot({path:`${shots}/${name}.png`})}
}
async function login(page,user,pin){
 if(await page.isVisible('#demoStart'))await page.click('#demoStart')
 await page.fill('#demoUser',user);await page.fill('#demoPin',pin);await page.click('#demoForm .solid')
}
const inside=page=>page.waitForFunction(()=>location.pathname==='/preview'&&!document.querySelector('#viewer').hidden)
const said=(page,part)=>page.waitForFunction(p=>document.querySelector('#demoError').textContent.includes(p),part)
const upload=text=>({name:'shop.html',mimeType:'text/html',buffer:Buffer.from(`<!doctype html><meta charset=utf-8><title>Shop</title><style>body{background:#bfe3ff;font:40px sans-serif}</style><h1>${text}</h1><a href="#end">End</a><div style="height:3000px"></div><p id=end>End</p><script>let s;try{localStorage.x=1;s='open'}catch{s='apart'}document.querySelector('h1').dataset.store=s</script>`)})

test('a customer added in the workspace can log in, and their notes come back',async()=>{
 const work=await open('/workspace/#customers','studio-uid'),w=work.page
 await w.click('[data-cust=sample]')
 await w.fill('[name=pin]','2580');await w.click('#panel [type=submit]')
 await w.waitForSelector('.person');await work.shot('ws-sample')
 await w.click('[data-cust=add]');await w.fill('[name=name]','Café Zoë <i>');assert.equal(await w.inputValue('[name=username]'),'cafe-zoe-i')
 await w.fill('[name=pin]','4816');await w.setInputFiles('[name=file]',upload('Koffie'));await w.waitForFunction(()=>document.querySelector('#fileName').textContent.includes('ready'))
 await w.click('#panel [type=submit]');await w.waitForFunction(()=>document.querySelector('.who h2')?.textContent==='Café Zoë <i>')
 assert.equal(await w.textContent('.who .sub'),'Not opened yet')
 await w.click('[data-cust=invite]');assert.match(await w.evaluate(()=>navigator.clipboard.readText()),/Username: cafe-zoe-i\nPIN: 4816/)

 const site=await open('/'),s=site.page
 await s.click('.desktop a[href="/demo"]');await s.waitForTimeout(900)
 await login(s,'cafe-zoe-i','1111');await said(s,'match')
 await login(s,'Cafe-Zoe-I ','4816');await inside(s);await s.waitForTimeout(700)
 const frame=s.frameLocator('#demoFrame')
 assert.equal(await frame.locator('h1').textContent(),'Koffie')
 assert.equal(await frame.locator('h1').getAttribute('data-store'),'apart','an uploaded page must not share the site’s storage')
 await frame.locator('a').click();assert.equal(await frame.locator('h1').textContent(),'Koffie')
 await s.click('#notesBtn');await s.fill('#noteText','<b>Bigger</b> logo please');await s.click('#noteForm .solid')
 await s.waitForFunction(()=>document.querySelector('#noteStatus').textContent==='Sent to Velita.')
 await s.fill('#noteText','Second');await s.click('#noteForm .solid');await s.waitForFunction(()=>document.querySelectorAll('#noteList li').length===2);await site.shot('site-notes')
 await s.click('#noteList li:first-child .textbtn');await s.waitForFunction(()=>document.querySelectorAll('#noteList li').length===1)
 await s.reload();await inside(s);assert.match(await s.textContent('#noteList'),/<b>Bigger<\/b> logo/)

 await w.evaluate(()=>dispatchEvent(new Event('focus')))
 await w.waitForSelector('.cnotes .tick')
 assert.equal(await w.locator('.cnotes li').count(),1)
 assert.equal(await w.textContent('.cnotes p'),'<b>Bigger</b> logo please')
 assert.equal(await w.textContent('nav .fresh'),'1');assert.equal(await w.textContent('.who .sub'),'Opened just now');await work.shot('ws-note')
 await w.click('.who [data-cust=view]');assert.equal(await w.frameLocator('.siteview iframe').locator('h1').textContent(),'Koffie');await work.shot('ws-view')
 await w.click('.siteview .tick');await w.click('[data-cust=close]')
 await w.reload();await w.waitForSelector('.person');assert.equal(await w.locator('nav .fresh').count(),0)
 await w.click('[data-cust=filter][data-id=done]');assert.equal(await w.locator('.cnotes .finished').count(),1)

 // A new PIN keeps the notes and stops the old one.
 await w.click('.who [data-cust=edit]');await w.fill('[name=pin]','7304');await w.click('#panel [type=submit]');await w.waitForFunction(()=>!document.querySelector('#panel').open)
 await w.click('[data-cust=filter][data-id=all]');assert.equal(await w.locator('.cnotes .finished').count(),1)
 const again=await open('/'),a=again.page
 await login(a,'cafe-zoe-i','4816');await said(a,'match')
 await w.uncheck('[data-cust-access]');await w.waitForFunction(()=>document.querySelector('.who .sub').textContent==='Access paused')
 await w.waitForTimeout(400);await login(a,'cafe-zoe-i','7304');await said(a,'closed')
 await s.click('#notesBtn');await s.fill('#noteText','Late');await s.click('#noteForm .solid');await s.waitForFunction(()=>document.querySelector('#noteStatus').textContent.includes('not sent'));assert.equal(await s.inputValue('#noteText'),'Late')
 await w.check('[data-cust-access]');await w.waitForTimeout(400);await login(a,'cafe-zoe-i','7304');await inside(a)

 await w.click('.who [data-cust=edit]');await w.click('[data-cust=remove]');await w.click('[data-cust=removeNow]')
 await w.waitForFunction(()=>!document.querySelector('.people').textContent.includes('Zoë'))
 const gone=await open('/');await login(gone.page,'cafe-zoe-i','7304');await said(gone.page,'match')
 await login(gone.page,'madelief','2580');await inside(gone.page);assert.match(await gone.page.frameLocator('#demoFrame').locator('h1').textContent(),/Pick/)
 for(const {errors} of [work,site,again,gone])assert.deepEqual(errors,[])
})

test('without the rules, the Customers page explains the one step left',async()=>{
 const {page,errors,shot}=await open('/workspace/#customers','another-uid')
 await page.waitForSelector('.setup');await shot('ws-setup')
 await page.click('[data-cust=rules]');const text=await page.evaluate(()=>navigator.clipboard.readText())
 assert.match(text,/request\.auth\.uid == 'another-uid'/);assert.match(text,/match \/velitaDemos/)
 await page.click('#rail [data-value=tracker]');assert.ok(await page.isVisible('.directory'),'the rest of the workspace still works')
 assert.deepEqual(errors,[])
})

test('it also asks for the rules when only customers are refused',async()=>{
 const {page,context}=await open('/workspace/','studio-uid')
 await context.route(/documents:batchGet|velitaLogins/,async r=>(r.request().postData()||'').includes('velitaLogins/check')?r.fulfill({status:403,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'[{"error":{"code":403,"message":"no","status":"PERMISSION_DENIED"}}]'}):r.fallback())
 await page.goto(base+'/workspace/?again#customers');await page.waitForSelector('.setup')
})

test('it fits a phone',async()=>{
 const {page,errors,shot}=await open('/workspace/#customers','studio-uid',{width:390,height:844})
 await page.click('[data-cust=pick]');await page.waitForTimeout(600);await shot('phone-detail')
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await page.click('[data-cust=list]');assert.ok(await page.isVisible('.people'))
 assert.deepEqual(errors,[])
})

test('a lost connection keeps what was typed',async()=>{
 const {page,context}=await open('/')
 await context.route('http://127.0.0.1:8080/**',r=>r.abort())
 await login(page,'madelief','2580')
 await page.waitForFunction(()=>document.querySelector('#demoError').textContent.includes('connection'),null,{timeout:30000})
 assert.equal(await page.inputValue('#demoPin'),'2580')
})

test('visitors get Classic only, and the workspace links to Modern',async()=>{
 const {page:w,errors,shot}=await open('/workspace/#links','studio-uid')
 const link=w.locator('.page-link a',{hasText:'Modern homepage'})
 assert.equal(await link.getAttribute('href'),'https://www.velita.co/modern/');await shot('ws-links')
 const {page:s}=await open('/')
 assert.equal(await s.isVisible('.looks'),false);assert.equal(await s.locator('html.modern').count(),0)
 await s.goto(base+'/modern/');await s.waitForURL('**/?look=modern')
 assert.equal(await s.isVisible('.looks'),true);assert.equal(await s.locator('html.modern').count(),1)
 assert.deepEqual(errors,[])
})

test('a removed customer comes back from a backup with their login, website and notes',async()=>{
 const work=await open('/workspace/#customers','studio-uid'),w=work.page
 const add=async(name,pin)=>{
  await w.click('.heading [data-cust=add], .blank [data-cust=add]');await w.fill('[name=name]',name);await w.fill('[name=pin]',pin)
  await w.setInputFiles('[name=file]',upload(name));await w.waitForFunction(()=>document.querySelector('#fileName').textContent.includes('ready'))
  await w.click('#panel [type=submit]');await w.waitForFunction(n=>document.querySelector('.who h2')?.textContent===n,name)
 }
 await w.waitForSelector('[data-cust=add]')
 await add('Bakkerij','1357');await add('Kapper','2468')
 const site=await open('/'),s=site.page
 await login(s,'bakkerij','1357');await inside(s)
 await s.click('#notesBtn');await s.fill('#noteText','Warmer brown');await s.click('#noteForm .solid');await s.waitForFunction(()=>document.querySelector('#noteStatus').textContent==='Sent to Velita.')

 await w.click('#save-badge');await w.waitForSelector('[data-action=fullBackup]')
 const [saved]=await Promise.all([w.waitForEvent('download'),w.click('[data-action=fullBackup]')]),zip=await saved.path()
 assert.match(await w.textContent('#backup-status'),/customers?\..*keep the file private/s);await work.shot('ws-backup')
 await w.click('#panel .secondary')
 await w.click('.people button:has-text("Bakkerij")');await w.click('.who [data-cust=edit]');await w.click('[data-cust=remove]');await w.click('[data-cust=removeNow]')
 await w.waitForFunction(()=>!document.querySelector('.people').textContent.includes('Bakkerij'))
 // Changed after the backup, so the restore must leave it as it is.
 await w.click('.people button:has-text("Kapper")');await w.click('.who [data-cust=edit]');await w.fill('[name=pin]','9753');await w.click('#panel [type=submit]');await w.waitForFunction(()=>!document.querySelector('#panel').open)

 const restore=async()=>{
  await w.click('#save-badge');await w.click('#panel [data-action=restore]')
  await w.setInputFiles('#backup-file',{name:'Velita-backup.zip',mimeType:'application/zip',buffer:await readFile(zip)})
  await w.waitForFunction(()=>/ready to restore|nothing new/.test(document.querySelector('#backup-status').textContent))
  return w.textContent('#backup-status')
 }
 assert.match(await restore(),/1 customer ready to restore.*log in to their demo again:Bakkerij/s);await work.shot('ws-restore')
 // A connection lost halfway is reported, and restoring again finishes the job.
 await work.context.route(/documents:commit/,r=>(r.request().postData()||'').includes('velitaLogins/')?r.abort():r.continue())
 await w.click('#backup-restore');await w.waitForFunction(()=>document.querySelector('#panel').textContent.includes('Some customers were not restored'))
 await work.context.unroute(/documents:commit/);await w.click('#panel [data-action=close]')
 await restore();await w.click('#backup-restore');await w.waitForFunction(()=>!document.querySelector('#panel').open)
 await w.waitForFunction(()=>document.querySelector('.people').textContent.includes('Bakkerij'))
 await w.click('.people button:has-text("Bakkerij")');assert.equal(await w.textContent('.cnotes p'),'Warmer brown')
 assert.match(await restore(),/nothing new/);await w.click('#panel [data-action=close]')

 const back=await open('/');await login(back.page,'bakkerij','1357');await inside(back.page)
 assert.equal(await back.page.frameLocator('#demoFrame').locator('h1').textContent(),'Bakkerij')
 const kept=await open('/');await login(kept.page,'kapper','2468');await said(kept.page,'match');await login(kept.page,'kapper','9753');await inside(kept.page)
 for(const {errors} of [work,site,back,kept])assert.deepEqual(errors,[])
})
