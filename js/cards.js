/* Stackcard 名片匣 v1 — 名片夾：列表、詳細頁、編輯、合併、匯出、提醒 */
(function(){
'use strict';
const SC=window.SC,{$,esc,t}=SC,st=SC.state;
const ui={q:'',sort:SC.pref('sort')||'new',view:SC.pref('view')||'list',group:'',star:false,tag:''};
SC.cardsUI=ui;

/* ---------- 共用小工具 ---------- */
const https=u=>{u=String(u||'').trim();if(!u)return '';if(/^https?:\/\//i.test(u))return /^https:\/\//i.test(u)?u:'https://'+u.slice(7);return /^[\w.-]+\.[a-z]{2,}([/?#].*)?$/i.test(u)?'https://'+u:''};
const tel=s=>String(s||'').replace(/(#|ext\.?|分機|轉).*$/i,'').replace(/[^\d+*#]/g,'');
SC.mapUrl=a=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(a);
const imgSrc=(c,side)=>c.img[side]?SC.blobUrl(c.img[side]):(side==='f'?c.thumb:'');
SC.zoom=src=>{const d=SC.dialog({title:t('zoom'),full:true,html:'<div class="zoomwrap"><img alt=""></div><p class="small">'+esc(t('zoomHint'))+'</p>'});const im=d.el.querySelector('img');im.src=src;im.onclick=()=>im.classList.toggle('big')};
const allGroups=()=>[...new Set([...st.me.groups,...st.cards.flatMap(c=>c.groups)])].sort((a,b)=>a.localeCompare(b,SC.lang()));
const allTags=()=>[...new Set(st.cards.flatMap(c=>c.tags))].sort((a,b)=>a.localeCompare(b,SC.lang()));
SC.allGroups=allGroups;
function fillLists(){$('groupList').innerHTML=allGroups().map(g=>'<option value="'+esc(g)+'">').join('');$('tagList').innerHTML=allTags().map(g=>'<option value="'+esc(g)+'">').join('')}

/* ---------- 篩選與排序 ---------- */
function filtered(){
  let l=st.cards.filter(c=>(!ui.group||c.groups.includes(ui.group))&&(!ui.star||c.star)&&(!ui.tag||c.tags.includes(ui.tag))&&SC.match(c,ui.q));
  const key=c=>(ui.sort==='company'?(c.company||c.name||c.nameAlt):(c.name||c.nameAlt||c.company))||'￿';
  const coll=new Intl.Collator(SC.lang(),{sensitivity:'base',numeric:true});
  if(ui.sort==='new')l.sort((a,b)=>b.createdAt-a.createdAt);
  else if(ui.sort==='old')l.sort((a,b)=>a.createdAt-b.createdAt);
  else l.sort((a,b)=>coll.compare(key(a),key(b)));
  return l;
}
SC.filtered=filtered;

/* ---------- 名片夾畫面 ---------- */
function drawChips(){
  const gs=allGroups(),n=g=>st.cards.filter(c=>c.groups.includes(g)).length;
  const chip=(attr,val,label,on)=>'<button class="chip'+(on?' on':'')+'" '+attr+'="'+esc(val)+'" aria-pressed="'+on+'">'+esc(label)+'</button>';
  $('groupChips').innerHTML=chip('data-g','',t('allCards',{n:st.cards.length}),!ui.group&&!ui.star)
    +chip('data-star','1','★ '+t('starred',{n:st.cards.filter(c=>c.star).length}),ui.star)
    +gs.map(g=>chip('data-g',g,g+' '+n(g),ui.group===g)).join('')
    +'<button class="chip add" id="manageGroups">'+esc(t('manageGroups'))+'</button>';
  const notes=[];if(ui.tag)notes.push('<button class="chip on" data-cleartag="1">#'+esc(ui.tag)+' ×</button>');
  $('filterNote').innerHTML=notes.join('');
}
function row(c){
  const th=c.thumb?'<img src="'+esc(c.thumb)+'" alt="" loading="lazy">':'<span class="noimg">'+esc((SC.dn(c)[0]||'?'))+'</span>';
  const sub=[c.title,c.company].filter(Boolean).join(' · ');
  const ct=[SC.parts(c.mobile)[0]||SC.parts(c.phone)[0],SC.parts(c.email)[0]].filter(Boolean);
  const rem=c.remind&&!c.remind.done?'<span class="tag'+(c.remind.at<=SC.endOfToday()?' hot':'')+'">⏰ '+esc(SC.fmtTime(c.remind.at))+'</span>':'';
  const tg=[...c.groups.map(g=>'<span class="tag">'+esc(g)+'</span>'),...c.tags.map(g=>'<button class="tag tagb" data-tag="'+esc(g)+'">#'+esc(g)+'</button>')].join('');
  return '<article class="item" data-id="'+esc(c.id)+'">'
    +'<a class="th" href="#card-'+esc(c.id)+'" tabindex="-1">'+th+'</a>'
    +'<div class="ib"><a class="nm" href="#card-'+esc(c.id)+'">'+esc(SC.dn(c))+(c.nameAlt&&c.name?' <small>'+esc(c.nameAlt)+'</small>':'')+'</a>'
    +(sub?'<div class="sub">'+esc(sub)+'</div>':'')+(ct.length?'<div class="ct">'+ct.map(esc).join('<br>')+'</div>':'')
    +((tg||rem)?'<div class="tg">'+rem+tg+'</div>':'')+'</div>'
    +'<button class="starb'+(c.star?' on':'')+'" data-starid="'+esc(c.id)+'" aria-pressed="'+c.star+'" aria-label="'+esc(t('star'))+'">'+(c.star?'★':'☆')+'</button></article>';
}
function drawList(){
  $('navCount').textContent=st.cards.length;
  if(!$('v-cards').hidden){
    fillLists();drawChips();
    document.querySelectorAll('[data-view]').forEach(b=>{const on=b.dataset.view===ui.view;b.classList.toggle('ghost',!on);b.setAttribute('aria-pressed',on)});
    $('sort').value=ui.sort;
    $('boxNote').textContent=st.loadNote||(st.cloud?t('privateNote'):t('memoryNote'));
    const cl=SC.clusters().length;$('mergeBtn').textContent=cl?t('mergeBtnN',{n:cl}):t('mergeBtn');
    const l=filtered();const box=$('list');box.className=ui.view==='grid'?'grid':'rows';
    if((!st.ready||st.connecting)&&!st.cards.length)box.innerHTML='<div class="empty">'+esc(t('loading'))+'</div>';
    else if(!st.cards.length)box.innerHTML='<div class="empty">'+esc(t('emptyBox'))+' <a href="#scan">'+esc(t('goScan'))+'</a></div>';
    else if(!l.length)box.innerHTML='<div class="empty">'+esc(t('noMatch'))+'</div>';
    else box.innerHTML=l.map(row).join('');
  }else fillLists();
}
SC.drawList=drawList;

/* ---------- 詳細頁 ---------- */
let curId=null;
function drawDetail(id){
  curId=id;const v=$('v-card');const c=SC.card(id);
  if(!c){v.innerHTML='<p class="empty">'+esc(st.ready?t('cardGone'):t('loading'))+'</p><p><a href="#cards">← '+esc(t('backToBox'))+'</a></p>';return}
  if(v.contains(document.activeElement)&&document.activeElement.matches('input,textarea')){v.dataset.pending='1';return} // 正在打字時不重畫，離開後再更新
  v.dataset.pending='';
  /* 重畫時保留還沒存的輸入（備註、分組、標籤、提醒） */
  const keep=v.dataset.id===id?[...v.querySelectorAll('textarea,input')].filter(i=>i.id||i.dataset.x).filter(i=>i.value!==i.defaultValue).map(i=>[i.id?'#'+i.id:'[data-x='+i.dataset.x+']',i.value]):[];
  v.dataset.id=id;
  const pic=side=>{const s=imgSrc(c,side);return s?'<button class="picbtn" data-zoom="'+esc(s)+'"><img src="'+esc(s)+'" alt="'+esc(t(side==='f'?'front':'back'))+'" data-thumb="'+(side==='f'?esc(c.thumb):'')+'"></button><span class="small">'+esc(t(side==='f'?'front':'back'))+'</span>':''};
  const first=SC.parts(c.mobile)[0]||SC.parts(c.phone)[0],mail=(SC.parts(c.email)[0]||'').replace(/[?&#\s].*$/,'');
  const act=(href,label,text)=>'<a class="act" href="'+esc(href)+'"'+(href.startsWith('https:')?' target="_blank" rel="noopener"':'')+'><b>'+esc(label)+'</b><span>'+esc(text)+'</span></a>';
  const acts=[first?act('tel:'+tel(first),t('call'),first):'',mail?act('mailto:'+mail,t('mail'),mail):'',c.address?act(SC.mapUrl(c.address),t('map'),c.address):''].join('');
  const val=(k,v)=>{
    if(/mobile|phone|fax/.test(k))return SC.parts(v).map(p=>k==='fax'?esc(p):'<a href="tel:'+esc(tel(p))+'">'+esc(p)+'</a>').join('<br>');
    if(k==='email')return SC.parts(v).map(p=>'<a href="mailto:'+esc(p.replace(/[?&#\s].*$/,''))+'">'+esc(p)+'</a>').join('<br>');
    if(k==='website')return SC.parts(v).map(p=>{const u=https(p);return u?'<a href="'+esc(u)+'" target="_blank" rel="noopener">'+esc(p)+'</a>':esc(p)}).join('<br>');
    if(k==='address')return '<a href="'+esc(SC.mapUrl(v))+'" target="_blank" rel="noopener">'+esc(v)+'</a>';
    return esc(v).replace(/\n/g,'<br>');
  };
  const rows=SC.FIELDS.filter(k=>k!=='name'&&k!=='note'&&c[k]).map(k=>'<dt>'+esc(t('f_'+k))+'</dt><dd>'+val(k,c[k])+'</dd>').join('');
  const r=c.remind;
  v.innerHTML='<p><a href="#cards" class="back">← '+esc(t('backToBox'))+'</a></p>'
   +'<div class="dt"><div class="dpics">'+(pic('f')||'<div class="nopic small">'+esc(t('noPhoto'))+'</div>')+pic('b')
     +'<div class="row">'+(c.img.f&&SC.cap.sample&&SC.cap.images?'<button class="btn sm ghost" id="reocr">'+esc(t('reocr'))+'</button>':'')+'</div></div>'
   +'<div class="dmain"><div class="dhead"><h1>'+esc(SC.dn(c))+'</h1>'+(c.name&&c.nameAlt?'<p class="alt">'+esc(c.nameAlt)+'</p>':'')
     +'<p class="sub">'+esc([c.title,c.dept,c.company].filter(Boolean).join(' · '))+'</p>'
     +'<button class="starb big'+(c.star?' on':'')+'" data-starid="'+esc(c.id)+'" aria-pressed="'+c.star+'" aria-label="'+esc(t('star'))+'">'+(c.star?'★':'☆')+'</button></div>'
   +(acts?'<div class="acts">'+acts+'</div><p class="small">'+esc(t('linkNote'))+'</p>':'')
   +'<dl class="dl">'+rows+'</dl>'
   +'<div class="panel pad"><h2>'+esc(t('groupsTags'))+'</h2><div class="form">'+SC.listInputs(c.groups,c.tags)+'</div>'
     +'<label class="fld w"><span>'+esc(t('f_note'))+'</span><textarea id="dNote" rows="3">'+esc(c.note)+'</textarea></label>'
     +'<div class="row"><button class="btn sm" id="dSaveMeta">'+esc(t('saveChanges'))+'</button></div></div>'
   +'<div class="panel pad remindbox"><h2>'+esc(t('remindTitle'))+'</h2>'
     +(r&&!r.done?'<p class="'+(r.at<=Date.now()?'late':'')+'">⏰ '+esc(SC.fmtTime(r.at))+' — '+esc(r.text||t('remindDefault'))+'</p>':'')
     +'<div class="form"><label class="fld"><span>'+esc(t('remindWhen'))+'</span><input type="datetime-local" id="rAt" value="'+esc(r&&!r.done?SC.toLocalInput(r.at):'')+'"></label>'
     +'<label class="fld"><span>'+esc(t('remindText'))+'</span><input id="rText" maxlength="200" value="'+esc(r&&!r.done?r.text:'')+'" placeholder="'+esc(t('remindPh'))+'"></label></div>'
     +'<div class="row"><button class="btn sm" id="rSave">'+esc(t('remindSave'))+'</button>'+(r&&!r.done?'<button class="btn sm ghost" id="rIcs">'+esc(t('remindIcs'))+'</button><button class="btn sm ghost" id="rDone">'+esc(t('remindDone'))+'</button>':'')+'</div></div>'
   +'<div class="row"><button class="btn" id="dEdit">'+esc(t('edit'))+'</button><button class="btn ghost" id="dVcf">'+esc(t('copyVcard'))+'</button><button class="btn ghost danger" id="dDel">'+esc(t('delete'))+'</button></div>'
   +'<p class="small">'+esc(t('createdAt',{d:c.createdAt?SC.fmtDate(c.createdAt):'-'}))+'</p></div></div>';
  keep.forEach(([q,val])=>{const i=v.querySelector(q);if(i)i.value=val});
  v.querySelectorAll('.dpics img').forEach(im=>im.onerror=()=>{if(im.dataset.thumb&&im.src!==im.dataset.thumb){im.src=im.dataset.thumb}else{im.closest('.picbtn').outerHTML='<div class="nopic small">'+esc(t('imgMissing'))+'</div>'}});
}
SC.drawDetail=drawDetail;
SC.curDetail=()=>curId;

async function setRemind(c){
  const at=SC.fromLocalInput($('rAt').value),text=$('rText').value.trim();
  if(!Number.isFinite(at)){SC.toast(t('remindNeedTime'));return}
  if(await SC.patchCard(c.id,{remind:{at,text,done:false}}))SC.toast(t('remindSet'));
}
SC.offerIcs=c=>{if(!c||!c.remind)return;SC.download('stackcard-'+SC.dn(c).replace(/[\\/:*?"<>|\s]+/g,'_').slice(0,40)+'.ics',SC.ics(c),{okMsg:t('icsSaved')})};
SC.toggleStar=c=>SC.patchCard(c.id,{star:!c.star});
SC.deleteCard=async c=>{
  const {id,...rest}=c;const body=SC.cardBody(rest);
  if(!await SC.removeCard(id))return;
  if(location.hash==='#card-'+id)location.hash='#cards';
  SC.toast(t('deleted',{name:SC.dn(c)}),()=>SC.saveCard(id,body),()=>SC.gcAssets([c.img.f,c.img.b]));
};

/* ---------- 編輯 ---------- */
SC.openEdit=c=>{
  const orig=SC.cleanFields(c);
  const d=SC.dialog({title:t('editTitle'),wide:true,html:'<div class="duphint" id="edup">'+SC.dupHTML(c,c.id)+'</div>'+SC.formHTML(c)+'<div class="row"><button class="btn red" id="eSave">'+esc(t('saveChanges'))+'</button><button class="btn ghost" id="eCancel">'+esc(t('cancel'))+'</button></div>'});
  const read=()=>{const o=SC.blank();d.el.querySelectorAll('[data-f]').forEach(i=>{o[i.dataset.f]=i.value.trim()});return o};
  d.el.addEventListener('input',e=>{const f=e.target.dataset.f;if(f==='email'||f==='mobile')d.el.querySelector('#edup').innerHTML=SC.dupHTML(read(),c.id)});
  d.el.querySelector('#eCancel').onclick=d.close;
  d.el.querySelector('#eSave').onclick=async e=>{
    const n=read();const ch={};SC.FIELDS.forEach(k=>{if(n[k]!==orig[k])ch[k]=n[k]});
    if(!SC.FIELDS.some(k=>n[k])){SC.toast(t('needOne'));return}
    if(!Object.keys(ch).length){d.close();return}
    e.target.disabled=true;if(await SC.patchCard(c.id,ch)){d.close();SC.toast(t('updated'))}else e.target.disabled=false;
  };
};

/* ---------- 重新辨識 ---------- */
async function reocr(c){
  const btn=$('reocr');if(!btn)return;btn.disabled=true;const old=btn.textContent;btn.textContent=t('st_run');
  try{
    const blobs=[];for(const s of ['f','b'].slice(0,Math.max(1,(SC.cap.images&&SC.cap.images.maxCount)||2)))if(c.img[s]){const r=await fetch(SC.blobUrl(c.img[s]));if(!r.ok)throw{code:'read'};blobs.push(await r.blob())}
    const v=await SC.cap.sample.json(SC.scan.prompt(blobs.length),{images:blobs,modelTier:'default',effort:'low',cache:false});
    const f=SC.cleanFields(v&&v.fields&&typeof v.fields==='object'?v.fields:v);
    if(!SC.FIELDS.some(k=>f[k]))throw{code:'empty'};
    SC.countUse();
    const diff=SC.FIELDS.filter(k=>f[k]!==c[k]);
    if(!diff.length){SC.toast(t('reocrSame'));return}
    const d=SC.dialog({title:t('reocrTitle'),wide:true,html:'<p class="small">'+esc(t('reocrHint'))+'</p><div class="cmp">'+diff.map(k=>'<label class="cmprow"><input type="checkbox" data-k="'+k+'"'+(f[k]?' checked':'')+'><b>'+esc(t('f_'+k))+'</b><span class="old">'+esc(c[k]||'—')+'</span><span class="new">'+esc(f[k]||'—')+'</span></label>').join('')+'</div><div class="row"><button class="btn red" id="rcApply">'+esc(t('reocrApply'))+'</button><button class="btn ghost" id="rcCancel">'+esc(t('cancel'))+'</button></div>'});
    d.el.querySelector('#rcCancel').onclick=d.close;
    d.el.querySelector('#rcApply').onclick=async()=>{const ch={};d.el.querySelectorAll('[data-k]:checked').forEach(i=>{ch[i.dataset.k]=f[i.dataset.k]});if(!Object.keys(ch).length){d.close();return}if(await SC.patchCard(c.id,ch)){d.close();SC.toast(t('updated'))}};
  }catch(e){const code=e&&e.code;SC.toast(code==='read'?t('imgMissing'):t(SC.scan.errKey(code)))}
  finally{if(document.contains(btn)){btn.disabled=false;btn.textContent=old}}
}

/* ---------- 合併重複 ---------- */
function openMerge(){
  const cl=SC.clusters();
  const d=SC.dialog({title:t('mergeTitle'),wide:true,html:cl.length?'<p class="small">'+esc(t('mergeHint'))+'</p>'+cl.map((g,i)=>'<div class="mg"><div>'+g.map(c=>'<b>'+esc(SC.dn(c))+'</b> <span class="small">'+esc([c.company,c.email||c.mobile].filter(Boolean).join(' · '))+'</span>').join('<br>')+'</div><button class="btn sm" data-mg="'+i+'">'+esc(t('mergeThese',{n:g.length}))+'</button></div>').join(''):'<p class="empty">'+esc(t('mergeNone'))+'</p>'});
  d.el.addEventListener('click',e=>{const b=e.target.closest('[data-mg]');if(!b)return;const g=cl[+b.dataset.mg];d.close();mergeGroup(g)});
}
function mergeGroup(g){
  const score=c=>SC.FIELDS.filter(k=>c[k]).length+(c.img.f?3:0);
  g=[...g].sort((a,b)=>score(b)-score(a)||a.createdAt-b.createdAt);
  const keys=SC.FIELDS.filter(k=>new Set(g.map(c=>c[k]).filter(Boolean)).size>1);
  const opts=k=>{const vals=[...new Set(g.map(c=>c[k]).filter(Boolean))];const o=vals.map((v,i)=>'<label class="opt"><input type="radio" name="m_'+k+'" value="'+i+'"'+(i===0?' checked':'')+'> '+esc(v)+'</label>');
    if(SC.MULTI.has(k)||k==='note')o.push('<label class="opt"><input type="radio" name="m_'+k+'" value="all"> '+esc(t('mergeBoth'))+'</label>');return {vals,html:o.join('')}};
  const O=Object.fromEntries(keys.map(k=>[k,opts(k)]));
  const d=SC.dialog({title:t('mergePick'),wide:true,html:'<p class="small">'+esc(t('mergePickHint',{n:g.length}))+'</p>'
    +(keys.length?keys.map(k=>'<fieldset class="mf"><legend>'+esc(t('f_'+k))+'</legend>'+O[k].html+'</fieldset>').join(''):'<p>'+esc(t('mergeSameFields'))+'</p>')
    +'<div class="row"><button class="btn red" id="mDo">'+esc(t('mergeDo'))+'</button><button class="btn ghost" id="mCancel">'+esc(t('cancel'))+'</button></div>'});
  d.el.querySelector('#mCancel').onclick=d.close;
  d.el.querySelector('#mDo').onclick=async e=>{
    e.target.disabled=true;
    const keep=g[0],out=SC.cardBody(keep);
    SC.FIELDS.forEach(k=>{const vals=[...new Set(g.map(c=>c[k]).filter(Boolean))];if(!vals.length)return;
      if(O[k]){const pick=d.el.querySelector('input[name="m_'+k+'"]:checked')?.value;out[k]=pick==='all'?(k==='note'?vals.join('\n'):vals.join(' / ')):vals[+pick||0]}else out[k]=vals[0]});
    out.groups=SC.list(g.flatMap(c=>c.groups));out.tags=SC.list(g.flatMap(c=>c.tags));out.star=g.some(c=>c.star);
    const rs=g.map(c=>c.remind).filter(r=>r&&!r.done).sort((a,b)=>a.at-b.at);out.remind=rs[0]||null;
    const withF=g.find(c=>c.img.f);if(!out.img.f&&withF){out.img={...withF.img};out.thumb=withF.thumb}
    if(!out.img.b){const wb=g.find(c=>c.img.b&&c.img.b!==out.img.f);if(wb)out.img.b=wb.img.b}
    out.createdAt=Math.min(...g.map(c=>c.createdAt||Date.now()));out.updatedAt=Date.now();
    const backup=g.map(c=>{const {id,...r}=c;return [id,SC.cardBody(r)]});
    if(!await SC.saveCard(keep.id,out)){e.target.disabled=false;return}
    let left=0;for(const c of g.slice(1))if(!await SC.removeCard(c.id))left++;
    d.close();
    if(left){SC.toast(t('mergePartial',{n:left}));return}
    const used=new Set([out.img.f,out.img.b]);
    SC.toast(t('merged',{name:SC.dn(out)}),async()=>{for(const [id,b] of backup)await SC.saveCard(id,b)},()=>SC.gcAssets(g.flatMap(c=>[c.img.f,c.img.b]).filter(x=>!used.has(x))));
  };
}

/* ---------- 分組管理 ---------- */
function openGroups(){
  const draw=()=>{const gs=allGroups();return (gs.length?'<ul class="glist">'+gs.map(g=>'<li><span>'+esc(g)+' <small>'+st.cards.filter(c=>c.groups.includes(g)).length+'</small></span><span class="row"><button class="btn sm ghost" data-ren="'+esc(g)+'">'+esc(t('rename'))+'</button><button class="btn sm ghost" data-delg="'+esc(g)+'">'+esc(t('delete'))+'</button></span></li>').join('')+'</ul>':'<p class="small">'+esc(t('noGroups'))+'</p>')
    +'<div class="row"><input id="gNew" placeholder="'+esc(t('newGroupPh'))+'" maxlength="40"><button class="btn sm" id="gAdd">'+esc(t('addGroup'))+'</button></div><p class="small">'+esc(t('groupHint'))+'</p>'};
  const d=SC.dialog({title:t('manageGroups'),html:draw()});
  const redraw=()=>{d.el.innerHTML=draw()};
  const rewrite=async(from,to)=>{for(const c of st.cards.filter(c=>c.groups.includes(from))){const gs=c.groups.filter(g=>g!==from);if(to)gs.push(to);await SC.patchCard(c.id,{groups:SC.list(gs)})}
    await SC.saveMe(me=>({groups:SC.list(me.groups.filter(g=>g!==from).concat(to?[to]:[]))}));if(ui.group===from)ui.group=to||'';redraw();drawList()};
  d.el.addEventListener('click',async e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.id==='gAdd'){const v=SC.splitList(d.el.querySelector('#gNew').value)[0];if(!v)return;await SC.saveMe(me=>({groups:SC.list([...me.groups,v])}));redraw();drawList()}
    else if(b.dataset.ren!=null){const from=b.dataset.ren;const li=b.closest('li');li.innerHTML='<input value="'+esc(from)+'" maxlength="40"><span class="row"><button class="btn sm" data-ok="1">'+esc(t('save'))+'</button></span>';const inp=li.querySelector('input');inp.focus();
      li.querySelector('[data-ok]').onclick=async()=>{const to=SC.splitList(inp.value)[0];if(to&&to!==from)await rewrite(from,to);else redraw()}}
    else if(b.dataset.delg!=null){const g=b.dataset.delg;if(b.dataset.sure){await rewrite(g,'');SC.toast(t('groupDeleted',{g}))}else{b.dataset.sure='1';b.textContent=t('confirmDelete');b.classList.add('red')}}
  });
}

/* ---------- 匯出 ---------- */
function openExport(){
  const scopes=[['all',t('scopeAll',{n:st.cards.length})],['view',t('scopeView',{n:filtered().length})],['star',t('scopeStar',{n:st.cards.filter(c=>c.star).length})],...allGroups().map(g=>['g:'+g,t('scopeGroup',{g,n:st.cards.filter(c=>c.groups.includes(g)).length})])];
  const d=SC.dialog({title:t('exportTitle'),wide:true,html:'<label class="fld"><span>'+esc(t('scope'))+'</span><select id="xScope">'+scopes.map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join('')+'</select></label>'
    +'<div class="xopts">'
    +'<div class="panel pad"><h3>'+esc(t('xExcel'))+'</h3><p class="small">'+esc(t('xExcelHint'))+'</p><button class="btn" data-x="excel">'+esc(t('xDownload'))+'</button></div>'
    +'<div class="panel pad"><h3>'+esc(t('xGoogle'))+'</h3><ol class="small"><li>'+esc(t('xG1'))+'</li><li>'+esc(t('xG2'))+'</li><li>'+esc(t('xG3'))+'</li></ol><button class="btn" data-x="google">'+esc(t('xDownload'))+'</button></div>'
    +'<div class="panel pad"><h3>'+esc(t('xVcard'))+'</h3><p class="small">'+esc(t('xVcardHint'))+'</p><button class="btn" data-x="vcard">'+esc(t('xCopy'))+'</button></div></div>'});
  const sel=d.el.querySelector('#xScope');if(ui.group)sel.value='g:'+ui.group;
  const pick=()=>{const v=sel.value;if(v==='view')return filtered();if(v==='star')return st.cards.filter(c=>c.star);if(v.startsWith('g:'))return st.cards.filter(c=>c.groups.includes(v.slice(2)));return [...st.cards].sort((a,b)=>a.createdAt-b.createdAt)};
  d.el.addEventListener('click',e=>{
    const b=e.target.closest('[data-x]');if(!b)return;const l=pick();if(!l.length){SC.toast(t('nothingToExport'));return}
    const name=sel.value.startsWith('g:')?'-'+sel.value.slice(2).replace(/[\\/:*?"<>|\s]+/g,'_').slice(0,30):'';
    if(b.dataset.x==='excel'){const csv=SC.excelCsv(l);SC.download('stackcard'+name+'-'+SC.stamp()+'.csv',csv,{copyText:csv})}
    else if(b.dataset.x==='google'){const csv=SC.googleCsv(l);SC.download('stackcard-google'+name+'-'+SC.stamp()+'.csv',csv,{copyText:csv})}
    else SC.copy(l.map(SC.vcard).join('\r\n'),t('vcardsCopied',{n:l.length}));
  });
}

/* ---------- 頂端提醒 ---------- */
function drawRemind(){
  const due=st.cards.filter(c=>c.remind&&!c.remind.done&&c.remind.at<=SC.endOfToday()).sort((a,b)=>a.remind.at-b.remind.at);
  const box=$('remind');box.hidden=!due.length;if(!due.length){box.innerHTML='';return}
  const now=Date.now();const open=box.dataset.open==='1'||due.length<=3;
  box.innerHTML='<div class="rh"><b>'+esc(t('remindBar',{n:due.length}))+'</b>'+(due.length>3?'<button class="btn sm ghost" id="rToggle">'+esc(open?t('collapse'):t('expand'))+'</button>':'')+'</div>'
    +(open?'<ul>'+due.map(c=>'<li><a href="#card-'+esc(c.id)+'">'+esc(SC.dn(c))+'</a><span class="rt">'+esc(c.remind.text||t('remindDefault'))+'</span><span class="when'+(c.remind.at<now?' late':'')+'">'+esc((c.remind.at<now?t('overdue')+' ':'')+SC.fmtTime(c.remind.at))+'</span>'
      +'<span class="row"><button class="btn sm" data-rd="'+esc(c.id)+'">'+esc(t('remindDone'))+'</button><button class="btn sm ghost" data-rl="'+esc(c.id)+'" data-days="1">'+esc(t('later1'))+'</button><button class="btn sm ghost" data-rl="'+esc(c.id)+'" data-days="7">'+esc(t('later7'))+'</button></span></li>').join('')+'</ul>':'');
}
SC.drawRemind=drawRemind;
async function postpone(c,days){const d=new Date(Math.max(c.remind.at,Date.now()));d.setDate(d.getDate()+days);if(c.remind.at<Date.now()){d.setHours(9,0,0,0)}if(await SC.patchCard(c.id,{remind:{...c.remind,at:d.getTime(),done:false}}))SC.toast(t('postponed',{d:SC.fmtTime(d.getTime())}))}

/* ---------- 事件 ---------- */
SC.bindCards=()=>{
  let qt;$('q').addEventListener('input',()=>{clearTimeout(qt);qt=setTimeout(()=>{ui.q=$('q').value;drawList()},120)});
  $('sort').onchange=()=>{ui.sort=$('sort').value;SC.pref('sort',ui.sort);drawList()};
  document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{ui.view=b.dataset.view;SC.pref('view',ui.view);drawList()});
  $('mergeBtn').onclick=openMerge;$('exportBtn').onclick=openExport;
  $('groupChips').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.id==='manageGroups'){openGroups();return}
    if(b.dataset.star){ui.star=!ui.star;ui.group=''}else{ui.group=b.dataset.g===ui.group?'':b.dataset.g;ui.star=false}drawList()});
  $('filterNote').addEventListener('click',e=>{if(e.target.closest('[data-cleartag]')){ui.tag='';drawList()}});
  $('list').addEventListener('click',e=>{
    const s=e.target.closest('[data-starid]');if(s){const c=SC.card(s.dataset.starid);if(c)SC.toggleStar(c);return}
    const tg=e.target.closest('[data-tag]');if(tg){ui.tag=tg.dataset.tag;drawList();return}
    const it=e.target.closest('.item');if(it&&!e.target.closest('a,button'))location.hash='#card-'+it.dataset.id;
  });
  const v=$('v-card');
  v.addEventListener('focusout',()=>setTimeout(()=>{if(v.dataset.pending&&!v.contains(document.activeElement)&&!v.hidden)drawDetail(curId)},250));
  v.addEventListener('click',e=>{
    const c=SC.card(curId);if(!c)return;const b=e.target.closest('button');if(!b)return;
    if(b.dataset.zoom){SC.zoom(b.dataset.zoom);return}
    if(b.dataset.starid){SC.toggleStar(c);return}
    switch(b.id){
      case 'dEdit':SC.openEdit(c);break;
      case 'dVcf':SC.copy(SC.vcard(c),t('vcardCopied'));break;
      case 'dDel':SC.deleteCard(c);break;
      case 'reocr':reocr(c);break;
      case 'rSave':setRemind(c);break;
      case 'rIcs':SC.offerIcs(c);break;
      case 'rDone':SC.patchCard(c.id,{remind:{...c.remind,done:true}}).then(ok=>ok&&SC.toast(t('remindMarked')));break;
      case 'dSaveMeta':{const g=SC.splitList(v.querySelector('[data-x=groups]').value),tg=SC.splitList(v.querySelector('[data-x=tags]').value),note=$('dNote').value.trim();
        const ch={};if(g.join('\n')!==c.groups.join('\n'))ch.groups=g;if(tg.join('\n')!==c.tags.join('\n'))ch.tags=tg;if(note!==c.note)ch.note=note;
        if(!Object.keys(ch).length){SC.toast(t('noChange'));break}
        b.disabled=true;SC.patchCard(c.id,ch).then(ok=>{b.disabled=false;if(ok){SC.toast(t('updated'));document.activeElement.blur&&document.activeElement.blur();drawDetail(c.id)}});break}
    }
  });
  $('remind').addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.id==='rToggle'){$('remind').dataset.open=$('remind').dataset.open==='1'?'':'1';drawRemind();return}
    const c=SC.card(b.dataset.rd||b.dataset.rl);if(!c||!c.remind)return;
    if(b.dataset.rd)SC.patchCard(c.id,{remind:{...c.remind,done:true}}).then(ok=>ok&&SC.toast(t('remindMarked')));
    else postpone(c,+b.dataset.days);
  });
};
})();
