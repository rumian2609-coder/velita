// Pages, sheets and gestures. Data lives in core.js, small drawings in ui.js, the planet in planet.js, sharing between devices in sync.js.
const main=$('#main'),dlg=$('#sheet'),body=$('#sheetbody'),toastEl=$('#toast'),root=document.documentElement;
const LIVE=/(^|\.)velita\.co$|^localhost$|^127\.0\.0\.1$/.test(location.hostname); // downloads and sharing only work on the real address
const PAGES={today:['Today','today'],calendar:['Calendar','cal'],lists:['Lists','list'],progress:['Progress','goal']};
const wide=matchMedia('(min-width:1000px)'),coarse=matchMedia('(pointer:coarse)');
let page='today',day=today(),cal=today(),lastToday=today(),view='month',sheetView=null,onShut=null,draft=null,orbOff=0,geo=null,orbDrag=null,sync={on:false,state:'off',email:''};
try{view=localStorage.getItem(KEY+'-view')==='week'?'week':'month'}catch{}
const find=id=>S.tasks.find(t=>t.id===id),J=x=>JSON.parse(JSON.stringify(x));
const count=(n,w)=>n+' '+w+(n===1?'':'s');

// ---------- changing and undoing ----------
function save(){const ok=store();if(!ok&&!save.told){save.told=1;toast('This browser won’t let the planner save. Your changes stay until you close it.')}window.PlannerSync?.touch()}
// Undo takes back only this one change, so anything that arrived from another device meanwhile stays.
function change(fn,msg){const before=J(S);fn();const after=J(S);save();draw();if(dlg.open)grow();if(msg)toast(typeof msg==='function'?msg():msg,()=>{S=clean(J(merge(after,before,S)))||S;save();draw()})}
let toastT;
function toast(msg,undo){clearTimeout(toastT);toastEl.innerHTML=`<span>${esc(msg)}</span>${undo?'<button type="button">Undo</button>':''}`;toastEl.classList.add('on');
  if(dlg.open)dlg.append(toastEl);else if(toastEl.parentNode!==document.body)document.body.append(toastEl);
  if(undo)$('button',toastEl).onclick=e=>{e.currentTarget.onclick=null;untoast();undo()};toastT=setTimeout(untoast,undo?6500:3600)}
const untoast=()=>{clearTimeout(toastT);toastEl.classList.remove('on')};

// ---------- pieces ----------
const when=t=>t.time==null?'Any time':hm(t.time)+(t.dur?' to '+hm(t.time+t.dur):'');
const tick=(on,label,attr)=>`<button type="button" class="tick" role="checkbox" aria-checked="${!!on}" aria-label="${esc(label)}" ${attr}><span>${ic('check')}</span></button>`;
function row(t,k){const d=!!t.done[k],n=k===today()&&!d&&t.time!=null&&t.time<=nowMin()&&t.time+t.dur>nowMin(),sub=[[t.time!=null&&long(t.dur),t.rep&&REPS[t.rep].toLowerCase()].filter(Boolean).join(', '),t.note&&t.note.trim().split('\n')[0]].filter(Boolean).join('. ');
  return`<li class="row ${d?'done':''} ${n?'now':''}" data-k="r${t.id}" data-id="${t.id}" data-d="${k}" style="--c:var(--${t.cat})"><span class="hint ok">${ic('check')}${d?'Not done':'Done'}</span><span class="hint mv">${k<today()?'To today':k===today()?'Tomorrow':'Next day'}${ic('shift')}</span><div class="slide"><button type="button" class="open" data-a="edit" data-id="${t.id}" data-d="${k}"><time>${t.time!=null?hm(t.time):''}</time><i class="dot"></i><span class="tx"><b>${t.star?ic('star','st'):''}${esc(t.title)}</b>${sub?`<small>${esc(sub)}</small>`:''}</span></button>${tick(d,t.title,`data-a="tick" data-id="${t.id}" data-d="${k}"`)}</div></li>`}
let folded=new Set(),foldOpen=false;
const refold=()=>{foldOpen=false;const n=today(),l=on(n).filter(t=>t.done[n]&&t.time!=null&&t.time+t.dur<=nowMin());folded=new Set(l.length>1?l.map(t=>t.id):[])};
function dayList(k){
  const f=k===today()&&page==='today'?on(k).filter(t=>folded.has(t.id)&&t.done[k]):[],l=on(k).filter(t=>foldOpen||!f.includes(t)),now=k===today(),m=nowMin(),timed=l.filter(t=>t.time!=null),any=l.filter(t=>t.time==null);let o='',part='',end=null,line=!now||!timed.length;
  for(const t of timed){const p=t.time<720?'Morning':t.time<1080?'Afternoon':'Evening';
    if(!line&&t.time>m){line=true;o+=nowLine()}
    if(now&&end!=null&&t.time-Math.max(end,m)>=45&&t.time>m)o+=`<li class="free" data-k="f${t.id}">${long(t.time-Math.max(end,m))} free</li>`;
    if(p!==part){part=p;o+=`<li class="part" data-k="p${p}">${p}</li>`}
    o+=row(t,k);end=Math.max(end??0,t.time+t.dur)}
  if(!line)o+=nowLine();
  if(any.length)o+=`<li class="part" data-k="pany">Any time</li>`+any.map(t=>row(t,k)).join('');
  if(f.length)o=`<li data-k="fold"><button type="button" class="fold" data-a="fold" aria-expanded="${foldOpen}">${ic('check')}<span>${f.length} done earlier</span>${ic('down')}</button></li>`+o;
  return o?`<ol class="rows">${o}</ol>`:'';
}
const nowLine=()=>`<li class="nowl" data-k="nowl" aria-label="It is ${hm(nowMin())}"><time>${hm(nowMin())}</time><i></i></li>`;
const head=(sub,title,extra='')=>`<header class="head" data-k="head"><p>${sub}</p><h1 tabindex="-1">${title}</h1>${extra}</header>`;
const seg=(a,opts,cur)=>`<div class="seg" role="group">${opts.map(([v,l])=>`<button type="button" data-a="${a}" data-v="${v}" aria-pressed="${v===cur}">${l}</button>`).join('')}</div>`;
const pct=g=>Math.min(1,g.n/g.of);

// ---------- today ----------
function greet(){const h=new Date().getHours();return h<5||h>22?'Good night':h<12?'Good morning':h<18?'Good afternoon':'Good evening'}
const dateLine=k=>`${WD[at(k).getDay()]} ${at(k).getDate()} ${MN[at(k).getMonth()]}${k.slice(0,4)!==today().slice(0,4)?' '+k.slice(0,4):''}`;
function upNext(){
  const now=today(),l=on(day),left=l.filter(t=>!t.done[day]),m=nowMin();
  if(focus)return{kind:'focus',t:find(focus.id),a:'Focus is running',b:focus.title};
  if(!l.length)return{kind:'none',a:day<now?'Nothing was planned':'Nothing planned yet',b:day<now?'A free day':day===now?'Your day is open':'An open day'};
  if(!left.length)return{kind:'all',a:day===now?'All done for today':'Everything done',b:count(l.length,'plan')+' finished'};
  if(day!==now)return{kind:'sum',a:day<now?'Left undone':'Planned',b:day<now?`${left.length} of ${l.length}`:count(l.length,'plan')+(l[0].time!=null?`, from ${hm(l[0].time)}`:'')};
  const cur=left.find(t=>t.time!=null&&t.time<=m&&t.time+t.dur>m),nx=left.find(t=>t.time!=null&&t.time>m),t=cur||nx||left.find(t=>t.time==null)||left[0];
  return{kind:'task',t,a:cur?`Now, until ${hm(cur.time+cur.dur)}`:nx?`Next, in ${long(nx.time-m)}`:t.time==null?'Any time today':`Still open from ${hm(t.time)}`,b:t.title,hm:t.time!=null?hm(t.time):''}}
function pill(){
  if(orbDrag){const m=((orbMid()+orbOff)%1440+1440)%1440,t=on(day).filter(t=>t.time!=null&&t.time<=m&&t.time+t.dur>m)[0];return`<div class="next" data-k="next"><div class="nx" style="--c:var(--${t?t.cat:'line'})"><i class="dot"></i><span><small>${hm(Math.round(m/5)*5)}</small><b>${t?esc(t.title):'Free'}</b></span></div></div>`}
  const n=upNext(),t=n.t;
  const inner=`<i class="dot"></i><span><small>${esc(n.a)}</small><b>${esc(n.b)}${n.hm?` <em>${n.hm}</em>`:''}</b></span>`;
  return`<div class="next k-${n.kind}" data-k="next" style="--c:var(--${t?.cat||'glow2'})">${n.kind==='focus'?`<button type="button" class="nx" data-a="page" data-v="focus">${inner}</button>`:n.kind==='task'?`<button type="button" class="nx" data-a="edit" data-id="${t.id}" data-d="${day}">${inner}</button><button type="button" class="rnd" data-a="focus" data-id="${t.id}" aria-label="Focus on ${esc(t.title)}">${ic('play')}</button>${tick(false,t.title,`data-a="tick" data-id="${t.id}" data-d="${day}"`)}`:n.kind==='none'&&day>=today()?`<button type="button" class="nx" data-a="new">${inner}</button><button type="button" class="rnd" data-a="new" aria-label="Add a plan">${ic('plus')}</button>`:`<div class="nx">${inner}</div>`}</div>`}
function strip(){const f=monday(day),now=today();return`<div class="strip" data-k="strip"><button type="button" class="ar" data-a="day" data-v="${add(day,-7)}" aria-label="Week before">${ic('left')}</button><div>${Array.from({length:7},(_,i)=>{const k=add(f,i),s=share(k),d=at(k);return`<button type="button" class="${k===now?'now':''}" data-a="day" data-v="${k}" aria-pressed="${k===day}" aria-label="${dateLine(k)}${s.n?`, ${s.d} of ${s.n} done`:', nothing planned'}"><small>${WD[d.getDay()][0]}</small><b>${d.getDate()}</b>${s.n?moon(s.d/s.n):'<svg class="mn no" viewBox="0 0 20 20" aria-hidden="true"></svg>'}</button>`}).join('')}</div><button type="button" class="ar" data-a="day" data-v="${add(day,7)}" aria-label="Week after">${ic('right')}</button></div>`}
const leftovers=()=>{const now=today();return S.tasks.filter(t=>!t.rep&&t.date<now&&t.date>=add(now,-14)&&!t.done[t.date]&&!t.skip[t.date])};
function banners(){
  const now=today(),o=[];
  if(S.sample)o.push(`<div class="ban" data-k="sample"><span><b>This is an example day.</b> Look around, change anything.</span><button type="button" class="btn sm" data-a="own">Start my own</button></div>`);
  else if(day===now&&S.later!==now){const l=leftovers();if(l.length)o.push(`<div class="ban" data-k="left"><span><b>${count(l.length,'plan')} left from before</b> ${esc(l.slice(0,2).map(t=>t.title).join(', '))}${l.length>2?' and more':''}</span><button type="button" class="btn sm" data-a="bring">Move to today</button><button type="button" class="btn sm ghost" data-a="notnow">Not now</button></div>`)}
  return o.join('')}
function habitsToday(){if(day>today())return'';const l=S.habits.filter(h=>due(h,day)||h.log[day]);if(!S.habits.length)return`<section class="card" data-k="hb"><h2>Habits</h2><p class="mute">Small things you want to do most days.</p><button type="button" class="btn sm ghost" data-a="habit">${ic('plus')}Add a habit</button></section>`;if(!l.length)return'';
  return`<section class="card" data-k="hb"><div class="ch"><h2>Habits</h2><p>${l.filter(h=>h.log[day]).length} of ${l.length}</p></div><div class="hbs">${l.map(h=>{const n=streak(h);return`<button type="button" class="hb" role="checkbox" data-k="h${h.id}" data-a="hab" data-id="${h.id}" data-d="${day}" aria-checked="${!!h.log[day]}">${g3(h.icon,34)}<span><b>${esc(h.name)}</b><small>${n?count(n,'day')+' in a row':'Start today'}</small></span><i class="ok">${ic('check')}</i></button>`}).join('')}</div></section>`}
