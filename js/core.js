/* Stackcard 名片匣 v1 — 共用：語言、狀態、儲存、對話框、匯出格式 */
(function(){
'use strict';
const SC=window.SC={};
const I18N=window.I18N;
const FIELDS=['name','nameAlt','title','company','dept','mobile','phone','fax','email','website','address','line','social','taxId','note'];
SC.FIELDS=FIELDS;
SC.WIDE=new Set(['address','social','note']);
SC.MULTI=new Set(['mobile','phone','fax','email','website','social']);
const $=SC.$=id=>document.getElementById(id);
const esc=SC.esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- 介面語言 ---------- */
let lang='zh-Hant';
SC.lang=()=>lang;
const t=SC.t=(k,v)=>{let s=(I18N[lang]||{})[k];if(s==null)s=I18N['zh-Hant'][k];if(s==null)s=k;return v?s.replace(/\{(\w+)\}/g,(m,n)=>v[n]??''):s};
function applyI18n(root){
  root.querySelectorAll('[data-i]').forEach(e=>{e.textContent=t(e.dataset.i)});
  root.querySelectorAll('[data-ip]').forEach(e=>{e.placeholder=t(e.dataset.ip)});
  root.querySelectorAll('[data-ia]').forEach(e=>{e.setAttribute('aria-label',t(e.dataset.ia))});
}
SC.applyI18n=applyI18n;
function pickLang(){
  let l=null;try{l=localStorage.getItem('sc-lang')}catch(_){}
  if(I18N[l])return l;
  const n=String(navigator.language||'').toLowerCase();
  if(n.startsWith('zh'))return /(cn|sg|hans)/.test(n)?'zh-Hans':'zh-Hant';
  return n.startsWith('en')?'en':'zh-Hant';
}
SC.setLang=l=>{
  lang=I18N[l]?l:'zh-Hant';
  try{localStorage.setItem('sc-lang',lang)}catch(_){}
  document.documentElement.lang=lang;document.title=t('docTitle');
  applyI18n(document);SC.emit('lang');
};
SC.initLang=()=>{lang=pickLang();document.documentElement.lang=lang;document.title=t('docTitle');applyI18n(document)};
SC.pref=(k,v)=>{try{if(v===undefined)return localStorage.getItem('sc-'+k);localStorage.setItem('sc-'+k,v)}catch(_){return null}};

/* ---------- 事件 ---------- */
const ev={};
SC.on=(n,f)=>{(ev[n]=ev[n]||[]).push(f)};
SC.emit=(n,a)=>{(ev[n]||[]).forEach(f=>{try{f(a)}catch(e){console.error(e)}})};

/* ---------- 名片資料 ---------- */
SC.blank=()=>Object.fromEntries(FIELDS.map(k=>[k,'']));
SC.cleanFields=o=>Object.fromEntries(FIELDS.map(k=>[k,String((o&&o[k])??'').trim()]));
const list=v=>Array.isArray(v)?[...new Set(v.map(x=>String(x).trim().slice(0,40)).filter(Boolean))].slice(0,30):[];
SC.list=list;
const assetId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{8,64}$/.test(v)?v:'';
SC.safeImg=s=>typeof s==='string'&&/^data:image\/(jpeg|png|webp);base64,/.test(s)?s:'';
SC.blobUrl=id=>id?'/_blob/'+id:'';
SC.normCard=(id,d)=>{
  d=d||{};const c=SC.cleanFields(d);c.id=id;
  if(!c.nameAlt&&d.nameEn)c.nameAlt=String(d.nameEn).trim();
  c.groups=list(d.groups);c.tags=list(d.tags);c.star=!!d.star;
  const r=d.remind;c.remind=r&&typeof r==='object'&&Number.isFinite(+r.at)&&+r.at>0?{at:+r.at,text:String(r.text||'').slice(0,200),done:!!r.done}:null;
  c.img={f:assetId(d.img&&d.img.f),b:assetId(d.img&&d.img.b)};
  c.thumb=SC.safeImg(d.thumb);c.createdAt=+d.createdAt||0;c.updatedAt=+d.updatedAt||0;
  return c;
};
SC.cardBody=c=>{const b=SC.cleanFields(c);b.groups=list(c.groups);b.tags=list(c.tags);b.star=!!c.star;b.remind=c.remind||null;b.img={f:c.img?.f||'',b:c.img?.b||''};b.thumb=c.thumb||'';b.createdAt=c.createdAt||Date.now();b.updatedAt=c.updatedAt||Date.now();return b};
SC.dn=c=>c.name||c.nameAlt||c.company||c.email||c.mobile||t('noName');
SC.newId=()=>'c'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const normMe=d=>({card:SC.cleanFields(d&&d.card),groups:list(d&&d.groups),usage:d&&typeof d.usage==='object'&&d.usage?{m:String(d.usage.m||''),n:+d.usage.n||0}:{m:'',n:0}});

/* ---------- 狀態與儲存 ---------- */
const st=SC.state={cards:[],me:normMe(null),ready:false,cloud:false,loadNote:''};
SC.cap={sample:null,images:null,assets:null,downloads:null};
const chains=new Map();
function inOrder(id,fn){const p=(chains.get(id)||Promise.resolve()).then(fn,fn);chains.set(id,p.catch(()=>{}));return p}
function memoryStore(){
  const docs=new Map();let cb=null,queued=false;
  const fire=()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;cb&&cb([...docs].map(([id,data])=>({id,data})),true)})};
  const copy=o=>JSON.parse(JSON.stringify(o));
  return{kind:'memory',docs,
    listen(f){cb=f;fire();return()=>{cb=null}},
    set(id,b){docs.set(id,copy(b));fire();return Promise.resolve()},
    update(id,f){if(!docs.has(id))return Promise.reject({code:'invalid_argument'});docs.set(id,{...docs.get(id),...copy(f)});fire();return Promise.resolve()},
    del(id){docs.delete(id);fire();return Promise.resolve()}};
}
function dbStore(db,uid){
  const col=db.collection('data/users/'+uid);
  return{kind:'db',
    listen(f,onErr){return col.onSnapshot(s=>f(s.docs.map(d=>({id:d.id,data:d.data()})),!(s.metadata&&s.metadata.fromCache)),onErr)},
    set:(id,b)=>col.doc(id).set(b),update:(id,f)=>col.doc(id).update(f),del:id=>col.doc(id).delete()};
}
let store=memoryStore(),unlisten=null;
function onDocs(docs,confirmed){
  const cards=[];let me=null;
  for(const {id,data} of docs){if(!data)continue;if(id==='_me')me=data;else if(id[0]!=='_')cards.push(SC.normCard(id,data))}
  st.cards=cards;if(me)st.me=normMe(me);
  if(confirmed&&!st.ready){st.ready=true;st.loadNote='';if(pendUse){const n=pendUse;pendUse=0;SC.countUse(n)}}
  SC.emit('data');
}
SC.startMemory=()=>{st.cloud=false;unlisten=store.listen(onDocs)};
SC.startCloud=async(db,uid)=>{
  const old=store;const next=dbStore(db,uid);
  if(unlisten)unlisten();
  /* 連線前新增的名片搬到雲端，失敗重試一次；仍失敗就告訴使用者 */
  let lost=0;for(const [id,data] of old.docs||[]){if(id[0]==='_')continue;try{await next.set(id,data)}catch(_){try{await next.set(id,data)}catch(_){lost++}}}
  if(lost)setTimeout(()=>SC.toast(t('migrateFail',{n:lost})),500);
  store=next;st.cloud=true;st.ready=false;SC.emit('data');
  const timer=setTimeout(()=>{if(!st.ready){st.loadNote=t('loadSlow');SC.emit('data')}},10000);
  unlisten=store.listen((d,ok)=>{if(ok)clearTimeout(timer);onDocs(d,ok)},()=>{clearTimeout(timer);st.ready=true;st.loadNote=t('loadLost');SC.emit('data')});
};
const fit=b=>new Blob([JSON.stringify(b)]).size>240000?{...b,thumb:''}:b;
function errMsg(e){const c=e&&e.code;return c==='quota_exceeded'?t('errQuota'):c==='resource_exhausted'?t('errBusy'):(c==='revoked'||c==='not_granted')?t('errOffline'):t('errSave')}
SC.saveCard=async(id,body)=>{try{await inOrder(id,()=>store.set(id,fit(body)));return true}catch(e){SC.toast(errMsg(e));return false}};
SC.patchCard=async(id,f)=>{try{await inOrder(id,()=>store.update(id,{...f,updatedAt:Date.now()}));return true}catch(e){SC.toast(errMsg(e));return false}};
SC.removeCard=async id=>{try{await inOrder(id,()=>store.del(id));return true}catch(e){SC.toast(errMsg(e));return false}};
/* 在寫入佇列裡才讀最新的 st.me 再合併，避免兩筆寫入互相蓋掉 */
SC.saveMe=async patch=>{try{await inOrder('_me',async()=>{const m={...st.me,...(typeof patch==='function'?patch(st.me):patch)};await store.set('_me',m);st.me=normMe(m)});return true}catch(e){SC.toast(errMsg(e));return false}};
SC.card=id=>st.cards.find(c=>c.id===id);
/* 預留免費額度計數（v1 不限制，只記錄每月辨識張數） */
let pendUse=0;
SC.countUse=(k=1)=>{if(st.cloud&&!st.ready){pendUse+=k;return}/* 雲端資料還沒到時先記著，避免用預設值蓋掉 */
  const m=new Date().getFullYear()+'-'+String(new Date().getMonth()+1).padStart(2,'0');SC.saveMe(me=>({usage:{m,n:(me.usage&&me.usage.m===m?me.usage.n:0)+k}}))};
