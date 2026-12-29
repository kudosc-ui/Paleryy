const $=s=>document.querySelector(s), main=$('main'), vp=$('.vp'), video=$('video'), screenBox=$('.screen');
const P={search:'M11 4a7 7 0 100 14 7 7 0 000-14M16 16l5 5',add:'M12 5v14M5 12h14',down:'M6 9l6 6 6-6',pip:'M3 5h18v14H3zM12 12h7v5h-7z',fit:'M3 7h18v10H3zM7 12h10',prev:'M19 5l-10 7 10 7zM5 5v14',next:'M5 5l10 7-10 7zM19 5v14',play:'M7 4l13 8-13 8z',pause:'M8 5v14M16 5v14',full:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',home:'M3 11l9-8 9 8v10h-6v-6H9v6H3z',folder:'M3 6h6l2 2h10v11H3z',save:'M6 3h12v18l-6-4-6 4z'};
const icon=k=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[k]}"/></svg>`;
document.querySelectorAll('[data-ic]').forEach(e=>e.insertAdjacentHTML('afterbegin',icon(e.dataset.ic)));
const esc=t=>t.replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
const store={get:(k,d)=>{try{return JSON.parse(localStorage['pl_'+k])??d}catch{return d}},set:(k,v)=>{try{localStorage['pl_'+k]=JSON.stringify(v)}catch{}}};
let videos=[],saved=store.get('saved',[]),pos=store.get('pos',{}),meta={},now=null,queue=[],loop=false,auto=true,hideTimer,busy=Promise.resolve(),query='';
const clock=s=>{s=Math.floor(s||0);const h=s/3600|0,m=(s/60|0)%60,z=String(s%60).padStart(2,'0');return(h?h+':'+String(m).padStart(2,'0'):m)+':'+z};
const info=v=>`${esc(v.folder)}, ${new Date(v.date).toLocaleDateString()}, ${(v.file.size/1048576).toFixed(1)} MB`;

/* ---- reading videos from the phone ---- */
function load(list){ // list of {file, folder}
  const seen=new Set(videos.map(v=>v.id));
  for(const {file,folder} of list){
    if(!(file.type.startsWith('video/')||/\.(mp4|mkv|webm|mov|m4v|3gp)$/i.test(file.name)))continue;
    const id=file.name+'|'+file.size;
    if(!seen.has(id)){seen.add(id);videos.push({id,file,folder,title:file.name.replace(/\.[^.]+$/,''),date:file.lastModified})}
  }
  videos.sort((a,b)=>b.date-a.date);render();
}
async function walk(dir,out=[]){
  for await(const h of dir.values()){
    if(h.name.startsWith('.'))continue;
    try{h.kind==='directory'?await walk(h,out):out.push({file:await h.getFile(),folder:dir.name})}catch{}
  }
  return out;
}
/* remembers only the chosen folder's permission, never the videos */
const handle=(value)=>new Promise(res=>{
  const open=indexedDB.open('playloop',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('k');
  open.onerror=()=>res();
  open.onsuccess=()=>{const s=open.result.transaction('k',value?'readwrite':'readonly').objectStore('k'),r=value?s.put(value,'dir'):s.get('dir');r.onsuccess=()=>res(r.result);r.onerror=()=>res()};
});
async function pickFolder(){
  if(!window.showDirectoryPicker)return $('#dir').click();
  try{const d=await showDirectoryPicker();await handle(d);load(await walk(d))}catch(e){if(e.name!=='AbortError')$('#dir').click()}
}
async function reopen(){const d=await handle();if(d&&await d.requestPermission()==='granted')load(await walk(d))}
$('#files').onchange=$('#dir').onchange=e=>{
  load([...e.target.files].map(file=>({file,folder:file.webkitRelativePath.split('/').slice(-2,-1)[0]||'Selected videos'})));e.target.value='';
};

/* ---- thumbnails, one at a time, only when on screen ---- */
function snap(v){return new Promise(done=>{
  const el=document.createElement('video'),url=URL.createObjectURL(v.file);
  const end=img=>{clearTimeout(t);meta[v.id]={img,time:el.duration};el.removeAttribute('src');el.load();URL.revokeObjectURL(url);done()};
  const t=setTimeout(end,5000);
  el.muted=true;el.preload='auto';el.onerror=()=>end();
  el.onloadeddata=()=>el.currentTime=Math.min(2,el.duration/3)||0;
  el.onseeked=()=>{const c=document.createElement('canvas');c.width=480;c.height=270;const w=el.videoWidth,h=el.videoHeight,s=Math.max(480/w,270/h);c.getContext('2d').drawImage(el,(480-w*s)/2,(270-h*s)/2,w*s,h*s);end(c.toDataURL('image/jpeg',.7))};
  el.src=url;
})}
const paint=el=>{const m=meta[el.dataset.id];if(!m)return;if(m.img)el.style.backgroundImage=`url(${m.img})`;const t=el.querySelector('.time');if(isFinite(m.time)){t.textContent=clock(m.time);t.hidden=false}};
const watcher=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;watcher.unobserve(e.target);const v=videos.find(v=>v.id===e.target.dataset.id);busy=busy.then(()=>meta[v.id]||snap(v)).then(()=>paint(e.target))}),{rootMargin:'200px'});

