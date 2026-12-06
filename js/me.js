/* Stackcard 名片匣 v1 — 我的電子名片：編輯、vCard QR Code、全螢幕、下載 PNG */
(function(){
'use strict';
const SC=window.SC,{$,esc,t}=SC,st=SC.state;
const ME=['name','nameAlt','title','company','dept','mobile','phone','email','website','address','line','social'];
let dirty=false,timer=null;

function read(){const o=SC.blank();$('meForm').querySelectorAll('[data-f]').forEach(i=>{o[i.dataset.f]=i.value.trim()});return o}
function fill(d){
  $('meForm').innerHTML='<div class="form">'+ME.map(k=>{const w=k==='address'||k==='social';return '<label class="fld'+(w?' w':'')+'"><span>'+esc(t('f_'+k))+'</span>'+(w?'<textarea data-f="'+k+'" rows="2">'+esc(d[k])+'</textarea>':'<input data-f="'+k+'" value="'+esc(d[k])+'" autocomplete="off">')+'</label>'}).join('')+'</div>';
  update();
}
function fromOptions(){
  const cs=[...st.cards].sort((a,b)=>SC.dn(a).localeCompare(SC.dn(b),SC.lang()));
  $('meFrom').innerHTML='<option value="">'+esc(t('meFromNone'))+'</option>'+cs.map(c=>'<option value="'+esc(c.id)+'">'+esc(SC.dn(c)+(c.company?' · '+c.company:''))+'</option>').join('');
}
/* QR Code：用 qrcode-generator（cdnjs），文字用 UTF-8 */
function matrix(text){
  const Q=window.qrcode;if(!Q)return null;
  if(Q.stringToBytesFuncs&&Q.stringToBytesFuncs['UTF-8'])Q.stringToBytes=Q.stringToBytesFuncs['UTF-8'];
  for(const lv of ['M','L']){try{const q=Q(0,lv);q.addData(text,'Byte');q.make();const n=q.getModuleCount();return{n,dark:(r,c)=>q.isDark(r,c)}}catch(_){}}
  return false;
}
function svg(m){
  const pad=4,N=m.n+pad*2;let d='';
  for(let r=0;r<m.n;r++)for(let c=0;c<m.n;c++)if(m.dark(r,c))d+='M'+(c+pad)+' '+(r+pad)+'h1v1h-1z';
  return '<svg viewBox="0 0 '+N+' '+N+'" role="img" aria-label="'+esc(t('qrAlt'))+'" shape-rendering="crispEdges"><rect width="'+N+'" height="'+N+'" fill="#fff"/><path d="'+d+'" fill="#1b1b1f"/></svg>';
}
function hasData(d){return !!(d.name||d.nameAlt||d.mobile||d.phone||d.email)}
function update(){
  const d=read();
  const lines=[[t('f_mobile'),d.mobile],[t('f_phone'),d.phone],['Email',d.email],[t('f_website'),d.website],['LINE',d.line]].filter(x=>x[1]);
  $('mePreview').innerHTML='<div class="av">'+esc((d.name||d.nameAlt||'?').slice(0,1))+'</div><h2>'+esc(d.name||d.nameAlt||t('meNoName'))+'</h2>'
    +(d.name&&d.nameAlt?'<p class="alt">'+esc(d.nameAlt)+'</p>':'')+'<p class="sub">'+esc([d.title,d.dept,d.company].filter(Boolean).join(' · '))+'</p>'
    +lines.map(([l,v])=>'<div class="ln"><span>'+esc(l)+'</span><b>'+esc(v)+'</b></div>').join('');
  const box=$('qrBox');
  if(!hasData(d)){box.innerHTML='<p class="small">'+esc(t('qrNeed'))+'</p>';return}
  const m=matrix(SC.vcard(d));
  box.innerHTML=m===null?'<p class="small">'+esc(t('qrLoading'))+'</p>':m===false?'<p class="small">'+esc(t('qrTooLong'))+'</p>':svg(m);
}
function png(d,m){
  const pad=4,N=m.n+pad*2,s=Math.max(8,Math.floor(960/N)),W=N*s,cap=96;
  const c=document.createElement('canvas');c.width=W;c.height=W+cap;const g=c.getContext('2d');
  g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.fillStyle='#1b1b1f';
  for(let r=0;r<m.n;r++)for(let k=0;k<m.n;k++)if(m.dark(r,k))g.fillRect((k+pad)*s,(r+pad)*s,s,s);
  g.font='700 40px "Noto Sans TC", system-ui, sans-serif';g.textAlign='center';g.textBaseline='middle';
  g.fillText((d.name||d.nameAlt||'').slice(0,30),W/2,W+cap/2-12,W-40);
  g.font='400 24px "Noto Sans TC", system-ui, sans-serif';g.fillStyle='#6b6b72';g.fillText([d.title,d.company].filter(Boolean).join(' · ').slice(0,50),W/2,W+cap/2+26,W-40);
  return new Promise(r=>c.toBlob(r,'image/png'));
}
SC.bindMe=()=>{
  $('meForm').addEventListener('input',()=>{dirty=true;$('meState').textContent=t('meUnsaved');clearTimeout(timer);timer=setTimeout(update,150)});
  $('meFrom').onchange=()=>{const c=SC.card($('meFrom').value);if(!c)return;const d=SC.blank();ME.forEach(k=>d[k]=c[k]);fill(d);dirty=true;$('meState').textContent=t('meUnsaved')};
  $('meSave').onclick=async()=>{const d=read();const card=SC.blank();ME.forEach(k=>card[k]=d[k]);$('meSave').disabled=true;const ok=await SC.saveMe({card});$('meSave').disabled=false;if(ok){dirty=false;$('meState').textContent=t('meSaved');SC.toast(t('meSaved'))}};
  $('qrFull').onclick=()=>{
    const d=read();if(!hasData(d)){SC.toast(t('qrNeed'));return}const m=matrix(SC.vcard(d));if(!m){SC.toast(t(m===null?'qrLoading':'qrTooLong'));return}
    const dl=SC.dialog({title:t('qrFull'),full:true,html:'<div class="qrfull">'+svg(m)+'<p class="qn">'+esc(d.name||d.nameAlt)+'</p><p class="small">'+esc([d.title,d.company].filter(Boolean).join(' · '))+'</p></div>'});
    dl.ov.classList.add('white');try{const p=dl.ov.requestFullscreen&&dl.ov.requestFullscreen();if(p&&p.catch)p.catch(()=>{})}catch(_){}
    const exit=()=>{if(document.fullscreenElement===dl.ov)try{document.exitFullscreen()}catch(_){}};
    dl.ov.querySelector('.x').addEventListener('click',exit);
    document.addEventListener('fullscreenchange',function f(){if(!document.fullscreenElement){document.removeEventListener('fullscreenchange',f)}});
  };
  $('qrPng').onclick=async()=>{const d=read();if(!hasData(d)){SC.toast(t('qrNeed'));return}const m=matrix(SC.vcard(d));if(!m){SC.toast(t(m===null?'qrLoading':'qrTooLong'));return}
    const b=await png(d,m);if(b)SC.download('stackcard-qr-'+((d.name||d.nameAlt||'me').replace(/[\\/:*?"<>|\s]+/g,'_').slice(0,30))+'.png',b,{okMsg:t('pngSaved')})};
  $('qrVcf').onclick=()=>{const d=read();if(!hasData(d)){SC.toast(t('qrNeed'));return}SC.copy(SC.vcard(d),t('vcardCopied'))};
  const lib=$('qrlib');if(lib){lib.addEventListener('load',update);lib.addEventListener('error',()=>{$('qrBox').innerHTML='<p class="small">'+esc(t('qrFail'))+'</p>'})}
  SC.on('data',()=>{fromOptions();if(!dirty)fill(st.me.card)});
  SC.on('lang',()=>{const d=read();fromOptions();fill(d)});
  fromOptions();fill(st.me.card);
};
})();