function bodyCard(){const s=S.show;if(day>today()||!(s.water||s.sleep||s.mood))return'';const l=log(day),n=slept(l.sleep),g=S.goal;
  return`<section class="card feel" data-k="feel"><h2>${day===today()?'You today':'You that day'}</h2>
  ${s.water?`<div class="fr" data-k="wa"><span class="fl">${g3('drop',34)}<span><b>Water</b><small>${l.water} of ${count(g,'glass').replace('glasss','glasses')}</small></span></span><span class="step"><button type="button" data-a="water" data-v="-1" aria-label="One glass less" ${l.water?'':'disabled'}>${ic('minus')}</button><span class="tank" style="--p:${Math.min(1,l.water/g)}" aria-hidden="true"><i></i></span><button type="button" data-a="water" data-v="1" aria-label="One glass more">${ic('plus')}</button></span></div>`:''}
  ${s.sleep?`<div class="fr" data-k="sl"><span class="fl">${g3('moon',34)}<span><b>Sleep</b><small>${l.sleep?`${hm(l.sleep[0])} to ${hm(l.sleep[1])}`:'Not filled in'}</small></span></span><button type="button" class="btn sm ghost" data-a="sleep">${l.sleep?long(n):'Add'}</button></div>`:''}
  ${s.mood?`<div class="fr mood" data-k="mo"><span class="fl"><span><b>Mood</b><small>${l.mood?MOODS[l.mood-1]:'How does today feel?'}</small></span></span><span class="faces" role="radiogroup" aria-label="Mood">${['sun','bright','cloud','rain','storm'].map((n,i)=>`<button type="button" role="radio" data-a="mood" data-v="${i+1}" aria-checked="${l.mood===i+1}" aria-label="${MOODS[i]}">${g3(n,32)}</button>`).join('')}</span></div>`:''}</section>`}
function pageToday(){
  const now=today(),l=on(day),d=l.filter(t=>t.done[day]).length,list=dayList(day),late=day===now&&l.some(t=>t.time!=null&&t.time+t.dur>nowMin()&&!t.done[day]&&t.time+t.dur<1440);
  return head(day===now?dateLine(day):cap(nice(day))===dateLine(day)?'':cap(nice(day)),day===now?`${greet()}${S.name?`, <b>${esc(S.name)}</b>`:''}`:`<b>${WD[at(day).getDay()]}</b> ${at(day).getDate()} ${MN[at(day).getMonth()]}`,day===now?'':`<button type="button" class="btn sm ghost back" data-a="day" data-v="${now}">Today</button>`)
  +`<div class="cols" data-k="cols"><div class="colA">${strip()}<section id="hero" aria-label="Up next"><div id="orbit" data-live aria-hidden="true"></div>${pill()}</section></div>
  <div class="colB">${banners()}<section class="card day" data-k="day"><div class="ch"><h2>${day===now?'Your day':'The day'}</h2><p>${l.length?`${d} of ${l.length} done`:''}</p>${late?`<button type="button" class="ib" data-a="late" aria-label="Running late: move the rest of today" title="Running late">${ic('late')}</button>`:''}<button type="button" class="ib" data-a="new" aria-label="Add a plan" title="Add a plan">${ic('plus')}</button></div>${list||`<div class="none"><p>${day<now?'Nothing was planned.':'Nothing here yet. What would make this a good day?'}</p>${day<now?'':`<button type="button" class="btn" data-a="new">${ic('plus')}Add a plan</button>`}</div>`}</section></div>
  <div class="colC">${habitsToday()}${bodyCard()}</div></div>`}

// ---------- calendar ----------
function pageCalendar(){
  const d=at(cal),now=today(),wk=view==='week',f=monday(cal),l=add(f,6),isNow=wk?f===monday(now):cal.slice(0,7)===now.slice(0,7),jump=n=>wk?add(cal,7*n):(()=>{const x=new Date(d.getFullYear(),d.getMonth()+n,1,12),e=new Date(x.getFullYear(),x.getMonth()+1,0).getDate();x.setDate(Math.min(d.getDate(),e));return key(x)})();
  const title=wk?`<b>${at(f).getDate()}${at(f).getMonth()!==at(l).getMonth()?' '+MN[at(f).getMonth()].slice(0,3):''}</b> to <b>${at(l).getDate()} ${MN[at(l).getMonth()].slice(0,3)}</b>`:`<b>${MN[d.getMonth()]}</b>`;
  return head(wk?(isNow?'This week':String(at(l).getFullYear())):String(d.getFullYear()),title)+
  `<div class="tools" data-k="tools">${seg('view',[['month','Month'],['week','Week']],view)}<span class="grow"></span>${isNow?'':`<button type="button" class="btn sm ghost" data-a="cal" data-v="${now}">Today</button>`}<button type="button" class="ib" data-a="cal" data-v="${jump(-1)}" aria-label="${wk?'Week':'Month'} before">${ic('left')}</button><button type="button" class="ib" data-a="cal" data-v="${jump(1)}" aria-label="${wk?'Week':'Month'} after">${ic('right')}</button></div>`
  +(wk?(wide.matches?weekGrid(f):weekList(f)):`<div class="mon" data-k="mon">${month(d)}<section class="card side" data-k="side"><div class="ch"><h2>${cap(nice(cal))}</h2><p>${(s=>s.n?`${s.d} of ${s.n} done`:'')(share(cal))}</p><button type="button" class="ib" data-a="new" data-v="${cal}" aria-label="Add a plan" title="Add a plan">${ic('plus')}</button></div>${dayList(cal)||`<div class="none"><p>Nothing planned.</p></div>`}<button type="button" class="btn sm ghost wide" data-a="openday" data-v="${cal}">Open this day</button></section></div>`)}
function month(d){const y=d.getFullYear(),m=d.getMonth(),f=monday(y+'-'+pad(m+1)+'-01'),n=new Date(y,m+1,0).getDate(),cells=Math.ceil((between(f,y+'-'+pad(m+1)+'-01')+n)/7)*7,now=today();
  return`<section class="card cal" data-k="cal"><div class="dow" aria-hidden="true">${['M','T','W','T','F','S','S'].map((x,i)=>`<span>${x}<i>${['on','ue','ed','hu','ri','at','un'][i]}</i></span>`).join('')}</div><div class="grid">${Array.from({length:cells},(_,i)=>{const k=add(f,i),l=on(k),dn=l.filter(t=>t.done[k]).length,c=at(k);return`<button type="button" class="cell ${c.getMonth()!==m?'out':''} ${k===now?'now':''}" data-k="c${k}" data-cell="${k}" data-a="pick" data-v="${k}" aria-pressed="${k===cal}" aria-label="${dateLine(k)}, ${l.length?`${dn} of ${l.length} done`:'nothing planned'}"><b>${c.getDate()}</b>${l.length?(k<=now?moon(dn/l.length):`<span class="dots">${l.slice(0,3).map(t=>`<i style="--c:var(--${t.cat})"></i>`).join('')}</span>`):''}<span class="chips">${l.slice(0,3).map(t=>`<span class="chip ${t.done[k]?'done':''}" data-k="${t.id}" data-chip="${t.id}" data-d="${k}" style="--c:var(--${t.cat})">${esc(t.title)}</span>`).join('')}${l.length>3?`<span class="more">${l.length-3} more</span>`:''}</span></button>`}).join('')}</div></section>`}
function weekList(f){return`<div class="wl" data-k="wl">${Array.from({length:7},(_,i)=>{const k=add(f,i),l=dayList(k),s=share(k),c=at(k),now=k===today();return`<section class="card wd ${now?'now':''}" data-k="w${k}"><div class="ch"><button type="button" class="wdh" data-a="openday" data-v="${k}"><b>${c.getDate()}</b><span>${WD[c.getDay()]}<small>${now?'Today':s.n?`${s.d} of ${s.n} done`:'Nothing planned'}</small></span></button>${s.n?moon(s.d/s.n):''}<button type="button" class="ib" data-a="new" data-v="${k}" aria-label="Add a plan on ${WD[c.getDay()]}">${ic('plus')}</button></div>${l}</section>`}).join('')}</div>`}
const HH=52; // pixels per hour in the week grid
// plans that overlap share the column side by side
function lanes(l){const r=[];let g=[],end=-1;const flush=()=>{const n=Math.max(1,...g.map(x=>x.c+1));g.forEach(x=>x.n=n);r.push(...g);g=[]};for(const t of l){if(t.time>=end&&g.length)flush();const used=g.filter(x=>x.t.time+Math.max(25,x.t.dur)>t.time).map(x=>x.c);let c=0;while(used.includes(c))c++;g.push({t,c,n:1});end=Math.max(end,t.time+Math.max(25,t.dur))}flush();return r}
function weekGrid(f){const now=today(),ks=Array.from({length:7},(_,i)=>add(f,i)),any=ks.map(k=>on(k).filter(t=>t.time==null));
  const ev=(t,k,st,c)=>`<button type="button" class="ev ${t.done[k]?'done':''} ${c||''}" data-k="${t.id+k}" data-ev="${t.id}" data-d="${k}" data-a="edit" data-id="${t.id}" style="--c:var(--${t.cat});${st}"><b>${esc(t.title)}</b>${t.time!=null?`<small>${hm(t.time)}</small><i class="rz" data-rz></i>`:''}</button>`;
  return`<section class="card wg" data-k="wg"><div class="wgh"><span></span>${ks.map(k=>{const s=share(k),c=at(k);return`<button type="button" class="${k===now?'now':''}" data-a="openday" data-v="${k}" aria-label="Open ${dateLine(k)}"><small>${WD[c.getDay()].slice(0,3)}</small><b>${c.getDate()}</b>${s.n?moon(s.d/s.n):''}</button>`}).join('')}</div>
  <div class="wga"><span>Any time</span>${ks.map((k,i)=>`<div data-any="${k}">${any[i].map(t=>ev(t,k,'','an')).join('')}</div>`).join('')}</div>
  <div class="wgs" id="wgs" tabindex="0" aria-label="Hours of the week"><div class="wgi" style="height:${24*HH}px"><div class="hrs" aria-hidden="true">${Array.from({length:23},(_,h)=>`<span style="top:${(h+1)*HH}px">${pad(h+1)}:00</span>`).join('')}</div>${ks.map(k=>`<div class="col ${k===now?'now':''}" data-col="${k}">${lanes(on(k).filter(t=>t.time!=null)).map(({t,c,n})=>ev(t,k,`top:${t.time/60*HH}px;height:${Math.max(24,Math.min(t.dur,1440-t.time)/60*HH-2)}px;left:${c/n*100}%;width:${100/n}%`,t.dur<60?'short':'')).join('')}${k===now?`<i class="nl" data-k="nl" style="top:${nowMin()/60*HH}px"></i>`:''}</div>`).join('')}</div></div></section><p class="mute tip" data-k="tip">Drag a plan to move it, pull its lower edge to make it longer, or click an empty hour to add one.</p>`}

// ---------- lists ----------
function pageLists(){const cards=S.lists.map(l=>{const left=l.kind==='list'?l.items.filter(i=>!i.d):[],n=l.kind==='list'?l.items.length:0;return`<button type="button" class="card ls ${l.kind}" data-k="l${l.id}" data-a="list" data-id="${l.id}"><span class="lt">${g3(l.kind==='note'?'note':guess(l.title)==='star'?'mark':guess(l.title),36)}<span><b>${esc(l.title||(l.kind==='note'?'Untitled note':'Untitled list'))}</b><small>${l.kind==='note'?'Note':n?left.length?`${left.length} left of ${n}`:'All done':'Empty'}</small></span></span>${l.kind==='note'?`<span class="pv">${esc(l.text.slice(0,260))||'<i>Tap to write</i>'}</span>`:`<span class="pv li">${left.slice(0,4).map(i=>`<span><i></i><b>${esc(i.t)}</b></span>`).join('')}${left.length>4?`<span class="mr">and ${left.length-4} more</span>`:''}${n&&!left.length?'<span class="mr">Everything is ticked off</span>':''}${n?'':'<span class="mr">Tap to add things</span>'}</span>`}</button>`}).join('');
  return head((n=>n?count(n,'thing')+' left to tick off':S.lists.length?'Everything is ticked off':'Out of your head')(S.lists.reduce((a,l)=>a+(l.items||[]).filter(i=>!i.d).length,0)),'Lists and <b>notes</b>')+`<div class="tools" data-k="tools"><button type="button" class="btn" data-a="mklist" data-v="list">${ic('plus')}List</button><button type="button" class="btn ghost" data-a="mklist" data-v="note">${ic('plus')}Note</button></div>`+(cards?`<div class="lists" data-k="lists">${cards}</div>`:`<section class="card none big" data-k="none">${g3('basket',72)}<h2>Nothing written down</h2><p>Groceries, packing, books, ideas. Start a list and tick things off as you go.</p></section>`)}

