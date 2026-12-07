'use strict';
/* =====================================================================
   PONO TANI 2.0 — satu file, offline-first, tanpa backend
   Data lama (localStorage "pono-tani-v1") dibaca & dimigrasi tanpa menghapus apa pun.
   ===================================================================== */
const APP_VER=2;
const KEY='pono-tani-v1',BAK='pono-tani-v1-backup-sebelum-2.0',PREV='pono-tani-v1-sebelum-impor',KKEY='pono-tani-keys-v1';

/* ---------- util ---------- */
const $=q=>document.querySelector(q);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const esc=t=>String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=(n,d)=>Number(n||0).toLocaleString('id-ID',d!=null?{maximumFractionDigits:d}:undefined);
const rp=n=>(n<0?'-':'')+'Rp '+nf(Math.abs(Math.round(n||0)));
const r1=n=>Math.round(n*10)/10;
const kg1=n=>nf(r1(n));
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=s=>{const[a,b,c]=String(s).split('-').map(Number);return new Date(a,b-1,c)};
const isDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')&&!isNaN(parse(s));
const addD=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const diff=(a,b)=>Math.round((a-b)/864e5);
const fd=d=>d.toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'});
const fds=s=>isDate(s)?fd(parse(s)):'-';
const todayD=()=>{const d=new Date();d.setHours(0,0,0,0);return d};
const num=v=>{if(v===''||v==null)return null;const n=Number(String(v).replace(',','.'));return isFinite(n)?n:null};
const safe=fn=>{try{return fn()}catch(e){return null}};
const sum=a=>a.reduce((x,y)=>x+(+y||0),0);
function toast(m){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',2600)}
const cmpRp=n=>{const a=Math.abs(n),s=n<0?'-':'';return a>=1e9?s+r1(a/1e9)+' M':a>=1e6?s+r1(a/1e6)+' jt':a>=1e3?s+Math.round(a/1e3)+' rb':s+Math.round(a)};
const badge=(c,t)=>`<span class="badge b-${c}">${esc(t)}</span>`;
const emptyCard=(ic,t,d,btn)=>`<div class="card empty"><div class="ic">${ic}</div><b>${esc(t)}</b><div class="mut" style="margin:4px 0 8px">${d}</div>${btn||''}</div>`;
const pageHead=(t,back)=>`<div class="pg"><button class="back" data-a="go" data-r="${back||'menu'}" aria-label="Kembali">←</button><h1>${t}</h1></div>`;

/* ---------- penyimpanan terpusat + migrasi aman ---------- */
const DEF_AI={grok:{model:'grok-4.7',timeout:90,proxy:''},gemini:{model:'gemini-flash-latest',timeout:90,proxy:''},confirmDual:true,maxPhotos:3};
const SEASON_ARR=['logs','costs','obs','water','jurnal','weather','diag'];
function blank(){return{ver:2,seasons:[],active:null,stock:[],stockLog:[],calcs:[],reminders:[],wx:{},settings:{theme:'auto',ai:JSON.parse(JSON.stringify(DEF_AI)),notif:{digest:false,hour:6,lastDigest:''}},ai:{counts:{grok:0,gemini:0}}}}
function ensureS(s){
  if(!s.id)s.id=uid();
  if(!s.nama)s.nama='Lahan';
  if(!isDate(s.tanggal))s.tanggal=iso(todayD());
  s.luas=num(s.luas)>0?+s.luas:1000;
  s.umur=num(s.umur)>0?+s.umur:110;
  if(s.metode!=='tabela')s.metode='tapin';
  SEASON_ARR.forEach(k=>{if(!Array.isArray(s[k]))s[k]=[];s[k]=s[k].filter(x=>x&&typeof x==='object');s[k].forEach(x=>{if(!x.id)x.id=uid()})});
  if(!s.done||typeof s.done!=='object')s.done={};
  if(!s.harvest||typeof s.harvest!=='object')s.harvest={};
  if(!s.loc||typeof s.loc!=='object')s.loc={};
  if(s.musim==null)s.musim='';
  if(s.semai&&!isDate(s.semai))s.semai='';
  return s;
}
function mig(d){
  const b=blank();
  if(!d||typeof d!=='object')return b;
  const o=Object.assign(b,d);
  const ds=d.settings||{};
  o.settings=Object.assign(blank().settings,ds);
  o.settings.ai=Object.assign(JSON.parse(JSON.stringify(DEF_AI)),ds.ai||{});
  ['grok','gemini'].forEach(k=>o.settings.ai[k]=Object.assign({},DEF_AI[k],o.settings.ai[k]||{}));
  o.settings.notif=Object.assign({digest:false,hour:6,lastDigest:''},ds.notif||{});
  ['seasons','stock','stockLog','calcs','reminders'].forEach(k=>{if(!Array.isArray(o[k]))o[k]=[]});
  ['stock','stockLog','calcs','reminders'].forEach(k=>{o[k]=o[k].filter(x=>x&&typeof x==='object');o[k].forEach(x=>{if(!x.id)x.id=uid()})});
  o.ai=Object.assign({counts:{grok:0,gemini:0}},d.ai||{});o.ai.counts=Object.assign({grok:0,gemini:0},o.ai.counts||{});
  if(!o.wx||typeof o.wx!=='object')o.wx={};
  o.seasons=o.seasons.filter(s=>s&&typeof s==='object');
  o.seasons.forEach(ensureS);
  if(!o.seasons.find(s=>s.id===o.active))o.active=o.seasons[0]?o.seasons[0].id:null;
  o.ver=2;
  return o;
}
let S,STORE_WARN='';
function load(){
  let raw=null;
  try{raw=localStorage.getItem(KEY)}catch(e){STORE_WARN='Penyimpanan browser tidak bisa diakses, data tidak akan tersimpan. Buka lewat browser biasa (bukan mode privat).'}
  let d=null;
  if(raw){try{d=JSON.parse(raw)}catch(e){STORE_WARN='Data lama tidak bisa dibaca. Salinan mentahnya disimpan di kunci "'+KEY+'-rusak".';safe(()=>localStorage.setItem(KEY+'-rusak',raw))}}
  if(d&&d.ver!==2&&raw)safe(()=>{if(!localStorage.getItem(BAK))localStorage.setItem(BAK,raw)});
  S=mig(d);
  if(d&&d.ver!==2)save();
}
function save(){
  try{localStorage.setItem(KEY,JSON.stringify(S));return true}
  catch(e){toast('⚠ Penyimpanan penuh/gagal. Ekspor backup sekarang!');return false}
}
const cur=()=>S.seasons.find(x=>x.id===S.active)||S.seasons[0]||null;

/* ---------- API key: hanya di memori sesi (opsional disimpan lokal) — TIDAK pernah ikut backup ---------- */
const KEYS={grok:'',gemini:''};
const KEYSTORED={grok:false,gemini:false};
function loadKeys(){const k=safe(()=>JSON.parse(localStorage.getItem(KKEY)||'null'));if(k&&typeof k==='object')['grok','gemini'].forEach(p=>{if(typeof k[p]==='string'&&k[p]){KEYS[p]=k[p];KEYSTORED[p]=true}})}
function persistKeys(){const o={};['grok','gemini'].forEach(p=>{if(KEYSTORED[p]&&KEYS[p])o[p]=KEYS[p]});safe(()=>{if(Object.keys(o).length)localStorage.setItem(KKEY,JSON.stringify(o));else localStorage.removeItem(KKEY)})}

/* ---------- foto: IndexedDB (bukan localStorage) ---------- */
let _db=null;
function idb(){
  if(_db)return _db;
  _db=new Promise((res,rej)=>{
    if(!window.indexedDB)return rej(new Error('Browser ini tidak mendukung penyimpanan foto (IndexedDB).'));
    const r=indexedDB.open('pono-tani-db',1);
    r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('photos'))r.result.createObjectStore('photos')};
    r.onsuccess=()=>res(r.result);
    r.onerror=()=>rej(r.error||new Error('IndexedDB gagal dibuka'));
  });
  _db.catch(()=>{_db=null});
  return _db;
}
const itx=(mode,fn)=>idb().then(db=>new Promise((res,rej)=>{const t=db.transaction('photos',mode);const rq=fn(t.objectStore('photos'));t.oncomplete=()=>res(rq&&rq.result);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)}));
const PHC={};
const putPhoto=(id,data)=>itx('readwrite',s=>s.put(data,id)).then(()=>{PHC[id]=data});
const getPhoto=id=>PHC[id]?Promise.resolve(PHC[id]):itx('readonly',s=>s.get(id)).then(v=>{if(v)PHC[id]=v;return v});
const delPhoto=id=>{delete PHC[id];return itx('readwrite',s=>s.delete(id))};
function hydratePhotos(root){
  (root||document).querySelectorAll('img[data-ph]').forEach(im=>{
    const id=im.dataset.ph;if(!id)return;
    getPhoto(id).then(d=>{if(d)im.src=d;else im.alt='(foto tidak ditemukan)'}).catch(()=>{im.alt='(foto tidak tersedia)'});
  });
}
function processPhoto(file,max,q){
  max=max||1024;q=q||.72;
  return new Promise((res,rej)=>{
    if(!file||!/^image\//.test(file.type))return rej(new Error('File bukan gambar'));
    if(file.size>20*1024*1024)return rej(new Error('Foto terlalu besar (maks 20 MB)'));
    const url=URL.createObjectURL(file),im=new Image();
    im.onload=()=>{
      const sc=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');
      c.width=Math.max(1,Math.round(im.width*sc));c.height=Math.max(1,Math.round(im.height*sc));
      c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg',q));
    };
    im.onerror=()=>{URL.revokeObjectURL(url);rej(new Error('Gagal membaca gambar'))};
    im.src=url;
  });
}
const b64=d=>String(d).split(',')[1]||'';

/* ---------- sheet & form generik ---------- */
let SH=null;
function fieldHTML(f,v){
  const nm=esc(f.n),lab=f.l&&f.t!=='check'?`<label class="f" for="f_${nm}">${esc(f.l)}${f.req?' *':''}</label>`:'';
  const common=`id="f_${nm}" name="${nm}"`;
  switch(f.t){
    case 'select':return lab+`<select ${common}>${(f.opts||[]).map(o=>{const a=Array.isArray(o)?o:[o,o];return`<option value="${esc(a[0])}" ${String(v)===String(a[0])?'selected':''}>${esc(a[1])}</option>`}).join('')}</select>`;
    case 'textarea':return lab+`<textarea ${common} rows="${f.rows||2}" placeholder="${esc(f.ph||'')}">${esc(v)}</textarea>`;
    case 'check':return`<label class="ck"><input type="checkbox" ${common} ${v?'checked':''}> ${esc(f.l)}</label>`;
    case 'photo':return lab+`<div id="ph_${nm}"></div><input type="file" accept="image/*" data-photo="${nm}" id="f_${nm}">`;
    case 'html':return f.html||'';
    default:return lab+`<input ${common} type="${f.t||'text'}" ${f.t==='number'?'inputmode="decimal" step="any"':''} value="${esc(v)}" placeholder="${esc(f.ph||'')}" ${f.list?`list="${f.list}"`:''}>`+(f.hint?`<span class="hint" id="h_${nm}"></span>`:'');
  }
}
function formSheet(o){
  SH={o,ph:{}};
  const vals=o.values||{},vv=f=>vals[f.n]!==undefined&&vals[f.n]!==null?vals[f.n]:(f.v!==undefined?f.v:'');
  let h=`<h2>${esc(o.title)}</h2>`+(o.intro?`<div class="mut sm">${o.intro}</div>`:'')+'<form id="sform" novalidate>';
  const fs=o.fields;
  for(let i=0;i<fs.length;i++){
    const f=fs[i];
    if(f.half&&fs[i+1]&&fs[i+1].half){h+=`<div class="row"><div>${fieldHTML(f,vv(f))}</div><div>${fieldHTML(fs[i+1],vv(fs[i+1]))}</div></div>`;i++;continue}
    h+=fieldHTML(f,vv(f));
  }
  h+=`<button class="btn" type="submit">${esc(o.submit||'Simpan')}</button>`;
  (o.buttons||[]).forEach(b=>{h+=`<button type="button" class="btn ${b.cls||'sec'}" data-a="${b.a}" ${b.id?`data-id="${esc(b.id)}"`:''}>${esc(b.l)}</button>`});
  h+=`<button type="button" class="btn sec" data-a="closeSheet">Tutup</button></form>`+(o.extra||'');
  $('#sheet').innerHTML=h;$('#modal').classList.add('open');$('#sheet').scrollTop=0;
  fs.filter(f=>f.t==='photo').forEach(f=>{SH.ph[f.n]={id:vals[f.n]||'',data:null,removed:false};drawPhotoField(f.n)});
  fs.filter(f=>f.hint).forEach(updHint);
  return SH;
}
function updHint(f){
  const s=cur(),el=$('#h_'+f.n),inp=$('#sform')&&$('#sform').elements[f.n];
  if(!el||!inp)return;
  if(f.hint==='hst'&&s&&isDate(inp.value)){const h=diff(parse(inp.value),parse(s.tanggal));el.textContent=h<0?`${-h} hari sebelum tanam`:`HST ${h}`;el.style.display=''}
  else el.style.display='none';
}
function drawPhotoField(nm){
  const st=SH&&SH.ph[nm],box=$('#ph_'+nm);if(!st||!box)return;
  let img='';
  if(st.data)img=`<img class="thumb" src="${st.data}" alt="foto">`;
  else if(st.id&&!st.removed)img=`<img class="thumb" data-ph="${esc(st.id)}" alt="foto">`;
  box.innerHTML=img+(img?`<button type="button" class="btn del sm" style="margin-top:6px" data-a="phRemove" data-nm="${esc(nm)}">Hapus foto</button>`:'');
  hydratePhotos(box);
}
async function commitPhoto(nm){
  const st=SH&&SH.ph[nm];if(!st)return'';
  let id=st.id;
  if(st.data){const nid=uid();await putPhoto(nid,st.data);if(st.id)await delPhoto(st.id).catch(()=>{});id=nid}
  else if(st.removed&&st.id){await delPhoto(st.id).catch(()=>{});id=''}
  return id;
}
function closeSheet(){$('#modal').classList.remove('open');SH=null}
function badField(f,m){toast(`${f.l||f.n}: ${m}`);const el=$('#sform')&&$('#sform').elements[f.n];if(el&&el.focus)el.focus();return false}
async function submitSheet(){
  if(!SH)return;
  const o=SH.o,fm=$('#sform'),vals={};
  for(const f of o.fields){
    if(f.t==='photo'||f.t==='html')continue;
    const el=fm.elements[f.n];if(!el)continue;
    let v=f.t==='check'?el.checked:String(el.value).trim();
    if(f.t==='number'){
      const n=num(v);
      if(v!==''&&n==null)return badField(f,'harus berupa angka');
      if(n!=null&&f.min!=null&&n<f.min)return badField(f,'minimal '+f.min);
      if(n!=null&&f.max!=null&&n>f.max)return badField(f,'maksimal '+f.max);
      if(n!=null&&f.gt0&&n<=0)return badField(f,'harus lebih dari 0');
      v=n;
    }
    if(f.t==='date'&&v&&!isDate(v))return badField(f,'tanggal tidak valid');
    if(f.req&&(v===''||v==null))return badField(f,'wajib diisi');
    vals[f.n]=v;
  }
  const btn=fm.querySelector('button[type=submit]');if(btn)btn.disabled=true;
  try{const r=await o.onSave(vals);if(r!==false)closeSheet();else if(btn)btn.disabled=false}
  catch(e){toast('Gagal menyimpan: '+(e&&e.message||e));if(btn)btn.disabled=false}
}

/* ---------- grafik SVG ringan (tanpa library) ---------- */
function niceCeil(m){if(!(m>0))return 1;const p=Math.pow(10,Math.floor(Math.log10(m))),f=m/p;return(f<=1?1:f<=2?2:f<=5?5:10)*p}
function niceStep(r){const p=Math.pow(10,Math.floor(Math.log10(r||1))),f=(r||1)/p;return Math.max(1,(f<=1?1:f<=2?2:f<=5?5:10)*p)}
function legend(ss){return ss.length>1?`<div class="leg">${ss.map(s=>`<span><i style="background:var(--c${s.cls.slice(1)})"></i>${esc(s.name)}</span>`).join('')}</div>`:''}
let CHID=0;
function smoothPath(P){
  const n=P.length,f=v=>v.toFixed(1);
  if(n<3)return P.map((p,i)=>(i?'L':'M')+f(p[0])+' '+f(p[1])).join(' ');
  const dx=[],m=[],t=[];
  for(let i=0;i<n-1;i++){dx[i]=P[i+1][0]-P[i][0]||1e-6;m[i]=(P[i+1][1]-P[i][1])/dx[i]}
  t[0]=m[0];t[n-1]=m[n-2];
  for(let i=1;i<n-1;i++)t[i]=m[i-1]*m[i]<=0?0:(m[i-1]+m[i])/2;
  for(let i=0;i<n-1;i++){
    if(m[i]===0){t[i]=t[i+1]=0;continue}
    const a=t[i]/m[i],b=t[i+1]/m[i],s=a*a+b*b;
    if(s>9){const k=3/Math.sqrt(s);t[i]=k*a*m[i];t[i+1]=k*b*m[i]}
  }
  let d='M'+f(P[0][0])+' '+f(P[0][1]);
  for(let i=0;i<n-1;i++){const h=dx[i]/3;d+=` C${f(P[i][0]+h)} ${f(P[i][1]+t[i]*h)} ${f(P[i+1][0]-h)} ${f(P[i+1][1]-t[i+1]*h)} ${f(P[i+1][0])} ${f(P[i+1][1])}`}
  return d;
}
const selUI=(T,Bt)=>`<rect class="selband" x="0" y="${T}" width="0" height="${Bt-T}"/>`;
const bubUI=()=>`<g class="bub" style="display:none"><rect rx="7" height="19" width="40"/><text y="13" text-anchor="middle"></text></g>`;
function lineChart(o){
  const W=340,H=o.h||210,L=40,R=14,T=22,B=32,all=o.series.flatMap(s=>s.pts);
  if(!all.length)return'';
  let xmin=Math.min(...all.map(p=>p.x)),xmax=Math.max(...all.map(p=>p.x));
  if(xmin===xmax){xmin-=1;xmax+=1}
  const ymax=niceCeil(Math.max(...all.map(p=>p.y))*1.1),X=x=>L+(x-xmin)/(xmax-xmin)*(W-L-R),Y=y=>T+(1-y/ymax)*(H-T-B),id='ga'+(++CHID);
  let g=`<defs>${o.series.map((s,i)=>`<linearGradient id="${id}_${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--c${s.cls.slice(1)});stop-opacity:.28"/><stop offset="1" style="stop-color:var(--c${s.cls.slice(1)});stop-opacity:0"/></linearGradient>`).join('')}</defs>`;
  for(let i=0;i<=4;i++){const v=ymax*i/4,y=Y(v);g+=`<line class="grid" x1="${L}" x2="${W-R}" y1="${y}" y2="${y}"/><text x="${L-5}" y="${y+3}" text-anchor="end">${nf(r1(v))}</text>`}
  const st=niceStep((xmax-xmin)/5);
  for(let x=Math.ceil(xmin/st)*st;x<=xmax;x+=st)g+=`<text x="${X(x)}" y="${H-B+14}" text-anchor="middle">${x}</text>`;
  g+=`<text x="${(L+W-R)/2}" y="${H-3}" text-anchor="middle">${esc(o.xl||'')}</text><text x="${L}" y="12" text-anchor="start">${esc(o.yl||'')}</text>`;
  g+=selUI(T,H-B);
  let trendOn=false;
  const s0=o.series[0].pts.slice().sort((a,b)=>a.x-b.x);
  if(o.trend&&s0.length>=3){
    const n=s0.length,mx=sum(s0.map(p=>p.x))/n,my=sum(s0.map(p=>p.y))/n;
    const sxx=sum(s0.map(p=>(p.x-mx)**2)),sxy=sum(s0.map(p=>(p.x-mx)*(p.y-my)));
    if(sxx>0){
      const b=sxy/sxx,a=my-b*mx;let xs=xmin,xe=xmax;
      if(b!==0){const x0=(0-a)/b,x1=(ymax-a)/b,lo=Math.min(x0,x1),hi=Math.max(x0,x1);xs=Math.max(xs,lo);xe=Math.min(xe,hi)}
      if(xe>xs){g+=`<line class="trend" x1="${X(xs).toFixed(1)}" y1="${Y(a+b*xs).toFixed(1)}" x2="${X(xe).toFixed(1)}" y2="${Y(a+b*xe).toFixed(1)}"/>`;trendOn=true}
    }
  }
  o.series.forEach((s,si)=>{
    const pts=s.pts.slice().sort((a,b)=>a.x-b.x),P=pts.map(p=>[X(p.x),Y(p.y)]);
    if(pts.length>1){
      const d=smoothPath(P);
      g+=`<path class="area" d="${d} L${P[P.length-1][0].toFixed(1)} ${Y(0)} L${P[0][0].toFixed(1)} ${Y(0)} Z" fill="url(#${id}_${si})"/><path class="ln ${s.cls}" d="${d}"/>`;
    }
    pts.forEach((p,i)=>{const cx=P[i][0].toFixed(1),cy=P[i][1].toFixed(1),dv=esc(nf(r1(p.y),1));g+=`<circle class="pt ${s.cls}" cx="${cx}" cy="${cy}" r="4.5" data-tip="${esc(p.t)}" data-cx="${cx}" data-cy="${cy}" data-v="${dv}"/><circle cx="${cx}" cy="${cy}" r="15" fill="transparent" class="pt" style="stroke:none" data-tip="${esc(p.t)}" data-cx="${cx}" data-cy="${cy}" data-v="${dv}"/>`});
  });
  g+=bubUI();
  const lg=(o.series.length>1?o.series.map(s=>`<span><i style="background:var(--c${s.cls.slice(1)})"></i>${esc(s.name)}</span>`).join(''):'')+(trendOn?'<span><i class="dash"></i>Tren garis lurus dari datamu</span>':'');
  return`<div class="chw"><svg class="ch" viewBox="0 0 ${W} ${H}" data-t="${T}" data-b="${H-B}" role="img" aria-label="${esc(o.aria||'grafik')}">${g}</svg><div class="tipbox" data-tipbox>👆 Sentuh titik untuk melihat tanggal & HST</div>${lg?`<div class="leg">${lg}</div>`:''}</div>`;
}
function barChart(o){
  const W=340,H=o.h||210,L=46,R=8,T=16,B=34,n=o.cats.length;
  if(!n)return'';
  const refs=o.refs||[];
  const vals=o.series.flatMap(s=>s.vals.map(v=>+v||0)).concat(refs.map(r=>r.v)),mx=Math.max(0,...vals),mn=Math.min(0,...vals);
  const top=mx>0?niceCeil(mx*1.12):0,bot=mn<0?-niceCeil(-mn*1.12):0,span=(top-bot)||1;
  const Y=v=>T+(1-(v-bot)/span)*(H-T-B),yf=o.yfmt||(v=>nf(r1(v)));
  let g='';
  for(let i=0;i<=4;i++){const v=bot+span*i/4,y=Y(v);g+=`<line class="grid" x1="${L}" x2="${W-R}" y1="${y}" y2="${y}"/><text x="${L-4}" y="${y+3}" text-anchor="end">${esc(yf(v))}</text>`}
  g+=`<line class="ax" x1="${L}" x2="${W-R}" y1="${Y(0)}" y2="${Y(0)}"/>`+selUI(T,H-B);
  const gw=(W-L-R)/n,ns=o.series.length,bw=Math.min(o.posneg?18:26,(gw-6)/ns);
  o.cats.forEach((c,i)=>{
    const x0=L+gw*i+(gw-bw*ns)/2;
    o.series.forEach((s,j)=>{
      const v=+s.vals[i]||0,y1=Y(Math.max(v,0)),y2=Y(Math.min(v,0)),tip=(o.tips&&o.tips[i])||`${c}${ns>1?' · '+s.name:''}: ${(o.tipfmt||yf)(v)}`;
      const cx=(x0+bw*j+(bw-1)/2).toFixed(1),cy=(v>=0?y1:y2).toFixed(1);
      g+=`<rect class="bar1 ${s.cls}${o.posneg&&v<0?' neg':''}" x="${(x0+bw*j).toFixed(1)}" y="${y1.toFixed(1)}" width="${(bw-1).toFixed(1)}" height="${Math.max(2,y2-y1).toFixed(1)}" rx="${Math.min(7,(bw-1)/2).toFixed(1)}" data-tip="${esc(tip)}" data-cx="${cx}" data-cy="${cy}" data-v="${esc((o.tipfmt||yf)(v))}"/>`;
    });
    g+=`<text x="${(L+gw*i+gw/2).toFixed(1)}" y="${H-B+14}" text-anchor="middle">${esc(String(c).slice(0,9))}</text>`;
  });
  refs.forEach(r=>{g+=`<line class="refl" x1="${L}" x2="${W-R}" y1="${Y(r.v)}" y2="${Y(r.v)}"/><text class="refx" x="${W-R-2}" y="${Y(r.v)-4}" text-anchor="end">${esc(r.l||'')}</text>`});
  g+=bubUI();
  const lg=(o.series.length>1?o.series.map(s=>`<span><i style="background:var(--c${s.cls.slice(1)})"></i>${esc(s.name)}</span>`).join(''):'')+refs.map(r=>`<span><i class="dash"></i>${esc(r.n||r.l||'')}</span>`).join('');
  return`<div class="chw"><svg class="ch" viewBox="0 0 ${W} ${H}" data-t="${T}" data-b="${H-B}" role="img" aria-label="${esc(o.aria||'grafik batang')}">${g}</svg><div class="tipbox" data-tipbox>👆 Sentuh batang untuk melihat nilainya</div>${lg?`<div class="leg">${lg}</div>`:''}</div>`;
}
/* ---------- data jadwal (dari versi 1, dipertahankan) ---------- */
/* ===== Jadwal padi (panduan umum; HST 0 = tanam pindah / tebar benih) ===== */
const EV=[
{id:'sebar',h:-21,m:'tapin',type:'tanam',t:'Sebar benih di persemaian',d:'Rendam benih 24 jam, peram 24–36 jam sampai berkecambah, sebar rata di persemaian macak-macak. Bibit siap pindah umur 15–21 hari.',dose:[['Benih',25]]},
{id:'bajak1',h:-14,type:'lahan',t:'Olah tanah pertama',d:'Genangi lahan, bajak/traktor, perbaiki pematang dan saluran air. Benamkan jerami supaya cepat membusuk.'},
{id:'bajak2',h:-3,type:'lahan',t:'Olah tanah kedua & perataan',d:'Garu dan ratakan lumpur, hancurkan gumpalan. Lahan harus rata agar air merata. Beri kompos/pupuk kandang bila ada.',dose:[['Kompos / pupuk kandang',2000]]},
{id:'tanam',h:0,m:'tapin',type:'tanam',t:'Tanam pindah',d:'Pindahkan bibit umur 15–21 hari, 1–3 batang per lubang, dangkal (2–3 cm). Jajar legowo 2:1 disarankan. Lahan macak-macak saat tanam.'},
{id:'tabela',h:0,m:'tabela',type:'tanam',t:'Tebar benih langsung (tabela)',d:'Tebar benih berkecambah merata di lahan berlumpur yang macak-macak. Buat parit kecil untuk drainase.',dose:[['Benih',40]]},
{id:'macak',h:2,type:'air',t:'Jaga air macak-macak & cek keong mas',d:'Tahan air tipis sampai tanaman kokoh. Pungut keong mas dan telur merah mudanya tiap pagi, pasang ranting/bambu sebagai tempat bertelur.'},
{id:'sulam',h:7,type:'tanam',t:'Sulam tanaman yang mati',d:'Ganti rumpun yang mati atau hilang dengan bibit cadangan, maksimal sampai HST 10.'},
{id:'pupuk1',h:8,type:'pupuk',t:'Pemupukan I (dasar)',d:'Tebar merata saat lahan macak-macak. Dosis contoh umum — sesuaikan dengan uji tanah / rekomendasi PPL. Jika pakai NPK (Phonska), kurangi SP-36 dan KCl.',dose:[['Urea',80],['SP-36',75],['KCl',50]]},
{id:'gulma1',h:12,type:'gulma',t:'Kendalikan gulma awal',d:'Gulma mulai tumbuh HST 10–15. Bisa dengan herbisida purna tumbuh (ikuti label & atur air sesuai label) atau landak/cabut manual.'},
{id:'air1',h:15,type:'air',t:'Genangan 2–3 cm',d:'Saat anakan aktif, jaga air 2–3 cm. Hindari sawah kering total.'},
{id:'gulma2',h:20,type:'gulma',t:'Penyiangan I',d:'Benamkan/cabut gulma dengan landak atau tangan.'},
{id:'pupuk2',h:22,type:'pupuk',t:'Pemupukan II',d:'Susulan saat anakan aktif, tebar saat air macak-macak. Kalau daun sudah hijau tua, jangan tambah Urea.',dose:[['Urea',80]]},
{id:'penggerek',h:26,type:'hama',t:'Pantau penggerek batang (sundep)',d:'Cek pucuk daun yang mengering dan mudah dicabut. Pasang perangkap feromon, ambil kelompok telur di ujung daun.'},
{id:'gulma3',h:32,type:'air',t:'Penyiangan II & pengairan berselang',d:'Siangi lagi. Saat anakan maksimum (±HST 30–40), keringkan 2–3 hari lalu genangi lagi bergantian. Merangsang akar dan menekan wereng/penyakit.'},
{id:'wereng1',h:38,type:'hama',t:'Pantau wereng coklat',d:'Periksa pangkal batang tiap 3–5 hari. Semprot hanya jika populasi tinggi dan arahkan ke pangkal batang.'},
{id:'pupuk3',h:42,type:'pupuk',t:'Pemupukan III (primordia)',d:'Saat malai mulai terbentuk. Jangan Urea berlebihan (tanaman rentan blas & wereng).',dose:[['Urea',80],['KCl',50]]},
{id:'air2',h:44,type:'air',t:'Genangi 3–5 cm',d:'Fase bunting–berbunga tanaman butuh air. Jaga 3–5 cm sampai pengisian bulir.'},
{id:'blas',h:48,type:'hama',t:'Cek penyakit daun (blas, hawar bakteri)',d:'Cari bercak belah ketupat (blas) atau tepi daun menguning mengering (kresek). Penanganan ada di tab Panduan.'},
{id:'bunga',p:-55,type:'hama',t:'Fase berbunga',d:'Jaga genangan 3–5 cm. Waspadai blas leher & penggerek batang (beluk/malai putih). Fungisida hanya bila cuaca lembap dan ada gejala.'},
{id:'tikus',p:-45,type:'hama',t:'Siaga tikus',d:'Tikus menyerang fase bunting–bulir. Pasang TBS/LTBS, gropyokan bersama, jaga pematang bersih.'},
{id:'susu',p:-35,type:'hama',t:'Masak susu – waspada walang sangit',d:'Walang sangit mengisap bulir sehingga hampa. Cek pagi/sore, bersihkan gulma pematang, semprot bila ada.'},
{id:'burung',p:-20,type:'hama',t:'Pengusir burung & jaga air',d:'Pasang jaring/tali/orang-orangan. Air macak-macak saja.'},
{id:'keringkan',p:-10,type:'air',t:'Keringkan sawah',d:'Buang air 7–10 hari sebelum panen supaya pemasakan merata dan memudahkan panen (apalagi pakai combine).'},
{id:'cek',p:-4,type:'panen',t:'Cek kematangan & siapkan panen',d:'Panen saat 90–95% gabah menguning dan malai merunduk. Siapkan tenaga, sabit/combine, terpal, karung, tempat jemur.'},
{id:'panen',p:0,type:'panen',t:'Panen',d:'Panen saat kadar air gabah ±22–26%. Rontokkan segera (maks 1–2 hari). Catat hasil di tab Biaya.'},
{id:'pasca',p:3,type:'panen',t:'Jemur gabah & catat hasil',d:'Jemur sampai kadar air ±14% (gabah kering giling) sebelum disimpan. Isi hasil & harga di tab Biaya.'}
];
/* Tambahan & penyesuaian khusus lahan TADAH HUJAN */
const EVTH=[
{id:'hujan0',h:-24,type:'air',t:'Pantau hujan awal musim',d:'Mulai semai kalau hujan sudah teratur (2–3 kali hujan baik dalam seminggu). Semai terlalu awal berisiko bibit tua karena hujan belum cukup untuk pindah tanam.'},
{id:'cekbibit',h:-2,type:'tanam',t:'Cek umur bibit & air di petakan',d:'Pindah tanam bila bibit 15–21 hari (maks 25) DAN petakan sudah tergenang/lumpur cukup. Kalau hujan belum cukup, tahan pindah tanam tapi jangan sampai bibit lebih dari 25–30 hari.'},
{id:'parit',h:25,type:'air',t:'Cek pematang & parit pembuangan',d:'Saat hujan deras, buang kelebihan air supaya tanaman tidak terendam lama. Perbaiki pematang bocor agar air hujan tetap tertahan.'},
{id:'kemarau',p:-52,type:'air',t:'Waspada kekeringan (fase bunting–berbunga)',d:'Kalau hujan berhenti >7 hari, cari air tambahan (pompa/sumur/embung). Kekurangan air saat berbunga membuat bulir hampa.'}
];
const TH={
bajak1:{t:'Olah tanah saat hujan cukup',d:'Tunggu hujan awal membuat tanah lunak/tergenang, lalu bajak/traktor. Tinggikan dan rapatkan pematang (±30 cm) supaya air hujan tertahan. Benamkan jerami.'},
macak:{t:'Tahan air hujan di petakan',d:'Tutup lubang pematang agar air hujan tertahan 2–3 cm. Kalau hujan berhenti beberapa hari dan tanah mulai retak, segera cari tambahan air. Pungut keong mas tiap pagi.'},
air1:{t:'Jaga genangan dari hujan',d:'Saat anakan aktif, usahakan air 2–3 cm. Jangan buang air hujan kecuali berlebih (>10 cm).'},
gulma3:{t:'Penyiangan II (air ikut hujan)',d:'Siangi gulma. Pengairan berselang hanya bisa kalau air cukup. Biarkan petakan lembap, hindari retak.'},
air2:{t:'Jaga air saat bunting–berbunga',d:'Fase paling butuh air. Tahan air hujan di petakan 3–5 cm; kalau hujan jarang, siapkan pompa/sumur.'},
keringkan:{t:'Berhenti menahan air / biarkan mengering',d:'Sekitar 7–10 hari sebelum panen, buka pematang dan biarkan air mengering alami supaya pemasakan merata dan mudah dipanen.'}
};
function events(s){
  const t=parse(s.tanggal),u=+s.umur||110;
  const th=s.lahan!=='irigasi';
  return EV.concat(th?EVTH:[]).filter(e=>!e.m||e.m===s.metode).map(e=>{
    let h=e.h!==undefined?e.h:u+e.p;
    if(e.id==='sebar'&&s.semai)h=diff(parse(s.semai),t);
    const o=Object.assign({},e,{h,date:addD(t,h)});
    if(th&&TH[e.id])Object.assign(o,TH[e.id]);
    return o;
  }).sort((a,b)=>a.h-b.h);
}

/* ===== Panduan hama & penyakit (umum; ikuti label produk & PPL) ===== */
const G=[
{n:'Keong mas',f:'HST 0–14',g:'Bibit muda dimakan, rumpun hilang, ada telur merah muda di batang/pematang.',c:'Pungut keong & telur tiap pagi, pasang ranting/bambu pancing telur, jaga air macak-macak, pasang saringan di pemasukan air, bebek/itik.',k:'Moluskisida bila parah (ikuti label; sebagian berbahaya bagi ikan).'},
{n:'Penggerek batang',f:'Vegetatif (sundep) & generatif (beluk)',g:'Sundep: pucuk mengering, mudah dicabut. Beluk: malai putih hampa.',c:'Tanam serempak, pasang feromon, ambil kelompok telur, bersihkan tunggul jerami.',k:'Insektisida butiran/semprot bahan aktif seperti klorantraniliprol atau fipronil, sesuai label.'},
{n:'Wereng coklat',f:'HST 30–80',g:'Rumpun menguning-mengering melingkar (hopperburn), serangga coklat di pangkal batang.',c:'Varietas tahan, jarak legowo, pengairan berselang, jangan Urea berlebihan, hindari semprot sembarangan.',k:'Bahan aktif seperti buprofezin atau pimetrozin; semprot ke pangkal batang. Hindari insektisida spektrum luas.'},
{n:'Blas',f:'Daun HST 25–60, leher malai saat berbunga',g:'Bercak belah ketupat abu-abu bertepi coklat di daun; leher malai patah/hampa.',c:'Benih sehat, varietas tahan, Urea berimbang, hindari tanam terlalu rapat.',k:'Fungisida bahan aktif seperti trisiklazol atau isoprotiolan, sesuai label.'},
{n:'Hawar daun bakteri (kresek)',f:'Vegetatif–generatif',g:'Tepi daun menguning bergelombang lalu mengering; bibit layu (kresek).',c:'Hindari Urea berlebih, pengairan berselang, drainase baik, bersihkan gulma/jerami sakit.',k:'Bakterisida berbahan tembaga atau sesuai rekomendasi PPL.'},
{n:'Tungro',f:'Vegetatif',g:'Daun menguning-oranye, tanaman kerdil, anakan sedikit (ditularkan wereng hijau).',c:'Cabut & benamkan rumpun sakit, tanam serempak, varietas tahan, kendalikan wereng hijau.',k:'Tidak ada obat untuk virus; kendalikan serangga penularnya.'},
{n:'Tikus',f:'Semua fase, puncak bunting–bulir',g:'Rumpun terpotong miring, bekas gigitan, lubang di pematang.',c:'Gropyokan bersama, TBS/LTBS, rumah burung hantu, pematang bersih.',k:'Umpan rodentisida antikoagulan sebagai pilihan terakhir, jauhkan dari anak/ternak.'},
{n:'Walang sangit',f:'Masak susu',g:'Serangga hijau coklat berbau, gabah hampa/bercak coklat.',c:'Bersihkan gulma pematang, tanam serempak, cek pagi/sore.',k:'Insektisida bahan aktif seperti BPMC, sesuai label, semprot pagi/sore.'},
{n:'Burung pipit',f:'Pemasakan',g:'Gabah dimakan, banyak bulir hampa di tepi sawah.',c:'Jaring, tali/pita pengusir, orang-orangan, tanam serempak.',k:'—'},
{n:'Kekeringan (tadah hujan)',f:'Semua fase, kritis saat bunting–berbunga',g:'Tanah retak, daun menggulung, anakan sedikit, bulir hampa bila kering saat berbunga.',c:'Semai setelah hujan teratur, pematang tinggi & rapat, varietas toleran kering (mis. Inpago, Situ Bagendit; cek ketersediaan), jerami sebagai mulsa, pompa/sumur sebagai cadangan, tanam serempak.',k:'—'},
{n:'Kelebihan air / banjir',f:'Semua fase',g:'Tanaman terendam lama, kuning, busuk pangkal, mudah rebah.',c:'Parit pembuangan, pematang kuat, varietas tahan genangan (mis. Inpara), buang air bila terendam >3–5 hari.',k:'—'},
{n:'Gulma',f:'HST 10–40',g:'Rumput, teki, eceng/gulma berdaun lebar menyaingi padi.',c:'Olah tanah rata, genangan cukup, landak, cabut manual.',k:'Herbisida sesuai jenis gulma & fase padi, patuhi label.'},
{n:'Kekurangan unsur hara',f:'Semua fase',g:'Daun menguning merata = kurang N. Daun hijau tua lebat tapi rebah = N berlebih.',c:'Pupuk berimbang, cek warna daun (BWD), uji tanah.',k:'Pupuk susulan sesuai kebutuhan.'}
];

/* ---------- 9 fase pertumbuhan ---------- */
const PH9=[
 {k:'semai',n:'Persemaian',ic:'🌱'},{k:'tanam',n:'Penanaman',ic:'🪴'},{k:'veg',n:'Vegetatif',ic:'🌿'},
 {k:'anak',n:'Anakan',ic:'🌾'},{k:'bunting',n:'Bunting',ic:'🫛'},{k:'bunga',n:'Berbunga',ic:'🌸'},
 {k:'isi',n:'Pengisian bulir',ic:'🍚'},{k:'masak',n:'Pemasakan',ic:'🟡'},{k:'panen',n:'Panen',ic:'🧺'}];
function phaseBounds(s){
  const u=+s.umur||110,t=parse(s.tanggal);
  const b=[s.metode==='tapin'?(s.semai?diff(parse(s.semai),t):-21):-9999,0,7,20,u-68,u-60,u-35,u-10,u];
  for(let i=2;i<b.length;i++)if(b[i]<=b[i-1])b[i]=b[i-1]+1;
  return b;
}
function phIdx(h,s){
  const b=phaseBounds(s);let idx=-1;
  for(let i=0;i<b.length;i++)if(h>=b[i])idx=i;
  if(s.metode==='tabela'&&idx===0)idx=-1;
  return idx;
}
function phase(h,s){const i=phIdx(h,s);return i<0?'Persiapan lahan':PH9[i].n}

/* ---------- pilihan penilaian (pilihan petani sendiri, bukan skor otomatis) ---------- */
const DOT={g:'🟢',y:'🟡',o:'🟠',r:'🔴'};
const COND3=[['baik','Baik','g'],['perhatian','Perlu perhatian','y'],['masalah','Bermasalah','r']];
const LVL4=[['tidak','Tidak ada','g'],['ringan','Ringan','y'],['sedang','Sedang','o'],['berat','Berat','r']];
const LEAF=[['hijau_tua','Hijau tua','g'],['hijau','Hijau normal','g'],['hijau_muda','Hijau muda / pucat','y'],['kekuningan','Kekuningan','y'],['kuning','Kuning','r'],['bercak','Bercak / mengering','r']];
const GROW=[['normal','Normal / merata','g'],['kurang','Agak lambat / kurang merata','y'],['buruk','Kerdil / sangat tidak merata','r']];
const WCOND=[['kering','Kering (tanah retak)','r'],['lembap','Lembap','y'],['macak','Macak-macak','g'],['tipis','Genangan tipis','g'],['normal','Genangan normal','g'],['lebih','Genangan berlebih','o']];
const opt=(L,blank)=>(blank?[['','— tidak diisi —']]:[]).concat(L.map(x=>[x[0],x[1]]));
const mapC=(L,v)=>{const x=L.find(a=>a[0]===v);return x?x[2]:''};
const mapN=(L,v)=>{const x=L.find(a=>a[0]===v);return x?x[1]:''};
const dotOf=(L,v)=>{const c=mapC(L,v);return c?DOT[c]:'⚪'};
const CRITERIA='<b>🟢 Baik</b> = sesuai harapan · <b>🟡 Perlu perhatian</b> = ada gejala ringan, pantau lagi · <b>🟠/🔴</b> = serangan/masalah cukup besar, perlu tindakan. Penilaian ini murni pilihanmu sendiri; aplikasi tidak menghitung skor otomatis.';
const WTARGET=['Persemaian: tanah jenuh air / macak-macak, tanpa genangan tinggi.','Penanaman: macak-macak (0–2 cm) sampai bibit berdiri tegak.','Vegetatif: genangan tipis 2–3 cm.','Anakan: 2–3 cm. Jika air cukup, boleh dikeringkan 2–3 hari bergantian (berselang).','Bunting: 3–5 cm, jangan sampai kering.','Berbunga: 3–5 cm. Fase paling sensitif kekurangan air.','Pengisian bulir: 2–3 cm, mulai surutkan perlahan.','Pemasakan: surutkan, biarkan mengering ±7–10 hari sebelum panen.','Panen: sawah kering.'];

/* ---------- gejala & basis diagnosa (berbasis aturan sederhana, bukan AI) ---------- */
const SYM=[['kuning','Daun menguning'],['bercak','Daun bercak'],['gulung','Daun menggulung'],['pucuk','Pucuk mati'],['kerdil','Tanaman kerdil'],['batang','Batang rusak'],['malaiputih','Malai putih'],['kosong','Bulir kosong'],['rebah','Tanaman rebah'],['busuk','Tanaman membusuk'],['serangga','Serangga di pangkal batang'],['layu','Tanaman layu'],['takmerata','Pertumbuhan tidak merata']];
const SYMN=Object.fromEntries(SYM);
const DX=[
{id:'wereng',n:'Wereng coklat',sym:['kuning','kerdil','serangga','layu','takmerata'],kw:['wereng','planthopper','hopperburn'],
 cek:'Ketuk/kibaskan pangkal batang di atas piring atau air: apakah ada serangga kecil coklat? Apakah mengering melingkar dari satu titik lalu melebar?',
 p:'Varietas tahan, tanam serempak, jarak legowo, Urea berimbang, pengairan berselang.',nk:'Pantau 3–5 hari sekali, jaga musuh alami (laba-laba), jangan semprot rutin tanpa dasar.',
 k:'Hanya bila populasi tinggi menurut pengamatan: insektisida sesuai rekomendasi PPL dan label resmi, diarahkan ke pangkal batang.'},
{id:'penggerek',n:'Penggerek batang',sym:['pucuk','malaiputih','batang','kosong'],kw:['penggerek','sundep','beluk','stem borer'],
 cek:'Cabut pucuk yang kering: mudah tercabut? Belah batang: ada lubang/larva? Cari kelompok telur di ujung daun.',
 p:'Tanam serempak, bersihkan tunggul/jerami, hindari persemaian dekat sumber hama.',nk:'Ambil kelompok telur, pasang perangkap feromon, bersihkan gulma pematang.',
 k:'Bila serangan luas: insektisida sesuai rekomendasi PPL dan label resmi.'},
{id:'blas',n:'Blas',sym:['bercak','kosong','batang'],kw:['blas','blast','pyricularia','magnaporthe'],
 cek:'Daun: bercak belah ketupat abu-abu bertepi coklat? Leher malai: patah/menghitam?',
 p:'Benih sehat, varietas tahan, Urea berimbang, jarak tanam tidak terlalu rapat.',nk:'Kurangi Urea, jaga drainase, buang sumber penyakit.',
 k:'Fungisida hanya bila gejala jelas dan cuaca lembap; pilih menurut rekomendasi PPL dan label resmi.'},
{id:'kresek',n:'Hawar daun bakteri (kresek)',sym:['kuning','bercak','layu'],kw:['kresek','hawar','bakteri','xanthomonas','leaf blight'],
 cek:'Tepi daun menguning bergelombang lalu mengering? Ada lendir kekuningan di pagi hari? Bibit layu setelah banjir/angin?',
 p:'Hindari Urea berlebih, drainase baik, varietas tahan, bersihkan gulma/jerami sakit.',nk:'Pengairan berselang, hindari genangan lama setelah hujan deras.',
 k:'Bakterisida hanya sesuai rekomendasi PPL dan label resmi.'},
{id:'tungro',n:'Tungro (virus)',sym:['kuning','kerdil','takmerata'],kw:['tungro'],
 cek:'Daun kuning-oranye dimulai dari ujung, anakan sedikit? Ada wereng hijau di sekitar?',
 p:'Tanam serempak, varietas tahan, kendalikan wereng hijau.',nk:'Cabut dan benamkan rumpun sakit di awal.',k:'Tidak ada obat untuk virus; yang dikendalikan adalah serangga penularnya, sesuai PPL.'},
{id:'keong',n:'Keong mas',sym:['takmerata','batang'],kw:['keong'],
 cek:'Ada telur merah muda di batang/pematang? Bibit terpotong di pangkal pada fase awal?',
 p:'Saringan di pemasukan air, air macak-macak saat awal tanam.',nk:'Pungut keong dan telur tiap pagi, ranting/bambu pancing telur, itik.',k:'Moluskisida bila sangat parah, ikuti label (berbahaya bagi ikan).'},
{id:'tikus',n:'Tikus',sym:['batang','rebah','takmerata'],kw:['tikus','rodent'],
 cek:'Rumpun terpotong miring? Ada lubang/jejak di pematang?',
 p:'Gropyokan bersama, pematang bersih, tanam serempak.',nk:'TBS/LTBS, rumah burung hantu.',k:'Rodentisida sebagai pilihan terakhir; jauhkan dari anak dan ternak.'},
{id:'walang',n:'Walang sangit',sym:['kosong','bercak'],kw:['walang sangit','walangsangit','leptocorisa','rice bug'],
 cek:'Serangga hijau-coklat berbau di malai pagi/sore? Bulir hampa atau bercak coklat?',
 p:'Bersihkan gulma pematang, tanam serempak.',nk:'Jaring serangga/umpan bau di pematang.',k:'Insektisida sesuai rekomendasi PPL dan label resmi, pagi/sore.'},
{id:'burung',n:'Burung pipit',sym:['kosong','takmerata'],kw:['burung','pipit'],
 cek:'Ada kawanan burung saat pengisian/pemasakan? Kerusakan lebih banyak di tepi sawah?',
 p:'Tanam serempak.',nk:'Jaring, tali/pita pengusir, orang-orangan, jaga pagi/sore.',k:'—'},
{id:'gulma',n:'Gulma (persaingan)',sym:['kerdil','kuning','takmerata'],kw:['gulma','rumput','weed'],
 cek:'Apakah ada rumput/teki/gulma berdaun lebar di antara rumpun?',
 p:'Olah tanah rata, genangan cukup di awal.',nk:'Landak/cabut manual.',k:'Herbisida sesuai jenis gulma dan fase padi; patuhi label.'},
{id:'hara',n:'Kekurangan unsur hara',sym:['kuning','kerdil','takmerata'],kw:['kekurangan hara','defisiensi','kahat','kurang unsur','kurang nitrogen','kekurangan nitrogen','kekurangan nutrisi','kekurangan unsur'],
 cek:'Kuning merata dari daun tua (kurang N)? Riwayat pupuk sedikit? Kondisi tanah/uji tanah?',
 p:'Pupuk berimbang sesuai uji tanah/rekomendasi PPL, bahan organik.',nk:'Bagan Warna Daun (BWD) untuk menimbang kebutuhan N.',k:'Pupuk susulan sesuai rekomendasi, bukan menebak dosis.'},
{id:'lebihpupuk',n:'Kelebihan pupuk (terutama N)',sym:['rebah','bercak'],kw:['kelebihan pupuk','kelebihan nitrogen','kelebihan hara','keracunan'],
 cek:'Daun hijau tua lebat tapi lemah, mudah rebah? Banyak penyakit muncul setelah pemupukan?',
 p:'Dosis berimbang, bagi pemupukan jadi beberapa kali.',nk:'Hentikan penambahan N, atur air.',k:'—'},
{id:'kering',n:'Kekeringan / kurang air',sym:['gulung','layu','kerdil','kosong','takmerata'],kw:['kekeringan','kekurangan air','cekaman air','kurang air','drought'],
 cek:'Tanah retak? Daun menggulung siang hari? Hujan sudah berhenti beberapa hari?',
 p:'Pematang rapat, mulsa jerami, tanam serempak, siapkan sumber air cadangan.',nk:'Pompa/sumur, prioritaskan air saat bunting–berbunga.',k:'—'},
{id:'genang',n:'Genangan berlebihan',sym:['kuning','busuk','rebah','kerdil','layu'],kw:['genangan','terendam','kelebihan air','banjir'],
 cek:'Tanaman terendam >3–5 hari? Pangkal batang busuk/berbau?',
 p:'Parit pembuangan, pematang kuat, varietas tahan genangan.',nk:'Buang air berlebih segera.',k:'—'}
];
const DXKW=DX.flatMap(d=>d.kw.map(k=>[k,d.id])).sort((a,b)=>b[0].length-a[0].length);
function dxOf(txt){const t=String(txt||'').toLowerCase();const m=DXKW.find(k=>t.includes(k[0]));return m?m[1]:''}

/* ---------- konstanta lain ---------- */
const FERT=['Urea','NPK','SP-36','KCl','Pupuk organik','Lainnya'];
const COSTCAT=['Benih','Pupuk','Obat-obatan','Tenaga kerja','Sewa traktor/alat','Air/irigasi','Transportasi','Lain-lain'];
const STK=['Benih','Urea','NPK','SP-36','KCl','Pupuk organik','Pestisida','Fungisida','Herbisida','Alat pertanian','Lainnya'];
const UNITS=['kg','gram','liter','ml','karung','botol','sak','pcs','unit'];
const JENIS_LOG=['Pupuk','Insektisida','Fungisida','Herbisida','Moluskisida/Rodentisida','Lainnya'];
const CUACA=['Cerah','Berawan','Hujan ringan','Hujan sedang','Hujan lebat','Angin kencang','Kering/panas terik'];

/* =====================================================================
   TURUNAN DATA
   ===================================================================== */
function totals(s){
  const cat={};
  s.logs.forEach(l=>{const b=+l.biaya||0;if(b){const c=l.jenis==='Pupuk'?'Pupuk':l.jenis==='Lainnya'?'Lain-lain':'Obat-obatan';cat[c]=(cat[c]||0)+b}});
  s.costs.forEach(c=>{const b=+c.jumlah||0;if(b)cat[c.kat]=(cat[c.kat]||0)+b});
  const biaya=sum(Object.values(cat)),h=s.harvest||{},kg=+h.kg||0,hg=+h.harga||0,inc=kg*hg,ha=(+s.luas||1)/10000;
  return{cat,biaya,kg,hg,inc,laba:inc-biaya,ha,kgha:kg?kg/ha:0,perkg:kg?biaya/kg:0,est:+h.est||0};
}
const hstOf=(s,d)=>diff(isDate(d)?parse(d):d,parse(s.tanggal));
const byDate=(a,b)=>String(a.tgl).localeCompare(String(b.tgl));
function seasonLabel(s){return s.nama+(s.musim?' · '+s.musim:'')}

/* =====================================================================
   ROUTER
   ===================================================================== */
let route='home';
const SUB={gm:'akum',grow:'tinggi',diag:'gejala',ai:'ringkasan',log:'all',stock:'all',money:'ringkas'};
function go(r,sub){if(sub)Object.assign(SUB,sub);route=r;render();window.scrollTo(0,0)}
const tabs=(key,list)=>`<div class="tabs">${list.map(([k,l])=>`<button class="chip ${SUB[key]===k?'sel':''}" data-a="sub" data-k="${key}" data-v="${k}">${l}</button>`).join('')}</div>`;

/* =====================================================================
   FORM-FORM PENCATATAN (dipakai dashboard & halaman lain)
   ===================================================================== */
function stockOpts(){return[['','— tidak mengurangi stok —']].concat(S.stock.map(i=>[i.id,`${i.nama} (sisa ${nf(i.qty,2)} ${i.unit})`]))}
function openLogForm(preset,id){
  const s=cur();if(!s)return;
  const old=id?s.logs.find(x=>x.id===id):null,v=old||Object.assign({tgl:iso(todayD()),jenis:'Pupuk'},preset||{});
  formSheet({title:old?'Ubah catatan':'Catat pupuk / obat',values:v,fields:[
    {n:'tgl',l:'Tanggal',t:'date',req:1,half:1,hint:'hst'},{n:'jenis',l:'Jenis',t:'select',opts:JENIS_LOG,half:1},
    {n:'produk',l:'Nama produk / bahan aktif',t:'text',req:1,ph:'mis. Urea, Phonska, ...'},
    {n:'dosis',l:'Dosis / jumlah',t:'text',ph:'mis. 5 kg, 20 ml per tangki',half:1},{n:'biaya',l:'Biaya (Rp)',t:'number',min:0,half:1},
    {n:'sasaran',l:'Sasaran (hama/penyakit/gulma, opsional)',t:'text'},
    ...(old?[]:[{n:'stokId',l:'Kurangi stok dari (opsional)',t:'select',opts:stockOpts()},{n:'stokQty',l:'Jumlah stok yang dipakai',t:'number',min:0}]),
    {n:'cat',l:'Catatan (cuaca, hasil)',t:'textarea'}],
    onSave:async x=>{
      if(old){Object.assign(old,{tgl:x.tgl,jenis:x.jenis,produk:x.produk,dosis:x.dosis,biaya:x.biaya||0,sasaran:x.sasaran,cat:x.cat});save();render();toast('Catatan diubah');return}
      const rec={id:uid(),tgl:x.tgl,jenis:x.jenis,produk:x.produk,dosis:x.dosis,biaya:x.biaya||0,sasaran:x.sasaran,cat:x.cat};
      if(x.stokId&&x.stokQty>0){
        const it=S.stock.find(i=>i.id===x.stokId);
        if(it){
          if(x.stokQty>it.qty+1e-9){toast(`Stok ${it.nama} hanya ${nf(it.qty,2)} ${it.unit}`);return false}
          if(confirm(`Kurangi stok ${it.nama} sebanyak ${nf(x.stokQty,2)} ${it.unit}?\nSisa jadi ${nf(it.qty-x.stokQty,2)} ${it.unit}.\n\nOK = kurangi stok & simpan\nBatal = simpan catatan tanpa mengurangi stok`)){
            it.qty=Math.max(0,r1k(it.qty-x.stokQty));
            S.stockLog.push({id:uid(),item:it.id,tgl:x.tgl,type:'pakai',qty:x.stokQty,ket:`${x.jenis}: ${x.produk}`,season:s.id,ref:rec.id});
            rec.stokId=it.id;rec.stokQty=x.stokQty;
          }
        }
      }
      s.logs.push(rec);save();render();toast('Catatan disimpan');
    }});
}
const r1k=n=>Math.round(n*1000)/1000;
function obsFields(){return[
  {n:'tgl',l:'Tanggal pengamatan',t:'date',req:1,hint:'hst'},
  {n:'tinggi',l:'Tinggi tanaman (cm)',t:'number',min:0,max:250,half:1},{n:'anakan',l:'Anakan per rumpun',t:'number',min:0,max:100,half:1},
  {n:'produktif',l:'Anakan produktif (opsional)',t:'number',min:0,max:100},
  {n:'warna',l:'Warna daun',t:'select',opts:opt(LEAF,1),half:1},{n:'kondisi',l:'Kondisi tanaman',t:'select',opts:opt(COND3,1),half:1},
  {n:'tumbuh',l:'Kondisi pertumbuhan',t:'select',opts:opt(GROW,1),half:1},{n:'air',l:'Kondisi air',t:'select',opts:opt(WCOND,1),half:1},
  {n:'hama',l:'Tingkat hama',t:'select',opts:opt(LVL4,1),half:1},{n:'penyakit',l:'Tingkat penyakit',t:'select',opts:opt(LVL4,1),half:1},
  {n:'cat',l:'Catatan tambahan',t:'textarea'},{n:'foto',l:'Foto tanaman (opsional)',t:'photo'}]}
function openObsForm(id){
  const s=cur();if(!s)return;
  const old=id?s.obs.find(x=>x.id===id):null;
  formSheet({title:old?'Ubah pengamatan':'Catat perkembangan tanaman',values:old||{tgl:iso(todayD())},intro:'Isi yang kamu ukur saja — kolom kosong tidak muncul di grafik.',fields:obsFields(),
    onSave:async x=>{
      if(x.produktif!=null&&x.anakan!=null&&x.produktif>x.anakan)return badField({n:'produktif',l:'Anakan produktif'},'tidak boleh lebih banyak dari jumlah anakan');
      const foto=await commitPhoto('foto');
      const rec=Object.assign(old||{id:uid()},{tgl:x.tgl,tinggi:x.tinggi,anakan:x.anakan,produktif:x.produktif,warna:x.warna,kondisi:x.kondisi,tumbuh:x.tumbuh,air:x.air,hama:x.hama,penyakit:x.penyakit,cat:x.cat,foto});
      if(!old)s.obs.push(rec);save();render();toast(old?'Pengamatan diubah':'Pengamatan disimpan');
    }});
}
function openWaterForm(id){
  const s=cur();if(!s)return;
  const old=id?s.water.find(x=>x.id===id):null;
  formSheet({title:old?'Ubah catatan air':'Catat kondisi air',values:old||{tgl:iso(todayD()),hujan:'tidak'},fields:[
    {n:'tgl',l:'Tanggal',t:'date',req:1,half:1,hint:'hst'},{n:'kondisi',l:'Kondisi air',t:'select',opts:opt(WCOND),half:1},
    {n:'tinggi',l:'Tinggi genangan (cm)',t:'number',min:0,max:60,half:1},{n:'tanah',l:'Kondisi tanah',t:'select',opts:['','Lumpur lunak','Lembap','Padat','Retak'].map(x=>[x,x||'— tidak diisi —']),half:1},
    {n:'hujan',l:'Hujan',t:'select',opts:[['tidak','Tidak hujan'],['ringan','Hujan ringan'],['sedang','Hujan sedang'],['lebat','Hujan lebat']],half:1},{n:'mm',l:'Curah hujan (mm, bila tahu)',t:'number',min:0,half:1},
    {n:'kering',l:'Terjadi kekeringan',t:'check'},{n:'bocor',l:'Pematang bocor',t:'check'},{n:'pompa',l:'Pakai pompa / sumur',t:'check'},
    {n:'cat',l:'Catatan',t:'textarea'}],
    onSave:x=>{
      if(!x.kondisi)return badField({n:'kondisi',l:'Kondisi air'},'wajib dipilih');
      const rec=Object.assign(old||{id:uid()},x);if(!old)s.water.push(rec);save();render();toast('Catatan air disimpan');
    }});
}
function openCostForm(id){
  const s=cur();if(!s)return;
  const old=id?s.costs.find(x=>x.id===id):null;
  formSheet({title:old?'Ubah biaya':'Tambah biaya',values:old?{tgl:old.tgl,kat:old.kat,ket:old.ket,jumlah:old.jumlah}:{tgl:iso(todayD()),kat:'Tenaga kerja'},fields:[
    {n:'tgl',l:'Tanggal',t:'date',req:1,half:1},{n:'kat',l:'Kategori',t:'select',opts:COSTCAT,half:1},
    {n:'ket',l:'Keterangan',t:'text'},{n:'jumlah',l:'Jumlah (Rp)',t:'number',req:1,gt0:1}],
    intro:'Biaya pupuk/obat dari <b>Catatan</b> sudah otomatis terhitung — jangan dimasukkan dua kali.',
    onSave:x=>{if(old)Object.assign(old,x);else s.costs.push({id:uid(),tgl:x.tgl,kat:x.kat,ket:x.ket,jumlah:x.jumlah});save();render();toast('Biaya disimpan')}});
}
function openJurnalForm(id,preset){
  const s=cur();if(!s)return;
  const old=id?s.jurnal.find(x=>x.id===id):null;
  formSheet({title:old?'Ubah jurnal':'Tulis jurnal lapangan',values:old||Object.assign({tgl:iso(todayD())},preset||{}),fields:[
    {n:'tgl',l:'Tanggal',t:'date',req:1,half:1,hint:'hst'},{n:'cuaca',l:'Cuaca',t:'select',opts:[''].concat(CUACA).map(x=>[x,x||'— tidak diisi —']),half:1},
    {n:'kegiatan',l:'Kegiatan yang dilakukan',t:'textarea',req:1,ph:'mis. menyiangi, memperbaiki pematang'},
    {n:'kondisi',l:'Kondisi tanaman',t:'select',opts:opt(COND3,1)},
    {n:'bahan',l:'Pupuk / obat yang digunakan',t:'text'},{n:'cat',l:'Catatan',t:'textarea'},{n:'foto',l:'Foto (opsional)',t:'photo'}],
    onSave:async x=>{const foto=await commitPhoto('foto');const rec=Object.assign(old||{id:uid()},x,{foto});if(!old)s.jurnal.push(rec);save();render();toast('Jurnal disimpan')}});
}
function openWxLogForm(id){
  const s=cur();if(!s)return;
  const old=id?s.weather.find(x=>x.id===id):null;
  formSheet({title:old?'Ubah catatan cuaca':'Catat cuaca hari ini',values:old||{tgl:iso(todayD())},fields:[
    {n:'tgl',l:'Tanggal',t:'date',req:1,half:1},{n:'cuaca',l:'Cuaca',t:'select',opts:CUACA,half:1},
    {n:'mm',l:'Hujan (mm, bila tahu)',t:'number',min:0,half:1},{n:'suhu',l:'Suhu (°C, opsional)',t:'number',min:0,max:60,half:1},{n:'cat',l:'Catatan',t:'textarea'}],
    onSave:x=>{if(old)Object.assign(old,x);else s.weather.push(Object.assign({id:uid()},x));save();render();toast('Cuaca dicatat')}});
}

/* hapus & ubah generik */
const KIND={
  log:{arr:'logs',open:openLogForm,txt:'catatan ini'},cost:{arr:'costs',open:openCostForm,txt:'biaya ini'},
  obs:{arr:'obs',open:openObsForm,txt:'pengamatan ini',ph:'foto'},water:{arr:'water',open:openWaterForm,txt:'catatan air ini'},
  jurnal:{arr:'jurnal',open:openJurnalForm,txt:'jurnal ini',ph:'foto'},wxlog:{arr:'weather',open:openWxLogForm,txt:'catatan cuaca ini'}
};

/* =====================================================================
   DASHBOARD
   ===================================================================== */
function evCard(e,s,short){
  const done=!!s.done[e.id];
  const dose=(e.dose||[]).map(([n,k])=>`<div class="dose">${esc(n)}: ${k} kg/ha → <b>${kg1(k*s.luas/10000)} kg</b> untuk ${nf(s.luas)} m²</div>`).join('');
  const lbl=e.h<0?`${-e.h} hari sebelum tanam`:`HST ${e.h}`;
  return`<div class="ev t-${e.type} ${done?'done':''}"><label class="chk"><input type="checkbox" data-done="${e.id}" ${done?'checked':''} aria-label="selesai"></label><div><div class="evt">${esc(e.t)}</div><div class="evm">${fd(e.date)} · ${lbl}</div>${short?'':`<div class="evd">${esc(e.d)}</div>`}${short?'':dose}</div></div>`;
}
function preBox(s,T,tanam,hst){
  let x=`<div class="mut">Pindah tanam dalam</div><div class="big">${-hst} hari</div>`;
  if(s.semai&&s.metode==='tapin'){
    const ba=diff(T,parse(s.semai));
    if(ba>=0)x+=`<div class="dose">🌱 Umur bibit: <b>${ba} hari</b> ${ba>25?'<span class="od">— sudah tua, segera pindah tanam!</span>':'(ideal pindah 15–21 hari, maks 25)'}</div>`;
    else x+=`<div class="dose">🌱 Semai dalam ${-ba} hari (${fd(parse(s.semai))})</div>`;
  }
  return x;
}
function segBar(s,hst){const idx=phIdx(hst,s);return`<div class="seg" aria-label="posisi fase">${PH9.map((p,i)=>`<i class="${i<idx?'past':i===idx?'now':''}" title="${p.n}"></i>`).join('')}</div>`}
function dueAlerts(){
  const a=[],T=todayD();
  S.stock.forEach(i=>{
    if(i.exp&&isDate(i.exp)){const d=diff(parse(i.exp),T);if(d<0)a.push(['bad',`⏳ ${esc(i.nama)} sudah kedaluwarsa (${fds(i.exp)})`]);else if(d<=30)a.push(['',`⏳ ${esc(i.nama)} kedaluwarsa ${d} hari lagi`])}
    if(+i.min>0&&i.qty<=+i.min)a.push(['',`📦 Stok ${esc(i.nama)} menipis: sisa ${nf(i.qty,2)} ${esc(i.unit)}`]);
  });
  dueReminders().forEach(r=>a.push([r.late?'bad':'',`🔔 ${esc(r.judul)} — ${fds(r.tgl)}${r.jam?' '+r.jam:''}`]));
  return a;
}
const WMO=c=>{c=+c;if(c===0)return['☀️','Cerah'];if(c===1)return['🌤️','Cerah berawan'];if(c===2)return['⛅','Berawan sebagian'];if(c===3)return['☁️','Mendung'];if(c===45||c===48)return['🌫️','Berkabut'];if(c>=51&&c<=57)return['🌦️','Gerimis'];if(c>=61&&c<=67)return['🌧️','Hujan'];if(c>=80&&c<=82)return['🌦️','Hujan lokal'];if(c>=95)return['⛈️','Badai petir'];return['🌡️','']};
function hhHome(){
  const h=new Date().getHours(),gr=h<11?'Selamat pagi':h<15?'Selamat siang':h<18?'Selamat sore':'Selamat malam';
  const dt=new Date().toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  return`<div class="hh"><div class="gr">${gr} 🌾</div><div class="dt">${dt}</div></div>`+wxCard(cur());
}
function wxCard(s){
  const w=S.wx[s.id],L=s.loc||{},has=num(L.lat)!=null&&num(L.lon)!=null;
  const place=[L.desa,L.kec,L.kab].filter(Boolean).slice(0,2).map(esc).join(', ')||'Lokasi lahan';
  if(!w||!w.cur||!w.daily)return`<div class="wxc"><div class="wl mut">📍 ${place}</div><div style="font-weight:700;font-size:16px;margin-top:4px">Cuaca belum diambil</div><div class="mut sm">${has?'Butuh internet. Data dari Open-Meteo, bukan pengukuran di sawahmu.':'Isi lokasi & koordinat lahan dulu.'}</div><button class="btn sm cta" data-a="go" data-r="wx" style="margin-top:10px">${has?'Ambil prakiraan':'Isi lokasi lahan'}</button></div>`;
  const c=w.cur,d=w.daily,wi=c.weather_code!=null?WMO(c.weather_code):['🌡️',''];
  const t=c.temperature_2m!=null?Math.round(c.temperature_2m)+'°C':'—';
  const hl=d.temperature_2m_max&&d.temperature_2m_min?`Maks ${Math.round(d.temperature_2m_max[0])}° · Min ${Math.round(d.temperature_2m_min[0])}°`:'';
  const pp=d.precipitation_probability_max?d.precipitation_probability_max[0]+'%':'—';
  let sun='';
  if(d.sunrise&&d.sunset&&c.time){
    const a=new Date(d.sunrise[0]).getTime(),b=new Date(d.sunset[0]).getTime(),n=new Date(c.time).getTime(),f=(n-a)/(b-a);
    const dot=f>=0&&f<=1?`<circle class="dot" r="5" cx="${(100-94*Math.cos(Math.PI*f)).toFixed(1)}" cy="${(32-28*Math.sin(Math.PI*f)).toFixed(1)}"/>`:'';
    sun=`<div class="sunr"><span>🌅 ${d.sunrise[0].slice(11,16)}</span><svg viewBox="0 0 200 36" aria-hidden="true"><path class="arc" d="M6 32A94 28 0 0 1 194 32"/>${dot}</svg><span>${d.sunset[0].slice(11,16)} 🌇</span></div>`;
  }
  const wr=wxWarn(w,s)[0],tm=new Date(w.ts),same=tm.toDateString()===new Date().toDateString();
  const note=wr?`<div class="wnote ${wr[0]==='bad'?'bad':''}">${wr[1]}</div>`:`<div class="wnote">Tidak ada peringatan dari ambang sederhana aplikasi (bukan peringatan resmi BMKG).</div>`;
  return`<div class="wxc" data-a="go" data-r="wx"><div class="wxt"><div><div class="wl">📍 ${place}</div><div class="wtemp">${t}</div><div class="mut sm">${hl}</div></div><div class="wic">${wi[0]}<small>${wi[1]}</small></div></div>
  <div class="wxg">${EZ()?`<div style="grid-column:1/-1;font-size:14px;color:var(--tx)">${pp!=='—'?`Peluang hujan hari ini <b>${pp}</b>`:''}${d.precipitation_sum&&d.precipitation_sum[0]!=null?` · kira-kira <b>${nf(d.precipitation_sum[0],1)} mm</b>`:''}</div>`:`<div>Kelembapan<b>${c.relative_humidity_2m!=null?c.relative_humidity_2m+'%':'—'}</b></div><div>Hujan kini<b>${c.precipitation!=null?c.precipitation+' mm':'—'}</b></div><div>Peluang hujan<b>${pp}</b></div><div>Angin<b>${c.wind_speed_10m!=null?c.wind_speed_10m+' km/j':'—'}</b></div>`}</div>${EZ()?'':sun}${note}
  <div class="mut sm" style="margin-top:6px">Diambil ${same?'hari ini':fds(iso(tm))} ${tm.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})} · Open-Meteo</div></div>`;
}
function noteOf(k,x){
  if(k==='jurnal')return{k,x,tgl:x.tgl,t:x.kegiatan,sub:[x.cuaca,x.kondisi?mapN(COND3,x.kondisi):'',x.bahan?'Bahan: '+x.bahan:''].filter(Boolean).join(' · '),extra:x.cat,foto:x.foto,ic:'📝'};
  return{k,x,tgl:x.tgl,t:'Pengamatan tanaman',sub:[x.tinggi!=null&&x.tinggi!==''?'Tinggi '+nf(x.tinggi,1)+' cm':'',x.anakan!=null&&x.anakan!==''?'Anakan '+nf(x.anakan):'',x.kondisi?mapN(COND3,x.kondisi):''].filter(Boolean).join(' · '),extra:x.cat,foto:x.foto,ic:'🌱'};
}
function noteRow(n,s,act){
  const go=act?'':` data-a="go" data-r="${n.k==='obs'?'grow':'journal'}"${n.k==='obs'?' data-sub="data"':''}`;
  return`<div class="note${act?'':' lk'}"${go}><div class="nth">${n.foto?`<img class="zm" data-ph="${esc(n.foto)}" alt="foto">`:n.ic}</div><div class="nb"><div class="nd">${fds(n.tgl)} · ${EZ()?`umur padi ${hstOf(s,n.tgl)} hari`:`HST ${hstOf(s,n.tgl)}`}</div><div class="nt">${esc(n.t)}</div>${n.sub?`<div class="nx">${esc(n.sub)}</div>`:''}${n.extra?`<div class="nx">${esc(n.extra)}</div>`:''}</div>${act?`<div class="r"><button class="ed" data-a="edit" data-k="${n.k}" data-id="${n.x.id}" aria-label="ubah">✎</button><button class="x" data-a="del" data-k="${n.k}" data-id="${n.x.id}" aria-label="hapus">✕</button></div>`:''}</div>`;
}
function notesHome(s){
  const L=s.jurnal.map(x=>noteOf('jurnal',x)).concat(s.obs.map(x=>noteOf('obs',x))).filter(n=>isDate(n.tgl)).sort((a,b)=>b.tgl.localeCompare(a.tgl)).slice(0,3);
  return`<h3 class="sec">Catatan terbaru</h3><div class="card">${L.length?L.map(n=>noteRow(n,s,false)).join(''):'<div class="mut">Belum ada catatan. Tulis kegiatan atau foto kondisi sawah hari ini.</div>'}<button class="btn cta" data-a="q" data-q="jurnal"><i>＋</i>Tambah catatan</button></div>`;
}
function vHome(s){
  const T=todayD(),tanam=parse(s.tanggal),u=+s.umur||110,hst=diff(T,tanam),ev=events(s),pan=addD(tanam,u),sisa=diff(pan,T),t=totals(s);
  const idx=phIdx(hst,s),late=ev.filter(e=>!s.done[e.id]&&e.date<T),now=ev.filter(e=>e.date.getTime()===T.getTime()),nxt=ev.filter(e=>e.date>T&&e.date<=addD(T,7));
  const nowOpen=now.filter(e=>!s.done[e.id]).length;
  const phName=idx<0?'Persiapan lahan':PH9[idx].ic+' '+PH9[idx].n;
  const harvest=t.kg?`${nf(t.kg)} kg`:t.est?`≈ ${nf(t.est)} kg`:'—';
  const harvestS=t.kg?'hasil aktual':t.est?'perkiraan kamu':'isi di Analisis';
  const hero=`<div class="card hero lk" data-a="go" data-r="detail" role="button" aria-label="Lihat detail sawah"><div class="top"><div><h2 style="margin:0">${esc(s.nama)}</h2><div class="mut">${esc(s.varietas||'Padi')} · ${nf(s.luas)} m²${s.musim?' · '+esc(s.musim):''}</div></div><div style="text-align:right">${hst<0?'':`<div class="mut sm">Umur tanaman</div><div class="big">HST ${hst}</div>`}</div></div>
   <div class="chips"><span class="chip">${s.metode==='tapin'?'Tanam pindah':'Tabela'}</span><span class="chip">${s.lahan==='irigasi'?'Irigasi':'Tadah hujan'}</span><span class="chip">Tanam ${fds(s.tanggal)}</span></div>
   ${hst<0?preBox(s,T,tanam,hst):''}
   <div><b>Fase:</b> ${phName}</div>
   ${hst>=0?`<div class="bar"><i style="width:${Math.min(100,Math.max(0,hst/u*100))}%"></i></div><div class="mut sm">Perkiraan panen <b>${fd(pan)}</b> · ${sisa>=0?`<b>${sisa} hari lagi</b>`:`lewat ${-sisa} hari`}</div>`:`<div class="mut sm">Perkiraan panen ${fd(pan)} (${diff(pan,T)} hari lagi)</div>`}
   ${segBar(s,hst)}<div class="more">Lihat detail & kerjaan ke depan ›</div></div>`;
  const stats=`<div class="stats">
   <div class="stat"><div class="l">🌱 Umur tanaman</div><div class="v">${hst<0?'H'+hst:'HST '+hst}</div><div class="s">${hst<0?'sebelum tanam':'hari setelah tanam'}</div></div>
   <div class="stat"><div class="l">📅 Tugas hari ini</div><div class="v">${nowOpen}</div><div class="s">${now.length-nowOpen} sudah selesai</div></div>
   <div class="stat ${late.length?'late':''}"><div class="l">⚠️ Terlambat</div><div class="v">${late.length}</div><div class="s">belum dicentang</div></div>
   <div class="stat"><div class="l">💰 Total biaya</div><div class="v">${rp(t.biaya)}</div><div class="s">musim ini</div></div>
   <div class="stat"><div class="l">🌾 Hasil panen</div><div class="v">${harvest}</div><div class="s">${harvestS}</div></div>
   <div class="stat"><div class="l">📈 Produktivitas</div><div class="v">${t.kg?kg1(t.kgha/1000)+' t/ha':'—'}</div><div class="s">${t.kg?'dari hasil aktual':'butuh data panen'}</div></div>
   <div class="stat" style="grid-column:1/-1"><div class="l">💵 Estimasi laba / rugi</div><div class="v ${t.inc?(t.laba>=0?'pos':'neg'):''}">${t.inc?rp(t.laba):'—'}</div><div class="s">${t.inc?'pendapatan − biaya':'isi hasil & harga jual di Analisis'}</div></div></div>`;
  const quick=`<h3 class="sec" style="margin-top:2px">Catat cepat</h3><div class="quick"><button data-a="q" data-q="pupuk"><b>🧪</b>Pupuk</button><button data-a="q" data-q="obat"><b>💊</b>Obat</button><button data-a="q" data-q="obs"><b>🌿</b>Kondisi</button><button data-a="q" data-q="air"><b>💧</b>Air</button><button data-a="q" data-q="biaya"><b>💰</b>Biaya</button></div>`;
  const al=dueAlerts().concat(waterAdvice(s).filter(a=>a[0]!=='ok').map(a=>[a[0]==='bad'?'bad':'',a[1]]));
  return`${hhHome(s)}${al.map(a=>`<div class="alert ${a[0]}">${a[1]}</div>`).join('')}${quick}<h3 class="sec">Lahan ini</h3>${hero}${stats}
  ${late.length?`<h3 class="sec od">⚠ Belum dikerjakan (${late.length})</h3>${late.slice(-5).map(e=>evCard(e,s)).join('')}${late.length>5?`<div class="mut sm" style="margin-bottom:8px">+${late.length-5} lainnya — lihat tab Jadwal</div>`:''}`:''}
  <h3 class="sec">Hari ini</h3>${now.length?now.map(e=>evCard(e,s)).join(''):'<div class="card mut">Tidak ada tugas terjadwal hari ini. Tetap cek rutin: air, hama, gulma.</div>'}
  <h3 class="sec">7 hari ke depan</h3>${nxt.length?nxt.map(e=>evCard(e,s)).join(''):'<div class="card mut">Belum ada tugas dalam 7 hari ke depan.</div>'}`+notesHome(s);
}

/* =====================================================================
   JADWAL
   ===================================================================== */
function vSched(s){
  const ev=events(s);let out='',last='';
  ev.forEach(e=>{const p=phase(e.h,s);if(p!==last){out+=`<h3 class="sec">${p}</h3>`;last=p}out+=evCard(e,s)});
  const d=ev.filter(e=>s.done[e.id]).length;
  return`<div class="card"><b>${d}</b> dari ${ev.length} tugas selesai. Centang tugas yang sudah dikerjakan.<div class="bar"><i style="width:${d/ev.length*100}%"></i></div></div>${out}`;
}

/* =====================================================================
   PERTUMBUHAN & GRAFIK
   ===================================================================== */
function obsPts(s,key){
  return s.obs.filter(o=>isDate(o.tgl)&&o[key]!=null&&o[key]!=='').slice().sort(byDate).map(o=>({x:hstOf(s,o.tgl),y:+o[key],t:`${fds(o.tgl)} · HST ${hstOf(s,o.tgl)} · ${nf(+o[key],1)}`}));
}
function delta(pts,unit){
  if(pts.length<2)return'<div class="dl">Butuh minimal 2 pengamatan untuk melihat perubahan.</div>';
  const a=pts[pts.length-2],b=pts[pts.length-1],d=b.y-a.y;
  return`<div class="dl">Pengamatan terakhir: <b class="${d>0?'up':d<0?'dn':''}">${d>0?'↑ naik':d<0?'↓ turun':'tetap'} ${nf(Math.abs(r1(d)),1)} ${unit}</b> dibanding pengamatan sebelumnya (HST ${a.x} → ${b.x}).</div>`;
}
function rateData(pts){const r=[];for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],dd=b.x-a.x;if(dd>0)r.push({from:a.x,x:b.x,dd,v:(b.y-a.y)/dd})}return r.slice(-12)}
function rateCard(title,pts,unit,cls){
  const r=rateData(pts.slice().sort((a,b)=>a.x-b.x));
  if(!r.length)return`<div class="card"><h2>${title}</h2><div class="dl">Butuh minimal 2 pengamatan di hari yang berbeda untuk menghitung laju per hari.</div></div>`;
  const avg=sum(r.map(q=>q.v))/r.length,last=r[r.length-1];
  return`<div class="card"><h2>${title}</h2><div class="dl">Terakhir: <b class="${last.v>0?'up':last.v<0?'dn':''}">${last.v>0?'↑':last.v<0?'↓':''} ${nf(last.v,2)} ${unit}/hari</b> (HST ${last.from} → ${last.x}). Laju = selisih dua pengamatan ÷ jumlah harinya.</div>${barChart({cats:r.map(q=>'H'+q.x),series:[{name:unit+'/hari',cls:cls,vals:r.map(q=>q.v)}],posneg:true,refs:[{v:avg,l:'rata-rata '+nf(avg,2),n:'Rata-rata laju dari datamu ('+nf(avg,2)+' '+unit+'/hari)'}],yfmt:v=>nf(r1(v*10)/10,1),tipfmt:v=>nf(v,2)+' '+unit+'/hari',tips:r.map(q=>`HST ${q.from} → ${q.x} (${q.dd} hari): ${q.v>=0?'+':''}${nf(q.v,2)} ${unit}/hari`),aria:'Laju pertumbuhan per hari'})}</div>`;
}
const noObs=()=>emptyCard('🌱','Belum ada data pengamatan','Grafik hanya memakai data yang kamu catat. Mulai dengan satu pengamatan.','<button class="btn sm" data-a="q" data-q="obs">＋ Tambah pengamatan</button>');
function condGrid(s){
  const o=s.obs.filter(x=>isDate(x.tgl)).slice().sort(byDate).slice(-12);
  if(!o.some(x=>x.kondisi||x.warna||x.air||x.hama||x.penyakit||x.tumbuh))return noObs();
  const rows=[['Kondisi tanaman','kondisi',COND3],['Pertumbuhan','tumbuh',GROW],['Warna daun','warna',LEAF],['Kondisi air','air',WCOND],['Hama','hama',LVL4],['Penyakit','penyakit',LVL4]];
  return`<div class="card"><h2>Kondisi tanaman dari waktu ke waktu</h2><div class="tw"><table class="cgrid"><tr><th></th>${o.map(x=>`<th>H${hstOf(s,x.tgl)}</th>`).join('')}</tr>${rows.map(([l,k,L])=>`<tr><td class="h">${l}</td>${o.map(x=>`<td title="${esc(mapN(L,x[k])||'tidak diisi')}">${dotOf(L,x[k])}</td>`).join('')}</tr>`).join('')}</table></div>
  <div class="mut sm" style="margin-top:8px">${CRITERIA} ⚪ = tidak diisi. Menampilkan maksimal 12 pengamatan terakhir.</div></div>`;
}
function timelineFase(s){
  const hst=diff(todayD(),parse(s.tanggal)),b=phaseBounds(s),idx=phIdx(hst,s),t=parse(s.tanggal),u=+s.umur||110;
  const li=PH9.map((p,i)=>{
    const st=b[i],en=i<8?b[i+1]-1:u+3,skip=s.metode==='tabela'&&i===0;
    const rng=skip?'tidak dipakai (tabela)':i===8?`mulai HST ${st} · ${fd(addD(t,st))}`:`HST ${st} – ${en} · ${fd(addD(t,st))} – ${fd(addD(t,en))}`;
    return`<li class="${skip?'skip ':''}${i<idx?'past':i===idx?'now':''}"><div class="d">${i+1}</div><div><b>${p.ic} ${p.n}</b>${i===idx?' <span class="badge b-o">sekarang</span>':''}<div class="mut sm">${rng}</div></div></li>`;
  }).join('');
  return`<div class="card"><h2>Timeline fase padi</h2><div class="mut sm" style="margin-bottom:10px">${hst<0?`Tanam masih ${-hst} hari lagi.`:`Hari ini HST ${hst} — ${idx<0?'persiapan lahan':'fase '+PH9[idx].n}.`} Batas fase memakai umur varietas ${u} hari (perkiraan umum, bisa bergeser menurut varietas & cuaca).</div><ul class="stp">${li}</ul></div>`;
}
function harvestCharts(){
  const L=S.seasons.map(x=>({s:x,t:totals(x)})).filter(r=>r.t.kg>0).sort((a,b)=>a.s.tanggal.localeCompare(b.s.tanggal));
  if(!L.length)return emptyCard('🌾','Belum ada hasil panen tercatat','Isi hasil panen (kg) dan harga jual di <b>Menu → Biaya & Analisis</b>. Grafik antar-musim muncul dari data itu.','<button class="btn sm" data-a="go" data-r="money">Buka Analisis</button>');
  const cats=L.map(r=>seasonLabel(r.s).slice(0,9));
  let h=`<div class="card"><h2>Hasil panen per musim (kg)</h2>${barChart({cats,series:[{name:'Hasil (kg)',cls:'s1',vals:L.map(r=>r.t.kg)}],yfmt:v=>nf(r1(v)),tipfmt:v=>nf(v)+' kg',aria:'Hasil panen per musim'})}</div>
  <div class="card"><h2>Produktivitas (ton/ha)</h2>${barChart({cats,series:[{name:'ton/ha',cls:'s2',vals:L.map(r=>r.t.kgha/1000)}],yfmt:v=>nf(r1(v)),tipfmt:v=>nf(r1(v))+' ton/ha',aria:'Produktivitas'})}</div>`;
  const hasInc=L.filter(r=>r.t.inc>0);
  if(hasInc.length)h+=`<div class="card"><h2>Biaya, pendapatan & laba (Rp)</h2>${barChart({cats:hasInc.map(r=>seasonLabel(r.s).slice(0,9)),series:[{name:'Biaya',cls:'s3',vals:hasInc.map(r=>r.t.biaya)},{name:'Pendapatan',cls:'s1',vals:hasInc.map(r=>r.t.inc)},{name:'Laba',cls:'s2',vals:hasInc.map(r=>r.t.laba)}],yfmt:cmpRp,tipfmt:rp,aria:'Biaya pendapatan laba'})}</div>`;
  const vm={};L.forEach(r=>{const v=(r.s.varietas||'(tanpa nama)').trim();(vm[v]=vm[v]||[]).push(r.t.kgha/1000)});
  const vk=Object.keys(vm);
  h+=`<div class="card"><h2>Perbandingan varietas</h2>${vk.length>1?barChart({cats:vk,series:[{name:'rata-rata ton/ha',cls:'s4',vals:vk.map(k=>sum(vm[k])/vm[k].length)}],yfmt:v=>nf(r1(v)),tipfmt:v=>nf(r1(v))+' ton/ha',aria:'Perbandingan varietas'}):'<div class="mut">Butuh hasil panen dari minimal 2 varietas berbeda untuk dibandingkan.</div>'}</div>`;
  return h;
}
function vGrow(s){
  const sub=SUB.grow;
  const head=`<div class="pg"><h1>📈 Grafik Pertumbuhan</h1><button class="btn sm" data-a="q" data-q="obs">＋ Pengamatan</button></div>`+tabs('grow',[['tinggi','Tinggi & Anakan'],['kondisi','Kondisi'],['hasil','Hasil'],['fase','Fase'],['data','Data']]);
  if(sub==='tinggi'){
    const th=obsPts(s,'tinggi'),an=obsPts(s,'anakan'),pr=obsPts(s,'produktif'),gm=SUB.gm||'akum';
    const seg=`<div class="seg2"><button class="${gm==='akum'?'on':''}" data-a="sub" data-k="gm" data-v="akum">Kumulatif</button><button class="${gm==='laju'?'on':''}" data-a="sub" data-k="gm" data-v="laju">Laju per hari</button></div>`;
    if(!th.length&&!an.length)return head+noObs();
    if(gm==='laju')return head+seg+(th.length?rateCard('Pertambahan tinggi (cm/hari)',th,'cm','s1'):'')+(an.length?rateCard('Pertambahan anakan (anakan/hari)',an,'anakan','s2'):'');
    return head+seg+(th.length?`<div class="card"><h2>Tinggi tanaman (cm)</h2>${delta(th,'cm')}${lineChart({series:[{name:'Tinggi',cls:'s1',pts:th}],trend:true,xl:'HST (hari setelah tanam)',yl:'cm',aria:'Grafik tinggi tanaman'})}</div>`:'')
     +(an.length?`<div class="card"><h2>Jumlah anakan per rumpun</h2>${delta(an,'anakan')}${lineChart({series:[{name:'Anakan',cls:'s2',pts:an}].concat(pr.length?[{name:'Anakan produktif',cls:'s3',pts:pr}]:[]),trend:true,xl:'HST (hari setelah tanam)',yl:'anakan',aria:'Grafik anakan'})}</div>`:(th.length?emptyCard('🌾','Belum ada data anakan','Isi “Anakan per rumpun” saat mencatat pengamatan.',''):''));
  }
  if(sub==='kondisi')return head+condGrid(s);
  if(sub==='hasil')return head+harvestCharts();
  if(sub==='fase')return head+timelineFase(s);
  const o=s.obs.slice().sort(byDate).reverse();
  return head+(o.length?o.map(x=>`<div class="card"><div class="li" style="border:0;padding:0"><div><b>${fds(x.tgl)}</b> <span class="tag">HST ${hstOf(s,x.tgl)}</span><div class="kv">${x.tinggi!=null&&x.tinggi!==''?`Tinggi <b>${nf(x.tinggi,1)} cm</b> · `:''}${x.anakan!=null&&x.anakan!==''?`Anakan <b>${nf(x.anakan)}</b>`:''}${x.produktif!=null&&x.produktif!==''?` (produktif ${nf(x.produktif)})`:''}</div>
   <div class="kv">${[['kondisi',COND3,'Tanaman'],['warna',LEAF,'Daun'],['air',WCOND,'Air'],['hama',LVL4,'Hama'],['penyakit',LVL4,'Penyakit'],['tumbuh',GROW,'Tumbuh']].filter(r=>x[r[0]]).map(r=>`${dotOf(r[1],x[r[0]])} ${r[2]}: ${esc(mapN(r[1],x[r[0]]))}`).join(' · ')}</div>${x.cat?`<div class="evd">${esc(x.cat)}</div>`:''}</div>
   <div class="r"><button class="ed" data-a="edit" data-k="obs" data-id="${x.id}" aria-label="ubah">✎</button><button class="x" data-a="del" data-k="obs" data-id="${x.id}" aria-label="hapus">✕</button></div></div>${x.foto?`<img class="thumb" data-ph="${esc(x.foto)}" alt="foto pengamatan">`:''}</div>`).join(''):noObs());
}

