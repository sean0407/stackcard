/* Stackcard 名片匣 v1 — 啟動：語言、頁面切換、連接 Claude 功能 */
(function(){
'use strict';
const SC=window.SC,{$,esc,t}=SC,st=SC.state;
st.connecting=true;
const LANGS=[['zh-Hant','繁中'],['zh-Hans','简中'],['en','EN']];
let view='scan',listScroll=0;

function route(){
  const h=location.hash.slice(1);let v='scan',id=null;
  if(h==='cards')v='cards';else if(h==='me')v='me';else if(/^card-[A-Za-z0-9_-]+$/.test(h)){v='card';id=h.slice(5)}
  if(view==='cards')listScroll=window.scrollY;
  ['scan','cards','card','me'].forEach(n=>{$('v-'+n).hidden=n!==v});
  document.querySelectorAll('.tabs a').forEach(a=>{const on=a.dataset.v===v||(v==='card'&&a.dataset.v==='cards');a.classList.toggle('on',on);if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  const from=view;view=v;
  if(v==='cards')SC.drawList();
  if(v==='card')SC.drawDetail(id);
  window.scrollTo(0,v==='cards'&&from==='card'?listScroll:0);
}
function drawLangs(){$('langs').innerHTML=LANGS.map(([k,l])=>'<button class="lb'+(SC.lang()===k?' on':'')+'" data-l="'+k+'" aria-pressed="'+(SC.lang()===k)+'" lang="'+k+'">'+l+'</button>').join('')}
function aiState(){
  const ai=st.connecting?t('connecting'):(SC.cap.sample&&SC.cap.images)?t('aiReady'):t('aiNone');
  const store=st.connecting?'':st.cloud?t('stCloud'):t('stMemory');
  $('aiState').textContent=[ai,store].filter(Boolean).join(' ');
  $('aiState').classList.toggle('warn',!st.connecting&&!(SC.cap.sample&&SC.cap.images));
}
function redraw(){
  $('navCount').textContent=st.cards.length;
  SC.drawRemind();
  SC.drawList();
  if(view==='card')SC.drawDetail(SC.curDetail());
  aiState();
}
async function connect(){
  const C=window.claude;
  if(C&&typeof C.use==='function'){
    /* 每項功能最多等 15 秒，連不上就當作沒有，不會一直停在「等待 AI」 */
    const use=n=>{try{return Promise.race([Promise.resolve(C.use(n)).catch(()=>null),new Promise(r=>setTimeout(()=>r(null),15000))])}catch(_){return Promise.resolve(null)}};
    try{
      const [s,d,u,a,dl]=await Promise.all(['sample','db','user','assets','downloads'].map(use));
      SC.cap.downloads=dl||null;SC.cap.assets=a||null;
      if(s){try{const lim=await s.limits();if(lim&&lim.images){SC.cap.sample=s;SC.cap.images=lim.images}}catch(_){}}
      let uid=null;if(u){try{uid=await u.id()}catch(_){}}
      st.connecting=false;SC.scanAiSettled();aiState();
      if(d&&uid){await SC.startCloud(d,uid);return}
    }catch(_){}
  }
  st.connecting=false;SC.scanAiSettled();redraw();
}

document.addEventListener('DOMContentLoaded',()=>{
  SC.initLang();drawLangs();
  $('langs').addEventListener('click',e=>{const b=e.target.closest('[data-l]');if(b){SC.setLang(b.dataset.l);drawLangs()}});
  SC.scan.bind();SC.bindCards();SC.bindMe();
  SC.on('data',redraw);
  SC.on('aiState',()=>{aiState();if(view==='card')SC.drawDetail(SC.curDetail())});
  SC.on('lang',()=>{redraw();if(view==='card')SC.drawDetail(SC.curDetail())});
  window.addEventListener('hashchange',route);
  SC.startMemory();route();aiState();
  connect();
  // 提醒到時間時更新頂端清單（只重畫，不寫資料）
  setInterval(SC.drawRemind,60000);
});
})();