/* 刪除名片後，復原時限過了才刪掉沒有其他名片使用的原圖 */
SC.gcAssets=ids=>{const A=SC.cap.assets;if(!A)return;const used=new Set(st.cards.flatMap(c=>[c.img.f,c.img.b]));ids.filter(id=>id&&!used.has(id)).forEach(id=>{A.delete(id).catch(()=>{})})};

/* ---------- 提示訊息 ---------- */
/* 「復原」有自己的計時；一般提示出現時不會提早結束復原，只暫時換掉文字 */
let tt=null,ut=null,undoFn=null,expireFn=null,undoMsg='';
function endUndo(){clearTimeout(ut);const ex=expireFn;expireFn=null;undoFn=null;undoMsg='';$('tbtn').hidden=true;if(ex)ex()}
function endToast(){clearTimeout(tt);if(undoFn){$('tmsg').textContent=undoMsg;$('tbtn').hidden=false;return}$('toast').hidden=true}
SC.toast=(msg,undo,onExpire)=>{
  clearTimeout(tt);
  if(undo){endUndo();undoFn=undo;expireFn=onExpire||null;undoMsg=msg;ut=setTimeout(()=>{endUndo();$('toast').hidden=true},8000)}
  else tt=setTimeout(endToast,3800);
  $('tmsg').textContent=msg;$('tbtn').hidden=!undoFn;$('toast').hidden=false;
};
document.addEventListener('DOMContentLoaded',()=>{$('tbtn').onclick=()=>{const f=undoFn;expireFn=null;endUndo();clearTimeout(tt);$('toast').hidden=true;if(f)f()}});

