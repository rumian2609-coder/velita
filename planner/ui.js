// Small drawing helpers: 3D icons from one sheet, line icons, dotted numbers, moons, and page updates that only touch what changed.
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const g3=(n,s=30)=>{const i=Math.max(0,ICONS.indexOf(n));return`<i class="g3" style="--x:${i%6};--y:${i/6|0};--s:${s}px" aria-hidden="true"></i>`};
const IC={today:'<circle cx="12" cy="12" r="4.300"/><path d="M4.200 15.300C1.700 13 2 11.200 4.600 9.800M19.400 9.300c2.700.300 3.400 1.900 1.100 4-2.800 2.500-8.500 4.500-12.300 4.500-1.200 0-2.200-.2-2.800-.6" />',cal:'<rect x="4" y="5.500" width="16" height="14.500" rx="4"/><path d="M4 10.500h16M8.500 3.500v3.500M15.500 3.500v3.500"/>',list:'<path d="M10 7h9.500M10 12h9.500M10 17h9.500M4.500 7l1 1 1.800-2M4.500 12l1 1 1.800-2M4.500 17l1 1 1.800-2"/>',goal:'<path d="M4 18.500l5-6 3.500 3.500L19.500 7M15 6.500h5v5"/>',you:'<circle cx="12" cy="9" r="3.800"/><path d="M5 19.500c1.100-3.300 3.700-5 7-5s5.900 1.700 7 5"/>',search:'<circle cx="11" cy="11" r="6"/><path d="M15.500 15.500L20 20"/>',plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5.500 12h13"/>',left:'<path d="M14.500 6L8.500 12l6 6"/>',right:'<path d="M9.500 6l6 6-6 6"/>',down:'<path d="M6 9.500l6 6 6-6"/>',up:'<path d="M12 19V5.500M6 11l6-6 6 6"/>',check:'<path class="ck" d="M6 12.500l4.200 4.200L18.500 8" pathLength="1"/>',x:'<path d="M7 7l10 10M17 7L7 17"/>',star:'<path d="M12 4.200l2.300 4.900 5.300.700-3.900 3.700 1 5.300L12 16.200l-4.700 2.600 1-5.300-3.900-3.700 5.300-.7z"/>',loop:'<path d="M5 11.500a7 7 0 0 1 12.300-4L19.500 10M19.500 5.500V10H15M19 12.500a7 7 0 0 1-12.300 4L4.500 14M4.500 18.500V14H9"/>',clock:'<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>',play:'<path d="M8.500 6.300v11.400L18 12z"/>',pause:'<path d="M9 6.500v11M15 6.500v11"/>',shift:'<path d="M5 12h13M13 6.500l5.500 5.500-5.500 5.500"/>',note:'<path d="M7 4.500h7l4 4v11H7zM10 12h5M10 15.500h5"/>',bin:'<path d="M5.500 7.500h13M9.500 7.500V5h5v2.500M7.500 7.500l.8 12h7.400l.8-12M10.500 11v5M13.500 11v5"/>',cloud:'<path d="M7.500 18a4 4 0 0 1-.6-7.900 5.500 5.500 0 0 1 10.600 1.200A3.400 3.400 0 0 1 17 18z"/>',save:'<path d="M12 4.500v10M7.500 10.500L12 15l4.500-4.500M5 19.500h14"/>',open:'<path d="M12 15V4.500M7.500 9L12 4.500 16.500 9M5 19.500h14"/>',late:'<path d="M4 8h9M4 12h6M4 16h9M15 8l4.500 4L15 16"/>',grip:'<path d="M9 7h.010M15 7h.010M9 12h.010M15 12h.010M9 17h.010M15 17h.010" stroke-width="2.800"/>'};
const ic=(n,c='')=>`<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;

// numbers drawn as dots
const DF={0:[14,17,17,17,17,17,14],1:[4,12,4,4,4,4,14],2:[14,17,1,2,4,8,31],3:[31,2,4,2,1,17,14],4:[2,6,10,18,31,2,2],5:[31,16,30,1,1,17,14],6:[6,8,16,30,17,17,14],7:[31,1,2,4,8,8,8],8:[14,17,17,14,17,17,14],9:[14,17,17,15,1,2,12]};
function dots(s,h=44){s=String(s);let x=0,o='';for(const ch of s){if(ch===':'){o+=`<circle cx="${x+.5}" cy="2.500" r=".46"/><circle cx="${x+.5}" cy="4.500" r=".46"/>`;x+=2;continue}
  for(let y=0;y<7;y++)for(let i=0;i<5;i++)if(DF[ch][y]>>(4-i)&1)o+=`<circle cx="${x+i+.5}" cy="${y+.5}" r=".46"/>`;x+=6}
  return`<svg class="dd" viewBox="0 0 ${x-1} 7" style="height:${h}px;width:${(x-1)/7*h}px" aria-hidden="true">${o}</svg>`}

// a little moon, as full as the share of the day that got done
function moon(p,cls=''){p=Math.max(0,Math.min(1,p));const r=8,k=Math.cos(p*Math.PI)*r,f=p<=0?'':p>=1?`<circle class="lit" cx="10" cy="10" r="${r}"/>`:`<path class="lit" d="M10 2A8 8 0 0 1 10 18A${Math.abs(k).toFixed(2)} 8 0 0 ${k>0?0:1} 10 2z"/>`;
  return`<svg class="mn ${cls}" viewBox="0 0 20 20" aria-hidden="true"><circle class="orb" cx="10" cy="10" r="${r}"/>${f}</svg>`}

// Change only what differs, so ticks and bars glide to their new state and nothing blinks.
const kOf=n=>n.nodeType===1?n.getAttribute('data-k')||n.id||null:null;
// Taking away a field that was being typed in saves it, which asks for a new drawing. That one waits until this one is done.
let waiting=null;
function morph(el,html){
  if(waiting){waiting.set(el,html);return}
  const put=(el,html)=>{const t=document.createElement('template');t.innerHTML=html;syncTree(el,t.content)};
  waiting=new Map();try{put(el,html);for(const[e,h]of waiting){waiting.delete(e);put(e,h)}}finally{waiting=null}
}
function syncTree(a,b){
  const keyed=new Map();for(const c of a.childNodes){const k=kOf(c);if(k)keyed.set(k,c)}
  let cur=a.firstChild;
  for(const n of [...b.childNodes]){
    while(cur&&cur.nodeType===1&&cur.dataset.gone!==undefined)cur=cur.nextSibling;
    const k=kOf(n);let m=k?keyed.get(k):cur&&!kOf(cur)?cur:null;
    if(m&&m.nodeName!==n.nodeName)m=null;
    if(m){if(m===cur)cur=cur.nextSibling;else a.insertBefore(m,cur);patch(m,n)}else a.insertBefore(n,cur);
  }
  while(cur){const x=cur.nextSibling;cur.remove();cur=x}
}
function patch(m,n){
  if(m.nodeType!==1){if(m.data!==n.data)m.data=n.data;return}
  const live=m.hasAttribute('data-live');
  for(const t of [...n.attributes])if(!(live&&t.name==='style')&&m.getAttribute(t.name)!==t.value)m.setAttribute(t.name,t.value);
  for(const t of [...m.attributes])if(!n.hasAttribute(t.name)&&!(live&&t.name==='style'))m.removeAttribute(t.name);
  if(/^(INPUT|TEXTAREA|SELECT)$/.test(m.nodeName)){
    if(m.nodeName==='SELECT'){syncTree(m,n);if(m!==document.activeElement){const o=[...n.options].find(o=>o.defaultSelected);if(o)m.value=o.value}return}
    if(m.type==='checkbox'){m.checked=n.hasAttribute('checked');return}
    const v=m.nodeName==='INPUT'?n.getAttribute('value')||'':n.textContent;if(m.hasAttribute('data-keep'))return; // a field that only counts once it is sent, such as a password
    // never touch what is being typed, but do show a change from another device in a field nobody has changed here
    if(m.value!==v&&(m!==document.activeElement||m.value===m._v)){const a=m.selectionStart;m.value=v;if(m===document.activeElement&&a!=null)try{m.setSelectionRange(a,a)}catch{}}m._v=v;return}
  syncTree(m,n);
}
const still=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const E='cubic-bezier(.22,.8,.26,1)';
