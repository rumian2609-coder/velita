// Dates, saved plans, the example day, the sentence reader and merging. No page drawing here.
const DAY=864e5,pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const at=k=>{const[a,b,c]=k.split('-').map(Number);return new Date(a,b-1,c,12)};
const add=(k,n)=>{const d=at(k);d.setDate(d.getDate()+n);return key(d)};
const today=()=>key(new Date());
const nowMin=()=>{const d=new Date();return d.getHours()*60+d.getMinutes()};
const hm=m=>{m=((m%1440)+1440)%1440;return pad(m/60|0)+':'+pad(m%60)};
const unhm=s=>{const[a,b]=s.split(':').map(Number);return a*60+b};
const WD=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],MN=['January','February','March','April','May','June','July','August','September','October','November','December'];
const monday=k=>add(k,-((at(k).getDay()+6)%7));
const between=(a,b)=>Math.round((at(b)-at(a))/DAY);
const nice=k=>{const n=between(today(),k);return n===0?'today':n===1?'tomorrow':n===-1?'yesterday':WD[at(k).getDay()].slice(0,3)+' '+at(k).getDate()+' '+MN[at(k).getMonth()].slice(0,3)+(k.slice(0,4)===today().slice(0,4)?'':' '+k.slice(0,4))};
const long=m=>{m=Math.round(m);const h=m/60|0,r=m%60;return h?h+' h'+(r?' '+r:''):r+' min'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const CATS={work:'Work',home:'Home',sport:'Sport',me:'Me',people:'People'},REPS={'':'Never',day:'Every day',weekdays:'Weekdays',week:'Every week',month:'Every month'};
const LOOKS={plum:'Plum',midnight:'Midnight',beige:'Beige'},MOODS=['Sunny','Bright','Cloudy','Rainy','Stormy'];
const KEY='personal-planner-1';

const empty=name=>({v:1,name:name||'',look:'plum',sample:false,goal:8,show:{water:true,sleep:true,mood:true},tasks:[],habits:[],log:{},lists:[],goals:[]});
function sample(name,look){
  const T=today(),s=empty(name);s.sample=true;s.look=look||'plum';
  const t=(day,title,time,dur,cat,o={})=>{const{ok,...x}=o,date=add(T,day);s.tasks.push({id:uid(),title,date,time:time==null?null:Math.round(time*60),dur:dur||60,cat,rep:'',star:false,done:ok?{[date]:1}:{},skip:{},...x})};
  const n=nowMin()/60,ok=h=>({ok:n>h+.7});
  t(0,'Slow breakfast',8,45,'me',ok(8));t(0,'Finish the homepage draft',9.5,120,'work',{star:true,...ok(9.5)});t(0,'Lunch and a walk by the river',12.5,60,'me',ok(12.5));
  t(0,'Call the bank',14.5,30,'home',{note:'Ask about the new card.',...ok(14.5)});t(0,'Gym',18,75,'sport',ok(18));t(0,'Dinner with Noor',20,90,'people');t(0,'Pick a birthday gift for mum',null,30,'people');
  t(1,'Plan the week',9,30,'me');t(1,'Client call',11,45,'work');t(1,'Groceries',17,45,'home');t(1,'Film night',20,120,'people');
  t(2,'Dentist',16,45,'home');t(2,'Send invoices',10,30,'work');t(2,'Pilates',18.5,60,'sport');t(3,'Photo shoot for the portfolio',10,150,'work',{star:true});t(3,'Coffee with Sam',15,60,'people');
  t(4,'Gym',18,75,'sport');t(4,'Bake something',14,90,'home');t(5,'Long walk',11,120,'sport');t(5,'Write down goals',16,60,'me');t(6,'Brunch',11.5,90,'people');t(7,'Start new project',9.5,180,'work');t(9,'Haircut',13,60,'me');t(12,'Train to Paris',8.25,210,'people');t(13,'Louvre',10,180,'people');t(17,'Gym',18,75,'sport');t(20,'Tax papers',10,120,'work');
  t(-20,'Water the plants',19,15,'home',{rep:'week'});
  [['Studio work',9.5,150,'work'],['Gym',18,75,'sport'],['Clean the kitchen',19,30,'home'],['Drinks with friends',20,120,'people'],['Read in the park',15,60,'me'],['Client call',11,45,'work'],['Walk before work',7.5,40,'sport'],['Call mum',17,30,'people'],['Plan tomorrow',21.5,20,'me']].forEach((a,i)=>{for(let d=i+1;d<40;d+=3+(i%3))t(-d,a[0],a[1],a[2],a[3],{ok:d<8||(d*7+i)%9>0})});
  const h=(name,icon,miss,len,days)=>{const log={};for(let d=1;d<=45;d++)if((d<=len||(d*miss)%5)&&(!days||days.includes(at(add(T,-d)).getDay())))log[add(T,-d)]=1;s.habits.push({id:uid(),name,icon:icon||guess(name),log,...(days?{days}:{})})};
  h('Vitamins','pills',3,12);h('Stretch','leaf',4,2);h('Read 10 pages','book',2,4);h('No phone in bed','moon',7,1);h('Tidy desk','home',3,3,[1,2,3,4,5]);
  if(n>9)s.habits[0].log[T]=1;if(n>13)s.habits[1].log[T]=1;
  const moods=[1,2,1,3,1,2,4,1,2,2,1,5,3,2,1];
  for(let d=1;d<=30;d++)s.log[add(T,-d)]={water:d<4?8:4+(d*5)%5,sleep:[1380+((d*35)%105),405+((d*55)%130)],mood:moods[d%15]};
  s.log[T]={water:n<8?0:Math.min(5,Math.floor((n-6)/2)),sleep:[1395,435],mood:n<8?0:2};
  const L=(title,items)=>s.lists.push({id:uid(),kind:'list',title,items:items.map(([t,d])=>({id:uid(),t,d:!!d}))});
  L('Groceries',[['Oat milk'],['Eggs'],['Lemons',1],['Good bread'],['Coffee beans',1]]);L('Before the trip',[['Book the hotel',1],['Check passport'],['Ask Noor about the camera'],['Download maps']]);
  s.lists.push({id:uid(),kind:'note',title:'Ideas',text:'Paint the hallway a real colour.\nA weekend with no plans once a month.\nAsk Sam for that pasta recipe.'});
  L('Books to read',[['Tomorrow, and Tomorrow, and Tomorrow'],['The Creative Act',1],['Piranesi']]);
  s.goals=[{id:uid(),name:'Read 20 books',n:14,of:20,icon:'book'},{id:uid(),name:'Workouts',n:96,of:120,icon:'dumbbell'},{id:uid(),name:'Weekends away',n:3,of:4,icon:'heart'}];
  return s;
}
const ICONS=['drop','moon','pills','pill','heart','dumbbell','book','star','sun','bright','cloud','rain','storm','leaf','phone','target','medal','note','basket','cup','flame','work','coin','home','chat','bed','mark'];
function guess(n){const G=[[/vitamin|pill|supplement|medic/i,'pills'],[/read|book|study|page/i,'book'],[/bed\b|sleep|night/i,'moon'],[/phone|scroll|screen/i,'phone'],[/plant|veg|fruit|salad|lunch|eat\b/i,'leaf'],[/coffee|tea\b|cook|recipe|breakfast|bake/i,'cup'],[/water|drink/i,'drop'],[/gym|workout|train|run|sport/i,'dumbbell'],[/stretch|yoga|pilates|walk|outside|park|trip/i,'leaf'],[/tidy|clean|home|house/i,'home'],[/journal|write|note|plan|idea/i,'note'],[/call|friend|family|dinner/i,'chat'],[/love|kind|birthday|gift|away/i,'heart'],[/save|money|budget|euro/i,'coin'],[/grocer|shop|buy/i,'basket'],[/work|client|project/i,'work']];return(G.find(g=>g[0].test(n))||[0,'star'])[1]}

// ---- saved plans ----
// Read anything that claims to be a planner, keep what is sound and drop what is not.
// Older planners, and backups from any version, pass through here too.
const isDay=k=>typeof k==='string'&&/^\d{4}-\d\d-\d\d$/.test(k)&&key(at(k))===k;
const str=(x,n)=>typeof x==='string'?x.slice(0,n):typeof x==='number'?String(x):'';
const num=(x,a,b,d)=>typeof x==='number'&&isFinite(x)?Math.min(b,Math.max(a,Math.round(x))):d;
const marks=o=>{const r={};if(o&&typeof o==='object')for(const k in o)if(o[k]&&isDay(k))r[k]=1;return r};
function clean(x){
  if(!x||typeof x!=='object'||x.v!==1)return null;
  const ids=new Set(),id=i=>{i=typeof i==='string'&&/^[\w-]{1,40}$/.test(i)&&!ids.has(i)?i:uid();ids.add(i);return i},arr=a=>Array.isArray(a)?a.filter(i=>i&&typeof i==='object'):[];
  const s=empty(str(x.name,40));
  s.look=LOOKS[x.look]?x.look:({raspberry:'plum',cherry:'plum',pastel:'beige'})[x.look]||'plum';
  s.sample=!!x.sample;s.goal=num(x.goal,1,20,8);for(const k in s.show)if(x.show&&x.show[k]===false)s.show[k]=false;
  if(isDay(x.later))s.later=x.later;
  s.tasks=arr(x.tasks).filter(t=>isDay(t.date)&&str(t.title,200).trim()).map(t=>{const o={id:id(t.id),title:str(t.title,200).trim(),date:t.date,time:t.time==null?null:num(t.time,0,1439,null),dur:num(t.dur,5,1440,60),cat:Object.hasOwn(CATS,t.cat)?t.cat:'me',rep:Object.hasOwn(REPS,t.rep)?t.rep:'',star:!!t.star,done:marks(t.done),skip:marks(t.skip)};
    if(t.note)o.note=str(t.note,2000);if(o.rep&&isDay(t.until))o.until=t.until;return o});
  s.habits=arr(x.habits).filter(h=>str(h.name,60).trim()).map(h=>{const o={id:id(h.id),name:str(h.name,60).trim(),icon:ICONS.includes(h.icon)?h.icon:guess(str(h.name,60)),log:marks(h.log)};
    const d=Array.isArray(h.days)?[...new Set(h.days.filter(n=>Number.isInteger(n)&&n>=0&&n<7))].sort():[];if(d.length&&d.length<7)o.days=d;return o});
  if(x.log&&typeof x.log==='object')for(const k in x.log)if(isDay(k)&&x.log[k]){const l=x.log[k],o={water:num(l.water,0,40,0),sleep:Array.isArray(l.sleep)&&l.sleep.length===2&&l.sleep.every(n=>typeof n==='number'&&isFinite(n))?l.sleep.map(n=>((Math.round(n)%1440)+1440)%1440):null,mood:num(l.mood,0,5,0)};if(o.water||o.sleep||o.mood)s.log[k]=o}
  s.lists=arr(x.lists).map(l=>l.kind==='note'?{id:id(l.id),kind:'note',title:str(l.title,80),text:str(l.text,20000)}:{id:id(l.id),kind:'list',title:str(l.title,80),items:arr(l.items).filter(i=>str(i.t,300).trim()).map(i=>({id:id(i.id),t:str(i.t,300).trim(),d:!!i.d}))});
  s.goals=arr(x.goals).filter(g=>str(g.name,60).trim()).map(g=>({id:id(g.id),name:str(g.name,60).trim(),n:num(g.n,0,1e6,0),of:num(g.of,1,1e6,10),icon:ICONS.includes(g.icon)?g.icon:guess(str(g.name,60))}));
  return s;
}
let S,fresh=false,saveFails=false;
function load(){let raw=null,s=null;try{raw=localStorage.getItem(KEY)}catch{saveFails=true}
  if(raw){try{s=clean(JSON.parse(raw))}catch{}
    if(!s)try{localStorage.setItem(KEY+'-unreadable',raw)}catch{}} // never throw away what could not be read
  return s}
S=load();if(!S){S=empty();fresh=true}
const store=()=>{try{localStorage.setItem(KEY,JSON.stringify(S));saveFails=false}catch{saveFails=true}return!saveFails};
const log=k=>({water:0,sleep:null,mood:0,...S.log[k]});
const setLog=(k,o)=>{const l={...log(k),...o};if(l.water||l.sleep||l.mood)S.log[k]=l;else delete S.log[k]};
const slept=s=>s?((s[1]-s[0])%1440+1440)%1440:0;
const due=(h,k)=>!h.days||h.days.includes(at(k).getDay());
// days in a row, skipping days the habit isn't meant for. Today only counts once it is done.
function streak(h){let n=0,k=today();if(!h.log[k])k=add(k,-1);for(let i=0;i<3650;i++,k=add(k,-1)){if(h.log[k])n++;else if(due(h,k))break}return n}

// every plan that falls on a day, repeats included
function falls(t,k){
  if(t.skip[k])return false;if(t.date===k)return true;
  if(!t.rep||k<t.date||(t.until&&k>t.until))return false;
  const d=at(k),s=at(t.date);
  if(t.rep==='day')return true;if(t.rep==='weekdays')return d.getDay()%6!==0;if(t.rep==='week')return d.getDay()===s.getDay();
  const end=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();return d.getDate()===Math.min(s.getDate(),end);
}
const on=k=>S.tasks.filter(t=>falls(t,k)).sort((a,b)=>(a.time??1e4)-(b.time??1e4)||(b.star-a.star)||(a.id<b.id?-1:1));
const share=k=>{const l=on(k);return{n:l.length,d:l.filter(t=>t.done[k]).length}};

// ---- two devices, one planner ----
// base is what both last agreed on. A change made on one side wins; changed on both, this device wins.
function same(a,b){if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;const x=Object.keys(a).filter(k=>a[k]!==undefined),y=Object.keys(b).filter(k=>b[k]!==undefined);return x.length===y.length&&x.every(k=>same(a[k],b[k]))}
function merge(b,l,r){
  if(same(l,r)||same(b,r))return l;if(same(b,l))return r;
  const ob=x=>x&&typeof x==='object',ids=x=>Array.isArray(x)&&x.every(i=>i&&i.id);
  if(ids(l)&&ids(r)){
    const by=x=>new Map((ids(x)?x:[]).map(i=>[i.id,i])),B=by(b),L=by(l),R=by(r),keep=new Map();
    for(const id of new Set([...L.keys(),...R.keys()])){const m=merge(B.get(id),L.get(id),R.get(id));if(m!==undefined)keep.set(id,m)}
    const order=same([...B.keys()],l.map(i=>i.id))?[...R.keys(),...L.keys()]:[...L.keys(),...R.keys()];
    return[...new Set(order)].filter(i=>keep.has(i)).map(i=>keep.get(i));
  }
  if(ob(l)&&ob(r)&&!Array.isArray(l)&&!Array.isArray(r)){const o={};for(const k of new Set([...Object.keys(l),...Object.keys(r)])){const m=merge(ob(b)?b[k]:undefined,l[k],r[k]);if(m!==undefined)o[k]=m}return o}
  return l===undefined?r:l; // deleted here but changed there: keep it
}

// ---- reading a sentence, without any AI ----
const NUM={a:1,an:1,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8};
const DW={sun:0,sunday:0,mon:1,monday:1,tue:2,tues:2,tuesday:2,wed:3,weds:3,wednesday:3,thu:4,thur:4,thurs:4,thursday:4,fri:5,friday:5,sat:6,saturday:6};
const WORDS={sport:/\b(gym|run|running|yoga|pilates|swim|workout|tennis|football|padel|hike|cycling|bike|climb|walk)\b/i,people:/\b([Dd]inner|[Ll]unch with|[Cc]offee with|[Dd]rinks|[Pp]arty|[Bb]irthday|[Mm]um|[Mm]om|[Dd]ad|[Bb]runch|[Ff]riends?|[Vv]isit|[Ff]amily|with [A-Z]\w+)\b/,work:/\b(work|sync|standup|meeting|client|call|invoice|email|project|deadline|report|draft|presentation|website|design)\b/i,home:/\b(clean|laundry|groceries|dentist|doctor|bank|bills?|rent|plants|repair|cook|kitchen|tax|appointment)\b/i};
const stem=w=>w.toLowerCase().replace(/(ing|ed|es|s)$/,'');
function clock(h,m,ap){h=+h;m=+(m||0);if(h>23||m>59||(ap&&(h>12||!h)))return null;if(ap){h=h%12+(ap[0].toLowerCase()==='p'?12:0)}return h*60+m}
function parse(text,base){
  const out=[];let buying=false;
  for(let p of text.split(/,(?!\d)|;|\n/)){
    p=p.trim().replace(/[.!]+$/,'').replace(/^and\s+/i,'');if(!p)continue;
    let m;
    if((m=p.match(/\b(\d+|an?|one|two|three|four|five|six|seven|eight)\s+(?:more\s+)?(?:glass(?:es)?|cups?)\b(?!\s+of\s+(?!water))/i))&&/^(drank|drink|had|i |water|\d|an? |one|two|three|four)/i.test(p)){out.push({k:'water',n:Math.min(20,NUM[m[1].toLowerCase()]||+m[1])});buying=false;continue}
    if(m=p.match(/^(?:i\s+)?slept\s+(?:for\s+)?(\d+)(?:[.,](\d))?\s*(?:h\w*)?\s*(?:(\d+)\s*(?:m\w*)?)?$/i)){const v=Math.min(960,+m[1]*60+(m[2]?+('.'+m[2])*60:0)+(+m[3]||0));out.push({k:'sleep',min:v});buying=false;continue}
    if(/^(?:i\s+)?(took|did|done|finished|read|went|had|stretched|meditated)\b/i.test(p)&&!hasWhen(p.replace(/\btoday\b/i,''))){
      const ws=p.split(/\W+/).filter(w=>w.length>2&&!/^(took|did|done|finished|the|had|went|for|and|today)$/i.test(w)).map(stem);
      const hit=n=>n.split(/\W+/).some(w=>w.length>2&&!/^(take|the|and|with|for)$/i.test(w)&&ws.includes(stem(w)));
      const h=S.habits.find(h=>hit(h.name)),t=!h&&on(base).find(t=>!t.done[base]&&hit(t.title));
      if(h){out.push({k:'habit',id:h.id,name:h.name});buying=false;continue}
      if(t){out.push({k:'tick',id:t.id,name:t.title});buying=false;continue}
    }
    if(m=p.match(/^buy\s+(.+)/i)){if(!hasWhen(m[1])){out.push({k:'buy',t:cap(m[1])});buying=true;continue}}
    if(m=p.match(/^note:?\s+(.+)/i)){out.push({k:'note',t:cap(m[1])});buying=false;continue}
    const t=task(p,base);
    if(buying&&t.plain){out.push({k:'buy',t:cap(p)});continue}
    buying=false;if(t.title)out.push({k:'task',...t});
  }
  return out;
}
const hasWhen=s=>!task(s,today()).plain;
function task(s,base){
  let date=null,time=null,dur=60,rep='',m,r=' '+s+' ',star=false,part='';
  const cut=re=>{const x=r.match(re);if(x)r=r.replace(x[0],' ');return x};
  // read a piece, but put it back if it makes no sense (25:00, 31 feb)
  const read=(re,f)=>{const x=r.match(re);if(!x)return false;const v=f(x);if(v==null)return false;r=r.replace(x[0],' ');return v};
  const next=(d,far,now)=>{const n=(d-at(today()).getDay()+7)%7;return add(today(),(n||(now?0:7))+(far&&n&&n<3?7:0))};
  const dm=(d,mo)=>{const i=MN.findIndex(x=>x.slice(0,3).toLowerCase()===mo.toLowerCase()),y=new Date().getFullYear();if(d<1||d>new Date(y,i+1,0).getDate())return null;const k=y+'-'+pad(i+1)+'-'+pad(d);return k<today()?(y+1)+k.slice(4):k};
  if(/!\s*$/.test(r)||/\bimportant\b/i.test(r)){star=true;r=r.replace(/!\s*$|\bimportant\b/i,' ')}
  if(cut(/\s(?:every ?day|daily)\s/i))rep='day';else if(cut(/\s(?:every )?weekdays?\s/i))rep='weekdays';else if(cut(/\s(?:every month|monthly)\s/i))rep='month';else if(cut(/\s(?:every week|weekly)\s/i))rep='week';
  else if(m=cut(/\severy (sun|mon|tue|wed|thu|fri|sat)(?:day|s|sday|nesday|rs|rsday|urday)?s?\s/i)){rep='week';date=next(DW[m[1].toLowerCase()],0,1)}
  const D='(\\d+(?:[.,]\\d)?) ?(h|hrs?|hours?|m|mins?|minutes?)(?: ?(\\d{1,2}) ?(?:m|mins?|minutes?)?)?';
  if(m=cut(new RegExp('\\sfor '+D+'\\s','i'))||cut(new RegExp('\\s'+D.replace('|m|','|')+'\\s','i'))){const v=+m[1].replace(',','.');dur=m[2][0].toLowerCase()==='h'?v*60+(+m[3]||0):v}
  else if(cut(/\sfor an? hour\s/i))dur=60;else if(cut(/\sfor half an hour\s/i))dur=30;
  if(m=cut(/\s(?:tonight|(?:in the|this) evening)\s/i)||cut(/\sevening\s*$/i))part='e';else if(cut(/\s(?:in the|this) afternoon\s/i)||cut(/\safternoon\s*$/i))part='a';else if(cut(/\s(?:in the|this) morning\s/i)||cut(/\smorning\s*$/i))part='m';
  const early=part==='m'||/\b(breakfast|wake|get up|sunrise|school run|commute)\b/i.test(r),guessPm=h=>!early&&h&&(h<8||(part&&h<12));
  const span=read(/\s(?:at |from |@ ?)?(\d{1,2})(?:[:.](\d\d))? ?(am|pm)? ?(?:-|–|to|until|till) ?(\d{1,2})(?:[:.](\d\d))? ?(am|pm)?(?=\s)(?!\s*(?:pages?|times|km|k|min|people|euros?|items|reps|x|days?|weeks?|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b)/i,m=>{
    let a=clock(m[1],m[2],m[3]||m[6]),b=clock(m[4],m[5],m[6]||m[3]);if(a==null||b==null)return null;
    if(!m[3]&&!m[6]&&guessPm(+m[1])){a+=720;if(b<=720)b+=720}if(m[3]==null&&m[6]&&a>b)a-=720;if(b<=a)b+=m[6]?1440:720;if(b<=a)b+=720;return[a%1440,Math.max(5,b-a)]});
  if(span){time=span[0];dur=span[1]}
  else{
    const one=(re,g)=>{const v=read(re,g);if(v===false)return false;time=v;return true};
    one(/\s(?:at |@ ?)?(\d{1,2})(?:[:.](\d\d))? ?(am|pm)\s/i,m=>clock(m[1],m[2],m[3]))||one(/\s(?:at |@ ?)?(\d{1,2}):(\d\d)\s/,m=>{const v=clock(m[1],m[2]);return v!=null&&part&&guessPm(+m[1])?v+720:v})
    ||one(/\s(?:at |@ ?)(\d{1,2})\s/i,m=>{const v=clock(m[1]);return v!=null&&guessPm(+m[1])?v+720:v})||one(/\s(?:at )?(?:noon|midday)\s/i,()=>720)||(part&&(time={m:540,a:840,e:1200}[part]));
  }
  if(cut(/\s(?:tomorrow|tmr|tmrw)\s/i))date=add(today(),1);else if(cut(/\stoday\s/i)||part==='e'&&!date&&/tonight/i.test(s))date=today();
  else if(m=cut(/\sin (\d+|an?|one|two|three|four|five|six) (day|week)s?\s/i))date=add(today(),Math.min(3650,(NUM[m[1].toLowerCase()]||+m[1])*(m[2].toLowerCase()==='week'?7:1)));
  else{
    const M='(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?:uary|ruary|ch|il|e|y|ust|tember|t|ober|ember)?';
    const d=read(new RegExp('\\s(?:on |by )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? '+M+'\\s','i'),m=>dm(+m[1],m[2]))||read(new RegExp('\\s(?:on |by )?'+M+' (\\d{1,2})(?:st|nd|rd|th)?\\s','i'),m=>dm(+m[2],m[1]));
    if(d)date=d;
    // "sun", "sat" and "wed" are also words, so they need a hint that a day is meant
    else if(!date&&(m=cut(/\s(?:on |by |this )?(next )?(sunday|mon(?:day)?|tue(?:s|sday)?|wednesday|thu(?:rs?|rsday)?|fri(?:day)?|saturday)\s/i)||cut(/\s(?:on |by |this |(next ))(sun|sat|weds?)\s/i)||cut(/\s()(sun|sat|weds?)(?=\s*$|\s+(?:at\s)?\d)/i)))date=next(DW[m[2].toLowerCase()],m[1]);
  }
  const title=cap(r.replace(/\s+/g,' ').trim().replace(/\s(on|at|for|by|from)$/i,'')).slice(0,200).trim();
  const cat=Object.keys(WORDS).find(c=>WORDS[c].test(title))||'me';
  return{title,date:date||base,time:time==null?null:Math.min(1435,time),dur:Math.max(5,Math.min(1440,Math.round(dur))),rep,star,cat,plain:!date&&time==null&&!rep};
}