/* =====================================================================
   CATATAN PUPUK & OBAT
   ===================================================================== */
function vLog(s){
  const f=SUB.log;
  const L=s.logs.filter(l=>f==='all'||(f==='pupuk'?l.jenis==='Pupuk':l.jenis!=='Pupuk')).slice().sort(byDate).reverse();
  return pageHead('🧪 Catatan Pupuk & Obat')+`<button class="btn" data-a="q" data-q="pupuk" style="margin:0 0 10px">＋ Catat pemupukan / penyemprotan</button>`+tabs('log',[['all','Semua'],['pupuk','Pupuk'],['obat','Obat / semprot']])+
   (L.length?`<div class="card">${L.map(l=>`<div class="li"><div><span class="tag">${esc(l.jenis)}</span><b>${esc(l.produk)}</b><div class="mut">${fds(l.tgl)} · HST ${hstOf(s,l.tgl)}${l.dosis?' · '+esc(l.dosis):''}${+l.biaya?' · '+rp(+l.biaya):''}</div>${l.sasaran?`<div class="kv"><b>Sasaran:</b> ${esc(l.sasaran)}</div>`:''}${l.cat?`<div class="evd">${esc(l.cat)}</div>`:''}${l.stokId?`<div class="mut sm">📦 mengurangi stok ${nf(l.stokQty,2)}</div>`:''}</div><div class="r"><button class="ed" data-a="edit" data-k="log" data-id="${l.id}">✎</button><button class="x" data-a="del" data-k="log" data-id="${l.id}">✕</button></div></div>`).join('')}</div>`:emptyCard('🧪','Belum ada catatan','Catat tiap pemupukan atau penyemprotan supaya riwayat dan biaya tercatat.',''));
}

