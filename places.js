/* The site is one page. Each part of it has its own address, such as /demo, and those files (demo.html and so on) only bring a visitor here.
   The browser still jumps by #demo, so scrolling, focus and Back work as always; the address is tidied straight after.
   "preview" is the open demo of a customer. */
(() => {
 'use strict';
 const names=['work','demo','studio','contact','preview'];
 const root=new URL('.',location.href).pathname;
 const known=name=>name==='home'||names.includes(name);
 function current(){
  const part=location.hash.slice(1);if(known(part))return part;
  const file=location.pathname.slice(root.length);return names.includes(file)?file:'home';
 }
 function tidy(){
  const name=location.hash.slice(1);
  if(known(name))history.replaceState(history.state,'',root+(name==='home'?'':name)+location.search);
 }
 function go(name){location[name===current()?'replace':'assign']('#'+name);tidy()}
 window.velitaPlaces={current,go};

 document.addEventListener('click',e=>{
  if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const link=e.target.closest?.('a[href]');
  if(!link||link.target||link.hash||link.origin!==location.origin||!link.pathname.startsWith(root))return;
  const name=link.pathname.slice(root.length)||'home';
  if(known(name)){e.preventDefault();go(name)}
 });
 // Older links with a # keep working. While the page loads the browser needs the # to find the right part.
 // Safari sometimes has not jumped there yet when the page is ready, and would stay at the top once the # is gone.
 addEventListener('load',()=>setTimeout(()=>{
  const name=location.hash.slice(1);
  if(names.includes(name)&&!scrollY)document.getElementById(name)?.scrollIntoView({behavior:'instant'});
  tidy();
 }));
 addEventListener('hashchange',()=>{if(document.readyState==='complete')tidy()});
})();