/* ---------- 對話框（可疊加） ---------- */
const stack=[];
SC.dialog=({title,html,wide,full,onClose})=>{
  const ov=document.createElement('div');ov.className='ov'+(full?' full':'');
  ov.innerHTML='<div class="dlg'+(wide?' wide':'')+'" role="dialog" aria-modal="true"><div class="dh"><h2></h2><button class="x" type="button"></button></div><div class="dbody"></div></div>';
  const hid='dh'+Math.random().toString(36).slice(2,8);ov.querySelector('h2').id=hid;ov.querySelector('.dlg').setAttribute('aria-labelledby',hid);ov.querySelector('h2').textContent=title||'';const x=ov.querySelector('.x');x.textContent='×';x.setAttribute('aria-label',t('close'));
  const body=ov.querySelector('.dbody');body.innerHTML=html||'';
  const back=document.activeElement;let down=false,closed=false;
  const api={el:body,ov,close(){if(closed)return;closed=true;ov.remove();const i=stack.indexOf(api);if(i>=0)stack.splice(i,1);if(!stack.length)document.body.classList.remove('lock');if(back&&back.focus&&document.contains(back))back.focus();onClose&&onClose()}};
  x.onclick=api.close;
  ov.addEventListener('mousedown',e=>{down=e.target===ov});
  ov.addEventListener('click',e=>{if(e.target===ov&&down)api.close();down=false});
  document.body.append(ov);document.body.classList.add('lock');stack.push(api);
  setTimeout(()=>{(body.querySelector('[autofocus],input,textarea,select,button')||x).focus()},30);
  return api;
};
SC.closeTop=()=>{const d=stack[stack.length-1];if(d){d.close();return true}return false};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&stack.length){e.preventDefault();SC.closeTop()}});