/* ---- pages ---- */
const thumb=v=>`<div class="thumb" data-id="${esc(v.id)}">${icon('play')}<span class="time" hidden></span>${pos[v.id]?`<i class="done" style="width:${pos[v.id].p}%"></i>`:''}</div>`;
const card=v=>`<a data-v="${esc(v.id)}" href="#">${thumb(v)}<div class="info"><strong>${esc(v.title)}</strong><small>${info(v)}</small></div></a>`;
const line=v=>`<a class="line" data-v="${esc(v.id)}" href="#">${thumb(v)}<div><strong>${esc(v.title)}</strong><small>${info(v)}</small></div></a>`;
const empty=t=>`<div class="box">${t}</div>`;
const start=()=>`<div class="box"><strong>Add videos from your phone</strong><br>They play on this device and are never uploaded.<br><button class="pill main" data-a="folder">Open folder</button><button class="pill" data-a="files">Choose videos</button>${window.showDirectoryPicker?'<button class="pill" data-a="reopen">Reopen last folder</button>':''}</div>`;
const folders=()=>[...new Set(videos.map(v=>v.folder))].sort();
function render(){
  const [page,arg]=location.hash.slice(1).split('=');
  if(page==='search'){main.innerHTML=`<input class="search" placeholder="Search videos" aria-label="Search videos" value="${esc(query)}"><div id="found"></div>`;find()}
  else if(!videos.length)main.innerHTML=start();
  else if(page==='folders')main.innerHTML='<h2>Folders</h2>'+folders().map(f=>{const n=videos.filter(v=>v.folder===f).length;return `<a class="line folder" href="#folder=${encodeURIComponent(f)}"><div class="thumb">${icon('folder')}</div><div><strong>${esc(f)}</strong><small>${n} video${n>1?'s':''}</small></div></a>`}).join('');
  else if(page==='folder'){const f=decodeURIComponent(arg);main.innerHTML=`<h2>${esc(f)}</h2>`+videos.filter(v=>v.folder===f).map(line).join('')}
  else if(page==='saved')main.innerHTML='<h2>Saved</h2>'+(videos.filter(v=>saved.includes(v.id)).map(line).join('')||empty('Tap Save under a video to keep it here.'));
  else main.innerHTML='<h2>Latest videos</h2><div class="grid">'+videos.map(card).join('')+'</div>';
  document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('on',a.hash==='#'+(page==='folder'?'folders':page||'home')));
  observe(main);
}
const observe=root=>root.querySelectorAll('.thumb[data-id]').forEach(t=>watcher.observe(t));
function find(){const q=query.toLowerCase(),r=videos.filter(v=>(v.title+v.folder).toLowerCase().includes(q));$('#found').innerHTML=r.map(line).join('')||empty('No videos found.');observe($('#found'))}