/* =====================================================================
   MANAJEMEN AIR
   ===================================================================== */
function waterAdvice(s){
  const out=[],T=todayD(),hst=diff(T,parse(s.tanggal)),idx=phIdx(hst,s);
  if(idx<0||idx>8)return out;
  const w=s.water.filter(x=>isDate(x.tgl)).slice().sort(byDate),last=w[w.length-1],tad=s.lahan!=='irigasi';
  if(!last){if(idx>=1&&idx<=7)out.push(['',`💧 Belum ada catatan kondisi air. Target fase ${PH9[idx].n.toLowerCase()}: ${WTARGET[idx]}`]);return out}
  const age=diff(T,parse(last.tgl)),k=last.kondisi;
  if(age>7&&idx>=1&&idx<=7)out.push(['',`💧 Catatan air terakhir ${age} hari lalu — periksa kondisi sawah hari ini.`]);
  if((idx===4||idx===5)&&(k==='kering'||k==='lembap'))out.push(['bad',`💧 Air kurang saat fase ${PH9[idx].n.toLowerCase()} (fase sensitif). ${tad?'Cari tambahan air (pompa/sumur) dan tahan air hujan di petakan.':'Segera alirkan air.'}`]);
  else if((idx===2||idx===3||idx===6)&&k==='kering')out.push(['',`💧 Sawah kering di fase ${PH9[idx].n.toLowerCase()}. ${tad?'Periksa pematang dan sumber air cadangan.':'Alirkan air.'}`]);
  if(k==='lebih'&&idx<=6)out.push(['',`💧 Genangan berlebih — periksa saluran pembuangan dan pematang, buang kelebihan air.`]);
  if(idx>=7&&(k==='normal'||k==='lebih'))out.push(['',`💧 Sudah masuk pemasakan: mulai surutkan air supaya pemasakan merata.`]);
  if(last.bocor&&age<=3)out.push(['',`💧 Pematang bocor tercatat ${age} hari lalu — pastikan sudah diperbaiki.`]);
  if(!out.length)out.push(['ok',`💧 Catatan air terakhir (${fds(last.tgl)}) sesuai target fase ini.`]);
  return out;
}
function vWater(s){
  const hst=diff(todayD(),parse(s.tanggal)),idx=phIdx(hst,s),w=s.water.slice().sort(byDate);
  const pts=w.filter(x=>x.tinggi!=null&&x.tinggi!=='').map(x=>({x:hstOf(s,x.tgl),y:+x.tinggi,t:`${fds(x.tgl)} · HST ${hstOf(s,x.tgl)} · ${nf(+x.tinggi,1)} cm`}));
  const adv=waterAdvice(s);
  return pageHead('💧 Manajemen Air')+`<button class="btn" data-a="q" data-q="air" style="margin:0 0 10px">＋ Catat kondisi air</button>
  <div class="card"><h2>Target air fase ini</h2><div>${idx<0?'Persiapan lahan: '+(s.lahan==='irigasi'?'siapkan saluran dan pematang.':'tunggu hujan cukup, tinggikan dan rapatkan pematang.'):esc(WTARGET[Math.min(idx,8)])}</div><div class="mut sm" style="margin-top:6px">Panduan umum; sesuaikan dengan varietas dan saran PPL. ${s.lahan!=='irigasi'?'Lahan tadah hujan: air bergantung hujan, jadi pematang & parit penting.':''}</div></div>
  ${adv.map(a=>`<div class="alert ${a[0]}">${a[1]}</div>`).join('')}
  ${pts.length?`<div class="card"><h2>Tinggi genangan (cm)</h2>${lineChart({series:[{name:'Genangan',cls:'s2',pts}],xl:'HST',yl:'cm',aria:'Tinggi genangan'})}</div>`:''}
  <h3 class="sec">Riwayat (${w.length})</h3>
  ${w.length?`<div class="card">${w.slice().reverse().map(x=>`<div class="li"><div><b>${DOT[mapC(WCOND,x.kondisi)]||'⚪'} ${esc(mapN(WCOND,x.kondisi))}</b><div class="mut">${fds(x.tgl)} · HST ${hstOf(s,x.tgl)}${x.tinggi!=null&&x.tinggi!==''?' · '+nf(x.tinggi,1)+' cm':''}${x.tanah?' · tanah '+esc(x.tanah.toLowerCase()):''}</div>
   <div class="kv">${[x.hujan&&x.hujan!=='tidak'?'🌧 hujan '+esc(x.hujan)+(x.mm?' ('+nf(x.mm,1)+' mm)':''):'',x.kering?'☀ kekeringan':'',x.bocor?'🕳 pematang bocor':'',x.pompa?'⛽ pakai pompa':''].filter(Boolean).join(' · ')}</div>${x.cat?`<div class="evd">${esc(x.cat)}</div>`:''}</div>
   <div class="r"><button class="ed" data-a="edit" data-k="water" data-id="${x.id}">✎</button><button class="x" data-a="del" data-k="water" data-id="${x.id}">✕</button></div></div>`).join('')}</div>`:emptyCard('💧','Belum ada catatan air','Catat kondisi air secara berkala untuk riwayat dan peringatan sederhana.','')}`;
}

/* =====================================================================
   JURNAL LAPANGAN
   ===================================================================== */
function vJournal(s){
  const L=s.jurnal.slice().sort(byDate).reverse().map(x=>noteOf('jurnal',x));
  return pageHead('📷 Jurnal Lapangan')+`<button class="btn cta" data-a="q" data-q="jurnal" style="margin:0 0 12px"><i>＋</i>Tulis jurnal</button>`+
  (L.length?`<div class="card">${L.map(n=>noteRow(n,s,true)).join('')}</div>`:emptyCard('📷','Jurnal masih kosong','Tulis kegiatan harian, lengkap dengan foto bila perlu. Foto disimpan di perangkat (IndexedDB), terkompresi otomatis.',''));
}