// ---------- progress ----------
function pageProgress(){const now=today(),ks=Array.from({length:7},(_,i)=>add(now,i-6)),wk=ks.map(share),d=wk.reduce((a,s)=>a+s.d,0),n=wk.reduce((a,s)=>a+s.n,0);
  return head(n?`Last 7 days: ${d} of ${n} plans done`:'Habits and goals','Your <b>progress</b>')+`<div class="prog" data-k="prog"><section class="card hw" data-k="hw"><div class="ch"><h2>Habits</h2><p></p><button type="button" class="ib" data-a="habit" aria-label="Add a habit" title="Add a habit">${ic('plus')}</button></div>
  ${S.habits.length?`<div class="hwh" aria-hidden="true"><span></span>${ks.map(k=>`<span class="${k===now?'now':''}"><small>${WD[at(k).getDay()][0]}</small>${at(k).getDate()}</span>`).join('')}<span></span></div>${S.habits.map(h=>{const n=streak(h);return`<div class="hwr" data-k="h${h.id}"><button type="button" class="hn" data-a="habit" data-id="${h.id}" aria-label="Change ${esc(h.name)}">${g3(h.icon,34)}<span><b>${esc(h.name)}</b><small>${h.days?h.days.length===5&&!h.days.includes(0)&&!h.days.includes(6)?'Weekdays':h.days.slice().sort((a,b)=>(a+6)%7-(b+6)%7).map(d=>WD[d].slice(0,2)).join(' '):'Every day'}</small></span></button><span class="wkd">${ks.map(k=>`<button type="button" class="pip ${due(h,k)?'':'off'} ${k===now?'now':''}" role="checkbox" aria-checked="${!!h.log[k]}" data-a="hab" data-id="${h.id}" data-d="${k}" aria-label="${esc(h.name)}, ${nice(k)}"><i>${ic('check')}</i></button>`).join('')}</span><span class="stk"><b>${n}</b> ${n===1?'day':'days'}</span></div>`}).join('')}`:`<div class="none"><p>Pick one small thing. Tick it every day and watch the row grow.</p><button type="button" class="btn" data-a="habit">${ic('plus')}Add a habit</button></div>`}</section>
  <section class="goals" data-k="goals"><div class="ch out"><h2>Goals</h2><p></p><button type="button" class="ib" data-a="goal" aria-label="Add a goal" title="Add a goal">${ic('plus')}</button></div><div class="gg">${S.goals.map(g=>`<article class="card goal ${g.n>=g.of?'full':''}" data-k="g${g.id}"><button type="button" class="gn" data-a="goal" data-id="${g.id}" aria-label="Change ${esc(g.name)}"><span class="orb" style="--p:${pct(g)}"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45" pathLength="1"/><circle class="v" cx="50" cy="50" r="45" pathLength="1" style="stroke-dashoffset:${1-pct(g)}"/></svg>${g3(g.icon,44)}</span><span><b>${esc(g.name)}</b><small>${g.n>=g.of?'Reached':`${g.of-g.n} to go`}</small></span></button><div class="gs"><button type="button" class="rnd" data-a="gstep" data-id="${g.id}" data-v="-1" aria-label="One less" ${g.n?'':'disabled'}>${ic('minus')}</button><p><strong>${g.n}</strong><small>of ${g.of}</small></p><button type="button" class="rnd on" data-a="gstep" data-id="${g.id}" data-v="1" aria-label="One more">${ic('plus')}</button></div></article>`).join('')||`<div class="card none" data-k="ng"><p>Something you can count: books, runs, euros saved.</p><button type="button" class="btn" data-a="goal">${ic('plus')}Add a goal</button></div>`}</div></section></div>`}

// ---------- focus ----------
let focus=null,wake=null,chimeCtx=null;const FK=KEY+'-focus';
try{const f=JSON.parse(localStorage.getItem(FK));if(f&&typeof f.total==='number'&&typeof f.id==='string'&&(f.left!=null||f.end>Date.now()-6*36e5))focus=f}catch{}
const keepFocus=()=>{try{focus?localStorage.setItem(FK,JSON.stringify(focus)):localStorage.removeItem(FK)}catch{}};
const leftMs=()=>!focus?0:focus.left!=null?focus.left:Math.max(0,focus.end-Date.now());
const mmss=ms=>{const s=Math.ceil(ms/1000);return pad(s/60|0)+':'+pad(s%60)};
function pageFocus(){if(!focus)return'';const l=leftMs(),over=l<=0,p=l/focus.total;return`<div class="focus" data-k="focus"><button type="button" class="ib x" data-a="fstop" aria-label="Stop and go back">${ic('x')}</button><h1 tabindex="-1">${esc(focus.title)}</h1><div class="clock" role="timer" aria-label="${over?'Time is up':mmss(l)+' left'}"><svg viewBox="0 0 200 200" aria-hidden="true">${Array.from({length:60},(_,i)=>{const a=i/60*6.2832-1.5708;return`<circle cx="${(100+92*Math.cos(a)).toFixed(2)}" cy="${(100+92*Math.sin(a)).toFixed(2)}" r="1.700" class="${i<Math.ceil(p*60)?'on':''}"/>`}).join('')}</svg><div>${over?'<b>Time is up</b>':dots(mmss(l),46)}</div></div><div class="fb">${over?`<button type="button" class="btn ghost" data-a="fmore">5 more minutes</button><button type="button" class="btn" data-a="fdone">${ic('check')}Mark as done</button>`:`<button type="button" class="btn ghost" data-a="fmore">+5 min</button><button type="button" class="rnd big" data-a="fpause" aria-label="${focus.left!=null?'Carry on':'Pause'}">${ic(focus.left!=null?'play':'pause')}</button><button type="button" class="btn ghost" data-a="fdone">${ic('check')}Done</button>`}</div></div>`}
function startFocus(t,k,min){focus={id:t.id,day:k,title:t.title,total:min*6e4,end:Date.now()+min*6e4,left:null,rang:false};keepFocus();
  try{chimeCtx=chimeCtx||new(window.AudioContext||window.webkitAudioContext)();chimeCtx.resume()}catch{} // sound needs a tap first, so get ready now
  awake(true);go('focus')}
async function awake(on){try{if(on&&!wake&&navigator.wakeLock){wake=await navigator.wakeLock.request('screen');wake.addEventListener('release',()=>wake=null)}else if(!on&&wake){await wake.release();wake=null}}catch{wake=null}}
function chime(){try{const c=chimeCtx;if(!c||c.state!=='running')return;[523.25,659.25,783.99].forEach((f,i)=>{const o=c.createOscillator(),g=c.createGain(),t=c.currentTime+i*.22;o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.16,t+.03);g.gain.exponentialRampToValueAtTime(.0001,t+1.6);o.connect(g).connect(c.destination);o.start(t);o.stop(t+1.7)})}catch{}}
function endFocus(to='today'){focus=null;keepFocus();awake(false);document.title=TITLE;if(page==='focus')go(to);else draw()}
const TITLE=document.title;
setInterval(()=>{if(!focus)return;const l=leftMs();if(l<=0&&!focus.rang){focus.rang=true;keepFocus();chime();Planet.pulse(1.2,1);if(page!=='focus')toast(`Time is up for ${focus.title}`)}
  document.title=l>0?`${mmss(l)} ${focus.title}`:`Time is up`;if(page==='focus'&&!document.hidden)draw()},500);

// ---------- first visit ----------
let wel={name:'',look:'plum'};
const swatches=(a,cur)=>`<div class="looks" role="radiogroup" aria-label="Look">${Object.entries(LOOKS).map(([k,n])=>`<button type="button" role="radio" class="sw ${k}" data-a="${a}" data-v="${k}" aria-checked="${k===cur}"><i></i>${n}</button>`).join('')}</div>`;
const pageWelcome=()=>`<div class="wel" data-k="wel"><div class="wt"><h1 tabindex="-1">Your day,<br><b>in orbit.</b></h1><p>Every plan circles your planet and comes round when it’s time.</p></div><form class="card" data-f="welcome"><label class="fd"><span>What should I call you?</span><input name="name" maxlength="40" autocomplete="given-name" placeholder="Your first name" value="${esc(wel.name)}"></label>${swatches('wlook',wel.look)}<button class="btn wide" type="submit">Start planning</button><button type="button" class="btn ghost wide" data-a="example">Show me an example day</button>${LIVE&&!sync.on?`<button type="button" class="lnk" data-a="signin">I already use it on another device</button>`:''}</form></div>`;

// ---------- drawing ----------
const VIEWS={today:pageToday,calendar:pageCalendar,lists:pageLists,progress:pageProgress,focus:pageFocus,welcome:pageWelcome};
function draw(){
  if(page==='focus'&&!focus)page='today';
  root.dataset.look=document.body.dataset.look=page==='welcome'?wel.look:S.look;root.dataset.page=page;
  const solo=page==='focus'||page==='welcome';$('#tabs').hidden=$('#top').hidden=solo;
  morph(main,VIEWS[page]());
  $$('#tabs [data-v]').forEach(b=>b.setAttribute('aria-current',b.dataset.v===page?'page':'false'));
  $('#you').innerHTML=S.name?`<b>${esc([...S.name][0].toUpperCase())}</b>`:ic('you');$('#you').classList.toggle('off',sync.on&&sync.state==='error');
  if(page==='today')orbit();
  if(sheetView&&dlg.open)morph(body,sheetView());
  tint()}
function tint(){const c={plum:'#1d0a18',midnight:'#070a30',beige:'#eadfce'}[root.dataset.look];const m=$('meta[name=theme-color]');if(m.content!==c)m.content=c}
function go(p,quiet){
  if(!VIEWS[p]||p==='welcome'&&!fresh)p='today';if(fresh&&p!=='focus')p='welcome';if(p==='focus'&&!focus)p='today';
  const moved=p!==page;page=p;if(moved&&p==='today')refold();if(dlg.open)shut(true);
  if(!quiet&&location.hash!=='#'+p&&p!=='welcome')history.pushState(null,'','#'+p);
  if(moved){main.classList.remove('in');draw();scrollTo(0,0);void main.offsetWidth;main.classList.add('in');orbOff=p==='today'?-300:0;aim();if(p==='today')settle();if(p==='calendar')toHour()}else draw()}
const toHour=()=>{const s=$('#wgs');if(s)s.scrollTop=Math.max(0,Math.min(...[nowMin()/60,...on(cal).filter(t=>t.time!=null).map(t=>t.time/60)],9)-1)*HH};

// ---------- the planet and what circles it ----------
const orbMid=()=>day===today()?nowMin():780;
function aim(jump){
  const w=root.clientWidth,h=innerHeight,big=wide.matches,light=root.dataset.look==='beige';let o;
  const t=page==='focus'||day===today()||page!=='today'?nowMin():720,lim=light?1.15:1.8,sun=Math.max(-lim,Math.min(lim,(t/1440-.5)*6.2832));
  if(page==='today'){const e=$('#hero').getBoundingClientRect(),r=Math.min(e.width/(2*Planet.A*1.09),big?(e.height-110)*.42:e.height*.33,270),s=share(day);
    geo={x:e.width/2,y:big?(e.height-60)*.5:e.height*.42,r};o={x:e.left+geo.x,y:e.top+scrollY+geo.y,r,dim:1,ring:1,done:s.n?s.d/s.n:0};document.body.style.setProperty('--orb',r+'px')}
  else if(page==='calendar')o=big?{x:w*.9,y:10,r:250,dim:.9,ring:0}:{x:w*.9,y:12,r:120,dim:.85,ring:0};
  else if(page==='lists')o=big?{x:w*.62,y:-120,r:330,dim:.8,ring:0}:{x:w*.72,y:-70,r:170,dim:.8,ring:0};
  else if(page==='progress')o={x:w*.5,y:-w*(big?.62:.95),r:w*(big?.7:1.16),dim:.9,ring:0};
  else if(page==='focus')o={x:w/2,y:h*.46,r:Math.min(w*.33,h*.2,210),dim:1,ring:0,done:.6};
  else{const s=big?{x:w*.3,y:h*.4,r:Math.min(w*.125,h*.235)}:{x:w/2,y:h*.2,r:Math.min(w*.25,h*.12)};o={...s,dim:1,ring:1,done:1}}
  if(light&&!['today','focus','welcome'].includes(page))o.dim*=.62;
  Planet.aim({done:.12,tilt:-.14,...o,sun},jump)}