/* ---- player ---- */
function open(id,list){
  const v=videos.find(x=>x.id===id);if(!v)return;
  if(list)queue=list;now=v;
  URL.revokeObjectURL(video.src);video.src=URL.createObjectURL(v.file);video.loop=loop;
  vp.hidden=false;vp.classList.remove('mini');video.play().catch(()=>{});details();playIcon();
}
function details(){
  const rate=video.playbackRate,rest=queue.slice(queue.indexOf(now.id)+1).map(id=>videos.find(v=>v.id===id));
  $('#details').innerHTML=`<h2>${esc(now.title)}</h2><small>${info(now)}</small><div class="row">
<button class="chip ${saved.includes(now.id)?'on':''}" data-a="save">${saved.includes(now.id)?'Saved':'Save'}</button>
<button class="chip" data-a="speed">Speed ${rate}x</button><button class="chip ${loop?'on':''}" data-a="loop">Loop</button>
<button class="chip ${auto?'on':''}" data-a="auto">Autoplay</button><button class="chip" data-a="share">Share</button></div>
${rest.length?'<h2>Up next</h2>'+rest.map(line).join(''):''}`;
  observe($('#details'));
}
function step(n){const i=queue.indexOf(now.id)+n;if(queue[i])open(queue[i])}
function poke(){screenBox.classList.remove('quiet');clearTimeout(hideTimer);hideTimer=setTimeout(()=>{if(!video.paused)screenBox.classList.add('quiet')},3000)}
const playIcon=()=>{$('[data-a=play]').innerHTML=icon(video.paused?'play':'pause');poke()};
video.onplay=video.onpause=playIcon;
video.onloadedmetadata=()=>{const p=pos[now.id];if(p&&p.p<95)video.currentTime=p.t};
video.ontimeupdate=()=>{const d=video.duration;if(!d)return;$('#t').textContent=clock(video.currentTime)+' / '+clock(d);$('#seek').value=video.currentTime/d*1000;if(video.currentTime>1){pos[now.id]={t:video.currentTime,p:video.currentTime/d*100};store.set('pos',pos)}};
video.onended=()=>{if(auto)step(1)};
video.onerror=()=>{if(now)$('#details').insertAdjacentHTML('afterbegin',empty('This phone’s browser can’t play this file format. MP4 and WebM work best.'))};
$('#seek').oninput=e=>{video.currentTime=e.target.value/1000*video.duration||0;poke()};
let lastTap=0;
screenBox.onclick=e=>{
  if(e.target.closest('button,input'))return;
  if(vp.classList.contains('mini'))return vp.classList.remove('mini');
  const x=(e.clientX-screenBox.getBoundingClientRect().left)/screenBox.clientWidth;
  if(Date.now()-lastTap<300){video.currentTime+=x<.5?-10:10;poke()}
  else screenBox.classList.contains('quiet')?poke():screenBox.classList.add('quiet');
  lastTap=Date.now();
};
const actions={
  add:()=>{main.innerHTML=start();scrollTo(0,0)},folder:pickFolder,files:()=>$('#files').click(),reopen,
  play:()=>video.paused?video.play():video.pause(),prev:()=>step(-1),next:()=>step(1),
  min:()=>{if(document.fullscreenElement)document.exitFullscreen();if(vp.classList.contains('mini')){video.pause();vp.hidden=true}else{vp.classList.add('mini');render()}},
  full:()=>document.fullscreenElement?document.exitFullscreen():vp.requestFullscreen?.().then(()=>screen.orientation?.lock?.('landscape')).catch(()=>{}),
  pip:()=>video.requestPictureInPicture?.().catch(()=>{}),
  fit:()=>video.style.objectFit=video.style.objectFit==='cover'?'contain':'cover',
  save:()=>{saved=saved.includes(now.id)?saved.filter(i=>i!==now.id):[...saved,now.id];store.set('saved',saved);details()},
  speed:()=>{const s=[1,1.25,1.5,2,.5];video.playbackRate=video.defaultPlaybackRate=s[(s.indexOf(video.playbackRate)+1)%s.length];details()},
  loop:()=>{video.loop=loop=!loop;details()},auto:()=>{auto=!auto;details()},
  share:()=>navigator.canShare?.({files:[now.file]})&&navigator.share({files:[now.file]}).catch(()=>{})
};
document.addEventListener('click',e=>{
  const a=e.target.closest('[data-a]'),v=e.target.closest('[data-v]');
  if(a){actions[a.dataset.a]();if(vp.contains(a))poke()}
  else if(v){e.preventDefault();open(v.dataset.v,v.closest('#details')?null:[...main.querySelectorAll('[data-v]')].map(x=>x.dataset.v))}
});
document.addEventListener('input',e=>{if(e.target.matches('.search')){query=e.target.value;find()}});
onhashchange=()=>{if(!vp.hidden)vp.classList.add('mini');render()};
render();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
