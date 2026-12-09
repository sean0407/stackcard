/* Stackcard 名片匣 v1 — 掃描：上傳、排隊辨識、核對、存檔 */
(function(){
'use strict';
const SC=window.SC,{$,esc,t}=SC;
const items=[];let running=false,seq=0,ticker=null,aiPending=true,backTarget=null;

/* 表單（掃描核對與編輯共用） */
/* stat(k)：欄位辨識狀態 ok／unsure／none／edited，只在掃描核對時顯示 */
const fsBadge=st=>st?'<em class="fs fs-'+st+'">'+esc(t('fs_'+st))+'</em>':'';
SC.formHTML=(d,extra,stat)=>'<div class="form">'+SC.FIELDS.map(k=>{
  const w=SC.WIDE.has(k),id='f'+(seq++),st=stat?stat(k):'',cls=st==='unsure'?' class="unsure"':'';
  const ctl=w?'<textarea id="'+id+'" data-f="'+k+'" rows="2"'+cls+'>'+esc(d[k])+'</textarea>':'<input id="'+id+'" data-f="'+k+'" value="'+esc(d[k])+'" autocomplete="off"'+cls+(k==='email'?' inputmode="email"':/mobile|phone|fax|taxId/.test(k)?' inputmode="tel"':'')+'>';
  return '<label class="fld'+(w?' w':'')+'" for="'+id+'"><span>'+esc(t('f_'+k))+fsBadge(st)+'</span>'+ctl+'</label>';
}).join('')+(extra||'')+'</div>';
const fieldStat=it=>it.ai?k=>it.edited.has(k)?'edited':it.unsure&&it.unsure.has(k)?'unsure':it.ai.has(k)?'ok':'none':null;
SC.listInputs=(groups,tags)=>'<label class="fld"><span>'+esc(t('groups'))+'</span><input data-x="groups" list="groupList" value="'+esc(groups.join(', '))+'" placeholder="'+esc(t('listPh'))+'" autocomplete="off"></label>'
  +'<label class="fld"><span>'+esc(t('tags'))+'</span><input data-x="tags" list="tagList" value="'+esc(tags.join(', '))+'" placeholder="'+esc(t('listPh'))+'" autocomplete="off"></label>';
SC.splitList=s=>SC.list(String(s||'').split(/[,，、;；]/));

/* AI 指令 */
function prompt(n){return [
  n>1?'You are reading TWO photos of ONE business card: image 1 is the front, image 2 is the back.':'You are reading one photo of a business card.',
  'Reply with ONLY one JSON object and no other text, in exactly this shape:',
  '{"isCard":true,"fields":{"name":"","nameAlt":"","title":"","company":"","dept":"","mobile":"","phone":"","fax":"","email":"","website":"","address":"","line":"","social":"","taxId":"","note":""},"unsure":[],"images":['+(n>1?'{"corners":[[x,y],[x,y],[x,y],[x,y]],"up":"top"},{"corners":null,"up":"top"}':'{"corners":[[x,y],[x,y],[x,y],[x,y]],"up":"top"}')+']}',
  'Field rules:',
  '- The card may be in Traditional Chinese, Simplified Chinese, English, Japanese or Korean, often mixed. Copy text exactly as printed. Never translate. Never convert between Traditional and Simplified characters.',
  '- name: the person\'s main name (the most prominent one; if printed in several languages, the one in the card\'s main language). nameAlt: the same person\'s name in the other languages or scripts, joined by " / ".',
  '- title: job title(s). company: full company name (a company name in another language goes after " / "). dept: department or division.',
  '- mobile: mobile/cell numbers. phone: landline numbers including the extension, e.g. "02-2345-6789 #123". fax: fax numbers. Keep country codes and the printed format.',
  '- email; website as printed; address: the full postal address (addresses in different languages joined by " / ").',
  '- line: LINE ID only. social: other social or messaging accounts written like "WeChat: abc", "Instagram: @abc", "LinkedIn: ...", joined by " / ".',
  '- taxId: Taiwan unified business number (8 digits, often labelled 統一編號 or 統編) or another labelled company registration number.',
  '- note: other useful printed information that fits no other field, kept short.',
  '- Leave a field "" if it is not printed or not readable. Never guess or invent. Several values in one field: join them with " / ".',
  '- "unsure": the names of the fields you filled but are not fully sure about (blurry, tiny, cut off, glare, handwriting, or unclear which field it belongs to). Use [] when you are sure of everything.',
  'Image rules:',
  '- For each image, in order, "corners" are the four corners of the card itself (the paper edge, not the table or background) in that photo as [x,y] on a 0-1000 scale of the photo\'s width and height (x from the left edge, y from the top edge), in the order top-left, top-right, bottom-right, bottom-left as seen in the photo. Look carefully at where the card\'s edge meets the background. Use null when the card\'s edges are not visible.',
  '- "up": which edge of the photo the top of the card\'s main printed text points to: "top" if the text already reads normally, "bottom" if the text is upside down, "left" or "right" if the text runs sideways.',
  'If the photos do not show a business card, set "isCard": false and leave every field "".',
  'Example: {"isCard":true,"fields":{"name":"王小明","nameAlt":"Ming Wang","title":"業務經理","company":"範例股份有限公司","dept":"海外業務部","mobile":"0912-345-678","phone":"02-2345-6789 #123","fax":"","email":"ming@example.com","website":"www.example.com","address":"台北市信義區信義路五段7號","line":"","social":"","taxId":"12345678","note":""},"unsure":["dept"],"images":[{"corners":[[112,180],[905,160],[921,742],[98,770]],"up":"top"}]}'
].join('\n')}

/* 錯誤代碼 → 白話說明與下一步 */
const ERR={
  not_granted:'e_noai',sampling_disabled:'e_noai',not_declared:'e_noai',capability_disabled:'e_noai',capability_removed:'e_noai',images_unavailable:'e_noai',
  rate_limited:'e_rate',session_expired:'e_session',image_rejected:'e_image',refused:'e_refused',
  invalid_json:'e_format',empty_completion:'e_format',prompt_too_large:'e_image',invalid_request:'e_format',transform_error:'e_format',queue_overflow:'e_net',
  not_card:'e_notcard',empty:'e_empty',cancelled:'e_cancel',timeout:'e_net',read:'e_read',offline:'e_offline',upstream_error:'e_net'
};
const STOP_ALL=new Set(['e_noai','e_rate','e_session']);
const canAI=()=>!!(SC.cap.sample&&SC.cap.images);

function el(it){let e=$('q-'+it.key);if(!e){e=document.createElement('article');e.className='qi';e.id='q-'+it.key;$('queue').append(e)}return e}
function picOf(it,side){const o=it.out[side];if(!o)return '';return it.useCrop?o.urlC:o.urlP}
function draw(it){
  const e=el(it);const K=it.key;const btn=(a,label,cls)=>'<button class="btn sm '+(cls||'ghost')+'" data-a="'+a+'" data-k="'+K+'">'+esc(label)+'</button>';
  const thumb=it.preview?'<img class="qthumb" src="'+esc(it.preview)+'" alt="">':'<div class="qthumb"></div>';
  const no=items.indexOf(it)+1;
  if(it.status!=='done'){
    let body='';
    if(it.status==='prep')body='<span class="tag">'+esc(t('st_prep'))+'</span>';
    else if(it.status==='wait')body='<span class="tag">'+esc(aiPending?t('st_waitAi'):t('st_wait'))+'</span><div class="row">'+(it.raw.b?'':btn('addback',t('addBack')))+btn('drop',t('remove'))+'</div>';
    else if(it.status==='run')body='<span class="tag hot"><span class="spin"></span>'+esc(t('st_run'))+' <b class="elapsed">0</b> '+esc(t('sec'))+'</span><p class="small">'+esc(t('st_runHint'))+'</p><div class="row">'+btn('cancel',t('cancel'))+'</div>';
    else{const k=it.err||'e_net';
      body='<p class="errt">'+esc(t(k))+'</p><p class="small">'+esc(t(k+'_next'))+'</p><div class="row">'
        +(it.raw.f&&canAI()&&k!=='e_read'?btn('retry',t('retry'),'red'):'')
        +btn('manual',t('toManual'))+(k==='e_read'||k==='e_image'||k==='e_notcard'||k==='e_empty'||k==='e_refused'?btn('replace',t('replacePhoto')):'')+btn('drop',t('remove'))+'</div>';}
    e.className='qi';e.innerHTML='<div class="qno">'+no+'</div>'+thumb+'<div class="qb">'+(it.raw.b?'<span class="small">'+esc(t('twoSided'))+'</span>':'')+body+'</div>';
    return;
  }
  const side=it.side,hasB=!!it.out.b,o=it.out[side],cropOK=!!(it.out.f&&(it.out.f.cropped||(it.out.b&&it.out.b.cropped)));
  const pics=it.out.f?'<div class="pics">'
    +(hasB?'<div class="seg">'+['f','b'].map(s=>'<button class="btn sm '+(s===side?'':'ghost')+'" data-a="side" data-s="'+s+'" data-k="'+K+'">'+esc(t(s==='f'?'front':'back'))+'</button>').join('')+'</div>':'')
    +'<button class="picbtn" data-a="zoom" data-k="'+K+'" aria-label="'+esc(t('zoom'))+'"><img src="'+esc(picOf(it,side))+'" alt="'+esc(t(side==='f'?'front':'back'))+'"></button>'
    +(o?'<p class="small cropst">'+esc(t(!o.cropped?(it.geo&&it.geo[side]&&it.geo[side].manual?'cropOff':'noCrop'):it.useCrop?(it.geo&&it.geo[side]&&it.geo[side].manual?'cropManual':'cropAuto'):'cropOff'))+'</p>':'')
    +(o&&!it.saving?'<div class="row">'+btn('adjust',t('adjust'))+btn('rot',t('rot90'))+'</div>':'')
    +(cropOK?'<label class="check small"><input type="checkbox" data-a="crop" data-k="'+K+'"'+(it.useCrop?' checked':'')+'> '+esc(t('useCrop'))+'</label>':'')
    +'<div class="row">'+(hasB?'':btn('addback',t('addBack')))+(it.ms?'<span class="small">'+esc(t('took',{s:(it.ms/1000).toFixed(1)}))+'</span>':'')+'</div></div>'
    :'<div class="pics"><div class="nopic small">'+esc(t('manualNoPic'))+'</div><div class="row">'+btn('replace',t('addPhoto'))+'</div></div>';
  e.className='qi done';
  e.innerHTML='<div class="qno">'+no+'</div><div class="rv">'+pics+'<div class="frm"><div class="duphint">'+SC.dupHTML(it.data,null)+'</div>'
    +(it.ai?'<p class="aisum">'+esc(t('aiSum',{ok:it.ai.size,u:it.unsure?it.unsure.size:0,none:SC.FIELDS.length-it.ai.size}))+'</p>':'')
    +SC.formHTML(it.data,SC.listInputs(it.groups,it.tags),fieldStat(it))
    +'<div class="row">'+btn('save',it.saving?t('saving'):t('saveOne'),'red')+btn('drop',t('discard'))+'</div></div></div>';
  if(it.saving)e.querySelector('[data-a=save]').disabled=true;
}
function progress(){
  const n=items.length;$('progress').hidden=!n;if(!n)return;
  const fin=items.filter(x=>x.status==='done'||x.status==='err').length,bad=items.filter(x=>x.status==='err').length,ok=items.filter(x=>x.status==='done').length;
  $('progText').textContent=t('progress',{done:fin,total:n,err:bad});
  $('progBar').style.width=(n?fin/n*100:0)+'%';
  $('saveAll').hidden=ok<2;$('clearDone').hidden=!bad;$('retryAll').hidden=!(canAI()&&items.filter(x=>x.status==='err'&&x.raw.f&&x.err!=='e_read').length>1);
  const run=items.some(x=>x.status==='run');
  if(run&&!ticker)ticker=setInterval(()=>{items.filter(x=>x.status==='run').forEach(x=>{const b=$('q-'+x.key)?.querySelector('.elapsed');if(b)b.textContent=Math.floor((Date.now()-x.t0)/1000)})},1000);
  if(!run&&ticker){clearInterval(ticker);ticker=null}
}
function redrawAll(){items.forEach(draw);progress()}
function freeItem(it){Object.values(it.out).forEach(o=>{if(!o)return;URL.revokeObjectURL(o.urlC);if(o.urlP!==o.urlC)URL.revokeObjectURL(o.urlP)});if(it.preview)URL.revokeObjectURL(it.preview)}
function removeItem(it){const i=items.indexOf(it);if(i<0)return;if(it.ctl)it.ctl.abort();items.splice(i,1);freeItem(it);$('q-'+it.key)?.remove();items.forEach(x=>{const n=$('q-'+x.key)?.querySelector('.qno');if(n)n.textContent=items.indexOf(x)+1});progress()}
const newItem=extra=>({key:'k'+(seq++),status:'prep',raw:{},out:{},data:SC.blank(),edited:new Set(),useCrop:true,side:'f',groups:SC.splitList($('batchGroup').value),tags:[],up:{},...extra});

/* 加入照片 */
async function prepInto(it,side,file){
  const r=await SC.prepImage(file);it.raw[side]=r;
  if(side==='f'&&!it.preview)it.preview=URL.createObjectURL(r.ai);
}
async function addFiles(files){
  files=[...files].filter(f=>/^image\//.test(f.type)||/\.(heic|heif|jpe?g|png|webp|gif)$/i.test(f.name||''));
  if(!files.length){SC.toast(t('needImage'));return}
  const groups=[];
  if($('paired').checked)for(let i=0;i<files.length;i+=2)groups.push(files.slice(i,i+2));else files.forEach(f=>groups.push([f]));
  const its=groups.map(g=>{const it=newItem({files:g});items.push(it);draw(it);return it});
  progress();el(its[0]).scrollIntoView({block:'nearest',behavior:'smooth'});
  for(const it of its){
    if(!items.includes(it))continue;
    try{await prepInto(it,'f',it.files[0]);if(it.files[1])await prepInto(it,'b',it.files[1]);it.status='wait'}
    catch(_){it.status='err';it.err='e_read'}
    if(!items.includes(it))continue;
    if(it.status==='wait'&&!aiPending&&!canAI()){it.status='err';it.err='e_offline'}
    draw(it);progress();pump();
  }
}
async function buildSides(it,useGeo){
  for(const side of ['f','b']){
    const raw=it.raw[side];if(!raw)continue;
    const old=it.out[side];
    const g=(useGeo&&it.geo&&it.geo[side])||{};
    try{
      const c=await SC.makeSide(raw.src,g.corners,g.rotate,!!useGeo,!g.manual);
      if(useGeo&&!g.manual){it.autoQ=it.autoQ||{};it.autoQ[side]=c.quad;it.autoR=it.autoR||{};it.autoR[side]=+g.rotate||0}/* 自動結果留著，給「回到自動結果」用 */
      const p=c.cropped?await SC.makeSide(raw.src,null,g.rotate,false):c;
      const urlC=URL.createObjectURL(c.blob);
      it.out[side]={raw,crop:c,plain:p,cropped:c.cropped,urlC,urlP:p===c?urlC:URL.createObjectURL(p.blob)};
      if(old){URL.revokeObjectURL(old.urlC);if(old.urlP!==old.urlC)URL.revokeObjectURL(old.urlP)}
    }catch(_){/* 讀不到就不放圖，名片資料照樣可以存；換過照片時不要留著舊圖 */
      if(old&&old.raw!==raw){URL.revokeObjectURL(old.urlC);if(old.urlP!==old.urlC)URL.revokeObjectURL(old.urlP);delete it.out[side]}}
  }
  if(!it.cardId)SC.gcAssets(Object.values(it.up||{}));/* 照片換了，舊的上傳檔沒用了 */
  it.up={};
}
function fail(it,code){
  const k=ERR[code]||'e_net';it.status='err';it.err=k;it.ctl=null;
  if(k==='e_noai'){SC.cap.sample=null;SC.emit('aiState')}
  if(STOP_ALL.has(k))items.filter(x=>x.status==='wait').forEach(x=>{x.status='err';x.err=k;draw(x)});
  draw(it);
}
async function run(it){
  it.status='run';it.t0=Date.now();const ctl=it.ctl=new AbortController();draw(it);progress();
  const to=setTimeout(()=>ctl.abort('timeout'),120000);/* 兩分鐘沒回應就算失敗，不會一直停在辨識中 */
  const stop=new Promise((_,rej)=>ctl.signal.addEventListener('abort',()=>rej({})));
  const imgs=[it.raw.f.ai,it.raw.b&&it.raw.b.ai].filter(Boolean).slice(0,Math.max(1,(SC.cap.images&&SC.cap.images.maxCount)||2));
  let v;
  try{v=await Promise.race([SC.cap.sample.json(prompt(imgs.length),{images:imgs,signal:ctl.signal,modelTier:'default',effort:'low'}),stop])}
  catch(e){clearTimeout(to);if(items.includes(it)&&it.ctl===ctl)fail(it,ctl.signal.aborted?(ctl.signal.reason==='timeout'?'timeout':'cancelled'):(e&&typeof e.code==='string'&&e.code)||'upstream_error');return}
  clearTimeout(to);
  if(!items.includes(it)||it.ctl!==ctl)return;
  it.ms=Date.now()-it.t0;it.ctl=null;
  if(!v||typeof v!=='object'||Array.isArray(v)){fail(it,'invalid_json');return}
  if(v.isCard===false){fail(it,'not_card');return}
  const f=SC.cleanFields(v.fields&&typeof v.fields==='object'?v.fields:v);
  if(!SC.FIELDS.some(k=>f[k])){fail(it,'empty');return}
  SC.FIELDS.forEach(k=>{if(!it.edited.has(k))it.data[k]=f[k]});
  it.ai=new Set(SC.FIELDS.filter(k=>f[k]));it.unsure=new Set((Array.isArray(v.unsure)?v.unsure:[]).filter(k=>it.ai.has(k)));
  const im=Array.isArray(v.images)?v.images:[],gi=x=>x&&typeof x==='object'?{corners:x.corners,rotate:SC.upToDeg(x.up,x.rotate)}:{};
  it.geo={f:gi(im[0]),b:gi(im[1])};
  await buildSides(it,true);
  if(!items.includes(it))return;
  it.status='done';SC.countUse();draw(it);
}
async function pump(){
  if(running)return;running=true;
  try{let it;while(canAI()&&(it=items.find(x=>x.status==='wait'&&x.raw.f)))await run(it)}
  finally{running=false;progress()}
}
/* AI 連線結果出來後呼叫：不能用就把排隊中的改成失敗，不會卡在排隊 */
SC.scanAiSettled=()=>{aiPending=false;if(canAI()){items.filter(x=>x.status==='wait').forEach(draw);pump();return}
  items.filter(x=>x.status==='wait').forEach(x=>{x.status='err';x.err='e_offline';draw(x)});items.filter(x=>x.status==='err').forEach(draw);progress()};

async function save(it){
  if(it.saving)return;
  const d=SC.cleanFields(it.data);
  if(!SC.FIELDS.some(k=>d[k])){SC.toast(t('needOne'));return}
  it.saving=true;draw(it);
  const img={f:'',b:''};let thumb='',lost=false,had=false;
  for(const side of ['f','b']){
    const o=it.out[side];if(!o)continue;had=true;
    const pick=it.useCrop?o.crop:o.plain;if(side==='f')thumb=pick.thumb;
    const key=side+(it.useCrop?'c':'p');
    if(it.up[key]){img[side]=it.up[key];continue}
    if(SC.cap.assets){try{const r=await SC.cap.assets.upload(pick.blob,{type:'image/jpeg'});img[side]=it.up[key]=r.id}catch(_){lost=true}}else lost=true;
  }
  const now=Date.now();
  const body={...d,groups:it.groups,tags:it.tags,star:false,remind:null,img,thumb,createdAt:now,updatedAt:now};
  it.cardId=it.cardId||SC.newId();/* 重試用同一個 id，不會多出一筆 */
  const ok=items.includes(it)&&await SC.saveCard(it.cardId,body);
  it.saving=false;
  if(ok){const name=SC.dn(d);removeItem(it);SC.toast(had&&lost?t('savedNoImg',{name}):t('savedOne',{name}))}
  else if(items.includes(it))draw(it);
}

/* 手動調整裁切：拖四個角、旋轉 */
async function setGeo(it,side,g,keepCrop){
  if(it.saving||it.status!=='done')return;
  it.geo=it.geo||{};it.geo[side]=g;if(!keepCrop)it.useCrop=true;
  const prev=it.status;it.status='prep';draw(it);
  await buildSides(it,true);if(!items.includes(it))return;it.status=prev;draw(it);
}
function openAdjust(it){
  const side=it.side,raw=it.raw[side],o=it.out[side];if(!raw||!o)return;
  const g=(it.geo&&it.geo[side])||{},auto=it.autoQ&&it.autoQ[side];
  const full=[[0,0],[1000,0],[1000,1000],[0,1000]],inset=[[60,60],[940,60],[940,940],[60,940]];
  const autoR=(it.autoR&&it.autoR[side])||0;
  let pts=(g.manual&&Array.isArray(g.corners)?g.corners:o.crop.quad||auto||inset).map(p=>[...p]),rot=((+g.rotate||0)%360+360)%360;
  const url=URL.createObjectURL(raw.src);
  const d=SC.dialog({title:t('adjTitle'),wide:true,onClose:()=>URL.revokeObjectURL(url),html:
    '<p class="small">'+esc(t('adjHint'))+'</p><div class="adj"><div class="adjstage"><img alt=""><svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"><polygon></polygon></svg>'
    +[0,1,2,3].map(i=>'<button type="button" class="hdl" data-i="'+i+'" aria-label="'+esc(t('adjCorner',{n:i+1}))+'"></button>').join('')+'</div></div>'
    +'<div class="row"><button class="btn sm ghost" data-r="-90">↺ '+esc(t('adjLeft'))+'</button><button class="btn sm ghost" data-r="90">↻ '+esc(t('adjRight'))+'</button><span class="small adjrot"></span></div>'
    +'<div class="row"><button class="btn sm ghost" id="adjFull">'+esc(t('adjFull'))+'</button>'+(auto?'<button class="btn sm ghost" id="adjReset">'+esc(t('adjReset'))+'</button>':'')+'</div>'
    +'<p class="small errt" id="adjBad" hidden>'+esc(t('adjBad'))+'</p><div class="row"><button class="btn red" id="adjApply">'+esc(t('adjApply'))+'</button><button class="btn ghost" id="adjCancel">'+esc(t('cancel'))+'</button></div>'});
  const E=d.el,stage=E.querySelector('.adjstage'),img=E.querySelector('img'),poly=E.querySelector('polygon'),hs=[...E.querySelectorAll('.hdl')];
  img.src=url;
  const paint=()=>{poly.setAttribute('points',pts.map(p=>p.join(',')).join(' '));hs.forEach((h,i)=>{h.style.left=pts[i][0]/10+'%';h.style.top=pts[i][1]/10+'%'});E.querySelector('.adjrot').textContent=t('adjRot',{d:rot});const ok=SC.quadOK(pts);E.querySelector('#adjBad').hidden=ok;E.querySelector('#adjApply').disabled=!ok;poly.classList.toggle('bad',!ok)};
  paint();
  hs.forEach((h,i)=>{
    h.addEventListener('pointerdown',e=>{e.preventDefault();h.setPointerCapture(e.pointerId);h.classList.add('on')});
    h.addEventListener('pointermove',e=>{if(!h.hasPointerCapture(e.pointerId))return;const r=stage.getBoundingClientRect();
      pts[i]=[Math.round(Math.min(1000,Math.max(0,(e.clientX-r.left)/r.width*1000))),Math.round(Math.min(1000,Math.max(0,(e.clientY-r.top)/r.height*1000)))];paint()});
    const up=e=>{if(h.hasPointerCapture(e.pointerId))h.releasePointerCapture(e.pointerId);h.classList.remove('on')};
    h.addEventListener('pointerup',up);h.addEventListener('pointercancel',up);
    h.addEventListener('keydown',e=>{const m={ArrowLeft:[-5,0],ArrowRight:[5,0],ArrowUp:[0,-5],ArrowDown:[0,5]}[e.key];if(!m)return;e.preventDefault();
      pts[i]=[Math.min(1000,Math.max(0,pts[i][0]+m[0])),Math.min(1000,Math.max(0,pts[i][1]+m[1]))];paint()});
  });
  E.querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{rot=((rot+ +b.dataset.r)%360+360)%360;paint()});
  E.querySelector('#adjFull').onclick=()=>{pts=full.map(p=>[...p]);paint()};
  if(auto)E.querySelector('#adjReset').onclick=()=>{pts=auto.map(p=>[...p]);rot=autoR;paint()};
  E.querySelector('#adjCancel').onclick=d.close;
  E.querySelector('#adjApply').onclick=async()=>{d.close();if(!items.includes(it))return;await setGeo(it,side,{corners:pts,rotate:rot,manual:true})};
}

/* 事件 */
function find(k){return items.find(x=>x.key===k)}
function bind(){
  const q=$('queue');
  q.addEventListener('input',e=>{
    const tg=e.target,it=find(tg.closest('.qi')?.id.slice(2));if(!it)return;
    if(tg.dataset.f){it.data[tg.dataset.f]=tg.value.trim();it.edited.add(tg.dataset.f);
      if(it.ai){tg.classList.remove('unsure');const em=tg.closest('.fld')?.querySelector('.fs');if(em){em.className='fs fs-edited';em.textContent=t('fs_edited')}}if(tg.dataset.f==='email'||tg.dataset.f==='mobile'){const h=$('q-'+it.key).querySelector('.duphint');if(h)h.innerHTML=SC.dupHTML(it.data,null)}}
    else if(tg.dataset.x)it[tg.dataset.x]=SC.splitList(tg.value);
  });
  q.addEventListener('change',e=>{const tg=e.target;if(tg.dataset.a!=='crop')return;const it=find(tg.dataset.k);if(!it)return;it.useCrop=tg.checked;const im=$('q-'+it.key).querySelector('.picbtn img');if(im)im.src=picOf(it,it.side)});
  q.addEventListener('click',async e=>{
    const b=e.target.closest('[data-a]');if(!b||b.tagName==='INPUT')return;const it=find(b.dataset.k);if(!it)return;const a=b.dataset.a;
    if(a==='drop'){removeItem(it);if(!it.cardId)SC.gcAssets(Object.values(it.up||{}))}
    else if(a==='cancel'){if(it.ctl)it.ctl.abort()}
    else if(a==='retry'){if(!canAI()){draw(it);return}it.status='wait';draw(it);progress();pump()}
    else if(a==='manual'){it.status='prep';draw(it);await buildSides(it,false);if(!items.includes(it))return;it.status='done';draw(it);progress()}
    else if(a==='replace'){backTarget={key:it.key,side:'f'};$('backFile').click()}
    else if(a==='addback'){backTarget={key:it.key,side:'b'};$('backFile').click()}
    else if(a==='side'){it.side=b.dataset.s;draw(it)}
    else if(a==='zoom'){const src=picOf(it,it.side);if(src)SC.zoom(src)}
    else if(a==='adjust'){if(!it.saving)openAdjust(it)}
    else if(a==='rot'){const s=it.side,o=it.out[s];if(!o||it.saving)return;const g=(it.geo&&it.geo[s])||{};
      setGeo(it,s,{corners:o.crop.quad,rotate:((+g.rotate||0)+90)%360,manual:true},true)}
    else if(a==='save')save(it);
  });
  $('backFile').addEventListener('change',async()=>{
    const f=$('backFile').files[0];$('backFile').value='';const tgt=backTarget;backTarget=null;if(!f||!tgt)return;
    const it=find(tgt.key);if(!it||it.status==='run')return;
    const prev=it.status;it.status='prep';draw(it);
    try{await prepInto(it,tgt.side,f);if(tgt.side==='f'){if(it.preview)URL.revokeObjectURL(it.preview);it.preview=URL.createObjectURL(it.raw.f.ai)}}
    catch(_){it.status=prev;draw(it);SC.toast(t('e_read'));return}
    if(!items.includes(it))return;
    if(canAI()){it.status='wait';if(tgt.side==='b')it.side='f'}
    else if(aiPending)it.status='wait';
    else{await buildSides(it,false);it.status=prev==='done'?'done':'err';if(it.status==='err')it.err='e_offline'}
    draw(it);progress();pump();
  });
  $('saveAll').onclick=async()=>{for(const it of items.filter(x=>x.status==='done'))await save(it)};
  $('retryAll').onclick=()=>{if(!canAI())return;items.filter(x=>x.status==='err'&&x.raw.f&&x.err!=='e_read').forEach(x=>{x.status='wait';draw(x)});progress();pump()};
  $('clearDone').onclick=()=>items.filter(x=>x.status==='err').forEach(removeItem);
  const drop=$('drop'),file=$('file'),cam=$('cam');
  drop.addEventListener('click',()=>file.click());
  drop.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();file.click()}});
  $('pick').onclick=()=>file.click();$('shoot').onclick=()=>cam.click();
  [file,cam].forEach(inp=>inp.addEventListener('change',()=>{const fs=[...inp.files];inp.value='';if(fs.length)addFiles(fs)}));
  ['dragenter','dragover'].forEach(n=>drop.addEventListener(n,e=>{e.preventDefault();drop.classList.add('over')}));
  ['dragleave','drop'].forEach(n=>drop.addEventListener(n,e=>{e.preventDefault();drop.classList.remove('over')}));
  drop.addEventListener('drop',e=>addFiles([...(e.dataTransfer?.files||[])]));
  /* 拖偏了也不要讓瀏覽器直接打開圖片、蓋掉整頁 */
  ['dragover','drop'].forEach(n=>window.addEventListener(n,e=>{if(!drop.contains(e.target))e.preventDefault()}));
  $('manual').onclick=()=>{const it=newItem({status:'done'});items.unshift(it);const e=el(it);$('queue').prepend(e);redrawAll();e.scrollIntoView({block:'nearest'});e.querySelector('input')?.focus()};
  SC.on('data',()=>items.filter(x=>x.status==='done').forEach(x=>{const h=$('q-'+x.key)?.querySelector('.duphint');if(h)h.innerHTML=SC.dupHTML(x.data,null)}));
  SC.on('lang',redrawAll);
}
SC.scan={errKey:c=>ERR[c]||'e_net',addFiles,items,bind,prompt,run:pump,_draw:draw};
})();