let settleRaf;
function settle(){cancelAnimationFrame(settleRaf);if(still()){orbOff=0;return orbit()}let l=performance.now();const f=n=>{const d=Math.min(.05,(n-l)/1000);l=n;orbOff*=Math.exp(-d*4.2);if(Math.abs(orbOff)<.6)orbOff=0;orbit();if(orbOff&&page==='today'&&!orbDrag)settleRaf=requestAnimationFrame(f)};settleRaf=requestAnimationFrame(f)}
// Now is always at the front. Later comes round from the right, earlier slips away to the left.
function orbit(){
  const box=$('#orbit');if(!box||!geo)return;const l=on(day).filter(t=>t.time!=null),mid=orbMid()+orbOff,{x,y,r}=geo,a=r*Planet.A,b=a*Planet.INC,c=Math.cos(-.14),s=Math.sin(-.14);
  const pos=m=>{const f=(m-mid)/1440*6.2832,px=a*Math.sin(f),py=b*Math.cos(f),z=Math.cos(f);return{x:x+px*c+py*s,y:y-px*s+py*c,z,hid:z<0&&Math.hypot(px*c+py*s,-px*s+py*c)<r*1.03}};
  const sz=wide.matches?1.25:1;
  let h=[6,12,18,24].map(n=>{const p=pos(n*60);return`<i class="hr" data-k="hr${n}" data-live style="transform:translate(${p.x.toFixed(1)}px,${(p.y-p.z*4).toFixed(1)}px);opacity:${p.hid||l.some(t=>Math.abs(t.time-n*60)<40)?0:(.78+.22*(p.z+1)/2).toFixed(2)}">${n===24?'00':pad(n)}</i>`}).join('');
  const used=[];
  h+=l.map(t=>{const p=pos(t.time),k=(.6+.5*(p.z+1)/2)*sz,d=!!t.done[day];return{t,p,k,d}}).sort((a,b)=>b.p.z-a.p.z).map(({t,p,k,d})=>{let lab=false;if(wide.matches&&p.z>.15){const w=Math.min(150,30+t.title.length*7.2)/2;lab=!used.some(u=>Math.abs(u.x-p.x)<u.w+w+10);if(lab)used.push({x:p.x,w})}
    return`<button type="button" tabindex="-1" class="pl ${d?'done':''} ${lab?'lab':''}" data-k="o${t.id}" data-live data-a="edit" data-id="${t.id}" data-d="${day}" style="--c:var(--${t.cat});transform:translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px);opacity:${p.hid?0:(.7+.3*(p.z+1)/2).toFixed(2)};pointer-events:${p.hid?'none':'auto'};z-index:${Math.round(p.z*50)+60}"><i style="transform:scale(${k.toFixed(3)})"></i><span>${esc(t.title)}</span></button>`}).join('');
  morph(box,h);
  // styles are set by hand so the page never re-reads them while the ring turns
  const t=document.createElement('template');t.innerHTML=h;for(const n of t.content.children){const m=box.querySelector(`[data-k="${n.dataset.k}"]`);if(m){m.style.cssText=n.style.cssText;const i=$('i',m),j=$('i',n);if(i&&j)i.style.cssText=j.style.cssText}}}
function spark(el){
  if(page!=='today'||still()||!geo){Planet.pulse(.6);return}
  const a=el.getBoundingClientRect(),h=$('#hero').getBoundingClientRect(),x=h.left+geo.x-a.left-a.width/2,y=h.top+geo.y-a.top-a.height/2,s=document.createElement('i');
  s.className='spark';s.style.left=a.left+a.width/2+'px';s.style.top=a.top+a.height/2+'px';document.body.append(s);
  const all=share(day),full=all.n&&all.d===all.n;
  s.animate([{transform:'translate(-50%,-50%) scale(.4)',opacity:0},{transform:`translate(calc(-50% + ${x*.2-30}px),calc(-50% + ${y*.35}px)) scale(1.1)`,opacity:1,offset:.35},{transform:`translate(calc(-50% + ${x}px),calc(-50% + ${y}px)) scale(.25)`,opacity:.9}],{duration:620,easing:'cubic-bezier(.45,.05,.4,1)'}).finished.catch(()=>{}).then(()=>{s.remove();Planet.pulse(full?1.3:.75,full);if(full)Planet.spin(1.4)})}

// ---------- sheets ----------
function open(view,o={}){
  untoast();sheetView=view;onShut=o.shut||null;const was=dlg.open;clearTimeout(open.t);dlg.classList.remove('bye');dlg.className=o.cls||'';dlg.setAttribute('aria-label',o.label||'');
  if(was){body.innerHTML=view()}else{body.innerHTML=view();dlg.showModal()}
  body.scrollTop=0;grow();const f=o.focus&&$(o.focus,body);if(f){f.focus({preventScroll:true});if(o.end)f.setSelectionRange?.(f.value.length,f.value.length)}else if(!was)($('.sh h2',body)||body).focus({preventScroll:true})}
function shut(now){if(!dlg.open)return;const f=onShut;onShut=null;sheetView=null;if(document.activeElement&&dlg.contains(document.activeElement))document.activeElement.blur();f?.();
  const end=()=>{if(toastEl.parentNode===dlg)document.body.append(toastEl);dlg.classList.remove('bye');dlg.style.transform='';dlg.close();body.innerHTML=''};clearTimeout(open.t);
  if(now||still())end();else{dlg.classList.add('bye');open.t=setTimeout(end,190)}}
const sh=(title,right='')=>`<div class="sh" data-k="sh"><h2 tabindex="-1">${title}</h2>${right||`<button type="button" class="ib" data-a="shut" aria-label="Close">${ic('x')}</button>`}</div>`;
const doneBtn=`<button type="button" class="btn sm" data-a="shut">Done</button>`;
const sel=(n,opts,cur)=>`<span class="sel"><select name="${n}">${opts.map(([v,l])=>`<option value="${v}" ${String(v)===String(cur)?'selected':''}>${l}</option>`).join('')}</select>${ic('down')}</span>`;
const LENS=[5,10,15,20,30,45,60,75,90,120,150,180,240,300,360,480,600,720];
const lens=d=>(LENS.includes(d)?LENS:[...LENS,d].sort((a,b)=>a-b)).map(n=>[n,long(n)]);
// the fields under a plan, shared by adding and changing
function fields(t,k,rep){const now=today();return`<div class="fields" data-k="fields">
  ${rep?`<p class="mute rp">${REPS[t.rep]}, since ${nice(t.date)}. Changes count for every time.</p><button type="button" class="btn sm ghost" data-a="split">Change only ${nice(k)}</button>`:`<div class="fd" data-k="fday"><span>Day</span><div class="inl"><button type="button" class="chp" data-a="fdate" data-v="${now}" aria-pressed="${t.date===now}">Today</button><button type="button" class="chp" data-a="fdate" data-v="${add(now,1)}" aria-pressed="${t.date===add(now,1)}">Tomorrow</button><label class="dt"><input type="date" name="date" aria-label="Day" value="${t.date}" min="2000-01-01" max="2099-12-31" required></label></div></div>`}
  <div class="fd" data-k="ftime"><span>Time</span><div class="inl"><button type="button" class="chp" data-a="ftime" aria-pressed="${t.time==null}">Any time</button><label class="dt ${t.time==null?'unset':''}"><input type="time" name="time" aria-label="Time" value="${t.time!=null?hm(t.time):''}"></label>${sel('dur',lens(t.dur),t.dur)}</div></div>
  <div class="fd" data-k="fcat"><span>Kind</span><div class="inl cats" role="radiogroup" aria-label="Kind">${Object.entries(CATS).map(([c,n])=>`<button type="button" class="chp" role="radio" data-a="fcat" data-v="${c}" aria-checked="${t.cat===c}" style="--c:var(--${c})"><i class="dot"></i>${n}</button>`).join('')}</div></div>
  <div class="fd" data-k="frep"><span>Repeat</span><div class="inl">${sel('rep',Object.entries(REPS),t.rep)}<button type="button" class="chp star" data-a="fstar" aria-pressed="${t.star}">${ic('star')}Important</button></div></div></div>`}
const HINTS=['gym tomorrow at 6','dentist tue 4pm','buy oat milk, eggs','call mum every sunday','drank 2 glasses','slept 7h 30'];
const says=x=>x.k==='task'?`<b>${esc(x.title)}</b> ${nice(x.date)}${x.time!=null?` at ${hm(x.time)}`:''}${x.rep?', '+REPS[x.rep].toLowerCase():''}`:x.k==='water'?`<b>Water</b> ${count(x.n,'glass').replace('glasss','glasses')} more`:x.k==='sleep'?`<b>Sleep</b> ${long(x.min)}`:x.k==='habit'?`<b>${esc(x.name)}</b> ticked`:x.k==='tick'?`<b>${esc(x.name)}</b> done`:x.k==='buy'?`<b>${esc(x.t)}</b> on your groceries list`:`<b>Note</b> ${esc(x.t)}`;
const read=()=>parse(draft.text,draft.base);
const single=R=>R.length<2&&(!R.length||R[0].k==='task');
function compose(o={}){
  const base=o.date||(page==='calendar'?cal:day)||today(),b=base<today()&&!o.date?today():base;
  draft=draft&&draft.text&&!o.date&&o.time==null?draft:{text:'',base:b,touch:{},t:{date:b,time:o.time??null,dur:o.dur||60,cat:'me',rep:'',star:false}};if(o.time!=null){draft.touch.time=1;draft.touch.date=1}
  open(viewCompose,{label:'New plan',focus:'#say',cls:'new',end:true})}
const viewCompose=()=>{const R=read(),one=single(R);return`${sh('New plan')}<form data-f="add" data-k="cf"><div class="say"><input id="say" name="say" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" maxlength="400" placeholder="What’s the plan?" aria-label="What’s the plan?" aria-describedby="reads" value="${esc(draft.text)}"></div>
  <div class="reads" id="reads" aria-live="polite">${!draft.text.trim()?`<div class="hints" data-k="hints">${HINTS.map(h=>`<button type="button" data-a="hint" data-v="${h}">${h}</button>`).join('')}</div>`:one?R.length?`<p data-k="one">${says({...R[0],...draft.t})}</p>`:'<p data-k="one" class="mute">Type what you want to do.</p>':`<ul data-k="many">${R.map(x=>`<li>${says(x)}</li>`).join('')}</ul>`}</div>${one?fields(draft.t,draft.t.date,false):''}<div class="ft"><button class="btn wide" type="submit" ${R.length?'':'disabled'}>${one?'Add plan':`Add ${R.length>1?'all '+R.length:'it'}`}</button></div></form>`};
function onSay(v){draft.text=v;const R=read();if(R.length===1&&R[0].k==='task')for(const f of['date','time','dur','cat','rep','star'])if(!draft.touch[f])draft.t[f]=R[0][f];redraw()}
const redraw=()=>{if(sheetView)morph(body,sheetView())};
function addAll(){
  const R=read();if(!R.length)return;const d=draft,one=single(R),k=d.base>today()?today():d.base;let msg='',shown=null;
  change(()=>{for(const x of R){
    if(x.k==='task'){const f=one?d.t:x;S.tasks.push({id:uid(),title:x.title,date:f.date,time:f.time,dur:f.dur,cat:f.cat,rep:f.rep,star:f.star,done:{},skip:{}});shown=f.date}
    else if(x.k==='water')setLog(k,{water:Math.min(40,log(k).water+x.n)});
    else if(x.k==='sleep'){const up=log(k).sleep?.[1]??420;setLog(k,{sleep:[((up-x.min)%1440+1440)%1440,up]})}
    else if(x.k==='habit'){const h=S.habits.find(h=>h.id===x.id);if(h)h.log[k]=1}
    else if(x.k==='tick'){const t=find(x.id);if(t)t.done[d.base]=1}
    else if(x.k==='buy'){let l=S.lists.find(l=>l.kind==='list'&&/grocer|shopping/i.test(l.title));if(!l)S.lists.unshift(l={id:uid(),kind:'list',title:'Groceries',items:[]});l.items.push({id:uid(),t:x.t.slice(0,300).trim(),d:false})}
    else{let n=S.lists.find(l=>l.kind==='note'&&l.title==='Quick notes');if(!n)S.lists.unshift(n={id:uid(),kind:'note',title:'Quick notes',text:''});n.text=((n.text?n.text.replace(/\s+$/,'')+'\n':'')+x.t).slice(0,20000)}}
    if(one&&R[0].k==='task'){if(page==='calendar')cal=shown;else if(page==='today'&&shown!==day&&shown<add(monday(day),7)&&shown>=monday(day))shown=shown}},
    one?`${R[0].title} added for ${nice(d.t.date)}`:R.length>1?`${R.length} things added`:R[0].k==='buy'?`${R[0].t} is on your groceries list`:R[0].k==='note'?'Noted':'Saved');
  draft=null;shut()}