/* =====================================================================
   KALKULATOR PUPUK
   ===================================================================== */
let CALC=null;
function calcInit(s){CALC={nama:'',editId:'',luas:s?s.luas:'',unit:'m2',custom:'',rows:[]}}
const calcArea=c=>(num(c.luas)||0)*(c.unit==='custom'?(num(c.custom)||0):({m2:1,ha:10000,are:100}[c.unit]||1));
const rowName=r=>r.jenis==='Lainnya'?(r.nama||'Pupuk lain'):r.jenis;
function calcRows(c){
  const ha=calcArea(c)/10000;
  return c.rows.map(r=>{
    const dose=num(r.dose),apps=Math.max(1,Math.round(num(r.apps)||1)),harga=num(r.harga)||0,punya=num(r.punya);
    const doseHa=dose==null?null:(r.mode==='gm2'?dose*10:dose),per=doseHa==null?null:doseHa*ha,tot=per==null?null:per*apps;
    return{r,doseHa,per,apps,tot,biaya:tot==null?null:tot*harga,sel:punya==null||tot==null?null:punya-tot};
  });
}
function calcOutHTML(){
  const m2=calcArea(CALC),rows=calcRows(CALC);
  if(!m2)return'<div class="mut">Isi luas lahan dulu.</div>';
  if(!rows.length)return'<div class="mut">Tambahkan jenis pupuk, lalu isi dosis per hektare dari rekomendasi yang kamu pegang (PPL / uji tanah / label).</div>';
  const ok=rows.filter(x=>x.tot!=null);
  const tt=sum(ok.map(x=>x.tot)),tb=sum(ok.map(x=>x.biaya));
  return`<div class="mut sm" style="margin-bottom:6px">Luas dihitung: <b>${nf(m2,1)} m²</b> = <b>${nf(m2/10000,4)} ha</b></div><div class="tw"><table><tr><th>Jenis pupuk</th><th class="n">Dosis/ha</th><th class="n">Luas (m²)</th><th class="n">Per aplikasi</th><th class="n">× apl.</th><th class="n">Total (kg)</th><th class="n">Biaya</th></tr>
  ${rows.map(x=>`<tr><td>${esc(rowName(x.r))}</td><td class="n">${x.doseHa==null?'—':nf(x.doseHa,1)+' kg'}</td><td class="n">${nf(m2,0)}</td><td class="n">${x.per==null?'—':nf(x.per,2)+' kg'}</td><td class="n">${x.apps}</td><td class="n"><b>${x.tot==null?'—':nf(x.tot,2)}</b></td><td class="n">${x.biaya==null||!x.biaya?'—':rp(x.biaya)}</td></tr>`).join('')}
  <tr><td colspan="5"><b>Total</b></td><td class="n"><b>${nf(tt,2)}</b></td><td class="n"><b>${tb?rp(tb):'—'}</b></td></tr></table></div>
  ${rows.filter(x=>x.tot!=null).map(x=>`<div class="kv">• ${esc(rowName(x.r))}: ≈ ${nf(x.tot/50,2)} karung (asumsi 50 kg)${x.sel==null?'':x.sel>=0?` · stok cukup, sisa ${nf(x.sel,2)} kg`:` · <span class="neg">kurang ${nf(-x.sel,2)} kg</span>`}</div>`).join('')}`;
}
function vCalc(s){
  if(!CALC)calcInit(s);
  const c=CALC,sv=S.calcs.slice().sort((a,b)=>String(b.tgl).localeCompare(String(a.tgl)));
  return pageHead('🧮 Kalkulator Pupuk')+`<div class="alert"><b>Dosis bukan angka baku.</b> Kebutuhan pupuk berbeda menurut kondisi tanah, varietas, umur tanaman, riwayat pemupukan, kondisi tanaman, hasil uji tanah, dan rekomendasi penyuluh (PPL). Aplikasi ini hanya menghitung luas × dosis yang <b>kamu</b> masukkan; tidak memberi rekomendasi dosis.</div>
  <div class="card"><h2>Konversi cepat</h2><div class="row"><div><label class="f">m²</label><input id="cvM" inputmode="decimal" placeholder="2500"></div><div><label class="f">hektare</label><input id="cvH" inputmode="decimal" placeholder="0,25"></div></div></div>
  <div class="card"><h2>${c.editId?'Ubah perhitungan':'Hitung kebutuhan'}</h2>
  <label class="f">Nama perhitungan (untuk disimpan)</label><input data-cc="nama" value="${esc(c.nama)}" placeholder="mis. Pupuk dasar MT1">
  <div class="row"><div><label class="f">Luas lahan</label><input data-cc="luas" inputmode="decimal" value="${esc(c.luas)}"></div><div><label class="f">Satuan</label><select data-cc="unit" data-full="1"><option value="m2" ${c.unit==='m2'?'selected':''}>m²</option><option value="ha" ${c.unit==='ha'?'selected':''}>hektare</option><option value="are" ${c.unit==='are'?'selected':''}>are (100 m²)</option><option value="custom" ${c.unit==='custom'?'selected':''}>satuan lokal (isi sendiri)</option></select></div></div>
  ${c.unit==='custom'?`<label class="f">1 satuan lokal = berapa m²? (bata/tumbak/dll. berbeda tiap daerah)</label><input data-cc="custom" inputmode="decimal" value="${esc(c.custom)}">`:''}
  ${s?`<button class="btn sec sm" style="margin-top:8px" data-a="calcFromSeason">Pakai luas lahan aktif (${nf(s.luas)} m²)</button>`:''}
  <h3>Pupuk</h3>
  ${c.rows.map((r,i)=>`<div class="card" style="background:var(--bg);padding:10px"><div class="row"><div><label class="f">Jenis</label><select data-cr="${i}" data-cf="jenis" data-full="1">${FERT.map(f=>`<option ${r.jenis===f?'selected':''}>${f}</option>`).join('')}</select></div>${r.jenis==='Lainnya'?`<div><label class="f">Nama</label><input data-cr="${i}" data-cf="nama" value="${esc(r.nama||'')}"></div>`:''}</div>
   <div class="row"><div><label class="f">Dosis</label><input data-cr="${i}" data-cf="dose" inputmode="decimal" value="${esc(r.dose||'')}" placeholder="mis. 100"></div><div><label class="f">Satuan dosis</label><select data-cr="${i}" data-cf="mode"><option value="kgha" ${r.mode!=='gm2'?'selected':''}>kg per hektare</option><option value="gm2" ${r.mode==='gm2'?'selected':''}>gram per m²</option></select></div></div>
   <div class="row"><div><label class="f">Jumlah aplikasi</label><input data-cr="${i}" data-cf="apps" inputmode="numeric" value="${esc(r.apps||'1')}"></div><div><label class="f">Harga / kg (Rp)</label><input data-cr="${i}" data-cf="harga" inputmode="decimal" value="${esc(r.harga||'')}"></div><div><label class="f">Stok dimiliki (kg)</label><input data-cr="${i}" data-cf="punya" inputmode="decimal" value="${esc(r.punya||'')}"></div></div>
   <button class="btn del sm" style="margin-top:8px" data-a="calcDel" data-i="${i}">Hapus baris</button></div>`).join('')}
  <div class="chips">${FERT.map(f=>`<button class="chip" style="border:1px solid var(--line);cursor:pointer" data-a="calcAdd" data-f="${f}">＋ ${f}</button>`).join('')}</div></div>
  <div class="card"><h2>Hasil perhitungan</h2><div id="calcOut">${calcOutHTML()}</div>
  <div class="btnrow"><button class="btn" data-a="calcSave">💾 Simpan</button><button class="btn sec" data-a="calcLog">📝 Jadikan catatan pemupukan</button><button class="btn sec" data-a="calcCost">💰 Tambah ke pengeluaran</button><button class="btn del" data-a="calcReset">Mulai baru</button></div>
  <div class="mut sm" style="margin-top:6px">Pilih salah satu: “catatan pemupukan” sudah membawa biaya ke Catatan, jadi jangan juga ditambahkan ke pengeluaran.</div></div>
  <h3 class="sec">Perhitungan tersimpan (${sv.length})</h3>
  ${sv.length?`<div class="card">${sv.map(x=>{const m2=calcArea(x);return`<div class="li"><div><b>${esc(x.nama||'(tanpa nama)')}</b><div class="mut">${fds(x.tgl)} · ${nf(m2,0)} m² · ${x.rows.length} pupuk</div></div><div class="r"><button class="ed" data-a="calcOpen" data-id="${x.id}">✎</button><button class="x" data-a="calcDelSaved" data-id="${x.id}">✕</button></div></div>`}).join('')}</div>`:'<div class="card mut">Belum ada perhitungan tersimpan.</div>'}`;
}

/* =====================================================================
   DIAGNOSA TANAMAN (berbasis gejala, offline) + halaman gabungan
   ===================================================================== */
const DXSEL=new Set();
function dxMatch(sel){
  if(!sel.size)return[];
  return DX.map(d=>{const m=d.sym.filter(x=>sel.has(x));return{d,m,cov:m.length/sel.size,sup:m.length/d.sym.length}}).filter(r=>r.m.length).sort((a,b)=>b.m.length-a.m.length||b.sup-a.sup||b.cov-a.cov);
}
function dxResultsHTML(){
  const r=dxMatch(DXSEL).slice(0,5);
  if(!DXSEL.size)return'<div class="card mut">Pilih gejala yang kamu lihat di sawah. Hasil muncul otomatis.</div>';
  return`<div class="alert">Ini <b>kecocokan gejala</b> dengan basis data sederhana di aplikasi — bukan kepastian diagnosis. Satu gejala bisa punya banyak penyebab; cek lapangan dulu sebelum bertindak.</div>`+r.map(x=>{
    const lv=x.cov>=.75?['g','tinggi']:x.cov>=.5?['y','sedang']:['n','rendah'];
    return`<div class="card"><h2>${esc(x.d.n)} ${badge(lv[0],'Kecocokan gejala: '+lv[1])}</h2>
    <div class="mut sm">${x.m.length} dari ${DXSEL.size} gejala yang kamu pilih cocok (${Math.round(x.cov*100)}%) · gejala khas penyebab ini yang belum kamu pilih: ${x.d.sym.filter(k=>!DXSEL.has(k)).map(k=>SYMN[k]).join(', ')||'—'}</div>
    <div class="chips">${x.m.map(k=>`<span class="chip">✓ ${esc(SYMN[k])}</span>`).join('')}</div>
    <div class="kv"><b>Cek lanjutan:</b> ${esc(x.d.cek)}</div><div class="kv"><b>Pencegahan:</b> ${esc(x.d.p)}</div><div class="kv"><b>Penanganan non-kimia:</b> ${esc(x.d.nk)}</div>
    <div class="kv"><b>Opsi kimia:</b> ${esc(x.d.k)} <span class="mut">Selalu ikuti label resmi produk dan arahan PPL.</span></div></div>`}).join('')+
    `<div class="btnrow"><button class="btn sec" data-a="dxSave">💾 Simpan ke riwayat</button><button class="btn sec" data-a="dxClear">Hapus pilihan</button></div>`;
}
function vDiag(s){
  const sub=SUB.diag;
  let h=`<div class="pg"><h1>🔬 Diagnosa Tanaman</h1></div>`+tabs('diag',[['gejala','Gejala (offline)'],['ai','Analisa AI']]);
  if(sub==='ai')return h+vAI(s);
  return h+`<div class="card"><h2>Gejala yang terlihat</h2><div class="chips">${SYM.map(([k,l])=>`<button class="chip ${DXSEL.has(k)?'sel':''}" data-a="sym" data-k="${k}">${esc(l)}</button>`).join('')}</div>
   <div class="mut sm">Bekerja tanpa internet. Untuk analisis foto, pakai tab “Analisa AI” (butuh internet dan API key).</div></div><div id="dxOut">${dxResultsHTML()}</div>`;
}

/* =====================================================================
   INVENTARIS
   ===================================================================== */
const stockVal=i=>(+i.qty||0)*(+i.harga||0);
function stockStatus(i){
  const T=todayD(),b=[];
  if(i.exp&&isDate(i.exp)){const d=diff(parse(i.exp),T);if(d<0)b.push(['r','Kedaluwarsa']);else if(d<=30)b.push(['o','Kedaluwarsa '+d+' hr'])}
  if(+i.min>0&&i.qty<=+i.min)b.push(['y','Stok menipis']);
  return b;
}
function openStockItem(id){
  const old=id?S.stock.find(x=>x.id===id):null;
  formSheet({title:old?'Ubah barang':'Tambah barang',values:old||{kat:'Urea',unit:'kg',beli:iso(todayD())},fields:[
    {n:'nama',l:'Nama barang',t:'text',req:1,ph:'mis. Urea, Insektisida X'},{n:'kat',l:'Kategori',t:'select',opts:STK,half:1},{n:'unit',l:'Satuan',t:'select',opts:UNITS,half:1},
    ...(old?[]:[{n:'qty',l:'Stok awal',t:'number',min:0,half:1}]),{n:'min',l:'Batas stok menipis',t:'number',min:0,half:1},
    {n:'harga',l:'Harga beli per satuan (Rp)',t:'number',min:0,half:1},{n:'beli',l:'Tanggal pembelian',t:'date',half:1},
    {n:'exp',l:'Tanggal kedaluwarsa (opsional)',t:'date'},{n:'cat',l:'Catatan',t:'text'}],
    onSave:x=>{
      if(old)Object.assign(old,{nama:x.nama,kat:x.kat,unit:x.unit,min:x.min||0,harga:x.harga||0,beli:x.beli,exp:x.exp,cat:x.cat});
      else{const it={id:uid(),nama:x.nama,kat:x.kat,unit:x.unit,qty:x.qty||0,min:x.min||0,harga:x.harga||0,beli:x.beli,exp:x.exp,cat:x.cat};S.stock.push(it);if(it.qty>0)S.stockLog.push({id:uid(),item:it.id,tgl:x.beli||iso(todayD()),type:'masuk',qty:it.qty,harga:it.harga,ket:'Stok awal'})}
      save();render();toast('Barang disimpan');
    }});
}
function openStockMove(id,type){
  const it=S.stock.find(x=>x.id===id);if(!it)return;
  const masuk=type==='masuk';
  formSheet({title:`${masuk?'Stok masuk':'Stok keluar / pemakaian'} — ${it.nama}`,intro:`Stok saat ini: <b>${nf(it.qty,2)} ${esc(it.unit)}</b>`,values:{tgl:iso(todayD()),harga:it.harga||''},fields:[
    {n:'tgl',l:'Tanggal',t:'date',req:1,half:1},{n:'qty',l:`Jumlah (${it.unit})`,t:'number',req:1,gt0:1,half:1},
    ...(masuk?[{n:'harga',l:'Harga beli per satuan (Rp)',t:'number',min:0,half:1},{n:'exp',l:'Kedaluwarsa (opsional)',t:'date',half:1}]:[]),
    {n:'ket',l:'Keterangan',t:'text',ph:masuk?'mis. beli di kios':'mis. dipakai di sawah depan'}],
    onSave:x=>{
      if(!masuk&&x.qty>it.qty+1e-9)return badField({n:'qty',l:'Jumlah'},`melebihi stok (${nf(it.qty,2)} ${it.unit})`);
      it.qty=Math.max(0,r1k(it.qty+(masuk?x.qty:-x.qty)));
      if(masuk){if(x.harga!=null&&x.harga>0)it.harga=x.harga;if(x.exp)it.exp=x.exp;it.beli=x.tgl}
      S.stockLog.push({id:uid(),item:it.id,tgl:x.tgl,type:masuk?'masuk':'keluar',qty:x.qty,harga:masuk?x.harga:undefined,ket:x.ket,season:S.active});
      save();render();toast('Stok diperbarui');
    }});
}
function openInfo(html){SH=null;$('#sheet').innerHTML=html+'<button class="btn sec" data-a="closeSheet">Tutup</button>';$('#modal').classList.add('open');$('#sheet').scrollTop=0}
function stockHist(id){
  const it=S.stock.find(x=>x.id===id);if(!it)return;
  const L=S.stockLog.filter(x=>x.item===id).sort(byDate).reverse();
  const T={masuk:'⬇ Masuk',keluar:'⬆ Keluar',pakai:'🌾 Dipakai'};
  openInfo(`<h2>Riwayat — ${esc(it.nama)}</h2>${L.length?L.map(x=>`<div class="li"><div><b>${T[x.type]||x.type}</b> ${nf(x.qty,2)} ${esc(it.unit)}<div class="mut">${fds(x.tgl)}${x.ket?' · '+esc(x.ket):''}${x.harga?' · '+rp(x.harga)+'/'+esc(it.unit):''}</div></div></div>`).join(''):'<div class="mut">Belum ada riwayat.</div>'}`);
}
function vStock(){
  const f=SUB.stock,items=S.stock.slice().sort((a,b)=>a.nama.localeCompare(b.nama)),st=items.map(i=>stockStatus(i));
  const list=items.filter((i,k)=>f==='all'||(f==='low'&&st[k].some(b=>b[1]==='Stok menipis'))||(f==='exp'&&st[k].some(b=>/Kedaluwarsa/.test(b[1]))));
  const low=st.filter(b=>b.some(x=>x[1]==='Stok menipis')).length,exp=st.filter(b=>b.some(x=>/Kedaluwarsa/.test(x[1]))).length;
  const hist=S.stockLog.slice().sort(byDate).reverse().slice(0,15);
  return pageHead('📦 Inventaris')+`<div class="stats"><div class="stat"><div class="l">Total nilai stok</div><div class="v">${rp(sum(items.map(stockVal)))}</div><div class="s">${items.length} barang</div></div><div class="stat"><div class="l">Perlu perhatian</div><div class="v">${low+exp}</div><div class="s">${low} menipis · ${exp} kedaluwarsa</div></div></div>
  <button class="btn" data-a="stockNew" style="margin:0 0 10px">＋ Tambah barang</button>`+tabs('stock',[['all','Semua'],['low','Menipis'],['exp','Kedaluwarsa']])+
  (list.length?list.map(i=>`<div class="card"><div class="li" style="border:0;padding:0"><div><b>${esc(i.nama)}</b> <span class="tag">${esc(i.kat)}</span>${stockStatus(i).map(b=>badge(b[0],b[1])).join(' ')}
   <div class="big" style="font-size:22px">${nf(i.qty,2)} <span class="mut" style="font-size:14px;font-weight:400">${esc(i.unit)}</span></div><div class="mut sm">${+i.harga?rp(i.harga)+'/'+esc(i.unit)+' · nilai '+rp(stockVal(i))+' · ':''}${i.beli?'beli '+fds(i.beli):''}${i.exp?' · exp '+fds(i.exp):''}</div></div>
   <div class="r"><button class="ed" data-a="stockEdit" data-id="${i.id}">✎</button><button class="x" data-a="stockDel" data-id="${i.id}">✕</button></div></div>
   <div class="btnrow" style="margin-top:8px"><button class="btn sec sm" data-a="stockIn" data-id="${i.id}">⬇ Masuk</button><button class="btn sec sm" data-a="stockOut" data-id="${i.id}">⬆ Keluar</button><button class="btn sec sm" data-a="stockHist" data-id="${i.id}">🕘 Riwayat</button></div></div>`).join(''):emptyCard('📦',items.length?'Tidak ada barang di filter ini':'Stok masih kosong','Tambahkan benih, pupuk, obat, atau alat. Saat mencatat pemupukan/penyemprotan, stok bisa dikurangi (dengan konfirmasi).',''))+
  (hist.length?`<h3 class="sec">Aktivitas stok terakhir</h3><div class="card">${hist.map(x=>{const it=S.stock.find(i=>i.id===x.item);return`<div class="li"><div><b>${x.type==='masuk'?'⬇':'⬆'} ${esc(it?it.nama:'(dihapus)')}</b> ${nf(x.qty,2)} ${esc(it?it.unit:'')}<div class="mut">${fds(x.tgl)}${x.ket?' · '+esc(x.ket):''}</div></div></div>`}).join('')}</div>`:'');
}

/* =====================================================================
   BIAYA & ANALISIS HASIL PANEN
   ===================================================================== */
function openHarvestForm(){
  const s=cur();if(!s)return;const h=s.harvest||{};
  formSheet({title:'Hasil panen',values:h,fields:[
    {n:'tgl',l:'Tanggal panen (opsional)',t:'date'},{n:'kg',l:'Hasil panen (kg gabah)',t:'number',min:0,half:1},{n:'harga',l:'Harga jual per kg (Rp)',t:'number',min:0,half:1},
    {n:'est',l:'Perkiraan hasil sebelum panen (kg, opsional)',t:'number',min:0}],
    intro:'Perkiraan diisi dari hitunganmu sendiri (mis. ubinan). Aplikasi tidak menebak hasil panen.',
    onSave:x=>{s.harvest={tgl:x.tgl||'',kg:x.kg||0,harga:x.harga||0,est:x.est||0};save();render();toast('Hasil panen disimpan')}});
}
function insights(s){
  const out=[],t=totals(s),cats=Object.entries(t.cat).sort((a,b)=>b[1]-a[1]);
  if(t.biaya>0&&cats.length)out.push(`Biaya terbesar musim ini: <b>${esc(cats[0][0])}</b> (${Math.round(cats[0][1]/t.biaya*100)}% dari total biaya).`);
  const prev=S.seasons.filter(x=>x.id!==s.id&&x.tanggal<s.tanggal&&totals(x).kg>0).sort((a,b)=>b.tanggal.localeCompare(a.tanggal))[0];
  if(t.kg>0&&prev){
    const p=totals(prev),pc=(a,b)=>Math.round(Math.abs((a-b)/b*100)),nm=esc(seasonLabel(prev));
    if(p.kgha>0&&Math.abs(t.kgha-p.kgha)>=1e-9)out.push(`Produktivitas musim ini <b>${pc(t.kgha,p.kgha)}% ${t.kgha>p.kgha?'lebih tinggi':'lebih rendah'}</b> dibanding ${nm} (${nf(r1(t.kgha/1000),1)} vs ${nf(r1(p.kgha/1000),1)} ton/ha).`);
    if(p.perkg>0&&t.perkg>0)out.push(`Biaya produksi per kg <b>${pc(t.perkg,p.perkg)}% ${t.perkg>p.perkg?'lebih mahal':'lebih murah'}</b> dibanding ${nm} (${rp(t.perkg)} vs ${rp(p.perkg)}).`);
    if(t.inc>0&&p.inc>0&&p.laba!==0)out.push(`Laba bersih ${t.laba>=p.laba?'naik':'turun'} <b>${pc(t.laba,p.laba)}%</b> dibanding ${nm} (${rp(t.laba)} vs ${rp(p.laba)}).`);
  }
  return out;
}
function vMoney(s){
  const t=totals(s),sa=t.ha*10000/100,catRows=COSTCAT.map(k=>[k,t.cat[k]||0]).concat(Object.keys(t.cat).filter(k=>!COSTCAT.includes(k)).map(k=>[k,t.cat[k]]));
  const mx=Math.max(1,...catRows.map(r=>r[1])),ins=insights(s),C=s.costs.slice().sort(byDate).reverse();
  const all=S.seasons.map(x=>({x,t:totals(x)})).filter(r=>r.t.kg>0||r.t.biaya>0).sort((a,b)=>a.x.tanggal.localeCompare(b.x.tanggal));
  return pageHead('💰 Biaya & Analisis')+`<div class="card"><h2>Ringkasan musim — ${esc(seasonLabel(s))}</h2><div class="sum">
   <div>Total biaya<b>${rp(t.biaya)}</b></div><div>Pendapatan<b>${t.inc?rp(t.inc):'—'}</b></div>
   <div>Laba bersih<b class="${t.inc?(t.laba>=0?'pos':'neg'):''}">${t.inc?rp(t.laba):'—'}</b></div><div>Hasil panen<b>${t.kg?nf(t.kg)+' kg':'—'}</b></div>
   <div>Produktivitas<b>${t.kg?nf(r1(t.kgha/1000),1)+' ton/ha':'—'}</b><span class="sm">${t.kg?nf(t.kgha)+' kg/ha':''}</span></div><div>Hasil per 100 m²<b>${t.kg?nf(t.kg/sa,1)+' kg':'—'}</b></div>
   <div>Biaya per kg<b>${t.kg&&t.biaya?rp(t.perkg):'—'}</b></div><div>Laba per 100 m²<b>${t.inc?rp(t.laba/sa):'—'}</b></div></div>
   <button class="btn" data-a="harvest">🌾 ${t.kg?'Ubah':'Isi'} hasil panen & harga jual</button></div>
  ${ins.length?`<div class="card"><h2>Insight dari datamu</h2><ul class="l">${ins.map(i=>`<li>${i}</li>`).join('')}</ul></div>`:''}
  <div class="card"><h2>Biaya per kategori</h2>${t.biaya?catRows.filter(r=>r[1]>0).sort((a,b)=>b[1]-a[1]).map(r=>`<div style="margin:8px 0"><div style="display:flex;justify-content:space-between"><span>${esc(r[0])}</span><b>${rp(r[1])} <span class="mut sm">${Math.round(r[1]/t.biaya*100)}%</span></b></div><div class="hbar"><i style="width:${r[1]/mx*100}%"></i></div></div>`).join(''):'<div class="mut">Belum ada biaya tercatat. Biaya pupuk/obat dari <b>Catatan</b> terhitung otomatis.</div>'}
   <div class="mut sm" style="margin-top:6px">Pupuk & obat = dari Catatan Pupuk & Obat · lainnya = biaya manual di bawah.</div></div>
  <div class="card"><h2>Biaya lain</h2><button class="btn sec" data-a="q" data-q="biaya" style="margin:0 0 8px">＋ Tambah biaya</button>
   ${C.length?C.map(c=>`<div class="li"><div><span class="tag">${esc(c.kat)}</span>${esc(c.ket||'')}<div class="mut">${fds(c.tgl)}</div></div><div class="r"><b>${rp(+c.jumlah)}</b><br><button class="ed" data-a="edit" data-k="cost" data-id="${c.id}">✎</button><button class="x" data-a="del" data-k="cost" data-id="${c.id}">✕</button></div></div>`).join(''):'<div class="mut">Belum ada biaya manual.</div>'}</div>
  ${all.length>1?`<div class="card"><h2>Perbandingan antar-musim</h2><div class="tw"><table><tr><th>Musim</th><th class="n">Hasil (kg)</th><th class="n">ton/ha</th><th class="n">Biaya</th><th class="n">Pendapatan</th><th class="n">Laba</th></tr>${all.map(r=>`<tr><td>${esc(seasonLabel(r.x))}</td><td class="n">${r.t.kg?nf(r.t.kg):'—'}</td><td class="n">${r.t.kg?nf(r1(r.t.kgha/1000),1):'—'}</td><td class="n">${rp(r.t.biaya)}</td><td class="n">${r.t.inc?rp(r.t.inc):'—'}</td><td class="n ${r.t.laba>=0?'pos':'neg'}">${r.t.inc?rp(r.t.laba):'—'}</td></tr>`).join('')}</table></div><button class="btn sec" data-a="go" data-r="grow" data-sub="hasil">📊 Lihat grafik antar-musim</button></div>`:''}`;
}

/* =====================================================================
   MENU & PANDUAN
   ===================================================================== */
function vMenu(){
  const M=[['🧪','Catatan Pupuk & Obat','Riwayat semprot & pupuk','log'],['🧮','Kalkulator Pupuk','Hitung kebutuhan per luas','calc'],['💧','Manajemen Air','Kondisi air & peringatan','water'],['📷','Jurnal Lapangan','Foto & kegiatan harian','journal'],
   ['📦','Inventaris','Stok benih, pupuk, obat','stock'],['🌦','Cuaca','Prakiraan & catatan cuaca','wx'],['💰','Biaya & Analisis','Laba, rugi, perbandingan','money'],['🔔','Pengingat','Jadwal & notifikasi','rem'],
   ['📄','Laporan','Cetak / simpan PDF','rep'],['📖','Panduan Hama','Gejala & penanganan','guide'],['⚙️','Pengaturan & AI','Tema, API, backup','set'],['ℹ️','Cara Pakai','Tutorial singkat','help']];
  return`<div class="pg"><h1>Menu</h1></div>${installCard()}<div class="menu">${M.map(m=>`<button data-a="go" data-r="${m[3]}"><b>${m[0]}</b><span>${m[1]}</span><small>${m[2]}</small></button>`).join('')}</div>`;
}
function vGuide(){
  return pageHead('📖 Panduan Hama & Penyakit')+`<div class="card warn"><b>Penting:</b> panduan umum, bukan pengganti penyuluh (PPL). Baca label produk, pakai APD, rotasi bahan aktif, patuhi jeda panen, dan jangan campur obat sembarangan.</div>
  <input id="q" placeholder="🔍 Cari hama/penyakit (mis. wereng, daun kuning)" style="margin-bottom:10px"><div id="glist">${gList('')}</div>`;
}
function gList(q){
  q=q.toLowerCase();
  const r=G.filter(x=>(x.n+x.g+x.f+x.c).toLowerCase().includes(q));
  return r.length?r.map(x=>`<div class="card g"><h2>${esc(x.n)}</h2><span class="tag">${esc(x.f)}</span><div class="kv"><b>Gejala:</b> ${esc(x.g)}</div><div class="kv"><b>Pencegahan / non-kimia:</b> ${esc(x.c)}</div><div class="kv"><b>Pengendalian kimia:</b> ${esc(x.k)}</div></div>`).join(''):'<div class="card mut">Tidak ditemukan.</div>';
}
function vHelp(){
  const st=(t,d)=>`<div class="li"><div><b>${t}</b><div class="mut">${d}</div></div></div>`;
  return pageHead('ℹ️ Cara Pakai (HP Android)')+`<div class="card">${st('1. Buat lahan','Tekan ＋ di atas, isi luas, varietas, cara tanam, tanggal pindah tanam, dan (opsional) tanggal semai. Jadwal muncul otomatis.')}
  ${st('2. Catat tiap hari','Di Beranda ada tombol cepat: Pupuk, Obat, Kondisi, Air, Biaya. Centang tugas yang sudah selesai di Jadwal.')}
  ${st('3. Lihat grafik','Tab Tumbuh → isi pengamatan (tinggi, anakan, kondisi). Grafik hanya memakai data yang kamu isi. Sentuh titik untuk lihat tanggal & HST.')}
  ${st('4. Hitung pupuk','Menu → Kalkulator Pupuk. Isi luas dan dosis dari rekomendasi PPL/label, lalu simpan atau jadikan catatan.')}
  ${st('5. Diagnosa','Tab Diagnosa: pilih gejala (offline), atau pakai Analisa AI (foto + Grok/Gemini) bila punya API key.')}
  ${st('6. Cuaca & pengingat','Menu → Cuaca: isi lokasi lalu ambil prakiraan (butuh internet). Menu → Pengingat untuk jadwal sendiri.')}
  ${st('7. Backup','Menu → Pengaturan → Ekspor data. Lakukan rutin! Data tersimpan di browser HP ini saja.')}
  ${st('Pasang seperti aplikasi','Buka file ini dari alamat web (mis. GitHub Pages/Vercel) di Chrome → ⋮ → “Tambahkan ke layar utama”.')}</div>`;
}

/* =====================================================================
   ANALISA AI GANDA — Grok (xAI) + Gemini (Google)
   Dipanggil langsung dari browser dengan API key milikmu sendiri.
   ===================================================================== */
const AI_SYS=`Anda adalah asisten analisis agronomi khusus tanaman padi di Indonesia. Analisis gejala tanaman berdasarkan foto, data pertumbuhan, umur tanaman, varietas, kondisi air, cuaca, riwayat pemupukan, dan catatan petani.

Jangan menyatakan diagnosis sebagai fakta jika bukti belum cukup.

Bedakan:
- Gejala yang benar-benar terlihat.
- Dugaan penyebab.
- Diagnosis alternatif.
- Informasi yang masih kurang.
- Tingkat keyakinan.
- Risiko jika tidak ditangani.
- Pemeriksaan lapangan yang harus dilakukan.
- Tindakan awal yang aman.
- Tindakan yang tidak disarankan sebelum diagnosis lebih pasti.

Pertimbangkan penyakit, hama, kekurangan nutrisi, kelebihan nutrisi, kondisi akar, gangguan air, cuaca, kerusakan mekanis, dan faktor lingkungan.

Jangan langsung merekomendasikan pestisida atau dosis kimia. Utamakan pemeriksaan, tindakan pencegahan, pengendalian mekanis, budidaya, dan pengelolaan lingkungan. Jika penggunaan bahan kimia mungkin diperlukan, berikan peringatan untuk memeriksa label resmi produk, dosis label, jenis tanaman, keselamatan, dan konsultasi dengan penyuluh pertanian.

Jangan mengarang data cuaca, dosis, hasil penelitian, atau kepastian penyakit.

Berikan jawaban dalam bahasa Indonesia yang mudah dipahami petani.`;
const AI_JSON=`

FORMAT JAWABAN: balas HANYA dengan satu objek JSON valid (tanpa teks lain, tanpa blok markdown) dengan kunci persis berikut: summary (string, ringkasan kondisi tanaman), visible_symptoms (array string, gejala yang benar-benar teramati), primary_diagnosis (string, dugaan utama), alternative_diagnoses (array string), confidence (string, tingkat keyakinan disertai penjelasan singkat, bukan kepastian), severity (salah satu: "ringan", "sedang", "berat", "belum dapat ditentukan"), risk (string, risiko jika dibiarkan), evidence (array string), missing_information (array string), field_checks (array string, pemeriksaan di lapangan), immediate_actions (array string, tindakan awal yang aman), prevention (array string), avoid_actions (array string, tindakan yang sebaiknya dihindari), chemical_treatment (string, opsi kimia bila relevan tanpa dosis; ingatkan label resmi dan PPL; kosongkan bila tidak relevan), follow_up (string, kapan perlu diperiksa ulang).`;
const PN={grok:'Grok',gemini:'Gemini'};
const aiCfg=p=>S.settings.ai[p];
const proxyOf=p=>(aiCfg(p).proxy||'').trim().replace(/\/+$/,'');
const aiReady=p=>!!(KEYS[p]||proxyOf(p));
const scrubAll=t=>{t=String(t||'');['grok','gemini'].forEach(p=>{if(KEYS[p]&&KEYS[p].length>5)t=t.split(KEYS[p]).join('•••')});return t};
const blankRes=()=>({status:'idle',err:'',text:'',json:null,parseErr:false,ms:0,usage:null});
const AICONN={grok:{s:'none',msg:''},gemini:{s:'none',msg:''}};