/* ---------- 複製與下載 ---------- */
SC.copy=async(text,okMsg)=>{
  try{await navigator.clipboard.writeText(text);SC.toast(okMsg);return}catch(_){}
  try{const ta=document.createElement('textarea');ta.value=text;ta.style.cssText='position:fixed;top:0;left:0;opacity:0';document.body.append(ta);ta.select();const ok=document.execCommand('copy');ta.remove();if(ok){SC.toast(okMsg);return}}catch(_){}
  const d=SC.dialog({title:t('copyManual'),html:'<p class="small">'+esc(t('copyManualHint'))+'</p><textarea class="mono" readonly rows="10"></textarea>'});
  const ta=d.el.querySelector('textarea');ta.value=text;ta.focus();ta.select();
};
SC.download=async(filename,data,{copyText,okMsg}={})=>{
  const dl=SC.cap.downloads;
  if(!dl){
    // 在 claude.ai 裡卻拿不到下載功能：不自己下載，文字檔改成複製
    if(window.claude){if(copyText!=null)SC.copy(copyText,t('copiedInstead'));else SC.toast(t('dlFail'));return false}
    // 不在 claude.ai 時（本機測試），用瀏覽器下載
    try{const blob=data instanceof Blob?data:new Blob([data],{type:'text/plain;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);SC.toast(okMsg||t('dlStarted'));return true}
    catch(_){if(copyText!=null)SC.copy(copyText,t('copiedInstead'));return false}
  }
  try{await dl.save({filename,data});SC.toast(okMsg||t('dlSaved'));return true}
  catch(e){const c=e&&e.code;
    if(c==='declined')return false;
    if(c==='rate_limited')SC.toast(t('dlBusy'));
    else if(c==='host_unavailable')SC.toast(t('dlHost'));
    else if(copyText!=null){SC.copy(copyText,t('copiedInstead'))}
    else SC.toast(t('dlFail'));
    return false}
};

/* ---------- 格式：vCard ---------- */
const vEsc=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,m=>'\\'+m);
const parts=s=>String(s||'').split(/\s+\/\s+|\s*[\n；;]\s*/).map(x=>x.trim()).filter(Boolean);
SC.parts=parts;
SC.vcard=c=>{
  const L=['BEGIN:VCARD','VERSION:3.0','FN:'+vEsc(c.name||c.nameAlt||c.company||c.email||c.mobile||'Contact'),'N:'+vEsc(c.name||c.nameAlt)+';;;;'];
  if(c.nameAlt&&c.name)L.push('NICKNAME:'+vEsc(c.nameAlt));
  if(c.company||c.dept)L.push('ORG:'+vEsc(c.company)+(c.dept?';'+vEsc(c.dept):''));
  if(c.title)L.push('TITLE:'+vEsc(c.title));
  [['mobile','CELL'],['phone','WORK,VOICE'],['fax','WORK,FAX']].forEach(([k,ty])=>parts(c[k]).forEach(v=>L.push('TEL;TYPE='+ty+':'+vEsc(v))));
  parts(c.email).forEach(v=>L.push('EMAIL;TYPE=INTERNET:'+vEsc(v)));
  parts(c.website).forEach(v=>L.push('URL:'+v.replace(/[\r\n]/g,'')));
  if(c.address)L.push('ADR;TYPE=WORK:;;'+vEsc(c.address)+';;;;');
  const note=[c.line?'LINE: '+c.line:'',c.social,c.taxId?t('f_taxId')+': '+c.taxId:'',c.note].filter(Boolean).join('\n');
  if(note)L.push('NOTE:'+vEsc(note));
  L.push('END:VCARD');return L.join('\r\n');
};

/* ---------- 格式：CSV ---------- */
const qq=s=>'"'+String(s??'').replace(/"/g,'""')+'"';
SC.excelCsv=cards=>{
  const keep=new Set(['mobile','phone','fax','taxId']);
  const cell=(k,v)=>{v=String(v??'');if(!v)return qq('');if(keep.has(k))return qq('="'+v.replace(/"/g,'""')+'"');if(/^[=+\-@\t\r\n]/.test(v))v="'"+v;return qq(v)};
  const head=[...FIELDS.map(k=>t('f_'+k)),t('groups'),t('tags'),t('star'),t('remindCol'),t('createdCol')];
  const rows=cards.map(c=>[...FIELDS.map(k=>cell(k,c[k])),cell('',c.groups.join(', ')),cell('',c.tags.join(', ')),qq(c.star?'★':''),cell('',c.remind&&!c.remind.done?SC.fmtTime(c.remind.at)+' '+c.remind.text:''),qq(c.createdAt?SC.fmtDate(c.createdAt):'')].join(','));
  return '\ufeff'+[head.map(qq).join(','),...rows].join('\r\n');
};
/* Google 聯絡人匯入格式（欄位名稱照 Google 聯絡人匯出檔，必須是英文） */
SC.googleCsv=cards=>{
  const H=['First Name','Middle Name','Last Name','Nickname','Organization Name','Organization Title','Organization Department','Notes','Labels','E-mail 1 - Label','E-mail 1 - Value','E-mail 2 - Label','E-mail 2 - Value','Phone 1 - Label','Phone 1 - Value','Phone 2 - Label','Phone 2 - Value','Phone 3 - Label','Phone 3 - Value','Phone 4 - Label','Phone 4 - Value','Address 1 - Label','Address 1 - Formatted','Website 1 - Label','Website 1 - Value'];
  const rows=cards.map(c=>{
    const em=parts(c.email),ph=[...parts(c.mobile).map(v=>['Mobile',v]),...parts(c.phone).map(v=>['Work',v]),...parts(c.fax).map(v=>['Work Fax',v])].slice(0,4);
    const note=[c.line?'LINE: '+c.line:'',c.social,c.taxId?'Tax ID: '+c.taxId:'',c.note,c.tags.length?'#'+c.tags.join(' #'):''].filter(Boolean).join('\n');
    const r={'First Name':c.name||c.nameAlt,'Nickname':c.name?c.nameAlt:'','Organization Name':c.company,'Organization Title':c.title,'Organization Department':c.dept,'Notes':note,'Labels':['* myContacts',...c.groups].join(' ::: '),
      'E-mail 1 - Label':em[0]?'Work':'','E-mail 1 - Value':em[0]||'','E-mail 2 - Label':em[1]?'Work':'','E-mail 2 - Value':em[1]||'',
      'Address 1 - Label':c.address?'Work':'','Address 1 - Formatted':c.address,'Website 1 - Label':c.website?'Work':'','Website 1 - Value':parts(c.website)[0]||''};
    ph.forEach(([l,v],i)=>{r['Phone '+(i+1)+' - Label']=l;r['Phone '+(i+1)+' - Value']=v});
    return H.map(h=>qq(r[h]||'')).join(',');
  });
  return [H.map(qq).join(','),...rows].join('\r\n');
};

/* ---------- 格式：行事曆 .ics ---------- */
const icsEsc=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,m=>'\\'+m);
function fold(line){const out=[];let cur='',n=0;for(const ch of line){const b=new TextEncoder().encode(ch).length;if(n+b>74){out.push(cur);cur=' ';n=1}cur+=ch;n+=b}out.push(cur);return out.join('\r\n')}
const p2=n=>String(n).padStart(2,'0');
const icsLocal=d=>d.getFullYear()+p2(d.getMonth()+1)+p2(d.getDate())+'T'+p2(d.getHours())+p2(d.getMinutes())+'00';
const icsUtc=d=>d.getUTCFullYear()+p2(d.getUTCMonth()+1)+p2(d.getUTCDate())+'T'+p2(d.getUTCHours())+p2(d.getUTCMinutes())+p2(d.getUTCSeconds())+'Z';
SC.ics=c=>{
  const r=c.remind,s=new Date(r.at),e=new Date(r.at+30*60000);
  const sum=t('icsSummary',{name:SC.dn(c),text:r.text||t('remindDefault')});
  const desc=[c.title,c.company,c.mobile&&t('f_mobile')+': '+c.mobile,c.phone&&t('f_phone')+': '+c.phone,c.email&&'Email: '+c.email].filter(Boolean).join('\n');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Stackcard//v1//ZH','CALSCALE:GREGORIAN','METHOD:PUBLISH','BEGIN:VEVENT','UID:'+c.id+'-'+r.at+'@stackcard','DTSTAMP:'+icsUtc(new Date()),'DTSTART:'+icsLocal(s),'DTEND:'+icsLocal(e),'SUMMARY:'+icsEsc(sum),'DESCRIPTION:'+icsEsc(desc),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsEsc(sum),'TRIGGER:PT0M','END:VALARM','END:VEVENT','END:VCALENDAR'].map(fold).join('\r\n');
};

/* ---------- 日期 ---------- */
SC.fmtTime=ms=>{try{return new Intl.DateTimeFormat(lang,{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(ms))}catch(_){return new Date(ms).toLocaleString()}};
SC.fmtDate=ms=>{const d=new Date(ms);return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())};
SC.toLocalInput=ms=>{const d=new Date(ms);return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())+'T'+p2(d.getHours())+':'+p2(d.getMinutes())};
SC.fromLocalInput=s=>{const m=/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(s||'');return m?new Date(+m[1],+m[2]-1,+m[3],+m[4],+m[5]).getTime():NaN};
SC.endOfToday=()=>{const d=new Date();d.setHours(23,59,59,999);return d.getTime()};
SC.stamp=()=>{const d=new Date();return d.getFullYear()+p2(d.getMonth()+1)+p2(d.getDate())};

/* ---------- 重複與搜尋 ---------- */
const emails=s=>parts(String(s||'').toLowerCase()).filter(x=>x.includes('@'));
const phones=s=>parts(s).map(x=>x.replace(/\D/g,'')).filter(x=>x.length>=8).map(x=>x.slice(-9));
SC.dupOf=(d,self)=>{const E=emails(d.email),P=phones(d.mobile);if(!E.length&&!P.length)return null;return st.cards.find(c=>c.id!==self&&(emails(c.email).some(x=>E.includes(x))||phones(c.mobile).some(x=>P.includes(x))))||null};
SC.dupHTML=(d,self)=>{const c=SC.dupOf(d,self);return c?'<span class="tag hot">'+esc(t('dupHint',{name:SC.dn(c)}))+'</span>':''};
SC.clusters=()=>{
  const cs=st.cards,par=cs.map((_,i)=>i),find=i=>par[i]===i?i:(par[i]=find(par[i]));const seen=new Map();
  const norm=s=>String(s||'').toLowerCase().replace(/[\s.,·・()（）]/g,'');
  cs.forEach((c,i)=>{const keys=[...emails(c.email).map(x=>'e'+x),...phones(c.mobile).map(x=>'m'+x)];if(c.name&&c.company)keys.push('n'+norm(c.name)+'|'+norm(c.company));
    keys.forEach(k=>{if(seen.has(k)){par[find(i)]=find(seen.get(k))}else seen.set(k,i)})});
  const g=new Map();cs.forEach((c,i)=>{const r=find(i);if(!g.has(r))g.set(r,[]);g.get(r).push(c)});
  return [...g.values()].filter(a=>a.length>1);
};
SC.match=(c,q)=>{
  const words=String(q||'').toLowerCase().split(/\s+/).filter(Boolean);if(!words.length)return true;
  const hay=[...FIELDS.map(k=>c[k]),...c.groups,...c.tags].join('\n').toLowerCase();
  const nums=[c.mobile,c.phone,c.fax,c.taxId].flatMap(parts).map(p=>p.replace(/\D/g,''));
  return words.every(w=>{if(hay.includes(w))return true;const d=w.replace(/[\-+().]/g,'');return /^\d{3,}$/.test(d)&&nums.some(n=>n.includes(d))});
};
})();