// change a plan. Everything is kept when the sheet closes.
let ed=null;
function edit(id,k){const t=find(id);if(!t)return;ed={id,k,before:J(S)};const done=()=>{const e=ed;ed=null;if(!e)return;const t=find(e.id);if(t)t.title=t.title.trim();if(!same(clean(e.before),clean(J(S)))){const after=J(S);save();draw();toast('Saved',()=>{S=clean(J(merge(after,e.before,S)))||S;save();draw()})}};
  open(viewEdit,{label:t.title,shut:done})}
function viewEdit(){const t=ed&&find(ed.id);if(!t)return`${sh('This plan is gone')}<p class="mute">It was removed on another device.</p>`;const k=ed.k,rep=!!t.rep&&(ed.rep??(ed.rep=!!ed.before.tasks.find(x=>x.id===t.id)?.rep)),d=!!t.done[k];
  return`<div class="sh" data-k="sh">${tick(d,'Done',`data-a="edtick"`)}<span class="grow"></span>${doneBtn}</div><textarea class="ttl" name="title" data-grow rows="1" maxlength="200" aria-label="Plan" enterkeyhint="done">${esc(t.title)}</textarea>${fields(t,k,rep)}<label class="fd" data-k="fnote"><span>Note</span><textarea name="note" data-grow rows="1" maxlength="2000" placeholder="Address, link, anything to remember">${esc(t.note||'')}</textarea></label>${(m=>m?`<p class="lk" data-k="lk"><a href="${esc(m[0])}" target="_blank" rel="noopener noreferrer">Open link</a></p>`:'')((t.note||'').match(/https?:\/\/[^\s<>"']+/))}
  <div class="acts" data-k="acts">${ed.del?`<p>Delete which ones?</p><button type="button" class="btn sm" data-a="del" data-v="one">Only ${nice(k)}</button><button type="button" class="btn sm" data-a="del" data-v="later">This and later</button><button type="button" class="btn sm" data-a="del" data-v="all">All of them</button><button type="button" class="btn sm ghost" data-a="delno">Keep</button>`:`${d?'':`<button type="button" class="btn sm ghost" data-a="focus" data-id="${t.id}">${ic('play')}Focus</button>`}<button type="button" class="btn sm ghost" data-a="copy">${ic('plus')}Again ${nice(add(ed.k<today()?today():ed.k,1))}</button><button type="button" class="btn sm ghost warn" data-a="del">${ic('bin')}Delete</button>`}</div>`}
function mv(t,k,o){ // move one day of a plan. A repeating plan keeps its other days.
  if(t.rep){t.skip[k]=1;const c={...J(t),id:uid(),rep:'',done:{},skip:{},date:k,...o};delete c.until;if(t.done[k])c.done[c.date]=1;delete t.done[k];S.tasks.push(c);return c}
  const d=t.done[k];Object.assign(t,o);if(o.date&&o.date!==k){t.done=d?{[o.date]:1}:{};t.skip={}}return t}

// lists and notes
let li=null;
function list(id,isNew){li={id,before:J(S),isNew};open(viewList,{label:'List',cls:'tall',focus:isNew?'[name=ltitle]':null,shut(){const e=li;li=null;const l=S.lists.find(l=>l.id===e.id);l?.items?.forEach(i=>i.t=i.t.trim());if(e.isNew&&l&&!l.title.trim()&&!(l.items||[]).length&&!l.text){S.lists=S.lists.filter(x=>x!==l);save();draw();return}if(!same(clean(e.before),clean(J(S)))){save();draw()}}})}
function viewList(){const l=li&&S.lists.find(l=>l.id===li.id);if(!l)return`${sh('This list is gone')}<p class="mute">It was removed on another device.</p>`;
  const it=i=>`<li data-k="i${i.id}" class="it ${i.d?'done':''}">${tick(i.d,i.t,`data-a="itick" data-id="${i.id}"`)}<textarea rows="1" data-grow data-it="${i.id}" maxlength="300" enterkeyhint="done" aria-label="Item">${esc(i.t)}</textarea>${i.d?'':`<button type="button" class="ib" data-a="iplan" data-id="${i.id}" aria-label="Plan ${esc(i.t)} for today" title="Plan it for today">${ic('cal')}</button>`}<button type="button" class="ib" data-a="idel" data-id="${i.id}" aria-label="Remove ${esc(i.t)}" title="Remove">${ic('x')}</button></li>`;
  const bar=`<div class="sh" data-k="sh"><button type="button" class="btn sm ghost warn" data-a="ldel">${ic('bin')}Delete</button><span class="grow"></span>${doneBtn}</div><input class="ttl" name="ltitle" maxlength="80" autocomplete="off" placeholder="${l.kind==='note'?'Title':'Name this list'}" aria-label="Title" enterkeyhint="${l.kind==='note'?'next':'done'}" value="${esc(l.title)}">`;
  if(l.kind==='note')return bar+`<textarea class="nt" name="ntext" data-grow maxlength="20000" placeholder="Write anything" aria-label="Note">${esc(l.text)}</textarea>`;
  const a=l.items.filter(i=>!i.d),b=l.items.filter(i=>i.d);
  return bar+`<ul class="its" data-k="its">${a.map(it).join('')}</ul><form class="nit" data-f="item" data-k="nit">${ic('plus')}<input name="item" data-keep maxlength="1000" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" placeholder="Add something" aria-label="Add something"></form>${b.length?`<div class="ch dn" data-k="dn"><h3>Done</h3><p>${b.length}</p><button type="button" class="btn sm ghost" data-a="iclear">Clear</button></div><ul class="its" data-k="itd">${b.map(it).join('')}</ul>`:''}`}

// habits and goals
let hg=null;
const icons=cur=>`<div class="fd" data-k="fic"><span>Picture</span><div class="ics" role="radiogroup" aria-label="Picture">${ICONS.filter(n=>!['bright','rain','storm','mark','pill'].includes(n)).map(n=>`<button type="button" role="radio" data-a="hicon" data-v="${n}" aria-checked="${n===cur}" aria-label="${n}">${g3(n,34)}</button>`).join('')}</div></div>`;
function habit(id){const h=S.habits.find(h=>h.id===id);hg={kind:'habit',id,name:h?.name||'',icon:h?.icon||'',days:h?.days?[...h.days]:[0,1,2,3,4,5,6]};open(viewHabit,{label:h?h.name:'New habit',focus:h?null:'[name=hname]'})}
const viewHabit=()=>`${sh(hg.id?'Change habit':'New habit')}<form data-f="habit"><label class="fd"><span>Name</span><input name="hname" maxlength="60" autocomplete="off" required placeholder="Read 10 pages" value="${esc(hg.name)}"></label><div class="fd"><span>Which days</span><div class="wkds">${[1,2,3,4,5,6,0].map(d=>`<button type="button" data-a="hday" data-v="${d}" aria-pressed="${hg.days.includes(d)}" aria-label="${WD[d]}">${WD[d].slice(0,2)}</button>`).join('')}</div></div>${icons(hg.icon||guess(hg.name))}<div class="acts">${hg.id?`<button type="button" class="btn sm ghost" data-a="hup">${ic('up')}Move up</button><button type="button" class="btn sm ghost warn" data-a="hdel">${ic('bin')}Delete</button>`:''}</div><div class="ft"><button class="btn wide" type="submit">${hg.id?'Save':'Add habit'}</button></div></form>`;
function goal(id){const g=S.goals.find(g=>g.id===id);hg={kind:'goal',id,name:g?.name||'',icon:g?.icon||'',n:g?.n??0,of:g?.of??10};open(viewGoal,{label:g?g.name:'New goal',focus:g?null:'[name=hname]'})}
const viewGoal=()=>`${sh(hg.id?'Change goal':'New goal')}<form data-f="goal"><label class="fd"><span>What are you counting?</span><input name="hname" maxlength="60" autocomplete="off" required placeholder="Books read" value="${esc(hg.name)}"></label><div class="two"><label class="fd"><span>So far</span><input name="gn" type="number" inputmode="numeric" min="0" max="1000000" step="1" required value="${hg.n}"></label><label class="fd"><span>Goal</span><input name="gof" type="number" inputmode="numeric" min="1" max="1000000" step="1" required value="${hg.of}"></label></div>${icons(hg.icon||guess(hg.name))}${hg.id?`<div class="acts"><button type="button" class="btn sm ghost warn" data-a="gdel">${ic('bin')}Delete</button></div>`:''}<div class="ft"><button class="btn wide" type="submit">${hg.id?'Save':'Add goal'}</button></div></form>`;

// sleep, running late, search, you
let sl=[1380,420];
const viewSleep=()=>{const s=sl;return`${sh('Sleep')}<p class="huge">${long(slept(s))}</p><div class="two"><label class="fd"><span>To bed</span><span class="dt"><input type="time" name="bed" value="${hm(s[0])}" required></span></label><label class="fd"><span>Up</span><span class="dt"><input type="time" name="up" value="${hm(s[1])}" required></span></label></div><div class="acts">${log(day).sleep?`<button type="button" class="btn sm ghost" data-a="nosleep">Clear</button>`:''}</div><button type="button" class="btn wide" data-a="sleepok">Save</button>`};
const viewLate=()=>{const l=on(today()).filter(t=>t.time!=null&&!t.done[today()]&&t.time+t.dur>nowMin());return`${sh('Running late?')}<p class="mute">Moves the ${l.length===1?'plan':l.length+' plans'} still ahead of you today.</p><div class="acts big">${[15,30,60].map(n=>`<button type="button" class="btn" data-a="lateby" data-v="${n}">${n===60?'1 hour':n+' min'}</button>`).join('')}</div>`};
let q='';
function viewSearch(){const w=q.trim().toLowerCase(),hit=s=>s.toLowerCase().includes(w),now=today();let o='';if(w){
    const near=t=>{if(!t.rep)return t.date;for(let i=0;i<370;i++){const k=add(now>t.date?now:t.date,i);if(falls(t,k))return k}return t.date};
    const T=S.tasks.filter(t=>hit(t.title)||t.note&&hit(t.note)).map(t=>[t,near(t)]).sort((a,b)=>{const x=between(now,a[1]),y=between(now,b[1]);return(x<0)-(y<0)||Math.abs(x)-Math.abs(y)}),seen=T.slice(0,30);
    const L=S.lists.filter(l=>hit(l.title)||l.text&&hit(l.text)||(l.items||[]).some(i=>hit(i.t)));const H=[...S.habits.map(h=>['habit',h]),...S.goals.map(g=>['goal',g])].filter(([,h])=>hit(h.name));
    o=(seen.length?`<h3>Plans</h3><ul class="res">${seen.map(([t,k])=>`<li><button type="button" data-a="sedit" data-id="${t.id}" data-v="${k}" style="--c:var(--${t.cat})"><i class="dot"></i><span><b>${esc(t.title)}</b><small>${cap(nice(k))}${t.time!=null?' at '+hm(t.time):''}${t.done[k]?', done':''}</small></span></button></li>`).join('')}</ul>${T.length>30?`<p class="mute">And ${T.length-30} older or later ones.</p>`:''}`:'')+(L.length?`<h3>Lists and notes</h3><ul class="res">${L.map(l=>{const i=(l.items||[]).find(i=>hit(i.t));return`<li><button type="button" data-a="list" data-id="${l.id}">${g3(l.kind==='note'?'note':'basket',26)}<span><b>${esc(l.title||'Untitled')}</b>${i?`<small>${esc(i.t)}</small>`:''}</span></button></li>`}).join('')}</ul>`:'')+(H.length?`<h3>Habits and goals</h3><ul class="res">${H.map(([k,h])=>`<li><button type="button" data-a="${k}" data-id="${h.id}">${g3(h.icon,26)}<span><b>${esc(h.name)}</b></span></button></li>`).join('')}</ul>`:'')||`<p class="mute">Nothing found for “${esc(q.trim())}”.</p>`}
  return`${sh('Search')}<div class="say"><input id="q" type="search" name="q" autocomplete="off" enterkeyhint="search" placeholder="Plans, lists, notes" aria-label="Search" value="${esc(q)}"></div><div class="found" aria-live="polite">${o}</div>`}