async function httpJSON(url,opt,timeoutS,ctl){
  const to=setTimeout(()=>{ctl.timedOut=true;ctl.abort()},(timeoutS||60)*1000);
  try{
    const r=await fetch(url,Object.assign({},opt,{signal:ctl.signal}));
    const txt=await r.text();let j=null;try{j=JSON.parse(txt)}catch(e){}
    if(!r.ok){
      let m=(j&&((j.error&&(j.error.message||j.error))||j.message))||String(txt).slice(0,200);
      if(typeof m!=='string')m=JSON.stringify(m).slice(0,200);
      const map={400:'Permintaan ditolak',401:'API key tidak valid',403:'Akses ditolak (cek key/izin/wilayah)',404:'Model tidak ditemukan — ganti Model ID di Pengaturan',413:'Data/foto terlalu besar',429:'Kuota atau batas permintaan terlampaui'};
      const e=new Error(`${map[r.status]||'Error'} (HTTP ${r.status}): ${m}`);e.status=r.status;throw e;
    }
    if(!j)throw new Error('Respons dari server bukan JSON');
    return j;
  }catch(e){
    if(e&&e.name==='AbortError')throw new Error(ctl.timedOut?`Waktu habis (${timeoutS||60} detik)`:'Dibatalkan');
    if(e instanceof TypeError)throw new Error('Tidak bisa terhubung: internet putus, atau browser memblokir akses langsung dari halaman ini (CORS). Coba lagi, atau isi Proxy di Pengaturan.');
    throw e;
  }finally{clearTimeout(to)}
}
function buildReq(p,text,imgs){
  if(p==='grok')return{model:aiCfg('grok').model.trim(),store:false,instructions:AI_SYS+AI_JSON,input:[{role:'user',content:[{type:'input_text',text}].concat(imgs.map(d=>({type:'input_image',image_url:d})))}]};
  return{system_instruction:{parts:[{text:AI_SYS+AI_JSON}]},contents:[{role:'user',parts:[{text}].concat(imgs.map(d=>({inline_data:{mime_type:'image/jpeg',data:b64(d)}})))}],generationConfig:{temperature:0.2,response_mime_type:'application/json'}};
}
function readResp(p,j){
  if(p==='grok'){
    if(j.error)throw new Error(typeof j.error==='string'?j.error:(j.error.message||'Error dari xAI'));
    let t='';
    (j.output||[]).forEach(o=>{if(o.type==='message')(o.content||[]).forEach(c=>{if(c.type==='output_text'&&c.text)t+=c.text})});
    if(!t&&typeof j.output_text==='string')t=j.output_text;
    if(!t&&j.choices&&j.choices[0]&&j.choices[0].message)t=j.choices[0].message.content||'';
    if(!t)throw new Error('Respons kosong dari Grok'+(j.status&&j.status!=='completed'?` (status: ${j.status})`:''));
    const u=j.usage||{};return{text:t,usage:{in:u.input_tokens||u.prompt_tokens||0,out:u.output_tokens||u.completion_tokens||0}};
  }
  const c=(j.candidates||[])[0];
  if(!c){const br=j.promptFeedback&&j.promptFeedback.blockReason;throw new Error(br?'Diblokir filter keamanan Gemini: '+br:'Respons kosong dari Gemini')}
  const t=((c.content&&c.content.parts)||[]).map(x=>x.text||'').join('');
  if(!t)throw new Error('Respons kosong dari Gemini'+(c.finishReason?` (alasan: ${c.finishReason})`:''));
  const u=j.usageMetadata||{};return{text:t,usage:{in:u.promptTokenCount||0,out:(u.candidatesTokenCount||0)+(u.thoughtsTokenCount||0)}};
}
async function callProv(p,text,imgs,ctl){
  const c=aiCfg(p),px=proxyOf(p),req=buildReq(p,text,imgs),h={'Content-Type':'application/json'};
  let url,payload;
  if(px){url=px+'/'+p;payload={model:c.model.trim(),request:req}}
  else{
    const key=KEYS[p];if(!key)throw new Error('API belum dikonfigurasi');
    if(p==='grok'){url='https://api.x.ai/v1/responses';h.Authorization='Bearer '+key}
    else{url=`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(c.model.trim())}:generateContent`;h['x-goog-api-key']=key}
    payload=req;
  }
  return readResp(p,await httpJSON(url,{method:'POST',headers:h,body:JSON.stringify(payload)},c.timeout,ctl));
}
async function aiTest(p){
  const c=aiCfg(p),px=proxyOf(p),st=AICONN[p],ctl=new AbortController(),model=c.model.trim();
  st.s='testing';st.msg='';renderSet();
  try{
    let j,note='';
    if(px){j=await httpJSON(px+'/'+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'test',model})},20,ctl);note='lewat proxy'}
    else if(!KEYS[p])throw new Error('API belum dikonfigurasi');
    else if(p==='gemini'){
      j=await httpJSON(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}`,{headers:{'x-goog-api-key':KEYS[p]}},c.timeout,ctl);
      if(Array.isArray(j.supportedGenerationMethods)&&!j.supportedGenerationMethods.includes('generateContent'))throw new Error('Model ini tidak mendukung generateContent');
      note='model ditemukan; pastikan model mendukung gambar';
    }else{
      j=await httpJSON(`https://api.x.ai/v1/language-models/${encodeURIComponent(model)}`,{headers:{Authorization:'Bearer '+KEYS[p]}},c.timeout,ctl);
      const m=j.input_modalities;
      note=Array.isArray(m)?(m.includes('image')?'model mendukung gambar':'⚠ model ini TIDAK mendukung gambar'):'model ditemukan';
    }
    st.s='ok';st.msg='Terhubung ('+note+') · '+new Date().toLocaleTimeString('id-ID');
  }catch(e){st.s='err';st.msg=scrubAll(e.message)}
  renderSet();
}
const STOPW=new Set('yang dan atau dari pada untuk dengan ini itu akan dapat bisa adalah dalam oleh karena sebagai tidak ada lebih sudah masih serta juga bila jika saat atau agar'.split(' '));
const toks=t=>String(t).toLowerCase().replace(/[^a-z0-9\s]/g,' ').split(/\s+/).filter(w=>w.length>2&&!STOPW.has(w));
function sim(a,b){const A=new Set(toks(a)),B=new Set(toks(b));if(!A.size||!B.size)return 0;let i=0;A.forEach(w=>{if(B.has(w))i++});return i/Math.min(A.size,B.size)}
const similar=(a,b)=>sim(a,b)>=0.6;
function parseAI(text){
  let t=String(text||'').trim().replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,'');
  let o=null;
  try{o=JSON.parse(t)}catch(e){const a=t.indexOf('{'),b=t.lastIndexOf('}');if(a>=0&&b>a)try{o=JSON.parse(t.slice(a,b+1))}catch(e2){}}
  if(!o||typeof o!=='object'||Array.isArray(o))return null;
  const A=k=>Array.isArray(o[k])?o[k].map(x=>typeof x==='string'?x:JSON.stringify(x)).filter(Boolean):(o[k]?[String(o[k])]:[]);
  const T=k=>o[k]==null?'':typeof o[k]==='string'?o[k]:JSON.stringify(o[k]);
  const sv=T('severity').toLowerCase(),sev=/berat/.test(sv)&&!/tidak berat/.test(sv)?'berat':/sedang/.test(sv)?'sedang':/ringan/.test(sv)?'ringan':'belum dapat ditentukan';
  const r={summary:T('summary'),visible_symptoms:A('visible_symptoms'),primary_diagnosis:T('primary_diagnosis'),alternative_diagnoses:A('alternative_diagnoses'),confidence:T('confidence'),severity:sev,risk:T('risk'),evidence:A('evidence'),missing_information:A('missing_information'),field_checks:A('field_checks'),immediate_actions:A('immediate_actions'),prevention:A('prevention'),avoid_actions:A('avoid_actions'),chemical_treatment:T('chemical_treatment'),follow_up:T('follow_up')};
  return(r.summary||r.primary_diagnosis)?r:null;
}
function matchLists(A,B){
  const both=[],oa=[],used=new Set();
  A.forEach(a=>{const j=B.findIndex((b,k)=>!used.has(k)&&similar(a,b));if(j>=0){used.add(j);both.push(a)}else oa.push(a)});
  return{both,onlyA:oa,onlyB:B.filter((b,k)=>!used.has(k))};
}
const dedupe=L=>{const o=[];L.forEach(x=>{if(!o.some(y=>similar(x,y)))o.push(x)});return o};
function compareAI(g,m){
  if(!g.json||!m.json)return{unstructured:true};
  const a=g.json,b=m.json,dg=dxOf(a.primary_diagnosis),dm=dxOf(b.primary_diagnosis);
  const altHas=(x,id,other)=>x.alternative_diagnoses.some(t=>id?dxOf(t)===id:similar(t,other));
  let level;
  if(dg&&dm)level=dg===dm?'sepakat':(altHas(b,dg)||altHas(a,dm))?'sebagian':'beda';
  else level=sim(a.primary_diagnosis,b.primary_diagnosis)>=.6?'sepakat':(altHas(b,'',a.primary_diagnosis)||altHas(a,'',b.primary_diagnosis))?'sebagian':'beda';
  const sym=matchLists(a.visible_symptoms,b.visible_symptoms),act=matchLists(a.immediate_actions,b.immediate_actions);
  const conf=[];
  a.immediate_actions.forEach(x=>{if(b.avoid_actions.some(y=>similar(x,y)))conf.push(`Grok menyarankan “${x}”, tetapi Gemini menyarankan menghindari hal serupa.`)});
  b.immediate_actions.forEach(x=>{if(a.avoid_actions.some(y=>similar(x,y)))conf.push(`Gemini menyarankan “${x}”, tetapi Grok menyarankan menghindari hal serupa.`)});
  const kurang=(a.severity==='belum dapat ditentukan'&&b.severity==='belum dapat ditentukan')||(!a.primary_diagnosis&&!b.primary_diagnosis);
  const badge=kurang?['n','Data kurang']:level==='sepakat'?['g','Kedua AI sepakat']:level==='sebagian'?['y','Sebagian sepakat']:['o','Berbeda pendapat'];
  const score=(level==='sepakat'?1:level==='sebagian'?.5:0)+(a.severity===b.severity?1:0)+(sym.both.length?1:0)+(act.both.length?1:0)+(conf.length?0:1);
  return{level,badge,kurang,sym,act,conf,sevSame:a.severity===b.severity,alts:dedupe(a.alternative_diagnoses.concat(b.alternative_diagnoses,[a.primary_diagnosis,b.primary_diagnosis].filter(x=>x&&(level!=='sepakat')))),
    next:dedupe(a.missing_information.concat(b.missing_information,a.field_checks,b.field_checks)),score,max:5};
}
let AIS=null;
function aiInit(s){
  if(AIS&&AIS.sid===(s?s.id:''))return AIS;
  const w=s&&s.water.slice().sort(byDate).pop(),wx=s&&s.weather.slice().sort(byDate).pop();
  const fmt=l=>`${fds(l.tgl)}${s?' (HST '+hstOf(s,l.tgl)+')':''}: ${l.produk}${l.dosis?' '+l.dosis:''}${l.sasaran?' — sasaran '+l.sasaran:''}`;
  AIS={sid:s?s.id:'',photos:[],photoIds:[],air:w?w.kondisi:'',cuaca:wx?wx.cuaca:'',pupuk:s?s.logs.filter(l=>l.jenis==='Pupuk').sort(byDate).slice(-5).map(fmt).join('\n'):'',pest:s?s.logs.filter(l=>l.jenis!=='Pupuk').sort(byDate).slice(-5).map(fmt).join('\n'):'',
    sym:new Set(DXSEL),lain:'',sev:'belum',cat:'',snap:null,savedId:'',abort:{},res:{grok:blankRes(),gemini:blankRes()},cmp:null};
  return AIS;
}
const SEVN={belum:'Belum tahu',ringan:'Ringan',sedang:'Sedang',berat:'Berat'};
function aiInputText(s,A){
  const L=[],hst=s?diff(todayD(),parse(s.tanggal)):null;
  if(s){
    L.push(`Nama lahan: ${s.nama}`,`Varietas: ${s.varietas||'tidak diketahui'}`,`Luas: ${nf(s.luas)} m²`,`Metode tanam: ${s.metode==='tapin'?'tanam pindah':'tebar benih langsung'}`,`Jenis lahan: ${s.lahan==='irigasi'?'irigasi':'tadah hujan'}`,`Umur tanaman: HST ${hst} (fase: ${phase(hst,s)}; umur varietas ±${s.umur} hari)`);
    const o=s.obs.filter(x=>isDate(x.tgl)).sort(byDate).pop();
    if(o)L.push(`Pengamatan terakhir (${fds(o.tgl)}, HST ${hstOf(s,o.tgl)}): tinggi ${o.tinggi!=null&&o.tinggi!==''?o.tinggi+' cm':'-'}, anakan ${o.anakan!=null&&o.anakan!==''?o.anakan:'-'}, warna daun ${mapN(LEAF,o.warna)||'-'}, hama ${mapN(LVL4,o.hama)||'-'}, penyakit ${mapN(LVL4,o.penyakit)||'-'}`);
  }else L.push('Data lahan: belum diisi petani.');
  L.push(`Kondisi air: ${mapN(WCOND,A.air)||'tidak diketahui'}`,`Kondisi cuaca: ${A.cuaca||'tidak diketahui'}`,`Riwayat pupuk:\n${A.pupuk.trim()||'tidak ada catatan'}`,`Riwayat pestisida/penyemprotan:\n${A.pest.trim()||'tidak ada catatan'}`);
  const sy=[...A.sym].map(k=>SYMN[k]).filter(Boolean);if(A.lain.trim())sy.push(A.lain.trim());
  L.push(`Gejala yang dilihat petani: ${sy.join('; ')||'tidak dipilih'}`,`Tingkat keparahan menurut petani: ${SEVN[A.sev]||'belum tahu'}`,`Catatan petani: ${A.cat.trim()||'-'}`,`Jumlah foto terlampir: ${A.photos.length}`);
  return L.join('\n');
}
function aiMaxPhotos(){return Math.min(4,Math.max(1,+S.settings.ai.maxPhotos||3))}
async function aiRun(A,p){
  const r=A.res[p];Object.assign(r,blankRes(),{status:'running'});r.t0=Date.now();
  const ctl=new AbortController();A.abort[p]=ctl;if(A===AIS)renderAIPart();
  try{
    const out=await callProv(p,A.snap.text,A.snap.imgs,ctl);
    r.text=out.text;r.usage=out.usage;r.json=parseAI(out.text);r.parseErr=!r.json;r.status='ok';
    S.ai.counts[p]=(S.ai.counts[p]||0)+1;save();
  }catch(e){r.status='error';r.err=scrubAll(e&&e.message||e)}
  r.ms=Date.now()-r.t0;delete A.abort[p];
  A.cmp=(A.res.grok.status==='ok'&&A.res.gemini.status==='ok')?compareAI(A.res.grok,A.res.gemini):null;
  if(A===AIS)renderAIPart();
}
function aiStart(list,fresh){
  const s=cur(),A=AIS;if(!A)return;
  for(const p of list)if(!aiReady(p)){toast(`${PN[p]}: API belum dikonfigurasi (Menu → Pengaturan & AI)`);return}
  if(Object.keys(A.abort).length){toast('Analisis sedang berjalan');return}
  if(list.length>1&&S.settings.ai.confirmDual&&!confirm('Analisis ganda memanggil dua API sekaligus (Grok + Gemini) dan memakai kuota/biaya kedua provider.\nLanjutkan?'))return;
  const ns={text:aiInputText(s,A),imgs:A.photos.slice(0,aiMaxPhotos())};
  const same=A.snap&&A.snap.text===ns.text&&A.snap.imgs.length===ns.imgs.length&&A.snap.imgs.every((x,i)=>x===ns.imgs[i]);
  if(!same){A.snap=ns;['grok','gemini'].forEach(p=>{if(!list.includes(p))A.res[p]=blankRes()});A.cmp=null}
  if(A.savedId){A.savedId=''}
  if(list.length>1)list.forEach(p=>{A.res[p]=blankRes()});
  Promise.allSettled(list.map(p=>aiRun(A,p)));
}
function aiStatHTML(){
  return`<div class="row" style="margin-bottom:10px">${['grok','gemini'].map(p=>{const rd=aiReady(p),c=AICONN[p];return`<div class="card" style="margin:0;padding:10px"><b>${PN[p]}</b><div class="sm">${rd?badge('g','Siap'):badge('n','API belum dikonfigurasi')}</div><div class="mut sm">${esc(aiCfg(p).model)} · ${S.ai.counts[p]||0}× dipakai</div>${c.s==='ok'?`<div class="sm pos">✓ tes terakhir OK</div>`:''}</div>`}).join('')}</div>`;
}
function aiThumbs(){
  const A=AIS;
  return A.photos.map((d,i)=>`<div><img src="${d}" alt="foto ${i+1}"><button data-a="aiPhDel" data-i="${i}" aria-label="hapus foto">✕</button></div>`).join('');
}
function aiCard(j){
  const L=(t,a)=>a&&a.length?`<div class="kv"><b>${t}</b><ul class="l">${a.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:'';
  const T=(t,x)=>x?`<div class="kv"><b>${t}:</b> ${esc(x)}</div>`:'';
  const sc={ringan:'g',sedang:'y',berat:'o','belum dapat ditentukan':'n'}[j.severity]||'n';
  return`${T('Ringkasan',j.summary)}${L('Gejala yang teramati',j.visible_symptoms)}<div class="kv"><b>Dugaan utama:</b> ${esc(j.primary_diagnosis||'—')} ${badge(sc,'Keparahan: '+j.severity)}</div>${L('Dugaan alternatif',j.alternative_diagnoses)}${T('Tingkat keyakinan',j.confidence)}${T('Risiko jika dibiarkan',j.risk)}${L('Bukti pendukung',j.evidence)}${L('Informasi yang masih kurang',j.missing_information)}${L('Pemeriksaan di lapangan',j.field_checks)}${L('Tindakan awal yang aman',j.immediate_actions)}${L('Pencegahan',j.prevention)}${L('Hindari dulu',j.avoid_actions)}${T('Opsi kimia (tanpa dosis)',j.chemical_treatment)}<div class="mut sm">Selalu ikuti label resmi produk dan arahan penyuluh (PPL).</div>${T('Periksa ulang',j.follow_up)}`;
}
function provTab(p){
  const r=AIS.res[p];
  if(r.status==='idle')return`<div class="card empty"><div class="ic">🤖</div><b>${PN[p]} belum dijalankan</b><div style="margin-top:8px"><button class="btn sm" data-a="aiGo" data-w="${p}">Analisis ${PN[p]}</button></div></div>`;
  if(r.status==='running')return`<div class="card"><span class="spin"></span>${PN[p]} sedang menganalisis…<div style="margin-top:8px"><button class="btn del sm" data-a="aiCancel" data-p="${p}">Batalkan</button></div></div>`;
  if(r.status==='error')return`<div class="card"><h2>${PN[p]} ${badge('r','Analisis gagal')}</h2><div class="alert bad">${esc(r.err)}</div><button class="btn" data-a="aiGo" data-w="${p}" data-redo="1">↻ Ulangi ${PN[p]}</button></div>`;
  return`<div class="card"><h2>Hasil ${PN[p]} ${badge('g','Selesai')}</h2><div class="mut sm">${(r.ms/1000).toFixed(1)} dtk · model ${esc(aiCfg(p).model)}${r.usage&&(r.usage.in||r.usage.out)?` · token masuk ${nf(r.usage.in)} / keluar ${nf(r.usage.out)}`:''}</div>
   ${r.json?aiCard(r.json):`<div class="alert">Jawaban tidak berbentuk JSON yang valid, jadi ditampilkan apa adanya:</div><pre class="raw">${esc(r.text)}</pre>`}
   <button class="btn sec sm" style="margin-top:8px" data-a="aiGo" data-w="${p}" data-redo="1">↻ Analisis ${PN[p]} ulang</button></div>`;
}
const li=(a,e)=>a&&a.length?`<ul class="l">${a.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:`<div class="mut sm">${e||'—'}</div>`;
function cmpTab(){
  const A=AIS,g=A.res.grok,m=A.res.gemini;
  if(g.status!=='ok'||m.status!=='ok')return`<div class="card empty"><div class="ic">⚖️</div><b>Perbandingan butuh hasil dari kedua AI</b><div class="mut">Jalankan “Analisis Ganda”. Jika salah satu gagal, ulangi provider yang gagal — hasil yang berhasil tidak hilang.</div></div>`;
  const c=A.cmp;
  if(!c||c.unstructured)return`<div class="card"><div class="alert">Salah satu jawaban tidak berbentuk JSON terstruktur, jadi perbandingan otomatis tidak bisa dibuat. Bandingkan manual di tab Grok dan Gemini.</div></div>`;
  const a=g.json,b=m.json;
  return`<div class="card"><h2>${badge(c.badge[0],c.badge[1])}</h2>
  <div class="kv"><b>Diagnosis utama Grok:</b> ${esc(a.primary_diagnosis||'—')} <span class="mut">(keparahan ${esc(a.severity)})</span></div><div class="kv"><b>Diagnosis utama Gemini:</b> ${esc(b.primary_diagnosis||'—')} <span class="mut">(keparahan ${esc(b.severity)})</span></div>
  <div class="kv"><b>Keyakinan Grok:</b> ${esc(a.confidence||'—')}</div><div class="kv"><b>Keyakinan Gemini:</b> ${esc(b.confidence||'—')}</div>
  <div class="mut sm" style="margin-top:6px">Kesesuaian jawaban kedua AI: <b>${c.score} dari ${c.max} poin</b> (diagnosis utama, keparahan, gejala, tindakan, tanpa konflik). Ini ukuran kesamaan jawaban dua AI, <b>bukan</b> probabilitas penyakit.</div></div>
  <div class="card"><h2>✅ Kesimpulan yang disepakati</h2>${c.level!=='beda'&&!c.kurang?`<div class="kv"><b>Diagnosis:</b> ${c.level==='sepakat'?'sama-sama menduga '+esc(a.primary_diagnosis):'saling menyebut dugaan lain sebagai kemungkinan'}</div>`:''}${c.sevSame?`<div class="kv"><b>Keparahan:</b> sama-sama ${esc(a.severity)}</div>`:''}<div class="kv"><b>Gejala yang sama:</b></div>${li(c.sym.both,'Tidak ada gejala yang sama persis.')}<div class="kv"><b>Tindakan yang sejalan:</b></div>${li(c.act.both,'Belum ada tindakan yang sejalan.')}</div>
  <div class="card"><h2>↔️ Perbedaan pendapat</h2>${c.level==='beda'?`<div class="kv">Dugaan utama berbeda: Grok → ${esc(a.primary_diagnosis)}; Gemini → ${esc(b.primary_diagnosis)}.</div>`:''}${!c.sevSame?`<div class="kv">Keparahan berbeda: Grok ${esc(a.severity)}, Gemini ${esc(b.severity)}.</div>`:''}${c.conf.length?`<div class="kv"><b>Rekomendasi yang bertentangan (deteksi otomatis, cek sendiri):</b></div>${li(c.conf)}`:''}${c.sym.onlyA.length?`<div class="kv"><b>Gejala hanya di Grok:</b></div>${li(c.sym.onlyA)}`:''}${c.sym.onlyB.length?`<div class="kv"><b>Gejala hanya di Gemini:</b></div>${li(c.sym.onlyB)}`:''}${c.level!=='beda'&&c.sevSame&&!c.conf.length&&!c.sym.onlyA.length&&!c.sym.onlyB.length?'<div class="mut">Tidak ada perbedaan yang terdeteksi.</div>':''}</div>
  <div class="card"><h2>🔎 Kemungkinan penyebab</h2>${li(c.alts,'Tidak ada alternatif.')}<div class="mut sm">Daftar dugaan, bukan klaim bahwa penyakit sudah pasti.</div></div>
  <div class="card"><h2>🧭 Langkah terbaik saat ini</h2>${li(dedupe(a.immediate_actions.concat(b.immediate_actions)),'Belum ada tindakan awal.')}${a.avoid_actions.concat(b.avoid_actions).length?`<div class="kv"><b>Hindari dulu:</b></div>${li(dedupe(a.avoid_actions.concat(b.avoid_actions)))}`:''}</div>
  <div class="card"><h2>📋 Pemeriksaan berikutnya</h2>${li(c.next,'—')}</div>`;
}
function actTab(){
  const A=AIS,js=['grok','gemini'].map(p=>A.res[p].json).filter(Boolean);
  if(!js.length)return`<div class="card empty"><div class="ic">🧭</div><b>Belum ada tindakan</b><div class="mut">Tindakan muncul setelah analisis selesai.</div></div>`;
  const act=dedupe(js.flatMap(j=>j.immediate_actions)),avoid=dedupe(js.flatMap(j=>j.avoid_actions)),chk=dedupe(js.flatMap(j=>j.field_checks));
  return`<div class="card"><h2>Tindakan awal yang aman</h2>${li(act)}<h3>Pemeriksaan lapangan</h3>${li(chk)}<h3>Hindari dulu</h3>${li(avoid)}</div>
  <div class="card"><div class="btnrow"><button class="btn sec" data-a="aiJournal">📝 Tambahkan tindakan ke jurnal</button><button class="btn sec" data-a="aiRemind">🔔 Buat pengingat pemeriksaan</button></div></div>`;
}
function histTab(s){
  const D=s?s.diag.slice().sort((a,b)=>b.ts-a.ts):[];
  if(!D.length)return`<div class="card empty"><div class="ic">🕘</div><b>Belum ada riwayat</b><div class="mut">Tekan “Simpan diagnosis” untuk menyimpan hasil. Hasil lama tidak pernah ditimpa.</div></div>`;
  return D.map(d=>{
    const tg=d.type==='ai'?d.res.grok:null,tm=d.type==='ai'?d.res.gemini:null;
    return`<div class="card"><div class="li" style="border:0;padding:0"><div><b>${d.type==='ai'?'🤖 Analisa AI':'🔬 Diagnosa gejala'}</b> <span class="tag">${fds(d.tgl)}</span><span class="tag">HST ${d.hst}</span>
    ${d.type==='ai'?`<div class="kv"><b>Grok:</b> ${tg&&tg.json?esc(tg.json.primary_diagnosis):tg&&tg.status==='ok'?'(teks tanpa struktur)':'tidak ada hasil'}</div><div class="kv"><b>Gemini:</b> ${tm&&tm.json?esc(tm.json.primary_diagnosis):tm&&tm.status==='ok'?'(teks tanpa struktur)':'tidak ada hasil'}</div>${d.cmp&&d.cmp.badge?`<div>${badge(d.cmp.badge[0],d.cmp.badge[1])}</div>`:''}${(d.photos||[]).length?`<div class="thumbs">${d.photos.map(i=>`<div><img data-ph="${esc(i)}" alt="foto"></div>`).join('')}</div>`:''}`
    :`<div class="kv"><b>Gejala:</b> ${d.sel.map(k=>esc(SYMN[k]||k)).join(', ')}</div><div class="kv"><b>Kemungkinan:</b> ${d.hasil.map(h=>esc(h.n)).join(', ')}</div>`}
    ${d.tindakan?`<div class="kv"><b>Tindakan petani:</b> ${esc(d.tindakan)}</div>`:''}${d.lanjut?`<div class="kv"><b>Kondisi pemeriksaan berikutnya:</b> ${esc(d.lanjut)}</div>`:''}</div>
    <div class="r"><button class="ed" data-a="diagEdit" data-id="${d.id}" title="catat tindakan">✎</button><button class="x" data-a="diagDel" data-id="${d.id}">✕</button></div></div>
    ${d.type==='ai'?`<div class="btnrow" style="margin-top:8px"><button class="btn sec sm" data-a="diagOpen" data-id="${d.id}">Buka hasil</button></div>`:''}</div>`}).join('');
}
function resBody(s){
  const A=AIS,k=SUB.ai;
  const tabsH=tabs('ai',[['ringkasan','Ringkasan'],['grok','Hasil Grok'],['gemini','Hasil Gemini'],['banding','Perbandingan'],['tindakan','Tindakan'],['riwayat','Riwayat']]);
  let b='';
  if(k==='grok'||k==='gemini')b=provTab(k);
  else if(k==='banding')b=cmpTab();
  else if(k==='tindakan')b=actTab();
  else if(k==='riwayat')b=histTab(s);
  else{
    const g=A.res.grok,m=A.res.gemini,any=g.status!=='idle'||m.status!=='idle';
    if(!any)b=`<div class="card empty"><div class="ic">🔬</div><b>Belum ada hasil</b><div class="mut">Isi data di atas, lalu tekan salah satu tombol analisis.${aiReady('grok')||aiReady('gemini')?'':' API belum dikonfigurasi — atur di Menu → Pengaturan & AI.'}</div></div>`;
    else{
      const st=p=>{const r=A.res[p];return r.status==='running'?'<span class="spin"></span>berjalan…':r.status==='error'?badge('r','Analisis gagal'):r.status==='ok'?badge('g','Selesai'):badge('n','Belum dijalankan')};
      const pd=p=>{const r=A.res[p];return r.json?esc(r.json.primary_diagnosis||'—'):r.status==='ok'?'(jawaban tanpa struktur)':'—'};
      const sev=p=>{const j=A.res[p].json;return j?j.severity:'—'};
      const riskC=p=>{const j=A.res[p].json;return j?{ringan:'g',sedang:'y',berat:'o'}[j.severity]||'n':'n'};
      b=`<div class="card"><h2>Ringkasan ${A.cmp&&A.cmp.badge?badge(A.cmp.badge[0],A.cmp.badge[1]):''}</h2>
       ${['grok','gemini'].map(p=>`<div class="li"><div><b>${PN[p]}</b> ${st(p)}<div class="kv">Dugaan utama: ${pd(p)}</div>${A.res[p].json&&A.res[p].json.summary?`<div class="evd">${esc(A.res[p].json.summary)}</div>`:''}</div><div class="r">${badge(riskC(p),'Keparahan: '+sev(p))}</div></div>`).join('')}
       ${A.cmp&&A.cmp.badge?`<div class="mut sm" style="margin-top:6px">Lihat tab Perbandingan untuk detail. Hasil AI hanyalah bantuan awal, bukan diagnosis pasti.</div>`:''}</div>`;
    }
    b+=`<div class="card"><div class="btnrow"><button class="btn sec" data-a="aiAddPhoto">📷 Tambah foto</button><button class="btn sec" data-a="aiGo" data-w="dual" data-redo="1">↻ Analisis ulang (ganda)</button></div>
     <div class="btnrow"><button class="btn sec" data-a="aiSave">💾 Simpan diagnosis</button><button class="btn sec" data-a="aiPrint">🖨 Cetak / ekspor</button></div>
     <div class="btnrow"><button class="btn sec" data-a="aiJournal">📝 Tindakan ke jurnal</button><button class="btn sec" data-a="aiRemind">🔔 Pengingat periksa</button></div></div>`;
  }
  return tabsH+b;
}
function renderAIPart(){
  if(route!=='diag'||SUB.diag!=='ai'||!AIS)return;
  const a=$('#aiStat'),t=$('#aiThumbs'),r=$('#aiRes');
  if(a)a.innerHTML=aiStatHTML();if(t)t.innerHTML=aiThumbs();if(r){r.innerHTML=resBody(cur());hydratePhotos(r)}
  const busy=!!Object.keys(AIS.abort).length;document.querySelectorAll('[data-a=aiGo]').forEach(b=>{if(!b.dataset.redo)b.disabled=busy});
}
function vAI(s){
  const A=aiInit(s),hst=s?diff(todayD(),parse(s.tanggal)):null,mx=aiMaxPhotos();
  return`<div id="aiStat">${aiStatHTML()}</div>
  <div class="card"><h2>Data untuk dianalisis</h2>
  ${s?`<div class="kv"><b>Lahan:</b> ${esc(s.nama)} · ${esc(s.varietas||'varietas ?')} · HST ${hst} · fase ${esc(phase(hst,s))}</div><div class="mut sm">Data lahan, riwayat pupuk/obat, air, dan cuaca terisi otomatis dari aplikasi; boleh diubah.</div>`:'<div class="alert">Belum ada lahan — analisis tetap bisa, tetapi tanpa data lahan.</div>'}
  <label class="f">Foto daun / batang / akar / bulir / hama (maks ${mx})</label><div class="thumbs" id="aiThumbs">${aiThumbs()}</div>
  <input type="file" accept="image/*" multiple data-aiphoto><div class="mut sm">Foto dikecilkan otomatis (maks 1024 px) dan dikirim ke provider yang kamu pilih saat analisis.</div>
  <div class="row"><div><label class="f">Kondisi air</label><select data-ai="air">${opt(WCOND,1).map(o=>`<option value="${o[0]}" ${A.air===o[0]?'selected':''}>${o[1]}</option>`).join('')}</select></div><div><label class="f">Cuaca</label><select data-ai="cuaca">${[''].concat(CUACA).map(o=>`<option value="${o}" ${A.cuaca===o?'selected':''}>${o||'— tidak diisi —'}</option>`).join('')}</select></div></div>
  <label class="f">Gejala yang terlihat</label><div class="chips" id="aiSym">${SYM.map(([k,l])=>`<button class="chip ${A.sym.has(k)?'sel':''}" data-a="aiSym" data-k="${k}">${esc(l)}</button>`).join('')}</div>
  <label class="f">Gejala lain (tulis sendiri)</label><input data-ai="lain" value="${esc(A.lain)}">
  <label class="f">Tingkat keparahan menurut kamu</label><select data-ai="sev">${Object.entries(SEVN).map(([k,v])=>`<option value="${k}" ${A.sev===k?'selected':''}>${v}</option>`).join('')}</select>
  <label class="f">Riwayat pupuk</label><textarea data-ai="pupuk" rows="3">${esc(A.pupuk)}</textarea>
  <label class="f">Riwayat pestisida / penyemprotan</label><textarea data-ai="pest" rows="3">${esc(A.pest)}</textarea>
  <label class="f">Catatan tambahan</label><textarea data-ai="cat" rows="2">${esc(A.cat)}</textarea></div>
  <div class="btnrow"><button class="btn" data-a="aiGo" data-w="grok">Analisis Grok</button><button class="btn" data-a="aiGo" data-w="gemini">Analisis Gemini</button></div>
  <button class="btn" data-a="aiGo" data-w="dual" style="background:linear-gradient(135deg,#1b5e20,#00695c)">⚡ ANALISIS GANDA GROK + GEMINI</button>
  <div class="mut sm" style="margin:6px 0 12px">Biaya mengikuti tarif provider dan model yang digunakan. Ganda = kedua API dipanggil bersamaan dengan data & foto yang sama.</div>
  <div id="aiRes">${resBody(s)}</div>`;
}
async function aiSave(){
  const s=cur(),A=AIS;if(!s||!A)return toast('Buat lahan dulu untuk menyimpan riwayat');
  if(A.res.grok.status!=='ok'&&A.res.gemini.status!=='ok')return toast('Belum ada hasil yang berhasil untuk disimpan');
  if(A.savedId)return toast('Hasil ini sudah disimpan');
  const ids=[];
  try{for(let i=0;i<A.snap.imgs.length;i++){const id=uid();await putPhoto(id,A.snap.imgs[i]);ids.push(id)}}catch(e){toast('Foto gagal disimpan: '+e.message)}
  const cl=r=>({status:r.status,err:r.err,text:r.status==='ok'?r.text:'',json:r.json,ms:r.ms,usage:r.usage});
  const rec={id:uid(),ts:Date.now(),tgl:iso(todayD()),hst:diff(todayD(),parse(s.tanggal)),type:'ai',input:A.snap.text,photos:ids,res:{grok:cl(A.res.grok),gemini:cl(A.res.gemini)},cmp:A.cmp&&!A.cmp.unstructured?JSON.parse(JSON.stringify(A.cmp)):null,tindakan:'',lanjut:''};
  s.diag.push(rec);A.savedId=rec.id;save();toast('Diagnosis disimpan ke riwayat');renderAIPart();
}
function vAIPrint(){
  const s=cur(),A=AIS;if(!A)return pageHead('Hasil analisis','diag')+'<div class="card">Tidak ada hasil.</div>';
  const blk=p=>{const r=A.res[p];return`<div class="card"><h2>${PN[p]}</h2>${r.status==='ok'?(r.json?aiCard(r.json):`<pre class="raw">${esc(r.text)}</pre>`):`<div class="mut">${r.status==='error'?'Gagal: '+esc(r.err):'Tidak dijalankan'}</div>`}</div>`};
  return`<div class="noprint">${pageHead('Cetak hasil analisis','diag')}<button class="btn" data-a="print">🖨 Cetak / simpan PDF</button></div>
  <div class="card"><h2>Hasil Analisa AI — ${esc(s?s.nama:'')}</h2><div class="mut sm">${fd(new Date())} · ${esc(A.snap?A.snap.text.split('\n').slice(0,6).join(' | '):'')}</div><div class="alert">Hasil AI adalah bantuan awal, bukan diagnosis pasti. Ikuti label produk dan arahan PPL.</div></div>${blk('grok')}${blk('gemini')}${A.cmp&&!A.cmp.unstructured?`<div class="card"><h2>Perbandingan</h2>${badge(A.cmp.badge[0],A.cmp.badge[1])}<div class="mut sm">Kesesuaian jawaban ${A.cmp.score}/${A.cmp.max} (bukan probabilitas penyakit).</div></div>`:''}`;
}

/* =====================================================================
   CUACA
   ===================================================================== */
async function wxFetch(s){
  const L=s.loc,la=num(L.lat),lo=num(L.lon);
  if(la==null||lo==null)return toast('Isi koordinat lahan dulu (atau cari / pakai GPS)');
  const ctl=new AbortController();
  try{
    const j=await httpJSON(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,weather_code&daily=precipitation_sum,precipitation_probability_max,temperature_2m_max,temperature_2m_min,wind_speed_10m_max,sunrise,sunset&timezone=auto&forecast_days=7`,{},20,ctl);
    S.wx[s.id]={ts:Date.now(),cur:j.current,daily:j.daily,cu:j.current_units,du:j.daily_units};save();render();toast('Prakiraan diperbarui');
  }catch(e){toast('Gagal mengambil prakiraan: '+e.message)}
}
function wxWarn(w,s){
  const d=w.daily,o=[];if(!d||!d.time)return o;
  const n=d.time.length,P=i=>d.precipitation_probability_max?+d.precipitation_probability_max[i]||0:0,R=i=>+d.precipitation_sum[i]||0;
  const p2=Math.max(P(0),n>1?P(1):0),r2=R(0)+(n>1?R(1):0);
  if(p2>=60||r2>=5)o.push(['',`🌧 Hujan diperkirakan 2 hari ke depan (peluang maks ${p2}%, ±${nf(r1(r2),1)} mm). Pertimbangkan waktu pemupukan atau penyemprotan agar tidak terbilas hujan.`]);
  else if(p2>=30)o.push(['',`🌦 Ada risiko hujan (peluang ${p2}%). Periksa kondisi sebelum menyemprot.`]);
  d.time.forEach((t,i)=>{if(R(i)>=50)o.push(['bad',`⛈ Hujan lebat diperkirakan ${fds(t)} (±${nf(r1(R(i)),0)} mm). Periksa saluran pembuangan dan pematang.`])});
  const tot=sum(d.time.map((t,i)=>R(i)));
  if(tot<5)o.push(['',`☀ Cuaca cenderung kering sepekan ini (total ±${nf(r1(tot),1)} mm). Periksa kebutuhan air${s&&s.lahan!=='irigasi'?' — lahan tadah hujan, siapkan pompa/sumur':''}.`]);
  if(d.wind_speed_10m_max&&Math.max(...d.wind_speed_10m_max.map(Number))>=40)o.push(['',`💨 Angin kencang diperkirakan (hingga ${Math.round(Math.max(...d.wind_speed_10m_max.map(Number)))} km/jam). Tunda penyemprotan; waspada tanaman rebah.`]);
  return o;
}
function openLocForm(){
  const s=cur();if(!s)return;
  formSheet({title:'Lokasi lahan',values:s.loc,intro:'Isi manual. Koordinat dibutuhkan untuk prakiraan otomatis.',fields:[
    {n:'desa',l:'Desa / kelurahan',t:'text',half:1},{n:'kec',l:'Kecamatan',t:'text',half:1},{n:'kab',l:'Kabupaten / kota',t:'text',half:1},{n:'prov',l:'Provinsi',t:'text',half:1},
    {n:'lat',l:'Lintang (latitude), mis. -7.81',t:'number',min:-90,max:90,half:1},{n:'lon',l:'Bujur (longitude), mis. 112.01',t:'number',min:-180,max:180,half:1}],
    buttons:[{a:'geoSearch',l:'🔎 Cari koordinat dari nama (internet)'},{a:'geoGps',l:'📍 Pakai lokasi GPS HP'}],
    onSave:x=>{s.loc={desa:x.desa,kec:x.kec,kab:x.kab,prov:x.prov,lat:x.lat,lon:x.lon};save();render();toast('Lokasi disimpan')}});
}
function formLoc(){const f=$('#sform');return f?{desa:f.elements.desa.value,kec:f.elements.kec.value,kab:f.elements.kab.value,prov:f.elements.prov.value}:{}}
async function geoSearch(){
  const L=formLoc(),q=[L.desa,L.kec,L.kab].find(x=>x&&x.trim());if(!q)return toast('Isi nama desa/kecamatan/kabupaten dulu');
  try{
    const j=await httpJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q.trim())}&count=6&language=id&countryCode=ID&format=json`,{},15,new AbortController());
    const r=j.results||[];if(!r.length)return toast('Nama tidak ditemukan. Coba nama kecamatan/kabupaten, atau pakai GPS.');
    GEO=r;const box=document.createElement('div');box.id='geoBox';box.innerHTML='<h3>Pilih lokasi</h3>'+r.map((x,i)=>`<button type="button" class="btn sec" data-a="geoPick" data-i="${i}">${esc(x.name)}${x.admin2?', '+esc(x.admin2):''}${x.admin1?', '+esc(x.admin1):''} (${x.latitude.toFixed(3)}, ${x.longitude.toFixed(3)})</button>`).join('');
    const old=$('#geoBox');if(old)old.remove();$('#sform').appendChild(box);
  }catch(e){toast('Gagal mencari: '+e.message)}
}
let GEO=[];
function geoGps(){
  if(!navigator.geolocation)return toast('Browser tidak mendukung GPS');
  navigator.geolocation.getCurrentPosition(p=>{const f=$('#sform');if(f){f.elements.lat.value=p.coords.latitude.toFixed(5);f.elements.lon.value=p.coords.longitude.toFixed(5);toast('Koordinat terisi dari GPS')}},e=>toast('GPS ditolak/gagal: '+e.message),{timeout:15000,maximumAge:60000});
}
function vWx(s){
  const w=S.wx[s.id],L=s.loc,has=num(L.lat)!=null&&num(L.lon)!=null,wl=s.weather.slice().sort(byDate).reverse();
  let fc='';
  if(w&&w.daily){
    const d=w.daily,warn=wxWarn(w,s),c=w.cur||{};
    fc=`${warn.map(a=>`<div class="alert ${a[0]}">${a[1]}</div>`).join('')}<div class="card"><h2>Sekarang</h2><div class="sum"><div>Suhu<b>${c.temperature_2m!=null?c.temperature_2m+'°C':'—'}</b></div><div>Kelembapan<b>${c.relative_humidity_2m!=null?c.relative_humidity_2m+'%':'—'}</b></div><div>Angin<b>${c.wind_speed_10m!=null?c.wind_speed_10m+' km/j':'—'}</b></div><div>Hujan saat ini<b>${c.precipitation!=null?c.precipitation+' mm':'—'}</b></div></div>
     <div class="mut sm" style="margin-top:6px">Diambil ${new Date(w.ts).toLocaleString('id-ID')} dari Open-Meteo (data model, bukan pengukuran di sawahmu).</div></div>
     <div class="card"><h2>Prakiraan 7 hari</h2><div class="tw"><table><tr><th>Tanggal</th><th class="n">Hujan (mm)</th><th class="n">Peluang</th><th class="n">Suhu</th><th class="n">Angin maks</th></tr>${d.time.map((t,i)=>`<tr><td>${fds(t)}</td><td class="n">${nf(r1(+d.precipitation_sum[i]||0),1)}</td><td class="n">${d.precipitation_probability_max?d.precipitation_probability_max[i]+'%':'—'}</td><td class="n">${Math.round(d.temperature_2m_min[i])}–${Math.round(d.temperature_2m_max[i])}°</td><td class="n">${Math.round(d.wind_speed_10m_max[i])} km/j</td></tr>`).join('')}</table></div>
     <div class="mut sm" style="margin-top:6px">Peringatan di atas memakai ambang sederhana milik aplikasi (mis. hujan ≥50 mm/hari). Ini <b>bukan</b> peringatan resmi — cek BMKG (bmkg.go.id) untuk cuaca ekstrem.</div></div>`;
  }
  return pageHead('🌦 Cuaca Lahan')+`<div class="card"><h2>Lokasi</h2>${L.desa||L.kec||L.kab||L.prov?`<div>${[L.desa,L.kec,L.kab,L.prov].filter(Boolean).map(esc).join(', ')}</div>`:'<div class="mut">Lokasi belum diisi.</div>'}<div class="mut sm">${has?`Koordinat: ${L.lat}, ${L.lon}`:'Koordinat belum diisi.'}</div>
  <div class="btnrow"><button class="btn sec" data-a="locEdit">📍 ${has?'Ubah':'Isi'} lokasi</button><button class="btn" data-a="wxGet" ${has?'':'disabled'}>☁ Ambil prakiraan</button></div>
  <div class="mut sm" style="margin-top:6px">Prakiraan otomatis butuh internet dan memakai layanan gratis Open-Meteo (tanpa API key, untuk penggunaan non-komersial). Tanpa internet, pakai catatan cuaca manual di bawah.</div></div>
  ${fc||(has?'<div class="card mut">Belum ada prakiraan. Tekan “Ambil prakiraan”.</div>':'')}
  <div class="card"><h2>Catatan cuaca manual</h2><button class="btn sec" data-a="wxLog" style="margin:0 0 8px">＋ Catat cuaca hari ini</button>${wl.length?wl.slice(0,20).map(x=>`<div class="li"><div><b>${esc(x.cuaca)}</b><div class="mut">${fds(x.tgl)} · HST ${hstOf(s,x.tgl)}${x.mm!=null&&x.mm!==''?' · '+nf(x.mm,1)+' mm':''}${x.suhu!=null&&x.suhu!==''?' · '+x.suhu+'°C':''}</div>${x.cat?`<div class="evd">${esc(x.cat)}</div>`:''}</div><div class="r"><button class="ed" data-a="edit" data-k="wxlog" data-id="${x.id}">✎</button><button class="x" data-a="del" data-k="wxlog" data-id="${x.id}">✕</button></div></div>`).join(''):'<div class="mut">Belum ada catatan.</div>'}</div>`;
}

/* =====================================================================
   PENGINGAT (internal; berjalan saat aplikasi terbuka)
   ===================================================================== */
const JENIS_REM=['Pemupukan','Penyemprotan','Pengamatan tanaman','Penyiangan','Pengairan','Pemeriksaan hama','Panen','Pembelian stok','Lainnya'];
const dueAt=r=>new Date(r.tgl+'T'+(r.jam||'00:00')+':00');
function dueReminders(){
  const now=new Date(),T=todayD();
  return S.reminders.filter(r=>!r.done&&isDate(r.tgl)&&dueAt(r)<=now).map(r=>({judul:r.judul,tgl:r.tgl,jam:r.jam,late:parse(r.tgl)<T,id:r.id}));
}
function sysNotify(t,b){
  if(!('Notification' in window)||Notification.permission!=='granted')return false;
  try{
    if(navigator.serviceWorker&&navigator.serviceWorker.controller){navigator.serviceWorker.ready.then(r=>r.showNotification(t,{body:b,tag:t,icon:'icon-192.png',badge:'icon-192.png'}));return true}
    new Notification(t,{body:b,tag:t});return true}
  catch(e){try{if(navigator.serviceWorker)navigator.serviceWorker.ready.then(r=>r.showNotification(t,{body:b}));}catch(_){}return false}
}
function checkReminders(){
  const now=Date.now();let ch=false;
  S.reminders.forEach(r=>{
    if(r.done||!isDate(r.tgl))return;
    const d=dueAt(r).getTime();
    if(d<=now&&(!r.lastFired||r.lastFired<d)){r.lastFired=now;ch=true;toast('🔔 '+r.judul);sysNotify('Petani Milenial — '+r.judul,r.jenis+(r.jam?' · '+r.jam:''));safe(()=>navigator.vibrate&&navigator.vibrate(200))}
  });
  const n=S.settings.notif,T=iso(todayD()),s=cur();
  if(n.digest&&n.lastDigest!==T&&new Date().getHours()>=(+n.hour||6)&&s){
    const k=events(s).filter(e=>e.date.getTime()===todayD().getTime()&&!s.done[e.id]).length;
    n.lastDigest=T;ch=true;const m=k?`${k} tugas hari ini di ${s.nama}`:`Tidak ada tugas terjadwal hari ini di ${s.nama}`;toast('📅 '+m);sysNotify('Petani Milenial',m);
  }
  if(ch){save();if(['home','rem'].includes(route))render()}
}
function openRemForm(id,preset){
  const old=id?S.reminders.find(x=>x.id===id):null;
  formSheet({title:old?'Ubah pengingat':'Pengingat baru',values:old||Object.assign({tgl:iso(todayD()),jenis:'Pengamatan tanaman',ulang:'none'},preset||{}),fields:[
    {n:'judul',l:'Judul',t:'text',req:1,ph:'mis. Pupuk susulan petak depan'},{n:'jenis',l:'Jenis',t:'select',opts:JENIS_REM},
    {n:'tgl',l:'Tanggal',t:'date',req:1,half:1},{n:'jam',l:'Jam',t:'time',half:1},
    {n:'ulang',l:'Ulangi',t:'select',opts:[['none','Tidak diulang'],['daily','Setiap hari'],['weekly','Setiap minggu']]}],
    onSave:x=>{if(old){Object.assign(old,x);old.lastFired=0}else S.reminders.push({id:uid(),judul:x.judul,jenis:x.jenis,tgl:x.tgl,jam:x.jam,ulang:x.ulang,done:false,lastFired:0,sid:S.active});save();render();toast('Pengingat disimpan');checkReminders()}});
}
function vRem(){
  const perm=('Notification' in window)?Notification.permission:'unsupported',n=S.settings.notif,now=new Date();
  const R=S.reminders.slice().sort((a,b)=>dueAt(a)-dueAt(b)),act=R.filter(r=>!r.done),dn=R.filter(r=>r.done);
  const item=r=>{const late=!r.done&&dueAt(r)<=now;return`<div class="li"><div><b>${esc(r.judul)}</b> ${late?badge('o','jatuh tempo'):''}<div class="mut">${esc(r.jenis)} · ${fds(r.tgl)}${r.jam?' '+r.jam:''}${r.ulang&&r.ulang!=='none'?' · ulang '+(r.ulang==='daily'?'harian':'mingguan'):''}</div></div><div class="r">${r.done?'':`<button class="ed" data-a="remDone" data-id="${r.id}" title="selesai">✓</button>`}<button class="ed" data-a="remEdit" data-id="${r.id}">✎</button><button class="x" data-a="remDel" data-id="${r.id}">✕</button></div></div>`};
  return pageHead('🔔 Pengingat')+`<div class="card"><h2>Notifikasi</h2><div class="kv"><b>Izin notifikasi browser:</b> ${perm==='granted'?badge('g','Diizinkan'):perm==='denied'?badge('r','Ditolak (ubah di pengaturan browser)'):perm==='unsupported'?badge('n','Tidak didukung'):badge('y','Belum diminta')}</div>
  ${perm==='default'?'<button class="btn sec" data-a="notifAsk">Izinkan notifikasi</button>':''}
  <div class="alert" style="margin-top:8px"><b>Keterbatasan:</b> aplikasi HTML ini tidak punya server, jadi pengingat hanya berbunyi saat halaman ini <b>sedang terbuka</b> (termasuk di latar belakang tab, tergantung browser). Saat aplikasi ditutup tidak ada notifikasi. Beberapa browser HP (mis. Chrome Android) juga membatasi notifikasi sistem untuk halaman biasa — pengingat tetap tampil di dalam aplikasi (banner di Beranda).</div>
  <label class="ck"><input type="checkbox" data-a="digestTog" ${n.digest?'checked':''}> Ringkasan tugas harian saat aplikasi dibuka setelah jam</label><div class="row"><select data-a="digestHour">${Array.from({length:24},(_, i)=>`<option value="${i}" ${+n.hour===i?'selected':''}>${pad(i)}:00</option>`).join('')}</select><div></div></div></div>
  <button class="btn" data-a="remNew" style="margin:0 0 10px">＋ Pengingat baru</button>
  ${act.length?`<div class="card"><h2>Aktif (${act.length})</h2>${act.map(item).join('')}</div>`:emptyCard('🔔','Belum ada pengingat','Buat pengingat untuk pemupukan, penyemprotan, pengamatan, panen, atau pembelian stok.','')}
  ${dn.length?`<div class="card"><h2>Selesai (${dn.length})</h2>${dn.slice(-10).reverse().map(item).join('')}<button class="btn del sm" data-a="remClear" style="margin-top:8px">Hapus semua yang selesai</button></div>`:''}`;
}

/* =====================================================================
   LAPORAN (cetak / simpan PDF lewat fitur print browser)
   ===================================================================== */
const REPS=[['semua','Semua'],['biaya','Biaya'],['pupuk','Pemupukan'],['semprot','Penyemprotan'],['tumbuh','Perkembangan tanaman'],['panen','Hasil panen'],['laba','Laba / rugi']];
function tbl(h,rows,empty){return rows.length?`<div class="tw"><table><tr>${h.map(x=>`<th ${x[1]?'class="n"':''}>${x[0]}</th>`).join('')}</tr>${rows.map(r=>`<tr>${r.map((c,i)=>`<td ${h[i][1]?'class="n"':''}>${c}</td>`).join('')}</tr>`).join('')}</table></div>`:`<div class="mut">${empty}</div>`}
function repPart(s,k){
  const t=totals(s),lg=(f)=>s.logs.filter(f).sort(byDate);
  if(k==='biaya'){
    const rows=lg(l=>+l.biaya).map(l=>[fds(l.tgl),esc(l.jenis+': '+l.produk),rp(+l.biaya)]).concat(s.costs.slice().sort(byDate).map(c=>[fds(c.tgl),esc(c.kat+(c.ket?': '+c.ket:'')),rp(+c.jumlah)]));
    return`<div class="card"><h2>Laporan Biaya</h2>${tbl([['Tanggal'],['Uraian'],['Jumlah',1]],rows,'Belum ada biaya.')}<h3>Per kategori</h3>${tbl([['Kategori'],['Jumlah',1]],Object.entries(t.cat).sort((a,b)=>b[1]-a[1]).map(([k,v])=>[esc(k),rp(v)]).concat([['<b>Total</b>','<b>'+rp(t.biaya)+'</b>']]),'—')}</div>`;
  }
  if(k==='pupuk')return`<div class="card"><h2>Laporan Pemupukan</h2>${tbl([['Tanggal'],['HST',1],['Pupuk'],['Dosis'],['Biaya',1]],lg(l=>l.jenis==='Pupuk').map(l=>[fds(l.tgl),hstOf(s,l.tgl),esc(l.produk),esc(l.dosis||'-'),l.biaya?rp(+l.biaya):'-']),'Belum ada catatan pemupukan.')}</div>`;
  if(k==='semprot')return`<div class="card"><h2>Laporan Penyemprotan</h2>${tbl([['Tanggal'],['HST',1],['Jenis'],['Produk'],['Dosis'],['Sasaran'],['Biaya',1]],lg(l=>l.jenis!=='Pupuk').map(l=>[fds(l.tgl),hstOf(s,l.tgl),esc(l.jenis),esc(l.produk),esc(l.dosis||'-'),esc(l.sasaran||'-'),l.biaya?rp(+l.biaya):'-']),'Belum ada catatan penyemprotan.')}</div>`;
  if(k==='tumbuh')return`<div class="card"><h2>Laporan Perkembangan Tanaman</h2>${tbl([['Tanggal'],['HST',1],['Tinggi (cm)',1],['Anakan',1],['Produktif',1],['Kondisi'],['Hama'],['Penyakit'],['Catatan']],s.obs.slice().sort(byDate).map(o=>[fds(o.tgl),hstOf(s,o.tgl),o.tinggi!=null&&o.tinggi!==''?nf(o.tinggi,1):'-',o.anakan!=null&&o.anakan!==''?o.anakan:'-',o.produktif!=null&&o.produktif!==''?o.produktif:'-',esc(mapN(COND3,o.kondisi)||'-'),esc(mapN(LVL4,o.hama)||'-'),esc(mapN(LVL4,o.penyakit)||'-'),esc(o.cat||'')]),'Belum ada pengamatan.')}</div>`;
  if(k==='panen')return`<div class="card"><h2>Laporan Hasil Panen</h2>${t.kg?`<div class="sum"><div>Hasil<b>${nf(t.kg)} kg</b></div><div>Harga/kg<b>${rp(t.hg)}</b></div><div>Produktivitas<b>${nf(r1(t.kgha/1000),1)} ton/ha</b></div><div>Pendapatan<b>${rp(t.inc)}</b></div></div>`:'<div class="mut">Hasil panen belum diisi.</div>'}</div>`;
  if(k==='laba')return`<div class="card"><h2>Laporan Laba / Rugi</h2>${tbl([['Pos'],['Jumlah',1]],[['Pendapatan',rp(t.inc)],['Total biaya',rp(t.biaya)],['<b>Laba / rugi</b>','<b>'+rp(t.laba)+'</b>'],['Biaya per kg',t.kg?rp(t.perkg):'-']],'—')}${t.inc?'':'<div class="mut sm">Pendapatan belum terhitung karena hasil panen/harga belum diisi.</div>'}</div>`;
  return'';
}
function repHTML(s,k){
  const head=`<div class="card"><h2>Petani Milenial — ${esc(s.nama)}</h2><div class="mut sm">${esc(s.varietas||'Padi')} · ${nf(s.luas)} m² · tanam ${fds(s.tanggal)} · ${s.lahan==='irigasi'?'irigasi':'tadah hujan'} · dicetak ${fd(new Date())}</div></div>`;
  return head+(k==='semua'?['biaya','pupuk','semprot','tumbuh','panen','laba'].map(x=>repPart(s,x)).join(''):repPart(s,k));
}
function vRep(s){
  if(!SUB.rep)SUB.rep='semua';
  return`<div class="noprint">${pageHead('📄 Laporan')}${tabs('rep',REPS)}<button class="btn" data-a="print">🖨 Cetak / simpan sebagai PDF</button><div class="mut sm" style="margin:6px 0 12px">Di dialog cetak browser, pilih “Simpan sebagai PDF”.</div></div>${repHTML(s,SUB.rep)}`;
}

/* =====================================================================
   PENGATURAN, BACKUP, IMPOR
   ===================================================================== */
function download(name,text,type){const b=new Blob([text],{type:type||'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)}
function photoIds(){const ids=new Set();S.seasons.forEach(s=>{s.obs.forEach(o=>o.foto&&ids.add(o.foto));s.jurnal.forEach(o=>o.foto&&ids.add(o.foto));s.diag.forEach(d=>(d.photos||[]).forEach(i=>ids.add(i)))});return[...ids]}
async function exportData(withPhotos){
  const out=JSON.parse(JSON.stringify(S));out.app='pono-tani';out.exportedAt=new Date().toISOString();out.catatan='API key tidak pernah disertakan dalam backup.';
  if(withPhotos){out.photos={};for(const id of photoIds()){const d=await getPhoto(id).catch(()=>null);if(d)out.photos[id]=d}}
  download(`petani-milenial-backup-${iso(todayD())}${withPhotos?'-foto':''}.json`,JSON.stringify(out));
  toast('Backup diunduh'+(withPhotos?' (dengan foto)':''));
}
let IMP=null;
function importFile(file){
  const r=new FileReader();
  r.onerror=()=>toast('Gagal membaca file');
  r.onload=()=>{
    let d;try{d=JSON.parse(r.result)}catch(e){return toast('File bukan JSON yang valid')}
    if(!d||!Array.isArray(d.seasons))return toast('Bukan file backup Petani Milenial / Pono Tani (tidak ada data lahan)');
    IMP=d;
    const ph=d.photos?Object.keys(d.photos).length:0;
    openInfo(`<h2>Impor backup</h2><div class="kv">Berisi <b>${d.seasons.length}</b> lahan/musim, <b>${(d.stock||[]).length}</b> barang stok${ph?`, <b>${ph}</b> foto`:''}.</div>
     <button class="btn" data-a="impMerge">Gabungkan (data sekarang tetap ada)</button><button class="btn del" data-a="impReplace">Ganti semua data sekarang</button><div class="mut sm" style="margin-top:6px">“Ganti semua” menyimpan salinan data sekarang lebih dulu di penyimpanan browser, tetapi sebaiknya ekspor backup dulu.</div>`);
  };
  r.readAsText(file);
}
async function importApply(mode){
  const d=IMP;if(!d)return;IMP=null;
  try{
    if(d.settings&&d.settings.ai)['grok','gemini'].forEach(p=>{if(d.settings.ai[p]){delete d.settings.ai[p].key;delete d.settings.ai[p].apiKey}});
    if(d.photos)for(const id of Object.keys(d.photos))if(typeof d.photos[id]==='string'&&d.photos[id].startsWith('data:image/'))await putPhoto(id,d.photos[id]).catch(()=>{});
    const nd=mig(d);
    if(mode==='replace'){safe(()=>localStorage.setItem(PREV,JSON.stringify(S)));const keep=S.settings;S=nd;if(!d.settings)S.settings=keep}
    else{
      ['seasons','stock','stockLog','calcs','reminders'].forEach(k=>nd[k].forEach(x=>{if(!S[k].some(y=>y.id===x.id))S[k].push(x)}));
      if(!S.active&&S.seasons[0])S.active=S.seasons[0].id;
    }
    if(!S.seasons.find(x=>x.id===S.active))S.active=S.seasons[0]?S.seasons[0].id:null;
    AIS=null;CALC=null;save();closeSheet();render();toast('Impor berhasil');
  }catch(e){toast('Impor gagal: '+e.message)}
}
function aiProvSet(p){
  const c=aiCfg(p),st=AICONN[p],has=!!KEYS[p],px=proxyOf(p);
  const stBadge=px?badge('g','Memakai proxy'):has?(st.s==='ok'?badge('g','Terhubung'):st.s==='err'?badge('r','Gagal'):st.s==='testing'?badge('y','Menguji…'):badge('y','Key tersimpan, belum dites')):badge('n','API belum dikonfigurasi');
  return`<div class="card"><h2>${PN[p]} ${p==='grok'?'(xAI)':'(Google)'} ${stBadge}</h2>
  ${st.msg?`<div class="alert ${st.s==='err'?'bad':'ok'}">${esc(st.msg)}</div>`:''}
  <label class="f">API key ${has?'(sudah tersimpan — tidak ditampilkan lagi)':''}</label>
  <input type="password" id="key_${p}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${has?'ketik key baru untuk mengganti':'tempel API key di sini'}">
  <label class="ck"><input type="checkbox" id="keep_${p}" ${KEYSTORED[p]?'checked':''}> Simpan key di perangkat ini (localStorage)</label>
  <div class="btnrow"><button class="btn sec" data-a="keySave" data-p="${p}">${has?'Ganti key':'Simpan key'}</button>${has?`<button class="btn del" data-a="keyDel" data-p="${p}">Hapus key</button>`:''}</div>
  <div class="row"><div><label class="f">Model ID</label><input data-aic="${p}.model" value="${esc(c.model)}"></div><div><label class="f">Timeout (detik)</label><input data-aic="${p}.timeout" inputmode="numeric" value="${esc(c.timeout)}"></div></div>
  <label class="f">URL proxy (opsional)</label><input data-aic="${p}.proxy" value="${esc(c.proxy)}" placeholder="https://nama-worker.workers.dev">
  <button class="btn" data-a="aiTest" data-p="${p}">🔌 Tes koneksi</button>
  <div class="mut sm" style="margin-top:6px">${p==='grok'?'Memakai Responses API xAI (POST /v1/responses). Pilih model yang mendukung gambar; tes koneksi akan memeriksanya.':'Memakai generateContent Gemini. Ganti Model ID bila model lama dihentikan (mis. ke versi flash terbaru).'}</div></div>`;
}
function vSet(){
  const n=S.ai.counts;
  return pageHead('⚙️ Pengaturan & AI')+`<div class="card"><h2>Tampilan</h2><label class="mut sm">Model tampilan</label><select data-a="modeSel" style="margin-bottom:8px"><option value="mudah" ${EZ()?'selected':''}>Mudah (bahasa sehari-hari)</option><option value="lengkap" ${EZ()?'':'selected'}>Lengkap (grafik, kalkulator, AI)</option></select><label class="mut sm">Warna</label><select data-a="theme">${[['auto','Ikuti pengaturan HP'],['light','Terang'],['dark','Gelap']].map(o=>`<option value="${o[0]}" ${S.settings.theme===o[0]?'selected':''}>${o[1]}</option>`).join('')}</select></div>
  <h3 class="sec">Analisa AI (Grok + Gemini)</h3>
  <div class="alert"><b>Keamanan API key.</b> Aplikasi ini tidak punya server, jadi key dipakai langsung dari browser kamu ke provider resminya (xAI / Google) dan tidak dikirim ke pihak lain. Key <b>tidak</b> ditulis di file HTML, <b>tidak</b> ikut backup, tidak masuk log. Pilihan paling aman: biarkan <b>tidak</b> dicentang “Simpan di perangkat” — key hidup di memori dan hilang saat halaman ditutup. Bila dicentang, key tersimpan di localStorage browser <b>tanpa enkripsi</b> dan bisa dibaca orang yang memegang HP ini atau skrip berbahaya. Untuk penyimpanan yang benar-benar aman, pakai proxy (di bawah).</div>
  ${aiProvSet('grok')}${aiProvSet('gemini')}
  <div class="card"><h2>Penggunaan & biaya</h2><label class="ck"><input type="checkbox" data-a="confirmDual" ${S.settings.ai.confirmDual?'checked':''}> Minta konfirmasi sebelum analisis ganda</label>
  <label class="f">Maks foto per analisis (1–4)</label><input data-aic="maxPhotos" inputmode="numeric" value="${esc(S.settings.ai.maxPhotos)}">
  <div class="kv" style="margin-top:8px">Analisis berhasil: Grok <b>${n.grok||0}×</b> · Gemini <b>${n.gemini||0}×</b></div><div class="mut sm">Biaya mengikuti tarif provider dan model yang digunakan; aplikasi tidak menampilkan estimasi harga karena tarif tidak bisa diverifikasi dari sini.</div></div>
  <div class="card"><h2>Proxy / serverless (opsional)</h2><div class="mut sm">Jika browser memblokir panggilan langsung (CORS) atau kamu ingin key disimpan di server, pasang file <b>pono-tani-proxy-worker.js</b> (Cloudflare Worker, gratis) — isinya endpoint terpisah <code>/grok</code> dan <code>/gemini</code>, validasi input, batas ukuran foto, rate limit per IP, dan pembatasan CORS. Simpan key sebagai secret di Worker lalu isi URL-nya di kolom proxy di atas. Tanpa proxy, mode HTML lokal tetap berfungsi dengan key manual.</div></div>
  <h3 class="sec">Data & backup</h3>
  <div class="card"><div class="mut sm" style="margin-bottom:8px">Data tersimpan di browser HP ini. Ekspor berkala sebagai cadangan. Foto ada di IndexedDB; backup biasa tidak menyertakan foto.</div>
  <div class="btnrow"><button class="btn sec" data-a="export" data-ph="0">⬇ Ekspor data</button><button class="btn sec" data-a="export" data-ph="1">⬇ Ekspor + foto</button></div>
  <button class="btn sec" data-a="importPick">⬆ Impor backup (.json)</button><input type="file" id="impFile" accept=".json,application/json" hidden>
  <button class="btn sec" data-a="persist">🛡 Minta penyimpanan permanen</button>
  ${safe(()=>localStorage.getItem(BAK))?`<button class="btn sec" data-a="restoreOld">↩ Pulihkan salinan data sebelum upgrade ke 2.0</button>`:''}
  <div class="mut sm" id="stInfo" style="margin-top:8px"></div></div>
  <h3 class="sec">Hapus data</h3>
  <div class="card"><div class="mut sm" style="margin-bottom:8px">Sebaiknya simpan cadangan dulu (tombol Ekspor di atas). Data yang dihapus tidak bisa dikembalikan.</div>
  ${cur()?`<button class="btn del cta" data-a="seasonDel">🗑 Hapus sawah ini: ${esc(cur().nama)}</button>`:''}
  <button class="btn del cta" data-a="wipeAll">⚠️ Hapus SEMUA data di HP ini</button></div>
  <div class="card mut sm">Petani Milenial (dulu Pono Tani) · versi data ${S.ver} · satu file HTML, offline-first.</div>`;
}
function renderSet(){if(route==='set')render()}

/* =====================================================================
   MODE MUDAH (bawaan) — bahasa sehari-hari, tombol besar, tanpa istilah teknis.
   Mode Lengkap tetap ada: Menu → "Tampilan Lengkap".
   ===================================================================== */
const EZ=()=>S.settings.mode!=='lengkap';
const PHEZ=['Menyemai benih','Baru tanam','Padi tumbuh daun','Padi beranak (anakan bertambah)','Padi bunting (malai terbentuk)','Padi berbunga','Bulir padi terisi','Padi menguning','Waktunya panen'];
const plain=t=>String(t).replace(/\(?HST\s*(\d+(?:\s*[–-]\s*\d+)?)\)?/g,(m,a)=>(m[0]==='('?'(':'')+'umur '+a+' hari'+(m[0]==='('?')':'')).replace(/\bfase\b/gi,'tahap').replace(/\bvegetatif\b/gi,'tumbuh daun');
const dayWord=(d)=>d===0?'Hari ini':d===1?'Besok':d===-1?'Kemarin':d>0?`${d} hari lagi`:`terlambat ${-d} hari`;
function evEz(e,s){
  const T=todayD(),done=!!s.done[e.id],dd=diff(e.date,T);
  const dose=(e.dose||[]).map(([n,k])=>`<div class="dose">Kira-kira butuh <b>${kg1(k*s.luas/10000)} kg</b> ${esc(n)} untuk sawahmu (${nf(s.luas)} m²)</div>`).join('');
  return`<div class="ev ez t-${e.type} ${done?'done':''} ${!done&&dd<0?'late':''}"><label class="chk"><input type="checkbox" data-done="${e.id}" ${done?'checked':''} aria-label="sudah dikerjakan"></label><div><div class="evt">${plain(esc(e.t))}</div><div class="evm">${done?'✅ Sudah dikerjakan':`<b>${dayWord(dd)}</b> · ${fd(e.date)}`}</div><div class="evd">${plain(esc(e.d))}</div>${dose}</div></div>`;
}
function moneyBrief(s){
  const t=totals(s);
  const verdict=t.inc?(t.laba>=0?`<div class="vd up">✅ Untung ${rp(t.laba)}</div>`:`<div class="vd dn">⚠️ Rugi ${rp(-t.laba)}</div>`):`<div class="mut">Isi hasil panen & harga jual kalau sudah panen, nanti kelihatan untung atau rugi.</div>`;
  return`<div class="card"><h2>💰 Uang musim ini</h2><div class="mrow"><span>Uang keluar</span><b>${rp(t.biaya)}</b></div><div class="mrow"><span>Hasil jual</span><b>${t.inc?rp(t.inc):'belum diisi'}</b></div>${verdict}<button class="btn sec cta" data-a="go" data-r="money">Lihat uang selengkapnya</button></div>`;
}
function vHomeEz(s){
  const T=todayD(),tanam=parse(s.tanggal),u=+s.umur||110,hst=diff(T,tanam),ev=events(s),pan=addD(tanam,u),sisa=diff(pan,T);
  const idx=phIdx(hst,s),late=ev.filter(e=>!s.done[e.id]&&e.date<T),now=ev.filter(e=>e.date.getTime()===T.getTime()),nxt=ev.filter(e=>e.date>T&&e.date<=addD(T,7));
  const al=dueAlerts().concat(waterAdvice(s).filter(a=>a[0]!=='ok').map(a=>[a[0]==='bad'?'bad':'',a[1]]));
  const tahap=idx<0?'Persiapan lahan':PHEZ[idx];
  const umurTxt=hst<0?`<div class="mut">Tanam</div><div class="big">${-hst} hari lagi</div>`:`<div class="mut">Umur padi</div><div class="big">${hst} hari</div>`;
  const hero=`<div class="card hero lk" data-a="go" data-r="detail" role="button" aria-label="Lihat detail sawah"><div class="top"><div><h2 style="margin:0">${esc(s.nama)}</h2><div class="mut">${esc(s.varietas||'Padi')} · ${nf(s.luas)} m² · ${s.lahan==='irigasi'?'Ada irigasi':'Tadah hujan'}</div></div><div style="text-align:right">${umurTxt}</div></div>
   <div class="tahap">${idx<0?'🌍':PH9[idx].ic} <b>${tahap}</b></div>
   ${hst>=0?`<div class="bar"><i style="width:${Math.min(100,Math.max(0,hst/u*100))}%"></i></div><div class="mut">Perkiraan panen <b>${fd(pan)}</b> · ${sisa>=0?`<b>${sisa} hari lagi</b>`:`sudah lewat ${-sisa} hari`}</div>`:`<div class="mut">Perkiraan panen ${fd(pan)}</div>`}<div class="more">Lihat detail & kerjaan ke depan ›</div></div>`;
  const tiles=[['🧪','Beri Pupuk','pupuk'],['💊','Semprot Obat','obat'],['🌿','Kondisi Padi','obs'],['📷','Foto & Catatan','jurnal'],['💸','Uang Keluar','biaya'],['🌾','Hasil Panen','panen']];
  const tl=`<h3 class="sec">Mau catat apa?</h3><div class="eztiles">${tiles.map((t,i)=>`<button class="eztile e${i}" data-a="q" data-q="${t[2]}"><b>${t[0]}</b>${t[1]}</button>`).join('')}</div>`;
  const todo=late.slice(-4).concat(now);
  return`${hhHome(s)}${homeInstall()}${al.map(a=>`<div class="alert ${a[0]}">${plain(a[1])}</div>`).join('')}${hero}
  <h3 class="sec">📋 Kerjaan hari ini</h3>${todo.length?todo.map(e=>evEz(e,s)).join(''):'<div class="card mut">Hari ini tidak ada kerjaan khusus. Tetap lihat air di sawah, hama, dan rumput.</div>'}
  ${nxt.length?`<div class="mut sm" style="margin:2px 4px 6px">${nxt.length} kerjaan lagi dalam 7 hari ke depan — lihat tombol <b>Kerjaan</b> di bawah.</div>`:''}
  ${tl}${moneyBrief(s)}`+notesHome(s);
}
function vSchedEz(s){
  const T=todayD(),ev=events(s),pend=ev.filter(e=>!s.done[e.id]),done=ev.length-pend.length;
  const late=pend.filter(e=>e.date<T),now=pend.filter(e=>e.date.getTime()===T.getTime()),wk=pend.filter(e=>e.date>T&&e.date<=addD(T,7)),lat=pend.filter(e=>e.date>addD(T,7)).slice(0,8);
  const sec=(t,l,cls)=>l.length?`<h3 class="sec ${cls||''}">${t} (${l.length})</h3>${l.map(e=>evEz(e,s)).join('')}`:'';
  return`<div class="pg"><h1>📋 Kerjaan Sawah</h1></div><div class="card"><b>${done}</b> dari ${ev.length} kerjaan sudah selesai. Ketuk kotak di kiri kalau sudah dikerjakan.<div class="bar"><i style="width:${ev.length?done/ev.length*100:0}%"></i></div></div>
  ${sec('⚠ Terlambat',late,'od')}${sec('Hari ini',now)}${sec('7 hari ke depan',wk)}${sec('Selanjutnya',lat)}${!pend.length?'<div class="card">🎉 Semua kerjaan sudah selesai.</div>':''}`;
}
function vGrowEz(s){
  const O=s.obs.filter(o=>isDate(o.tgl)).slice().sort(byDate).reverse(),last=O[0];
  const em={baik:'🟢',perhatian:'🟡',masalah:'🔴'},tx={baik:'Padi kelihatan bagus',perhatian:'Padi perlu diperhatikan',masalah:'Padi bermasalah'};
  const head=`<div class="pg"><h1>🌿 Kondisi Padi</h1><button class="btn sm" data-a="q" data-q="obs">＋ Catat</button></div>`;
  if(!last)return head+emptyCard('🌿','Belum ada catatan kondisi','Lihat padimu hari ini, lalu pilih: bagus, biasa, atau ada masalah. Boleh tambah foto.','<button class="btn cta" data-a="q" data-q="obs"><i>＋</i>Catat kondisi sekarang</button>');
  const k=last.kondisi;
  return head+`<div class="card"><div class="mut">Catatan terakhir · ${fds(last.tgl)} · umur padi ${hstOf(s,last.tgl)} hari</div><div class="kbig">${em[k]||'⚪'} ${tx[k]||'Kondisi tidak diisi'}</div>${last.foto?`<img class="zm kfoto" data-ph="${esc(last.foto)}" alt="foto padi">`:''}${last.cat?`<div style="margin-top:8px">${esc(last.cat)}</div>`:''}</div>
  <div class="card"><h2>Semua catatan</h2>${O.map(x=>noteRow(noteOf('obs',x),s,true)).join('')}</div>
  <button class="btn sec cta" data-a="modeSet" data-v="lengkap">📈 Mau lihat grafik? Buka Tampilan Lengkap</button>`;
}
function vDiagEz(){
  return`<div class="pg"><h1>🔍 Padi Saya Kenapa?</h1></div><div class="card"><h2>Apa yang kamu lihat di padi?</h2><div class="mut" style="margin-bottom:8px">Ketuk tanda-tandanya. Boleh lebih dari satu.</div><div class="chips">${SYM.map(([k,l])=>`<button class="chip ez ${DXSEL.has(k)?'sel':''}" data-a="sym" data-k="${k}">${esc(l)}</button>`).join('')}</div></div><div id="dxOut">${dxResultsHTML()}</div>`;
}
function vMoneyEz(s){
  const t=totals(s),C=s.costs.slice().sort(byDate).reverse();
  const cats=Object.entries(t.cat).filter(r=>r[1]>0).sort((a,b)=>b[1]-a[1]),mx=Math.max(1,...cats.map(r=>r[1]));
  return pageHead('💰 Uang')+`<div class="card"><h2>${esc(seasonLabel(s))}</h2><div class="mrow"><span>Uang keluar</span><b>${rp(t.biaya)}</b></div><div class="mrow"><span>Hasil panen</span><b>${t.kg?nf(t.kg)+' kg':'belum diisi'}</b></div><div class="mrow"><span>Hasil jual</span><b>${t.inc?rp(t.inc):'belum diisi'}</b></div>
   ${t.inc?(t.laba>=0?`<div class="vd up">✅ Untung ${rp(t.laba)}</div>`:`<div class="vd dn">⚠️ Rugi ${rp(-t.laba)}</div>`):'<div class="mut">Isi hasil panen dan harga jual untuk tahu untung atau ruginya.</div>'}
   <button class="btn cta" data-a="q" data-q="biaya"><i>＋</i>Catat uang keluar</button><button class="btn sec cta" data-a="q" data-q="panen">🌾 ${t.kg?'Ubah':'Isi'} hasil panen</button></div>
  <div class="card"><h2>Uang keluar untuk apa saja</h2>${cats.length?cats.map(r=>`<div style="margin:9px 0"><div style="display:flex;justify-content:space-between"><span>${esc(r[0])}</span><b>${rp(r[1])}</b></div><div class="hbar"><i style="width:${r[1]/mx*100}%"></i></div></div>`).join(''):'<div class="mut">Belum ada uang keluar yang dicatat.</div>'}<div class="mut sm">Pupuk & obat yang kamu catat sudah otomatis ikut terhitung.</div></div>
  <div class="card"><h2>Catatan uang keluar</h2>${C.length?C.map(c=>`<div class="li"><div><span class="tag">${esc(c.kat)}</span>${esc(c.ket||'')}<div class="mut">${fds(c.tgl)}</div></div><div class="r"><b>${rp(+c.jumlah)}</b><br><button class="ed" data-a="edit" data-k="cost" data-id="${c.id}">✎</button><button class="x" data-a="del" data-k="cost" data-id="${c.id}">✕</button></div></div>`).join(''):'<div class="mut">Belum ada.</div>'}</div>`;
}
function vMenuEz(){
  const M=[['🧪','Riwayat Pupuk & Obat','Apa saja yang sudah dipakai','log'],['📷','Foto & Catatan Harian','Foto sawah dan kegiatan','journal'],['💰','Uang','Untung atau rugi','money'],['📦','Stok Barang','Pupuk, obat, benih','stock'],['🌦','Cuaca','Hujan dan panas hari ini','wx'],['🔔','Pengingat','Biar tidak lupa','rem'],['📖','Kenali Hama & Penyakit','Cara mengatasinya','guide'],['⚙️','Simpan & Pindah Data','Cadangan data, tema gelap','set'],['❓','Cara Pakai','Langkah singkat','help']];
  return`<div class="pg"><h1>Lainnya</h1></div>${installCard()}<div class="menuez">${M.map(m=>`<button data-a="go" data-r="${m[3]}"><b>${m[0]}</b><span><i>${m[1]}</i><small>${m[2]}</small></span></button>`).join('')}</div>
  <div class="card" style="margin-top:12px"><h2>Tampilan</h2><div class="mut" style="margin-bottom:8px">Sekarang: <b>Mudah</b>. Tampilan Lengkap punya grafik, kalkulator pupuk, analisa AI, dan laporan — cocok untuk yang suka hitungan.</div><button class="btn sec cta" data-a="modeSet" data-v="lengkap">🔧 Pindah ke Tampilan Lengkap</button></div>`;
}
function vHelpEz(){
  const st=(t,d)=>`<div class="li"><div><b>${t}</b><div class="mut">${d}</div></div></div>`;
  return pageHead('❓ Cara Pakai')+`<div class="card">${st('1. Tambah sawah','Ketuk ＋ di atas. Isi nama sawah, luas, dan tanggal tanam. Kerjaan perawatan muncul sendiri.')}
  ${st('2. Lihat kerjaan hari ini','Buka Beranda. Kalau sudah dikerjakan, ketuk kotak di sebelah kiri kerjaan.')}
  ${st('3. Catat pupuk & obat','Ketuk <b>Beri Pupuk</b> atau <b>Semprot Obat</b>. Isi apa yang dipakai dan berapa banyak.')}
  ${st('4. Lihat padi, foto kalau perlu','Ketuk <b>Kondisi Padi</b>: pilih bagus, biasa, atau ada masalah. Foto bisa ditambah.')}
  ${st('5. Padi kenapa?','Buka <b>Padi Sakit?</b>, ketuk tanda yang kamu lihat. Aplikasi memberi dugaan dan cara mengatasinya.')}
  ${st('6. Uang','Catat setiap beli atau bayar lewat <b>Uang Keluar</b>. Setelah panen isi hasil dan harga jual, nanti kelihatan untung atau rugi.')}
  ${st('7. Simpan cadangan','Lainnya → Simpan & Pindah Data. Lakukan sesekali. Data hanya tersimpan di HP ini.')}</div>`;
}
/* ---- form sederhana ---- */
function openLogEz(kind){
  const s=cur();if(!s)return;const obat=kind!=='Pupuk';
  formSheet({title:obat?'💊 Semprot obat':'🧪 Beri pupuk',values:{tgl:iso(todayD()),jenis:obat?'Insektisida':'Pupuk'},fields:[
    {n:'tgl',l:'Tanggal',t:'date',req:1},
    ...(obat?[{n:'jenis',l:'Obat untuk apa?',t:'select',opts:[['Insektisida','Membasmi serangga / hama'],['Fungisida','Melawan jamur / penyakit'],['Herbisida','Membasmi rumput / gulma'],['Moluskisida/Rodentisida','Keong / tikus'],['Lainnya','Lainnya']]}]:[]),
    {n:'produk',l:obat?'Nama obatnya':'Pupuk apa?',t:'text',req:1,ph:obat?'tulis nama di kemasan':'mis. Urea, NPK, Phonska'},
    {n:'dosis',l:'Berapa banyak?',t:'text',ph:'mis. 25 kg, 2 karung, 3 tangki'},{n:'biaya',l:'Habis uang berapa? (boleh kosong)',t:'number',min:0},
    {n:'cat',l:'Catatan (boleh kosong)',t:'textarea'}],submit:'Simpan',
    onSave:x=>{s.logs.push({id:uid(),tgl:x.tgl,jenis:x.jenis,produk:x.produk,dosis:x.dosis,biaya:x.biaya||0,sasaran:'',cat:x.cat});save();render();toast('Tersimpan ✔')}});
}
function openKondisiEz(){
  const s=cur();if(!s)return;
  formSheet({title:'🌿 Padiku hari ini',values:{tgl:iso(todayD())},fields:[
    {n:'tgl',l:'Tanggal',t:'date',req:1},
    {n:'kondisi',l:'Padinya bagaimana?',t:'select',opts:[['','— pilih —'],['baik','🟢 Bagus, hijau segar'],['perhatian','🟡 Biasa / agak pucat'],['masalah','🔴 Ada masalah (kuning, layu, ada hama)']]},
    {n:'tinggi',l:'Tinggi padi (cm) — kalau sempat diukur',t:'number',min:0,max:250},
    {n:'cat',l:'Ada apa? (boleh kosong)',t:'textarea'},{n:'foto',l:'Foto padi (boleh kosong)',t:'photo'}],submit:'Simpan',
    onSave:async x=>{
      if(!x.kondisi)return badField({n:'kondisi',l:'Padinya bagaimana'},'pilih salah satu');
      const foto=await commitPhoto('foto');
      s.obs.push({id:uid(),tgl:x.tgl,tinggi:x.tinggi,kondisi:x.kondisi,cat:x.cat,foto});save();render();toast('Tersimpan ✔')}});
}
function openFotoEz(){
  const s=cur();if(!s)return;
  formSheet({title:'📷 Foto & catatan',values:{tgl:iso(todayD())},fields:[
    {n:'tgl',l:'Tanggal',t:'date',req:1},{n:'kegiatan',l:'Tulis singkat: apa yang dikerjakan / dilihat',t:'textarea',req:1,ph:'mis. menyiangi rumput, memperbaiki pematang'},{n:'foto',l:'Foto (boleh kosong)',t:'photo'}],submit:'Simpan',
    onSave:async x=>{const foto=await commitPhoto('foto');s.jurnal.push({id:uid(),tgl:x.tgl,kegiatan:x.kegiatan,foto});save();render();toast('Tersimpan ✔')}});
}
function openCostEz(){
  const s=cur();if(!s)return;
  formSheet({title:'💸 Uang keluar',values:{tgl:iso(todayD()),kat:'Tenaga kerja'},fields:[
    {n:'tgl',l:'Tanggal',t:'date',req:1},{n:'ket',l:'Beli / bayar apa?',t:'text',req:1,ph:'mis. upah tanam, sewa traktor, benih'},{n:'jumlah',l:'Berapa rupiah?',t:'number',req:1,gt0:1},
    {n:'kat',l:'Untuk apa?',t:'select',opts:COSTCAT}],intro:'Pupuk & obat yang sudah dicatat tidak perlu dimasukkan lagi di sini.',submit:'Simpan',
    onSave:x=>{s.costs.push({id:uid(),tgl:x.tgl,kat:x.kat,ket:x.ket,jumlah:x.jumlah});save();render();toast('Tersimpan ✔')}});
}
function openPanenEz(){
  const s=cur();if(!s)return;const h=s.harvest||{};
  formSheet({title:'🌾 Hasil panen',values:h,fields:[
    {n:'tgl',l:'Tanggal panen (boleh kosong)',t:'date'},{n:'kg',l:'Dapat berapa kg gabah?',t:'number',min:0},{n:'harga',l:'Dijual berapa rupiah per kg?',t:'number',min:0}],submit:'Simpan',
    onSave:x=>{s.harvest=Object.assign({},h,{tgl:x.tgl||'',kg:x.kg||0,harga:x.harga||0});save();render();toast('Tersimpan ✔')}});
}
function vSetEz(){
  return pageHead('⚙️ Simpan & Pindah Data')+`<div class="card"><h2>Tampilan</h2><label class="mut sm">Model tampilan</label><select data-a="modeSel" style="margin-bottom:8px"><option value="mudah" selected>Mudah (bahasa sehari-hari)</option><option value="lengkap">Lengkap (grafik, kalkulator, AI)</option></select><label class="mut sm">Warna layar</label><select data-a="theme">${[['auto','Ikuti pengaturan HP'],['light','Terang'],['dark','Gelap']].map(o=>`<option value="${o[0]}" ${S.settings.theme===o[0]?'selected':''}>${o[1]}</option>`).join('')}</select></div>
  <h3 class="sec">Cadangan data</h3><div class="card"><div class="mut" style="margin-bottom:8px">Semua catatan tersimpan di HP ini saja. Simpan cadangan sesekali supaya aman kalau HP hilang atau diganti.</div>
  <button class="btn cta" data-a="export" data-ph="1">⬇ Simpan cadangan (dengan foto)</button><button class="btn sec cta" data-a="export" data-ph="0">⬇ Simpan cadangan (tanpa foto, lebih kecil)</button>
  <button class="btn sec cta" data-a="importPick">⬆ Pulihkan dari file cadangan</button><input type="file" id="impFile" accept=".json,application/json" hidden><div class="mut sm" id="stInfo" style="margin-top:8px"></div></div>
  <h3 class="sec">Hapus data</h3><div class="card"><div class="mut" style="margin-bottom:8px">Simpan cadangan dulu kalau ragu. Data yang dihapus tidak bisa dikembalikan.</div>
  ${cur()?`<button class="btn del cta" data-a="seasonDel">🗑 Hapus sawah ini: ${esc(cur().nama)}</button>`:''}<button class="btn del cta" data-a="wipeAll">⚠️ Hapus SEMUA data di HP ini</button></div>`;
}
const EZV={set:vSetEz,home:vHomeEz,sched:vSchedEz,grow:vGrowEz,diag:vDiagEz,money:vMoneyEz,menu:vMenuEz,help:vHelpEz};
const NAVL={ez:{home:'Beranda',sched:'Kerjaan',grow:'Kondisi',diag:'Padi Sakit?',menu:'Lainnya'},full:{home:'Beranda',sched:'Jadwal',grow:'Tumbuh',diag:'Diagnosa',menu:'Menu'}};

/* ---- PWA: pasang ke layar utama ---- */
let INST=null;
const isStandalone=()=>window.matchMedia&&matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const isIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent);
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();INST=e;if(route==='home'||route==='menu')render()});
window.addEventListener('appinstalled',()=>{INST=null;toast('Aplikasi terpasang ✔');render()});
function installCard(){
  if(isStandalone()||!/^https?:$/.test(location.protocol)||!document.querySelector('link[rel=manifest]'))return'';
  const how=INST?`<button class="btn cta" data-a="install">📲 Pasang sekarang</button>`:isIOS()?`<div class="mut sm">Di iPhone: ketuk tombol <b>Bagikan</b> (kotak berpanah) di Safari, lalu pilih <b>Tambah ke Layar Utama</b>.</div>`:`<div class="mut sm">Di Chrome HP: ketuk menu <b>⋮</b> di pojok kanan atas, lalu pilih <b>Pasang aplikasi</b> atau <b>Tambahkan ke layar utama</b>.</div>`;
  return`<div class="card pwa-only-browser"><div class="pwa"><img src="icon-192.png" alt=""><div><h2 style="margin:0">Pasang di layar utama</h2><div class="mut sm">Buka seperti aplikasi biasa, tanpa kotak alamat. Tetap bisa dipakai tanpa sinyal.</div></div></div>${how}</div>`;
}
function homeInstall(){let d=null;try{d=localStorage.getItem('pm-inst-x')}catch(e){}return(INST&&!d&&!isStandalone())?`<div class="card"><div class="pwa"><img src="icon-192.png" alt=""><div><b>Pasang aplikasi di layar utama</b><div class="mut sm">Lebih cepat dibuka, bisa tanpa sinyal.</div></div><button class="x" data-a="instX" aria-label="tutup">✕</button></div><button class="btn cta" data-a="install">📲 Pasang</button></div>`:''}

/* ---- DETAIL SAWAH ---- */
function vDetail(s){
  const T=todayD(),tanam=parse(s.tanggal),u=+s.umur||110,hst=diff(T,tanam),pan=addD(tanam,u),sisa=diff(pan,T),ez=EZ();
  const ev=events(s),idx=phIdx(hst,s),b=phaseBounds(s);
  const late=ev.filter(e=>!s.done[e.id]&&e.date<T),now=ev.filter(e=>!s.done[e.id]&&e.date.getTime()===T.getTime()),
        nxt=ev.filter(e=>!s.done[e.id]&&e.date>T&&e.date<=addD(T,14)),doneN=ev.filter(e=>s.done[e.id]).length;
  const card=e=>ez?evEz(e,s):evCard(e,s);
  const umur=hst<0?`${-hst} hari lagi sebelum tanam`:ez?`${hst} hari`:`HST ${hst} (${hst} hari setelah tanam)`;
  const tahap=idx<0?'Persiapan lahan':(ez?PHEZ[idx]:PH9[idx].ic+' '+PH9[idx].n);
  const row=(l,v)=>`<div class="mrow"><span>${l}</span><b style="text-align:right">${v}</b></div>`;
  const sum=`<div class="card"><h2>${esc(s.nama)}</h2>
   ${row(ez?'Umur padi':'Umur tanaman',umur)}${row(ez?'Tahap sekarang':'Fase sekarang',tahap)}${row('Perkiraan panen',`${fd(pan)}<br><small style="font-weight:400;color:var(--mut)">${sisa>=0?sisa+' hari lagi':'lewat '+(-sisa)+' hari'}</small>`)}
   ${hst>=0?`<div class="bar" style="margin:10px 0 2px"><i style="width:${Math.min(100,Math.max(0,hst/u*100))}%"></i></div>`:''}
   ${row('Luas',nf(s.luas)+' m²')}${row(ez?'Jenis padi':'Varietas',esc(s.varietas||'—'))}${row('Cara tanam',s.metode==='tapin'?'Tanam pindah':'Tebar benih langsung')}${row('Sawah',s.lahan==='irigasi'?'Ada irigasi':'Tadah hujan')}
   ${s.metode==='tapin'&&s.semai?row('Mulai semai',fds(s.semai)):''}${row(s.metode==='tapin'?'Tanam pindah':'Tebar benih',fds(s.tanggal))}${s.musim?row('Musim',esc(s.musim)):''}
   <button class="btn sec cta" data-a="seasonEdit">✎ Ubah data sawah</button></div>`;
  const sec=(t,l,c)=>l.length?`<h3 class="sec ${c||''}">${t} (${l.length})</h3>${l.map(card).join('')}`:'';
  let todo=sec(ez?'⚠ Terlambat, segera kerjakan':'⚠ Terlambat',late,'od')+sec('Hari ini',now);
  if(!late.length&&!now.length)todo+=`<h3 class="sec">Hari ini</h3><div class="card mut">Tidak ada kerjaan khusus hari ini. Tetap lihat air di sawah, hama, dan rumput.</div>`;
  let up='';
  if(nxt.length){const g={};nxt.forEach(e=>{const k=iso(e.date);(g[k]=g[k]||[]).push(e)});
    up=`<h3 class="sec">📅 Kerjaan 14 hari ke depan (${nxt.length})</h3>`+Object.keys(g).sort().map(k=>`<div class="mut sm" style="margin:8px 4px 4px"><b>${dayWord(diff(parse(k),T))}</b> · ${fd(parse(k))}</div>${g[k].map(card).join('')}`).join('');
  }else{const nx=ev.find(e=>!s.done[e.id]&&e.date>T);up=`<h3 class="sec">📅 Kerjaan ke depan</h3><div class="card mut">${nx?`Tidak ada kerjaan dalam 14 hari ke depan. Berikutnya: <b>${esc(plain(nx.t))}</b>, ${dayWord(diff(nx.date,T))} (${fd(nx.date)}).`:'Semua kerjaan sudah selesai. 🎉'}</div>`}
  const ph=PH9.map((p,i)=>{if(i===0&&s.metode==='tabela')return'';const st=addD(tanam,b[i]),en=addD(tanam,(i<8?b[i+1]:u+1)-1),cls=i===idx?'now':(idx>i||(idx<0&&false))?'past':'';
    return`<div class="phr ${cls}"><b>${i<idx?'✅':i===idx?'👉':'⏳'}</b><div><div class="nt">${p.ic} ${ez?PHEZ[i]:p.n}</div><div class="nx">${fds(iso(st))} – ${fds(iso(en))}${ez?'':` · HST ${b[i]}–${(i<8?b[i+1]:u+1)-1}`}</div></div></div>`}).join('');
  return pageHead('🌾 Detail Sawah','home')+sum+todo+up+`<h3 class="sec">Tahapan padi dari awal sampai panen</h3><div class="card">${ph}</div>
   <div class="mut sm" style="margin:6px 4px">${doneN} dari ${ev.length} kerjaan sudah selesai. Daftar lengkap ada di tombol <b>${ez?'Kerjaan':'Jadwal'}</b>.</div>`;
}
const XV={detail:vDetail};

/* =====================================================================
   FORM LAHAN, RENDER, AKSI, INISIALISASI
   ===================================================================== */
function openSeasonForm(edit){
  const s=edit?cur():null;if(edit&&!s)return toast('Belum ada lahan');
  const v=s||{nama:'',musim:'',luas:2500,umur:110,metode:'tapin',tanggal:iso(todayD()),lahan:'tadah',varietas:'',semai:''};
  formSheet({title:s?'Ubah lahan':'Tambah lahan / musim tanam',values:Object.assign({},v,{lahan:v.lahan==='irigasi'?'irigasi':'tadah'}),fields:[
    {n:'nama',l:EZ()?'Nama sawah':'Nama lahan',t:'text',req:1,ph:'mis. Sawah depan'},...(EZ()?[]:[{n:'musim',l:'Musim tanam (opsional)',t:'text',ph:'mis. MT1 2026/27'}]),
    {n:'luas',l:EZ()?'Luas sawah (m²) — 1 hektar = 10.000 m²':'Luas (m²)',t:'number',req:1,gt0:1,half:!EZ()},{n:'umur',l:EZ()?'Dipanen umur berapa hari? (lihat kemasan benih)':'Umur varietas (hari)',t:'number',req:1,min:80,max:160,half:!EZ()},
    {n:'varietas',l:EZ()?'Jenis / merek padi (boleh kosong)':'Varietas',t:'text',ph:'mis. Inpari 32, Ciherang'},
    {n:'metode',l:'Cara tanam',t:'select',opts:[['tapin',EZ()?'Tanam pindah (disemai dulu)':'Tanam pindah'],['tabela',EZ()?'Tebar benih langsung':'Tebar benih (tabela)']],half:!EZ()},{n:'lahan',l:EZ()?'Sawahnya':'Jenis lahan',t:'select',opts:[['tadah',EZ()?'Tadah hujan (air dari hujan)':'Tadah hujan'],['irigasi',EZ()?'Ada pengairan (irigasi)':'Irigasi']],half:!EZ()},
    {n:'tanggal',l:EZ()?'Tanggal tanam / tebar benih':'Tanggal pindah tanam / tebar',t:'date',req:1,half:!EZ()},{n:'semai',l:EZ()?'Tanggal mulai semai (kalau tanam pindah, boleh kosong)':'Tanggal semai (opsional)',t:'date',half:!EZ()}],
    buttons:s?[{a:'seasonDel',l:'Hapus lahan ini',cls:'del'}]:[],submit:s?'Simpan perubahan':'Buat jadwal',
    onSave:x=>{
      if(x.semai&&x.metode==='tapin'&&parse(x.semai)>parse(x.tanggal))return badField({n:'semai',l:'Tanggal semai'},'tidak boleh setelah tanggal pindah tanam');
      const f={nama:x.nama,musim:x.musim!=null?x.musim:(s?s.musim:''),luas:x.luas,umur:x.umur,varietas:x.varietas,metode:x.metode,lahan:x.lahan,tanggal:x.tanggal,semai:x.semai};
      if(s)Object.assign(s,f);else{const n=ensureS(Object.assign({id:uid()},f));S.seasons.push(n);S.active=n.id;route='home';AIS=null}
      save();render();toast('Tersimpan');
    }});
}
const vEmpty=()=>{
  const ft=[['📋','Jadwal perawatan otomatis dari tanggal tanam'],['📈','Grafik tinggi & anakan dari catatanmu'],['🧪','Kalkulator pupuk & catatan obat'],['🌦','Cuaca lahan & pengingat']];
  return`<div class="card wel"><div class="scene"><svg viewBox="0 0 300 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe3fa"/><stop offset="1" stop-color="#eef8fd"/></linearGradient><linearGradient id="fl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd05a"/><stop offset="1" stop-color="#3f9d2c"/></linearGradient></defs><rect width="300" height="180" fill="url(#sk)"/><ellipse cx="70" cy="40" rx="34" ry="10" fill="#fff" opacity=".9"/><ellipse cx="95" cy="34" rx="22" ry="9" fill="#fff" opacity=".9"/><ellipse cx="250" cy="70" rx="28" ry="8" fill="#fff" opacity=".7"/><path d="M40 112 L130 58 Q150 48 172 60 L270 112Z" fill="#6aa17c"/><path d="M100 112 L170 70 Q185 64 200 72 L300 112Z" fill="#86b894"/><g fill="#2f8f3a"><circle cx="228" cy="100" r="9"/><circle cx="246" cy="96" r="12"/><circle cx="268" cy="98" r="10"/><circle cx="288" cy="94" r="13"/><circle cx="206" cy="104" r="7"/></g><path d="M0 108 H300 V180 H0Z" fill="url(#fl)"/><g stroke="#2d7d22" stroke-width="1.6" opacity=".55" fill="none"><path d="M150 108 L-20 180"/><path d="M150 108 L40 180"/><path d="M150 108 L110 180"/><path d="M150 108 L170 180"/><path d="M150 108 L240 180"/><path d="M150 108 L320 180"/></g><g transform="translate(150 70) scale(.8)"><ellipse cx="38" cy="9" rx="30" ry="2.6" fill="#555"/><ellipse cx="-4" cy="6" rx="14" ry="2.4" fill="#666"/><ellipse cx="80" cy="6" rx="14" ry="2.4" fill="#666"/><path d="M12 10 L32 16M64 10 L44 16" stroke="#444" stroke-width="2.4"/><rect x="26" y="14" width="24" height="12" rx="6" fill="#e9edf0" stroke="#555" stroke-width="1.4"/><circle cx="38" cy="30" r="4" fill="#333"/><path d="M28 28 L24 36M48 28 L52 36" stroke="#444" stroke-width="2"/></g></svg></div><div class="tx"><div class="t1">Selamat datang di</div><div class="t2">Petani Milenial 🌱</div><p>Buat lahan / musim tanam pertama. Masukkan tanggal tanam, nanti jadwal perawatan, grafik, kalkulator pupuk, stok, dan cuaca bekerja untuk lahan itu.</p></div>
  <div class="bt"><button class="btn cta" data-a="seasonNew"><i>＋</i>Tambah lahan<span class="chev">›</span></button><button class="btn sec cta" data-a="go" data-r="set"><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path fill="#0b6b33" d="M6.5 19A4.5 4.5 0 0 1 6 10.03a6 6 0 0 1 11.6-.9A4.5 4.5 0 0 1 17.5 19z"/><path fill="#fff" d="M12 9.5l-3.6 3.6h2.6V17h2v-3.9h2.6z"/></svg>Impor backup / pengaturan</button></div></div>
  <h3 class="sec">Yang kamu dapat</h3><div class="card">${ft.map(f=>`<div class="note"><div class="nth">${f[0]}</div><div class="nb" style="align-self:center"><div class="nt">${f[1]}</div></div></div>`).join('')}</div>`;
};
function hdrWx(s){
  const el=$('#hw');if(!el)return;const w=s&&S.wx[s.id];
  if(w&&w.cur&&w.cur.temperature_2m!=null){const wi=w.cur.weather_code!=null?WMO(w.cur.weather_code):['🌡️',''];el.innerHTML=`<span class="wi">${wi[0]}</span><span><b>${Math.round(w.cur.temperature_2m)}°C</b><small>${wi[1]||'Cuaca'}</small></span>`}
  else el.innerHTML=`<span class="wi">🌤️</span><span><b>Cuaca</b><small>cek sekarang</small></span>`;
}

const NEEDS=new Set(['detail','home','sched','grow','log','water','money','journal','rep','wx']);
const VIEWS={home:vHome,sched:vSched,grow:vGrow,diag:vDiag,menu:vMenu,log:vLog,calc:vCalc,stock:vStock,wx:vWx,water:vWater,money:vMoney,journal:vJournal,rem:vRem,rep:vRep,set:vSet,guide:vGuide,help:vHelp,aiprint:vAIPrint};
const NAVR={detail:'home',home:'home',sched:'sched',grow:'grow',diag:'diag',aiprint:'diag'};
function applyTheme(){const t=S.settings.theme,r=document.documentElement;if(t==='light'||t==='dark')r.dataset.theme=t;else r.removeAttribute('data-theme')}
function render(){
  const sel=$('#sel'),s=cur();
  sel.innerHTML=S.seasons.map(x=>`<option value="${x.id}">${esc(x.nama)}${x.musim?' · '+esc(x.musim):''}</option>`).join('')||'<option>Belum ada lahan</option>';
  if(s)sel.value=s.id;
  document.body.dataset.r=route;document.body.dataset.nol=s?'':'1';hdrWx(s);
  document.body.classList.toggle('ez',EZ());
  const nl=NAVL[EZ()?'ez':'full'];document.querySelectorAll('#nav button').forEach(b=>{if(nl[b.dataset.r])b.lastChild.textContent=nl[b.dataset.r]});
  const nr=NAVR[route]||'menu';
  document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.r===nr));
  let html;
  try{html=NEEDS.has(route)&&!s?vEmpty():((EZ()&&EZV[route])||VIEWS[route]||XV[route])(s)}
  catch(e){console.error(e);html=`<div class="card"><h2>Terjadi kesalahan tampilan</h2><div class="mut">${esc(e.message)}</div><div class="mut sm">Datamu aman. Coba kembali ke Beranda.</div><button class="btn" data-a="go" data-r="home">Ke Beranda</button></div>`}
  $('#view').innerHTML=(route==='home'&&STORE_WARN?`<div class="alert bad">${esc(STORE_WARN)}</div>`:'')+html;
  hydratePhotos($('#view'));
  if(route==='set')storageInfo();
  if(route==='diag'&&SUB.diag==='ai')renderAIPart();
}
function storageInfo(){
  const el=$('#stInfo');if(!el||!navigator.storage||!navigator.storage.estimate)return;
  navigator.storage.estimate().then(e=>{
    const u=e.usage||0,q=e.quota||0;
    const pp=navigator.storage.persisted?navigator.storage.persisted():Promise.resolve(null);
    pp.then(p=>{const el2=$('#stInfo');if(el2)el2.textContent=`Penyimpanan terpakai ±${nf(u/1048576,1)} MB dari kuota ±${nf(q/1048576,0)} MB${p===true?' · permanen ✓':p===false?' · belum permanen (browser boleh menghapus bila HP kehabisan ruang)':''}`});
  }).catch(()=>{});
}