const SY={off:['Only on this device','Sign in to see the same planner on your laptop and phone.'],busy:['Saving…',''],ok:['In sync',''],wait:['Waiting for a connection','Your changes are safe here and will be shared later.'],error:['Not in sync','']};
function viewYou(){const[a,b]=S.sample&&sync.state==='ok'?['Signed in','The example day stays on this device. Start your own to share it.']:SY[sync.state]||SY.off;return`${sh('You')}<label class="fd"><span>Name</span><input name="yname" maxlength="40" autocomplete="given-name" placeholder="Your first name" value="${esc(S.name)}"></label><div class="fd"><span>Look</span>${swatches('look',S.look)}</div>
  <div class="fd"><span>Show on Today</span><div class="tg">${[['water','Water'],['sleep','Sleep'],['mood','Mood']].map(([k,n])=>`<label class="sws"><span>${n}</span><input type="checkbox" role="switch" name="show-${k}" ${S.show[k]?'checked':''}><i></i></label>`).join('')}${S.show.water?`<div class="sws"><span>Glasses a day</span><span class="step"><button type="button" data-a="wgoal" data-v="-1" aria-label="One less" ${S.goal>1?'':'disabled'}>${ic('minus')}</button><b>${S.goal}</b><button type="button" data-a="wgoal" data-v="1" aria-label="One more" ${S.goal<20?'':'disabled'}>${ic('plus')}</button></span></div>`:''}</div></div>
  ${LIVE?`<div class="fd"><span>Laptop and phone</span><div class="box sy ${sync.on?sync.state:'off'}">${ic('cloud')}<span><b>${sync.on?a:SY.off[0]}</b><small>${esc(sync.on?sync.note||b||sync.email:SY.off[1])}</small></span>${sync.on?`<button type="button" class="btn sm ghost" data-a="signout">Sign out</button>`:`<button type="button" class="btn sm" data-a="signin">Sign in</button>`}</div></div>
  <div class="fd"><span>Backup</span><div class="acts"><button type="button" class="btn sm ghost" data-a="backup">${ic('save')}Save a copy</button><label class="btn sm ghost">${ic('open')}Open a copy<input type="file" accept=".json,application/json" name="restore" class="vh"></label></div></div>
  ${coarse.matches&&!matchMedia('(display-mode:standalone)').matches&&!navigator.standalone?`<div class="fd"><span>On your home screen</span><p class="mute">Tap Share, then Add to Home Screen, and it opens like an app.</p></div>`:''}`:`<p class="mute">This is the preview. It keeps your changes in this browser only.</p>`}
  <div class="acts end">${S.sample?`<button type="button" class="btn sm" data-a="own">Start my own</button>`:you.sure?`<p>This deletes every plan, list, habit and goal${sync.on?', on your other devices too':''}.</p><button type="button" class="btn sm warnb" data-a="wipe">Delete everything</button><button type="button" class="btn sm ghost" data-a="nowipe">Keep it</button>`:`<button type="button" class="btn sm ghost warn" data-a="askwipe">${ic('bin')}Start over</button>`}</div>`}
function you(){you.sure=false;open(viewYou,{label:'You',cls:'tall'})}
let si={email:'',msg:'',busy:false};
const viewSign=()=>`${sh('Sign in')}<p class="mute">Use the same email and password as your Velita workspace. Your planner then shows up on every device you sign in on.</p><form data-f="sign" action="#" method="post"><label class="fd"><span>Email</span><input type="email" name="email" data-keep required autocomplete="username" autocapitalize="off" spellcheck="false" value="${esc(si.email)}"></label><label class="fd"><span>Password</span><input type="password" name="password" data-keep required autocomplete="current-password"></label><p class="err" role="alert">${esc(si.msg)}</p><button class="btn wide" type="submit" ${si.busy?'disabled':''}>${si.busy?'Signing in…':'Sign in'}</button></form>`;
window.PlannerApp={get:()=>S,set(s,{base}={}){const c=clean(J(s));if(!c)return;S=c;if(fresh&&!c.sample){fresh=false;page='today';if(location.hash)history.replaceState(null,'','#today');draw();aim()}store();Planet.look(S.look);draw()},isFresh:()=>fresh,status(o){sync={...sync,...o};if(sheetView===viewYou||page==='welcome')draw();else $('#you').classList.toggle('off',sync.on&&sync.state==='error')}};

// ---------- actions ----------
const shutThen=f=>{shut(true);f()};
function setLook(v,b){if(v===(page==='welcome'?wel.look:S.look))return;const r=b.getBoundingClientRect(),w=document.createElement('div');Planet.look(v);
  const apply=()=>{if(page==='welcome'){wel.look=v;draw()}else change(()=>S.look=v);aim()};if(still())return apply();
  // the new colours open up from the button you pressed
  w.className='wash';w.dataset.look=v;w.style.setProperty('--x',r.left+r.width/2+'px');w.style.setProperty('--y',r.top+r.height/2+'px');(dlg.open?dlg:document.body).append(w);
  w.animate([{clipPath:'circle(0 at var(--x) var(--y))'},{clipPath:'circle(150vmax at var(--x) var(--y))'}],{duration:480,easing:'cubic-bezier(.5,0,.3,1)',fill:'forwards'}).finished.then(()=>{apply();return w.animate([{opacity:1},{opacity:0}],{duration:420,easing:'ease-out',fill:'forwards'}).finished}).catch(apply).finally(()=>w.remove())}
function toggle(id,k,b){const t=find(id);if(!t)return;const d=!t.done[k];change(()=>{if(d)t.done[k]=1;else delete t.done[k]});if(d&&b)spark(b)}
function later(id,k){const t=find(id);if(!t)return;const to=k<today()?today():add(k,1);change(()=>mv(t,k,{date:to}),`${t.title} moved to ${nice(to)}`)}
function begin(s){S=s;fresh=false;store();window.PlannerSync?.touch();page='today';day=cal=today();history.replaceState(null,'','#today');Planet.look(S.look);main.classList.remove('in');draw();void main.offsetWidth;main.classList.add('in');scrollTo(0,0);orbOff=-420;aim();settle()}
const ACT={
  page(d){if(d.v!==page)return go(d.v);if(page==='today'&&day!==today())ACT.day({v:today()});else if(page==='calendar'&&cal!==today())ACT.cal({v:today()});scrollTo({top:0,behavior:still()?'auto':'smooth'})},day(d){if(d.v===day)return;const n=between(day,d.v);day=d.v;refold();draw();aim();Planet.spin(Math.sign(n)*-.9);orbOff=Math.sign(n)*-160;settle()},openday(d){day=d.v;go('today')},
  cal(d){cal=d.v;draw();if(view==='week')toHour()},pick(d,b,e){const c=e.target.closest('[data-chip]');if(c)return edit(c.dataset.chip,c.dataset.d);cal=d.v;draw()},view(d){view=d.v;try{localStorage.setItem(KEY+'-view',view)}catch{}draw();toHour()},
  new:d=>compose({date:d.v}),hint(d){const i=$('#say');i.value=d.v;onSay(d.v);i.focus()},shut:()=>shut(),search(){q='';open(viewSearch,{label:'Search',focus:'#q',cls:'new'})},you:()=>you(),
  tick:(d,b)=>toggle(d.id,d.d,b),edit:d=>edit(d.id,d.d),sedit:d=>edit(d.id,d.v),
  fold(){foldOpen=!foldOpen;draw()},
  hab(d,b){const h=S.habits.find(h=>h.id===d.id);if(!h)return;const on=!h.log[d.d];change(()=>{if(on)h.log[d.d]=1;else delete h.log[d.d]});if(on)Planet.pulse(.5)},
  water(d){change(()=>setLog(day,{water:Math.max(0,Math.min(40,log(day).water+ +d.v))}))},mood(d){change(()=>setLog(day,{mood:log(day).mood===+d.v?0:+d.v}))},
  sleep(){sl=[...(log(day).sleep||[1380,420])];open(viewSleep,{label:'Sleep'})},sleepok(){const n=[...sl];change(()=>setLog(day,{sleep:n}));shut()},nosleep(){change(()=>setLog(day,{sleep:null}));shut()},
  late:()=>open(viewLate,{label:'Running late'}),lateby(d){const k=today(),m=nowMin(),n=+d.v;let c=0;change(()=>{for(const t of on(k).filter(t=>t.time!=null&&!t.done[k]&&t.time+t.dur>m)){mv(t,k,{time:Math.min(1435,t.time+n)});c++}},()=>`Moved ${count(c,'plan')} by ${long(n)}`);shut()},
  bring(){const l=leftovers();change(()=>l.forEach(t=>mv(t,t.date,{date:today(),time:t.time!=null&&t.time<nowMin()?null:t.time})),`${count(l.length,'plan')} moved to today`)},notnow(){change(()=>S.later=today())},
  own(){const n=S.name,l=S.look;const old=S;shut(true);begin({...empty(n),look:l});toast('Your planner is empty and ready',()=>begin(old))},
  // plan sheet
  fdate(d){fset('date',d.v)},ftime(){fset('time',null)},fcat(d){fset('cat',d.v)},fstar(){fset('star',!(draftOr().star))},
  edtick(){const t=find(ed.id),k=ed.k;if(!t)return;if(t.done[k])delete t.done[k];else{t.done[k]=1;Planet.pulse(.6)}save();draw()},
  split(){const t=find(ed.id);const c=mv(t,ed.k,{date:ed.k});ed.id=c.id;ed.rep=false;save();draw()},
  copy(){const t=find(ed.id),k=add(ed.k<today()?today():ed.k,1);shutThen(()=>change(()=>S.tasks.push({...J(t),id:uid(),rep:'',done:{},skip:{},until:undefined,date:k}),`${t.title} is also on ${nice(k)}`))},
  del(d){const t=find(ed.id),k=ed.k;if(!t)return shut();if(t.rep&&!d.v){ed.del=1;return redraw()}ed=null;onShut=null;shut();
    change(()=>{if(d.v==='one'){t.skip[k]=1;delete t.done[k]}else if(d.v==='later'&&k>t.date)t.until=add(k,-1);else S.tasks=S.tasks.filter(x=>x!==t)},`${t.title} deleted`)},delno(){ed.del=0;redraw()},
  // focus
  focus(d){const t=find(d.id);if(!t)return;const k=ed?.k||(page==='today'?day:today());if(focus&&focus.id!==t.id&&leftMs()>0){shut(true);return go('focus')}const f=()=>startFocus(t,k,Math.min(120,t.time!=null&&k===today()&&t.time<=nowMin()&&t.time+t.dur>nowMin()?Math.max(5,t.time+t.dur-nowMin()):t.dur));dlg.open?shutThen(f):f()},
  fpause(){if(focus.left!=null){focus.end=Date.now()+focus.left;focus.left=null;awake(true)}else{focus.left=leftMs();awake(false)}keepFocus();draw()},
  fmore(){const l=leftMs()+3e5;if(focus.left!=null)focus.left=l;else focus.end=Date.now()+l;focus.total=Math.max(focus.total,l);focus.rang=false;keepFocus();draw()},
  fstop(){const f=focus;endFocus();if(f&&!f.rang)toast('Focus stopped',()=>{focus=f;keepFocus();awake(f.left==null);go('focus')})},fdone(){const f=focus,t=find(f.id);endFocus();if(t&&!t.done[f.day]){change(()=>t.done[f.day]=1,`${t.title} is done`);Planet.pulse(1.1,1)}},
  // lists
  list(d){list(d.id)},mklist(d){const l=d.v==='note'?{id:uid(),kind:'note',title:'',text:''}:{id:uid(),kind:'list',title:'',items:[]};S.lists.unshift(l);list(l.id,true)},
  itick(d){const l=curList(),i=l?.items.find(i=>i.id===d.id);if(i){i.d=!i.d;save();draw();grow()}},idel(d){const l=curList(),i=l?.items.findIndex(i=>i.id===d.id);if(i>=0){const[x]=l.items.splice(i,1),id=l.id;save();draw();toast('Removed',()=>{const m=S.lists.find(l=>l.id===id);if(m){m.items.splice(Math.min(i,m.items.length),0,x);save();draw();grow()}})}},
  iclear(){const l=curList(),id=l.id,old=J(l.items);l.items=l.items.filter(i=>!i.d);save();draw();toast('Cleared',()=>{const m=S.lists.find(l=>l.id===id);if(m){m.items=old;save();draw();grow()}})},
  iplan(d){const l=curList(),i=l?.items.find(i=>i.id===d.id);if(!i)return;const p=task(i.t,today());change(()=>{S.tasks.push({id:uid(),title:p.title||i.t.slice(0,200),date:p.date,time:p.time,dur:p.dur,cat:p.cat,rep:p.rep,star:p.star,done:{},skip:{}});i.d=true},`Planned for ${nice(p.date)}`);grow()},
  ldel(){const id=li.id,l=curList();li=null;onShut=null;shut();if(l)change(()=>S.lists=S.lists.filter(x=>x.id!==id),`${l.title||'It'} deleted`)},
  // habits and goals
  habit:d=>habit(d.id),goal:d=>goal(d.id),hday(d){const n=+d.v;hg.days=hg.days.includes(n)?hg.days.filter(x=>x!==n):[...hg.days,n];if(!hg.days.length)hg.days=[n];redraw()},hicon(d){hg.icon=d.v;redraw()},
  hup(){const i=S.habits.findIndex(h=>h.id===hg.id);if(i>0){const[h]=S.habits.splice(i,1);S.habits.splice(i-1,0,h);save();draw();toast('Moved up')}else toast('It’s already first')},hdel(){const h=S.habits.find(h=>h.id===hg.id);shut();change(()=>S.habits=S.habits.filter(x=>x!==h),`${h.name} deleted`)},gdel(){const g=S.goals.find(g=>g.id===hg.id);shut();change(()=>S.goals=S.goals.filter(x=>x!==g),`${g.name} deleted`)},
  gstep(d){const g=S.goals.find(g=>g.id===d.id);if(!g)return;const n=Math.max(0,Math.min(1e6,g.n+ +d.v));if(n===g.n)return;const hit=n>=g.of&&g.n<g.of;change(()=>g.n=n);Planet.pulse(hit?1.3:.35);if(hit)toast(`${g.name}: reached`)},
  // you
  look:(d,b)=>setLook(d.v,b),wlook:(d,b)=>setLook(d.v,b),wgoal(d){change(()=>S.goal=Math.max(1,Math.min(20,S.goal+ +d.v)))},askwipe(){you.sure=true;redraw();body.scrollTop=body.scrollHeight},nowipe(){you.sure=false;redraw()},
  wipe(){const n=S.name,l=S.look,sh=S.show;shut(true);change(()=>{S={...empty(n),look:l,show:sh}},'Everything is deleted');go('today')},
  example(){wel.name=$('[name=name]',main).value.trim();begin(sample(wel.name,wel.look))},signin(){si={email:'',msg:'',busy:false};const f=()=>open(viewSign,{label:'Sign in',focus:'[name=email]'});dlg.open?f():f()},signout(){window.PlannerSync?.signOut();toast('Signed out here and in your workspace. This device keeps its copy.')},
  backup(){const u=URL.createObjectURL(new Blob([JSON.stringify(S,null,1)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download=`planner-${today()}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3e4)}
};
const curList=()=>li&&S.lists.find(l=>l.id===li.id);
const draftOr=()=>sheetView===viewCompose?draft.t:find(ed?.id)||{};
function fset(f,v){if(sheetView===viewCompose){draft.touch[f]=1;draft.t[f]=v;return redraw()}
  const t=find(ed?.id);if(!t)return;if(f==='date'&&t.date!==v){mv(t,ed.k,{date:v});ed.k=v}else t[f]=v;if(f==='rep'&&!v){delete t.until;const d=t.done[ed.k];t.date=ed.k;t.done=d?{[ed.k]:1}:{};t.skip={}}store();draw()}
// a sheet that is sliding away no longer listens, so a double tap can't press things twice
for(const n of['click','submit','input','change'])document.addEventListener(n,e=>{if(dlg.open&&!sheetView&&body.contains(e.target)){e.preventDefault();e.stopImmediatePropagation()}},true);
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b||b.disabled||swallow){if(swallow){e.preventDefault();e.stopPropagation()}return}const f=ACT[b.dataset.a];if(f){if(b.nodeName!=='LABEL')e.preventDefault();f(b.dataset,b,e)}},true);
// the click that ends a drag or a swipe isn't a press. The next press starts fresh, even on a phone too busy to run the timer.
let swallow=false,eaten;const eat=()=>{swallow=true;clearTimeout(eaten);eaten=setTimeout(()=>swallow=false,350)};
addEventListener('pointerdown',()=>{swallow=false},true);
document.addEventListener('submit',e=>{e.preventDefault();const f=e.target,k=f.dataset.f,el=n=>f.elements.namedItem(n),v=n=>el(n)?.value.trim()||'';
  if(k==='add')addAll();
  else if(k==='welcome'){begin({...empty(v('name').slice(0,40)),look:wel.look})}
  else if(k==='item'){const l=curList(),i=el('item'),n=i.value.split(/\n|,(?!\d)/).map(s=>s.trim()).filter(Boolean);if(!l||!n.length)return;n.forEach(t=>l.items.push({id:uid(),t:cap(t).slice(0,300),d:false}));i.value='';save();draw();grow();i.focus();i.scrollIntoView({block:'nearest'})}
  else if(k==='habit'){const o=v('hname');if(!o)return;change(()=>{let h=S.habits.find(h=>h.id===hg.id);if(!h)S.habits.push(h={id:uid(),log:{}});h.name=o;h.icon=hg.icon||guess(o);if(hg.days.length<7)h.days=[...hg.days].sort();else delete h.days});shut();toast(hg.id?'Saved':`${o} added`)}
  else if(k==='goal'){const o=v('hname'),n=num(+v('gn'),0,1e6,0),of=num(+v('gof'),1,1e6,10);if(!o)return;change(()=>{let g=S.goals.find(g=>g.id===hg.id);if(!g)S.goals.push(g={id:uid()});Object.assign(g,{name:o,n,of,icon:hg.icon||guess(o)})});shut();toast(hg.id?'Saved':`${o} added`)}
  else if(k==='sign'){const p=el('password');si={email:v('email'),msg:'',busy:true};redraw();Promise.resolve(window.PlannerSync?window.PlannerSync.signIn(si.email,p.value):{error:'Couldn’t reach the sign-in service. Check your connection and try again.'}).then(r=>{si.busy=false;if(r?.error){si.msg=r.error;redraw();p.select?.()}else{shut();toast('Signed in')}})}});
document.addEventListener('input',e=>{const i=e.target;if(i.matches('[data-grow]'))grow(i);const n=i.name;
  if(i.id==='say')onSay(i.value);else if(i.id==='q'){q=i.value;redraw()}else if(n==='hname'){hg.name=i.value;if(!hg.icon)redraw()}else if(n==='gn')hg.n=i.value;else if(n==='gof')hg.of=i.value;else if(n==='name')wel.name=i.value;
  else if(n==='title'&&ed){const t=find(ed.id),v=i.value.replace(/\n/g,' ');if(t&&v.trim()){t.title=v;store()}}else if(n==='note'&&ed){const t=find(ed.id);if(t){if(i.value.trim())t.note=i.value;else delete t.note;store()}}
  else if(n==='ltitle'){const l=curList();if(l){l.title=i.value;store()}}else if(n==='ntext'){const l=curList();if(l){l.text=i.value;store()}}else if(i.dataset.it){const x=curList()?.items.find(x=>x.id===i.dataset.it);if(x&&i.value.trim()){x.t=i.value.replace(/\n/g,' ');store()}}
  else if(n==='yname'){S.name=i.value.trim();store()}});
document.addEventListener('change',e=>{const i=e.target,n=i.name;
  if(n==='date'){if(isDay(i.value))fset('date',i.value);else i.value=draftOr().date}else if(n==='time')fset('time',i.value?unhm(i.value):null);else if(n==='dur')fset('dur',+i.value);else if(n==='rep')fset('rep',i.value);
  else if(n?.startsWith('show-'))change(()=>S.show[n.slice(5)]=i.checked);else if(n==='yname'||n==='ltitle'||n==='ntext'||i.dataset.it){if(i.dataset.it&&!i.value.trim()){const x=curList()?.items.find(x=>x.id===i.dataset.it);if(x)i.value=x.t}save();draw()}
  else if((n==='bed'||n==='up')&&i.value){sl[n==='bed'?0:1]=unhm(i.value);redraw()}
  else if(n==='restore'&&i.files[0]){const f=i.files[0];i.value='';f.text().then(t=>{let s=null;try{s=clean(JSON.parse(t))}catch{}if(!s)return toast('That file isn’t a planner copy');change(()=>S=s,`Opened a copy with ${count(s.tasks.length,'plan')}`);Planet.look(S.look)}).catch(()=>toast('Couldn’t read that file'))}});
function grow(one){const y=body.scrollTop;for(const t of one&&one.nodeType?[one]:$$('[data-grow]',body)){t.style.height='auto';t.style.height=t.scrollHeight+2+'px'}if(body.scrollTop!==y)body.scrollTop=y}
document.addEventListener('keydown',e=>{
  const i=e.target,typing=/^(INPUT|TEXTAREA|SELECT)$/.test(i.nodeName);
  if(e.key==='Enter'&&i.nodeName==='TEXTAREA'&&(i.dataset.it||i.name==='title')&&!e.isComposing){e.preventDefault();i.blur();if(i.dataset.it)$('[name=item]',body)?.focus();return}
  if(e.key==='Enter'&&i.name==='ltitle'&&!e.isComposing){e.preventDefault();($('[name=item]',body)||$('[name=ntext]',body))?.focus();return}
  if(typing||e.metaKey||e.ctrlKey||e.altKey||dlg.open&&!dlg.classList.contains('bye')||fresh)return;
  const k=e.key.toLowerCase(),p=Object.keys(PAGES)[+k-1];
  if(drag&&k==='escape')return cancelDrag();
  if(page==='focus'){if(k==='escape')endFocus();return}
  if(k==='n'){e.preventDefault();compose()}else if(k==='/'){e.preventDefault();ACT.search()}else if(p)go(p);
  else if(k==='t'){if(page==='calendar')ACT.cal({v:today()});else ACT.openday({v:today()})}
  else if((k==='arrowleft'||k==='arrowright')&&!i.closest('#wgs')){const n=k==='arrowleft'?-1:1;if(page==='today')ACT.day({v:add(day,n)});else if(page==='calendar')ACT.cal({v:add(cal,view==='week'?7*n:n)})}});
dlg.addEventListener('cancel',e=>{e.preventDefault();shut()});
let down=null;dlg.addEventListener('pointerdown',e=>down=e.target);dlg.addEventListener('click',e=>{if(e.target===dlg&&down===dlg)shut()});
addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(VIEWS[h]&&h!==page)go(h,true)});addEventListener('popstate',()=>{const h=location.hash.slice(1)||'today';if(VIEWS[h]&&h!==page)go(h,true);else if(dlg.open)shut()});

// ---------- gestures ----------
// pull a sheet down to put it away
let pull=null;
dlg.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'||wide.matches||!e.target.closest('.grab,.sh')||e.target.closest('button'))return;pull={y:e.clientY,t:e.timeStamp,id:e.pointerId,d:0};dlg.classList.add('held')});
addEventListener('pointermove',e=>{if(!pull||e.pointerId!==pull.id)return;pull.d=Math.max(0,e.clientY-pull.y);dlg.style.transform=`translateY(${pull.d}px)`});
const letGo=e=>{if(!pull||e.pointerId!==pull.id)return;const p=pull,v=p.d/Math.max(1,e.timeStamp-p.t);pull=null;dlg.classList.remove('held');if(e.type==='pointerup'&&(p.d>110||p.d>30&&v>.6)){dlg.style.setProperty('--from',p.d+'px');shut()}else dlg.style.transform=''};
addEventListener('pointerup',letGo);addEventListener('pointercancel',letGo);
// swipe a plan: right is done, left is tomorrow
let sw=null;
main.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'||e.clientX<22)return;const r=e.target.closest('.row');if(r)sw={r,s:$('.slide',r),x:e.clientX,y:e.clientY,id:e.pointerId,d:0,on:false}});
main.addEventListener('pointermove',e=>{if(!sw||e.pointerId!==sw.id)return;const x=e.clientX-sw.x,y=e.clientY-sw.y;if(!sw.on){if(Math.abs(y)>10&&Math.abs(y)>Math.abs(x)){sw=null;return}if(Math.abs(x)<12||Math.abs(x)<Math.abs(y)*1.4)return;sw.on=true;sw.r.classList.add('swipe');try{sw.r.setPointerCapture(sw.id)}catch{}}
  const l=96,d=Math.abs(x)>l?Math.sign(x)*(l+(Math.abs(x)-l)*.25):x;sw.d=x;sw.s.style.transform=`translateX(${d}px)`;sw.r.classList.toggle('r',x>0);sw.r.classList.toggle('l',x<0);sw.r.classList.toggle('go',Math.abs(x)>78)});
const swEnd=e=>{if(!sw||e.pointerId!==sw.id)return;const s=sw;sw=null;if(!s.on)return;eat();s.s.style.transform='';setTimeout(()=>s.r.classList.remove('swipe','r','l','go'),260);if(e.type==='pointerup'&&Math.abs(s.d)>78){const{id,d}=s.r.dataset;if(s.d>0)toggle(id,d,$('.tick',s.r));else later(id,d)}};
main.addEventListener('pointerup',swEnd);main.addEventListener('pointercancel',swEnd);
// turn the ring to look through the day
main.addEventListener('pointerdown',e=>{if(e.button||!e.target.closest('#hero')||e.target.closest('.next'))return;orbDrag=null;main._o={x:e.clientX,y:e.clientY,id:e.pointerId,from:orbOff,on:false,lx:e.clientX}});
main.addEventListener('pointermove',e=>{const o=main._o;if(!o||e.pointerId!==o.id)return;const x=e.clientX-o.x;if(!o.on){if(Math.abs(x)<8)return;o.on=true;cancelAnimationFrame(settleRaf);orbDrag=o;$('#hero').classList.add('turn');try{main.setPointerCapture(o.id)}catch{}}
  orbOff=o.from-x/(geo.r*Planet.A)*1440/6.2832*1.15;orbOff=Math.max(-1440,Math.min(1440,orbOff));Planet.spin((o.lx-e.clientX)*-.0016);o.lx=e.clientX;orbit();const n=$('.next',main);if(n){const t=document.createElement('template');t.innerHTML=pill();patch(n,t.content.firstChild)}});
const orbEnd=e=>{const o=main._o;if(!o||e.pointerId!==o.id)return;main._o=null;if(!o.on)return;eat();orbDrag=null;$('#hero')?.classList.remove('turn');draw();settle()};
main.addEventListener('pointerup',orbEnd);main.addEventListener('pointercancel',orbEnd);
// move plans around the week and the month on a big screen
let drag=null;
main.addEventListener('pointerdown',e=>{if(e.button)return;const el=e.target.closest('[data-ev],[data-chip]');if(!el)return;const r=el.getBoundingClientRect();drag={el,ev:!!el.dataset.ev,id:el.dataset.ev||el.dataset.chip,d:el.dataset.d,x:e.clientX,y:e.clientY,gx:e.clientX-r.left,gy:e.clientY-r.top,r,pid:e.pointerId,rz:!!e.target.closest('[data-rz]'),on:false,touch:e.pointerType!=='mouse',ready:e.pointerType==='mouse'};
  if(drag.touch){const g=drag;g.tm=setTimeout(()=>{if(drag===g){g.ready=true;el.classList.add('lift')}},320)}});
main.addEventListener('pointermove',e=>{const g=drag;if(!g||e.pointerId!==g.pid)return;const x=e.clientX-g.x,y=e.clientY-g.y;if(!g.ready){if(Math.hypot(x,y)>9){clearTimeout(g.tm);drag=null}return}
  if(!g.on){if(Math.hypot(x,y)<5)return;g.on=true;const t=find(g.id);if(!t){drag=null;return}g.t=t;try{main.setPointerCapture(g.pid)}catch{}g.sc=$('#wgs');g.st=g.sc?.scrollTop||0;
    if(!g.rz){const c=g.el.cloneNode(true);c.classList.add('flying');c.removeAttribute('data-k');c.style.cssText+=`;position:fixed;left:${g.r.left}px;top:${g.r.top}px;width:${Math.max(110,g.r.width)}px;height:${g.r.height}px;`;document.body.append(c);g.c=c}g.el.classList.add('from');requestAnimationFrame(edge)}
  g.px=e.clientX;g.py=e.clientY;slide()});
function slide(){const g=drag;if(!g?.on)return;
  if(g.rz){const y=g.py-g.y+(g.sc.scrollTop-g.st),d=Math.max(15,Math.round((g.t.dur+y/HH*60)/15)*15);g.dur=Math.min(d,1440-g.t.time);g.el.style.height=g.dur/60*HH-2+'px';$('small',g.el).textContent=`${hm(g.t.time)} to ${hm(g.t.time+g.dur)}`;return}
  g.c.style.transform=`translate(${g.px-g.x}px,${g.py-g.y}px)`;$$('.over',main).forEach(x=>x.classList.remove('over'));
  const u=document.elementsFromPoint(g.px,g.py),col=u.find(x=>x.dataset?.col),any=u.find(x=>x.dataset?.any),cell=u.find(x=>x.dataset?.cell);g.to=null;
  if(col&&!u.some(x=>x.classList?.contains('wgh'))){const top=g.py-g.gy-col.getBoundingClientRect().top,m=Math.max(0,Math.min(1440-15,Math.round(top/HH*4)*15));g.to={date:col.dataset.col,time:m};col.classList.add('over');$('small',g.c)?$('small',g.c).textContent=hm(m):0}
  else if(any){g.to={date:any.dataset.any,time:null};any.classList.add('over')}else if(cell){g.to={date:cell.dataset.cell};cell.classList.add('over')}}
function dropDrag(e){const g=drag;if(!g||e.pointerId!==g.pid)return;clearTimeout(g.tm);drag=null;g.el.classList.remove('from','lift');$$('.over',main).forEach(x=>x.classList.remove('over'));if(!g.on)return;g.c?.remove();eat();
  if(e.type!=='pointerup')return draw();const t=g.t;if(!find(g.id))return draw();
  if(g.rz){if(g.dur&&g.dur!==t.dur)change(()=>mv(t,g.d,{dur:g.dur}),`${t.title} is now ${long(g.dur)}`);else draw();return}
  if(!g.to||g.to.date===g.d&&(g.to.time===undefined||g.to.time===t.time))return draw();
  change(()=>{mv(t,g.d,g.to);if(page==='calendar'&&view==='month')cal=g.to.date},`${t.title} moved to ${nice(g.to.date)}${g.to.time!=null?' at '+hm(g.to.time):''}`)}
function cancelDrag(){const g=drag;drag=null;g.c?.remove();g.el.classList.remove('from','lift');$$('.over',main).forEach(x=>x.classList.remove('over'));eat();draw()}
main.addEventListener('pointerup',dropDrag);main.addEventListener('pointercancel',dropDrag);
document.addEventListener('touchmove',e=>{if(drag?.ready&&drag.touch||sw?.on)e.preventDefault()},{passive:false});
document.addEventListener('contextmenu',e=>{if(coarse.matches&&e.target.closest('[data-ev],[data-chip],.row,#hero'))e.preventDefault()});
// near the top or bottom edge the week scrolls along
function edge(){const g=drag;if(!g?.on)return;if(g.sc){const r=g.sc.getBoundingClientRect(),v=g.py<r.top+40?g.py-r.top-40:g.py>r.bottom-40?g.py-r.bottom+40:0;if(v&&g.py>r.top-30){g.sc.scrollTop+=Math.max(-14,Math.min(14,v*.3));slide()}}requestAnimationFrame(edge)}
// an empty hour in the week makes a plan there
main.addEventListener('click',e=>{const c=e.target.closest('.col');if(!c||e.target.closest('.ev')||swallow)return;const m=Math.floor((e.clientY-c.getBoundingClientRect().top)/HH*2)*30;compose({date:c.dataset.col,time:Math.max(0,Math.min(1410,m))})});

// ---------- staying right as time and screens change ----------
let W=0;
function fit(){const w=root.clientWidth;if(w===W)return;W=w;Planet.resize();draw();aim(true)} // only the width: phones change height while you scroll
addEventListener('resize',fit);wide.addEventListener('change',()=>{draw();aim(true);toHour()});
new ResizeObserver(()=>{if(page==='today')aim(false)}).observe(main);
const vv=window.visualViewport;function kb(){const k=vv?Math.max(0,innerHeight-vv.height-vv.offsetTop):0;root.style.setProperty('--kb',(k>60?k:0)+'px');root.style.setProperty('--vh',(vv?vv.height:innerHeight)+'px')}
vv?.addEventListener('resize',kb);vv?.addEventListener('scroll',kb);kb();
let mark='';
function clockTick(){const n=today(),m=n+nowMin();if(m===mark)return;mark=m;if(n!==lastToday){if(day===lastToday)day=n;if(cal===lastToday)cal=n;lastToday=n}if(orbDrag||drag||sw?.on||page==='focus'||page==='welcome')return;draw();aim()}
setInterval(clockTick,5000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;reread();clockTick();if(focus&&focus.left==null&&leftMs()>0)awake(true)});
function reread(){if(saveFails)return;try{const s=clean(JSON.parse(localStorage.getItem(KEY)));if(s&&!same(s,clean(J(S)))){S=s;if(fresh){fresh=false;page='today'}Planet.look(S.look);draw();grow();aim()}}catch{}}
addEventListener('storage',e=>{if(e.key===KEY)reread()});
addEventListener('pageshow',e=>{if(e.persisted){reread();clockTick()}});
addEventListener('error',e=>console.error('Planner:',e.message));

// ---------- start ----------
$('#tabs').innerHTML=Object.entries(PAGES).map(([k,[n,i]],x)=>(x===2?`<button type="button" class="add" data-a="new" aria-label="Add a plan" title="Add a plan">${ic('plus')}</button>`:'')+`<button type="button" data-a="page" data-v="${k}">${ic(i)}<span>${n}</span></button>`).join('');
(function stars(){const c=$('#stars'),turn=coarse.matches?Math.max(screen.width,screen.height):0,w=Math.max(screen.width,innerWidth,turn),h=Math.max(screen.height,innerHeight,turn),d=Math.min(2,devicePixelRatio||1,3200/w),x=c.getContext('2d');c.width=w*d;c.height=h*d;c.style.width=w+'px';c.style.height=h+'px';if(!x)return;let s=7;const r=()=>(s=(s*16807)%2147483647)/2147483647;x.fillStyle='#fff';for(let i=0;i<w*h/5200;i++){const b=r();x.globalAlpha=.12+.6*b*b*b;x.beginPath();x.arc(r()*c.width,r()*c.height,(.35+b*b*.75)*d,0,7);x.fill()}})();
if(fresh)page='welcome';else{const h=location.hash.slice(1);page=VIEWS[h]&&h!=='welcome'?h:'today';if(page==='focus'&&!focus)page='today'}
refold();Planet.start(fresh?wel.look:S.look);W=root.clientWidth;draw();
document.fonts?.ready.then(()=>{if(page==='today')aim(true)});
orbOff=page==='today'?-420:0;aim(true);if(page==='today')settle();if(page==='calendar')toHour();
requestAnimationFrame(()=>{main.classList.add('in');root.classList.add('ready')});
if(LIVE){const s=document.createElement('script');s.type='module';s.src='sync.js'+(document.currentScript?.src.match(/\?.*$/)?.[0]||'');document.head.append(s);
  if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{})}