/* ---- aksi (klik) ---- */
function lahanAdvice(){return''}
const ACT={
  go(el){if(el.dataset.sub)SUB.grow=el.dataset.sub;go(el.dataset.r)},
  sub(el){SUB[el.dataset.k]=el.dataset.v;if(el.dataset.k==='ai')renderAIPart();else render()},
  closeSheet(){closeSheet()},
  seasonNew(){openSeasonForm(false)},
  seasonDel(){
    const s=cur();if(!s)return;
    if(!confirm(`Hapus lahan "${s.nama}" beserta SEMUA catatan, pengamatan, dan foto di dalamnya? Tidak bisa dibatalkan.`))return;
    const ids=[];s.obs.forEach(o=>o.foto&&ids.push(o.foto));s.jurnal.forEach(o=>o.foto&&ids.push(o.foto));s.diag.forEach(d=>(d.photos||[]).forEach(i=>ids.push(i)));
    ids.forEach(i=>delPhoto(i).catch(()=>{}));
    S.seasons=S.seasons.filter(x=>x.id!==s.id);S.active=S.seasons[0]?S.seasons[0].id:null;AIS=null;save();closeSheet();render();toast('Lahan dihapus');
  },
  seasonEdit(){openSeasonForm(true)},
  wipeAll(){
    if(!confirm('Hapus SEMUA data (semua sawah, catatan, foto, uang, stok, pengingat) di HP ini? Tidak bisa dibatalkan.'))return;
    const w=prompt('Untuk memastikan, ketik kata HAPUS lalu tekan OK:');
    if(!w||w.trim().toUpperCase()!=='HAPUS'){toast('Dibatalkan, data aman');return}
    ['pono-tani-v1',BAK,'pono-tani-v1-sebelum-impor','pono-tani-v1-rusak','pono-tani-keys-v1'].forEach(k=>safe(()=>localStorage.removeItem(k)));
    const done=()=>{toast('Semua data dihapus');setTimeout(()=>location.reload(),600)};
    try{const r=indexedDB.deleteDatabase('pono-tani-db');r.onsuccess=r.onerror=r.onblocked=done}catch(e){done()}
  },
  install(){if(!INST)return;INST.prompt();INST.userChoice.then(c=>{INST=null;if(c.outcome!=='accepted')toast('Tidak jadi dipasang');render()}).catch(()=>{})},
  instX(){try{localStorage.setItem('pm-inst-x','1')}catch(e){}render()},
  q(el){
    const q=el.dataset.q;
    if(EZ()){
      if(q==='pupuk')return openLogEz('Pupuk');if(q==='obat')return openLogEz('Obat');if(q==='obs')return openKondisiEz();
      if(q==='jurnal')return openFotoEz();if(q==='biaya')return openCostEz();if(q==='panen')return openPanenEz();
    }
    if(q==='panen')return openHarvestForm();
    if(q==='pupuk')openLogForm({jenis:'Pupuk'});else if(q==='obat')openLogForm({jenis:'Insektisida'});
    else if(q==='obs')openObsForm();else if(q==='air')openWaterForm();else if(q==='biaya')openCostForm();else if(q==='jurnal')openJurnalForm();
  },
  edit(el){const k=KIND[el.dataset.k];if(k)k.open(el.dataset.id)},
  del(el){
    const s=cur(),k=KIND[el.dataset.k];if(!s||!k)return;
    const rec=s[k.arr].find(x=>x.id===el.dataset.id);if(!rec)return;
    if(!confirm(`Hapus ${k.txt}?${rec.stokId?'\n\nStok yang sudah dikurangi TIDAK dikembalikan otomatis.':''}`))return;
    if(k.ph&&rec[k.ph])delPhoto(rec[k.ph]).catch(()=>{});
    s[k.arr]=s[k.arr].filter(x=>x.id!==rec.id);save();render();toast('Dihapus');
  },
  phRemove(el){const st=SH&&SH.ph[el.dataset.nm];if(st){st.data=null;st.removed=true;drawPhotoField(el.dataset.nm)}},
  harvest(){openHarvestForm()},
  print(){window.print()},
  /* diagnosa gejala */
  sym(el){const k=el.dataset.k;if(DXSEL.has(k))DXSEL.delete(k);else DXSEL.add(k);el.classList.toggle('sel');$('#dxOut').innerHTML=dxResultsHTML()},
  dxClear(){DXSEL.clear();render()},
  dxSave(){
    const s=cur();if(!s)return toast('Buat lahan dulu untuk menyimpan riwayat');
    const r=dxMatch(DXSEL).slice(0,5);if(!r.length)return;
    s.diag.push({id:uid(),ts:Date.now(),tgl:iso(todayD()),hst:diff(todayD(),parse(s.tanggal)),type:'gejala',sel:[...DXSEL],hasil:r.map(x=>({id:x.d.id,n:x.d.n,cocok:x.m.length,dari:DXSEL.size})),tindakan:'',lanjut:''});
    save();toast('Disimpan ke riwayat (tab Analisa AI → Riwayat)');
  },
  /* AI */
  aiSym(el){const A=AIS,k=el.dataset.k;if(A.sym.has(k))A.sym.delete(k);else A.sym.add(k);el.classList.toggle('sel')},
  aiGo(el){const w=el.dataset.w;aiStart(w==='dual'?['grok','gemini']:[w])},
  aiCancel(el){const c=AIS&&AIS.abort[el.dataset.p];if(c)c.abort()},
  aiAddPhoto(){const i=document.querySelector('[data-aiphoto]');if(i)i.click();else toast('Buka tab Analisa AI dulu')},
  aiPhDel(el){AIS.photos.splice(+el.dataset.i,1);renderAIPart()},
  aiSave(){aiSave()},
  aiPrint(){route='aiprint';render();window.scrollTo(0,0)},
  aiJournal(){
    const s=cur();if(!s)return toast('Buat lahan dulu');
    const js=['grok','gemini'].map(p=>AIS.res[p].json).filter(Boolean),act=dedupe(js.flatMap(j=>j.immediate_actions));
    openJurnalForm(null,{kegiatan:'Tindakan awal setelah analisis AI:\n'+(act.map(a=>'- '+a).join('\n')||'(isi tindakan yang kamu lakukan)')});
  },
  aiRemind(){openRemForm(null,{judul:'Periksa ulang tanaman (setelah analisis AI)',jenis:'Pemeriksaan hama',tgl:iso(addD(todayD(),3))})},
  diagEdit(el){
    const s=cur(),d=s&&s.diag.find(x=>x.id===el.dataset.id);if(!d)return;
    formSheet({title:'Tindak lanjut',intro:'Hasil diagnosis tidak diubah; kamu hanya menambah catatan tindakan.',values:d,fields:[{n:'tindakan',l:'Tindakan yang dilakukan petani',t:'textarea'},{n:'lanjut',l:'Kondisi tanaman pada pemeriksaan berikutnya',t:'textarea'}],onSave:x=>{d.tindakan=x.tindakan;d.lanjut=x.lanjut;save();render();toast('Catatan disimpan')}});
  },
  diagDel(el){
    const s=cur(),d=s&&s.diag.find(x=>x.id===el.dataset.id);if(!d||!confirm('Hapus riwayat diagnosis ini beserta fotonya?'))return;
    (d.photos||[]).forEach(i=>delPhoto(i).catch(()=>{}));s.diag=s.diag.filter(x=>x.id!==d.id);save();render();
  },
  diagOpen(el){
    const s=cur(),d=s&&s.diag.find(x=>x.id===el.dataset.id);if(!d||d.type!=='ai')return;
    const A=aiInit(s);
    ['grok','gemini'].forEach(p=>{const r=d.res[p]||{};A.res[p]=Object.assign(blankRes(),{status:r.status||'idle',err:r.err||'',text:r.text||'',json:r.json||null,parseErr:r.status==='ok'&&!r.json,ms:r.ms||0,usage:r.usage||null})});
    A.cmp=d.cmp||null;A.snap={text:d.input,imgs:[]};A.savedId=d.id;SUB.ai='ringkasan';render();window.scrollTo(0,0);
  },
  /* kalkulator */
  calcAdd(el){CALC.rows.push({jenis:el.dataset.f,mode:'kgha',apps:'1',dose:'',harga:'',punya:'',nama:''});render()},
  calcDel(el){CALC.rows.splice(+el.dataset.i,1);render()},
  calcFromSeason(){const s=cur();if(s){CALC.luas=s.luas;CALC.unit='m2';render()}},
  calcReset(){calcInit(cur());render()},
  calcSave(){
    const c=CALC;if(!calcArea(c))return toast('Isi luas lahan dulu');if(!c.rows.length)return toast('Tambahkan minimal satu pupuk');
    const rec={id:c.editId||uid(),nama:c.nama||'Perhitungan '+fds(iso(todayD())),tgl:iso(todayD()),luas:c.luas,unit:c.unit,custom:c.custom,rows:JSON.parse(JSON.stringify(c.rows)),sid:S.active};
    const i=S.calcs.findIndex(x=>x.id===rec.id);if(i>=0)S.calcs[i]=rec;else S.calcs.push(rec);c.editId=rec.id;save();render();toast('Perhitungan disimpan');
  },
  calcOpen(el){const x=S.calcs.find(y=>y.id===el.dataset.id);if(!x)return;CALC={nama:x.nama,editId:x.id,luas:x.luas,unit:x.unit,custom:x.custom||'',rows:JSON.parse(JSON.stringify(x.rows))};render();window.scrollTo(0,0)},
  calcDelSaved(el){if(confirm('Hapus perhitungan tersimpan ini?')){S.calcs=S.calcs.filter(x=>x.id!==el.dataset.id);if(CALC&&CALC.editId===el.dataset.id)CALC.editId='';save();render()}},
  calcLog(){
    const s=cur();if(!s)return toast('Buat lahan dulu');
    const rows=calcRows(CALC).filter(x=>x.tot>0);if(!rows.length)return toast('Isi dosis pupuk dulu');
    const m2=calcArea(CALC);
    formSheet({title:'Jadikan catatan pemupukan',intro:`Akan dibuat ${rows.length} catatan di lahan <b>${esc(s.nama)}</b>: ${rows.map(x=>esc(rowName(x.r))+' '+nf(x.tot,2)+' kg').join(', ')}. Biaya (jika harga diisi) ikut tercatat — jangan ditambahkan lagi ke pengeluaran.`,values:{tgl:iso(todayD())},fields:[{n:'tgl',l:'Tanggal pemupukan',t:'date',req:1},{n:'stok',l:'Kurangi stok barang yang namanya sama (jika ada)',t:'check'}],
      onSave:x=>{
        const miss=[];
        rows.forEach(r=>{
          const nm=rowName(r.r),rec={id:uid(),tgl:x.tgl,jenis:'Pupuk',produk:nm,dosis:`${nf(r.tot,2)} kg (${nf(r.doseHa,1)} kg/ha × ${nf(m2,0)} m²${r.apps>1?' × '+r.apps+' aplikasi':''})`,biaya:r.biaya||0,sasaran:'',cat:'Dari kalkulator pupuk'};
          if(x.stok){const it=S.stock.find(i=>i.nama.toLowerCase()===nm.toLowerCase()&&(i.unit==='kg'));if(it&&it.qty>=r.tot){it.qty=Math.max(0,r1k(it.qty-r.tot));S.stockLog.push({id:uid(),item:it.id,tgl:x.tgl,type:'pakai',qty:r.tot,ket:'Pemupukan (kalkulator)',season:s.id,ref:rec.id});rec.stokId=it.id;rec.stokQty=r.tot}else miss.push(nm)}
          s.logs.push(rec);
        });
        save();render();toast(miss.length?`Tercatat. Stok tidak dikurangi untuk: ${miss.join(', ')} (tidak ada / kurang / satuan bukan kg)`:'Catatan pemupukan dibuat');
      }});
  },
  calcCost(){
    const s=cur();if(!s)return toast('Buat lahan dulu');
    const tb=sum(calcRows(CALC).filter(x=>x.biaya).map(x=>x.biaya));if(!tb)return toast('Isi harga per kg dulu');
    if(!confirm(`Tambahkan ${rp(tb)} ke pengeluaran lahan "${s.nama}" (kategori Pupuk)?`))return;
    s.costs.push({id:uid(),tgl:iso(todayD()),kat:'Pupuk',ket:'Kalkulator: '+(CALC.nama||'perhitungan'),jumlah:Math.round(tb)});save();render();toast('Ditambahkan ke pengeluaran');
  },
  /* stok */
  stockNew(){openStockItem()},stockEdit(el){openStockItem(el.dataset.id)},stockIn(el){openStockMove(el.dataset.id,'masuk')},stockOut(el){openStockMove(el.dataset.id,'keluar')},stockHist(el){stockHist(el.dataset.id)},
  stockDel(el){const it=S.stock.find(x=>x.id===el.dataset.id);if(it&&confirm(`Hapus "${it.nama}" dan riwayat stoknya?`)){S.stock=S.stock.filter(x=>x.id!==it.id);S.stockLog=S.stockLog.filter(x=>x.item!==it.id);save();render()}},
  /* cuaca */
  locEdit(){openLocForm()},wxGet(){const s=cur();if(s)wxFetch(s)},wxLog(){openWxLogForm()},geoSearch(){geoSearch()},geoGps(){geoGps()},
  geoPick(el){const x=GEO[+el.dataset.i],f=$('#sform');if(x&&f){f.elements.lat.value=x.latitude.toFixed(5);f.elements.lon.value=x.longitude.toFixed(5);if(!f.elements.kab.value&&x.admin2)f.elements.kab.value=x.admin2;if(!f.elements.prov.value&&x.admin1)f.elements.prov.value=x.admin1;const b=$('#geoBox');if(b)b.remove();toast('Koordinat terisi')}},
  /* pengingat */
  remNew(){openRemForm()},remEdit(el){openRemForm(el.dataset.id)},
  remDel(el){if(confirm('Hapus pengingat ini?')){S.reminders=S.reminders.filter(x=>x.id!==el.dataset.id);save();render()}},
  remClear(){if(confirm('Hapus semua pengingat yang sudah selesai?')){S.reminders=S.reminders.filter(x=>!x.done);save();render()}},
  remDone(el){
    const r=S.reminders.find(x=>x.id===el.dataset.id);if(!r)return;
    if(r.ulang==='daily'||r.ulang==='weekly'){let d=addD(parse(r.tgl),r.ulang==='daily'?1:7);const stp=r.ulang==='daily'?1:7;while(d<todayD())d=addD(d,stp);r.tgl=iso(d);r.lastFired=0}
    else r.done=true;
    save();render();
  },
  notifAsk(){if(!('Notification' in window))return toast('Browser tidak mendukung notifikasi');Notification.requestPermission().then(()=>render())},
  digestTog(el){S.settings.notif.digest=el.checked;save()},
  digestHour(el){S.settings.notif.hour=+el.value;save()},
  /* pengaturan */
  modeSet(el){S.settings.mode=el.dataset.v;save();go(el.dataset.v==='lengkap'?(route==='home'?'home':route):'home');toast(el.dataset.v==='lengkap'?'Tampilan Lengkap aktif':'Tampilan Mudah aktif')},
  modeSel(el){S.settings.mode=el.value;save();render();toast(el.value==='lengkap'?'Tampilan Lengkap aktif':'Tampilan Mudah aktif')},
  theme(el){S.settings.theme=el.value;save();applyTheme()},
  confirmDual(el){S.settings.ai.confirmDual=el.checked;save()},
  keySave(el){
    const p=el.dataset.p,i=$('#key_'+p),v=(i.value||'').trim();
    if(!v)return toast('Tempel API key dulu');
    if(/\s/.test(v)||v.length<12)return toast('Format key tampak tidak benar');
    KEYS[p]=v;KEYSTORED[p]=!!$('#keep_'+p).checked;persistKeys();i.value='';AICONN[p]={s:'none',msg:''};toast('Key '+PN[p]+' tersimpan'+(KEYSTORED[p]?' di perangkat':' (hanya sesi ini)'));render();
  },
  keyDel(el){const p=el.dataset.p;if(!confirm('Hapus API key '+PN[p]+' dari aplikasi ini?'))return;KEYS[p]='';KEYSTORED[p]=false;persistKeys();AICONN[p]={s:'none',msg:''};render()},
  aiTest(el){aiTest(el.dataset.p)},
  export(el){exportData(el.dataset.ph==='1')},
  importPick(){$('#impFile').click()},
  impMerge(){importApply('merge')},impReplace(){if(confirm('Semua data sekarang akan diganti isi backup. Lanjut?'))importApply('replace')},
  persist(){if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().then(ok=>{toast(ok?'Penyimpanan permanen aktif':'Browser menolak (coba pasang ke layar utama)');storageInfo()});else toast('Tidak didukung browser ini')},
  restoreOld(){
    const raw=safe(()=>localStorage.getItem(BAK));if(!raw)return;
    if(!confirm('Kembalikan data persis seperti sebelum upgrade ke 2.0? Data sekarang akan diganti (salinannya disimpan dulu).'))return;
    try{safe(()=>localStorage.setItem(PREV,JSON.stringify(S)));S=mig(JSON.parse(raw));AIS=null;save();render();toast('Data lama dipulihkan')}catch(e){toast('Gagal memulihkan: '+e.message)}
  }
};
document.addEventListener('click',e=>{
  const tp=e.target.closest('.pt,.bar1');
  if(tp&&tp.dataset.tip){
    const w=tp.closest('.chw'),b=w&&w.querySelector('[data-tipbox]');if(b)b.textContent=tp.dataset.tip;
    const svg=tp.closest('svg'),cx=parseFloat(tp.dataset.cx),cy=parseFloat(tp.dataset.cy);
    if(svg&&!isNaN(cx)){
      const bd=svg.querySelector('.selband'),bb=svg.querySelector('.bub'),VW=svg.viewBox.baseVal.width,t0=+svg.dataset.t,b0=+svg.dataset.b;
      if(bd){bd.setAttribute('x',cx-14);bd.setAttribute('width',28);bd.setAttribute('y',t0);bd.setAttribute('height',b0-t0)}
      const v=tp.dataset.v;
      if(bb&&v){
        const tx=bb.querySelector('text'),rc=bb.querySelector('rect');tx.textContent=v;
        const wd=v.length*6.3+16;let x=Math.min(Math.max(2,cx-wd/2),VW-wd-2),y=cy-30;if(y<2)y=cy+10;
        rc.setAttribute('width',wd);rc.setAttribute('x',x);rc.setAttribute('y',y);tx.setAttribute('x',x+wd/2);tx.setAttribute('y',y+13);bb.style.display='';
      }
    }
    return}
  const zm=e.target.closest('img.zm');
  if(zm&&zm.src&&zm.src.startsWith('data:')){const lb=document.createElement('div');lb.id='lb';lb.innerHTML='<img alt="foto">';lb.firstChild.src=zm.src;lb.onclick=()=>lb.remove();document.body.appendChild(lb);e.stopPropagation();return}
  if(e.target.id==='modal'){closeSheet();return}
  const el=e.target.closest('[data-a]');if(!el)return;
  if(['SELECT','INPUT','TEXTAREA'].includes(el.tagName))return;
  const f=ACT[el.dataset.a];if(!f)return;
  try{f(el,e)}catch(err){console.error(err);toast('Terjadi kesalahan: '+err.message)}
});
document.addEventListener('change',e=>{
  const el=e.target;
  if(el.dataset.done&&cur()){const s=cur();s.done[el.dataset.done]=el.checked;save();render();return}
  if(el.dataset.a&&['SELECT','INPUT'].includes(el.tagName)&&ACT[el.dataset.a]){ACT[el.dataset.a](el);return}
  if(el.dataset.photo&&SH){
    const nm=el.dataset.photo,f=el.files[0];if(!f)return;
    processPhoto(f).then(d=>{const st=SH&&SH.ph[nm];if(st){st.data=d;st.removed=false;drawPhotoField(nm)}}).catch(x=>toast(x.message));el.value='';return
  }
  if(el.dataset.aiphoto!==undefined&&AIS){
    const mx=aiMaxPhotos(),fs=[...el.files];el.value='';
    (async()=>{for(const f of fs){if(AIS.photos.length>=mx){toast(`Maksimal ${mx} foto per analisis`);break}try{AIS.photos.push(await processPhoto(f))}catch(x){toast(x.message)}}renderAIPart()})();return
  }
  if(el.dataset.full!==undefined&&(el.dataset.cc||el.dataset.cr)){calcInputHandler(el);render();return}
  if(el.dataset.aic){aicHandler(el);return}
  if(el.id==='impFile'){if(el.files[0])importFile(el.files[0]);el.value='';return}
});
function calcInputHandler(el){
  if(el.dataset.cc)CALC[el.dataset.cc]=el.value;
  else if(el.dataset.cr!==undefined){const r=CALC.rows[+el.dataset.cr];if(r)r[el.dataset.cf]=el.value}
}
function aicHandler(el){
  const path=el.dataset.aic.split('.'),a=S.settings.ai;let v=el.value.trim();
  if(path.length===2){
    const[p,k]=path;
    if(k==='timeout'){v=Math.min(300,Math.max(10,Math.round(num(v)||90)));el.value=v}
    if(k==='model'&&!v){toast('Model ID tidak boleh kosong');el.value=a[p].model;return}
    if(k==='proxy'&&v&&!/^https:\/\//i.test(v)){toast('URL proxy harus diawali https://');el.value=a[p].proxy;return}
    a[p][k]=v;AICONN[p]={s:'none',msg:''};
  }else if(path[0]==='maxPhotos'){a.maxPhotos=Math.min(4,Math.max(1,Math.round(num(v)||3)));el.value=a.maxPhotos}
  save();
}
document.addEventListener('input',e=>{
  const el=e.target;
  if(el.dataset.ai&&AIS){AIS[el.dataset.ai]=el.value;return}
  if((el.dataset.cc||el.dataset.cr!==undefined)&&el.dataset.full===undefined){calcInputHandler(el);const o=$('#calcOut');if(o)o.innerHTML=calcOutHTML();return}
  if(el.id==='cvM'||el.id==='cvH'){const m=$('#cvM'),h=$('#cvH');if(el.id==='cvM'){const n=num(m.value);h.value=n==null?'':String(Math.round(n/10000*1e6)/1e6)}else{const n=num(h.value);m.value=n==null?'':String(Math.round(n*10000*100)/100)}return}
  if(el.id==='q'){$('#glist').innerHTML=gList(el.value);return}
  if(SH&&el.closest('#sform')){const f=SH.o.fields.find(x=>x.n===el.name&&x.hint);if(f)updHint(f)}
});
document.addEventListener('submit',e=>{if(e.target.id==='sform'){e.preventDefault();submitSheet()}});
$('#sel').onchange=e=>{S.active=e.target.value;AIS=null;save();render()};
$('#bAdd').onclick=()=>openSeasonForm(false);
$('#bSet').onclick=()=>openSeasonForm(true);
window.addEventListener('error',e=>{console.error(e.error||e.message);toast('Terjadi kesalahan tak terduga. Datamu aman.')});
window.addEventListener('unhandledrejection',e=>{console.error(e.reason);const m=String(e.reason&&e.reason.message||e.reason||'');if(m)toast(scrubAll(m).slice(0,120))});

/* ---- mulai ---- */
load();loadKeys();applyTheme();render();
setInterval(checkReminders,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkReminders()});
checkReminders();
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){
  window.addEventListener('load',()=>!document.querySelector('link[rel=manifest]')?0:navigator.serviceWorker.register('sw.js').then(r=>{
    r.addEventListener('updatefound',()=>{const w=r.installing;if(w)w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)toast('Versi baru siap. Tutup lalu buka lagi aplikasinya.')})});
  }).catch(()=>{}));
}
