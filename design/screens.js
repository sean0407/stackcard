{
/* 三種風格的說明（比較頁上方顯示） */
const STYLES=[
  {id:'a',name:'印章紙本',hint:'白紙、黑字、朱紅印章',feel:'像一張印刷精良的日式名片：大量留白、細線分隔、標題用明體。給人專業、可靠、安靜的感覺，適合重視質感的商務人士。',colors:[['#ffffff','紙白（底色）'],['#1b1b1f','墨黑（文字）'],['#d9381e','朱紅（重點）']],fonts:'標題：思源宋體（明體）；內文：思源黑體'},
  {id:'b',name:'暖陽方塊',hint:'亮黃、粗黑框、方塊感',feel:'像文具店的便利貼與標籤機：粗黑邊框、立體陰影、亮黃色大色塊。活潑、好親近、一眼就記得，適合年輕創業者與自由工作者。',colors:[['#fffaf0','奶白（底色）'],['#1f1f1f','炭黑（框線與文字）'],['#ffc933','暖陽黃（重點）']],fonts:'標題：思源黑體特粗；內文：思源黑體'},
  {id:'c',name:'夜墨蜜桃',hint:'深紫黑底、蜜桃色光',feel:'像夜晚的高級酒吧名片：深色背景、柔和的蜜桃色光暈、圓潤卡片、手寫感標題。精緻、有品味、和一般工具 App 很不一樣，適合想給人時尚感的人。',colors:[['#17131c','夜墨（底色）'],['#f4eff7','霧白（文字）'],['#ff9a7a','蜜桃（重點）']],fonts:'標題：霞鶩文楷（手寫感楷體）；內文：思源黑體'}
];
/* 範例名片：全部是虛構的人名與公司 */
const P=[
  {n:'林雨晴',t:'產品經理',c:'青嶼設計有限公司',m:'0912-386-415',e:'yuqing@qingyu-design.tw',a:'台北市大安區和平東路二段 96 號 8 樓',cb:'#ffffff',ci:'#1d2a24',ca:'#2f7d5b',g:['客戶','展會 2026'],s:1},
  {n:'陳柏翰',t:'業務協理',c:'北辰精密工業',m:'0928-551-207',e:'brian.chen@beichen-tech.tw',a:'台中市西屯區工業區一路 22 號',cb:'#1f2328',ci:'#f2f2f2',ca:'#e8a33d',g:['供應商'],s:0},
  {n:'佐藤 美咲',t:'営業部 課長',c:'株式会社ミナト計測',m:'+81 90-4412-7731',e:'m.sato@minato-keisoku.jp',a:'東京都港区芝浦 3-5-1',cb:'#fbfaf6',ci:'#222',ca:'#c0392b',g:['客戶','日本'],s:1},
  {n:'김지훈',t:'마케팅 팀장',c:'한빛솔루션',m:'+82 10-3381-2204',e:'jihoon.kim@hanbit-sol.kr',a:'서울특별시 강남구 테헤란로 152',cb:'#eef3f7',ci:'#1c2733',ca:'#5b6b7a',g:['合作夥伴'],s:0},
  {n:'王思涵',t:'採購專員',c:'禾田食品股份有限公司',m:'0937-204-668',e:'sihan.wang@hetian-foods.tw',a:'桃園市中壢區環北路 400 號',cb:'#fff7ee',ci:'#3a2a1c',ca:'#d97a2b',g:['供應商','展會 2026'],s:0},
  {n:'Emily Carter',t:'Head of Partnerships',c:'Starshore Logistics',m:'+65 8123 4471',e:'emily@starshore.sg',a:'21 Harbour Drive, Singapore',cb:'#ffffff',ci:'#202020',ca:'#7a5cc4',g:['合作夥伴'],s:1}
];
const I={
  scan:'<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16"/>',
  box:'<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M8 6V4h8v2"/>',
  bolt:'<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
  out:'<path d="M12 4v11M7 10l5 5 5-5M5 19h14"/>',
  bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>',
  qr:'<rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2"/>',
  phone:'<path d="M6 3h3l2 5-2 1a11 11 0 0 0 6 6l1-2 5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  pin:'<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  search:'<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>',
  warn:'<path d="M12 4 2.5 20h19zM12 10v4M12 17v.5"/>',
  back:'<path d="M15 5l-7 7 7 7"/>',
  globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  full:'<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'
};
const ic=(k,c='ico')=>'<svg class="'+c+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+I[k]+'</svg>';
const mc=(p,back)=>'<div class="mcard'+(back?' back':'')+'" style="--cb:'+p.cb+';--ci:'+p.ci+';--ca:'+p.ca+'"><div class="mi">'+(back?'<div class="co"><i></i>'+p.c+'</div>':'<div class="co"><i></i>'+p.c+'</div><div class="nm">'+p.n+'</div><div class="ti">'+p.t+'</div><div class="ct">'+p.m+'<br>'+p.e+'</div>')+'</div>'+(back?'':'<span class="bar"></span>')+'</div>';
const top=(on)=>'<header class="top"><span class="logo"><i>S</i>Stackcard</span><nav class="nav">'+['掃描','名片夾','電子名片','提醒'].map(x=>'<span class="'+(x===on?'on':'')+'">'+x+'</span>').join('')+'</nav><span class="end"><span class="ava">林</span><span class="burger"></span></span></header>';

/* 假 QR Code 圖樣（示意，不能掃） */
function qr(){let s=7,r=()=>(s=(s*16807)%2147483647)/2147483647;const N=29;let d='';
  const fin=(x,y)=>{for(let i=0;i<7;i++)for(let j=0;j<7;j++){const e=i===0||i===6||j===0||j===6||(i>1&&i<5&&j>1&&j<5);if(e)d+='M'+(x+i)+' '+(y+j)+'h1v1h-1z'}};
  const inF=(i,j)=>(i<8&&j<8)||(i>N-9&&j<8)||(i<8&&j>N-9);
  for(let i=0;i<N;i++)for(let j=0;j<N;j++)if(!inF(i,j)&&r()>.52)d+='M'+i+' '+j+'h1v1h-1z';
  fin(0,0);fin(N-7,0);fin(0,N-7);
  return '<svg viewBox="-1 -1 31 31" role="img" aria-label="QR Code 示意圖"><path d="'+d+'" fill="#111"/></svg>'}
const QR=qr();

const SCREENS=[
 {id:'home',name:'官網首頁',desc:'第一次來的人看到的頁面：一句話說清楚產品、展示掃描的樣子、功能與價格。',html:()=>
  '<div class="scr"><header class="top"><span class="logo"><i>S</i>Stackcard 名片匣</span><nav class="nav"><span>功能</span><span>價格</span><span>常見問題</span></nav><span class="end"><span class="btn sm">免費開始</span><span class="burger"></span></span></header>'
  +'<section class="hero"><div><h1>拍一下，<em>名片就整理好了</em></h1><p class="sub">AI 幾秒內讀出姓名、公司、電話和 Email。繁中、簡中、英文、日文、韓文名片都看得懂。</p><div class="row"><span class="btn">免費開始，每月 20 張</span><span class="btn ghost">看看怎麼用</span></div></div>'
  +'<div class="hpic"><div class="cardwrap">'+mc(P[0])+'<span class="cn c1"></span><span class="cn c2"></span><span class="cn c3"></span><span class="cn c4"></span><span class="scanl"></span></div><span class="pill p1">姓名 <b>林雨晴</b></span><span class="pill p2">手機 <b>0912-386-415</b></span><span class="pill p3">公司 <b>青嶼設計</b></span></div></section>'
  +'<section class="feats">'+[['scan','一次拍一疊','批次掃描、雙面合併、自動裁切拉正。'],['box','名片自己排好','分組、標籤、星號，重複的名片一鍵合併。'],['bell','不漏掉任何人','設定跟進提醒，時間到行事曆通知你。'],['out','帶得走','匯出到手機通訊錄、Excel、Google 聯絡人。']].map(f=>'<div class="feat"><div class="fi">'+ic(f[0])+'</div><h3>'+f[1]+'</h3><p>'+f[2]+'</p></div>').join('')+'</section>'
  +'<h2 class="secT">簡單的價格</h2><section class="plans"><div class="plan panel"><h3>免費版</h3><div class="pr">NT$0</div><ul><li>每月辨識 20 張</li><li>名片夾與搜尋</li><li>電子名片 QR Code</li></ul><span class="btn ghost">免費開始</span></div><div class="plan panel best"><h3>專業版</h3><div class="pr">NT$99 <small>／月</small></div><ul><li>不限張數辨識</li><li>全部匯出格式</li><li>跟進提醒通知</li><li>年繳打八五折</li></ul><span class="btn">升級專業版</span></div></section>'
  +'<footer class="foot"><span>Stackcard 名片匣</span><span>隱私權政策 · 使用條款</span></footer></div>'},
 {id:'scan',name:'掃描與核對',desc:'一次上傳一疊名片，左邊看進度，右邊對照原圖確認 AI 填好的欄位。',html:()=>
  '<div class="scr">'+top('掃描')+'<div class="body scanbody"><div class="h"><h2>核對名片</h2><span class="btn sm">'+ic('scan')+'繼續拍</span></div>'
  +'<div class="queue panel"><p class="small" style="margin:0 0 8px">這一批 3 張</p><div class="list">'
  +[[P[0],'已完成',100,1],[P[2],'辨識中',60,0],[P[4],'排隊中',0,0]].map(q=>'<div class="qi'+(q[3]?' on':'')+'"><div class="qt">'+mc(q[0])+'</div><div style="flex:1"><b>'+(q[2]===100?q[0].n:'第 '+(q[0]===P[2]?2:3)+' 張')+'</b><span class="tag'+(q[2]===60?' hot':'')+'">'+q[1]+'</span><div class="bar2"><i style="width:'+q[2]+'%"></i></div></div></div>').join('')+'</div></div>'
  +'<div class="review"><div><div class="shot"><div class="cw">'+mc(P[0])+'<span class="dot d1"></span><span class="dot d2"></span><span class="dot d3"></span><span class="dot d4"></span></div><div class="sides"><span class="tag hot">正面</span><span class="tag">背面</span><span class="small" style="margin-left:auto">已自動裁切拉正</span></div></div></div>'
  +'<div style="display:grid;gap:12px"><div class="warn">'+ic('warn')+'可能和名片夾裡的「林雨晴」重複</div><div class="form">'
  +[['姓名','林雨晴'],['其他語言姓名','Lin Yu-Ching'],['職稱','產品經理'],['公司','青嶼設計有限公司'],['手機','0912-386-415'],['市話','02-2700-3381 #21'],['Email','yuqing@qingyu-design.tw',1],['地址','台北市大安區和平東路二段 96 號 8 樓',1]].map(f=>'<label class="fld'+(f[2]?' w':'')+(f[0]==='市話'?' chg':'')+'">'+f[0]+'<span>'+f[1]+'</span></label>').join('')
  +'</div><div class="row"><span class="btn">存進名片匣</span><span class="btn ghost">捨棄</span><span class="small">改過的欄位會標示出來</span></div></div></div></div></div>'},
 {id:'box',name:'名片夾',desc:'所有存起來的名片：搜尋、分組篩選，頂端提醒今天該聯絡誰。',html:()=>
  '<div class="scr">'+top('名片夾')+'<div class="body"><div class="h"><h2>名片夾 <span class="small">32 張</span></h2><div class="row"><span class="btn ghost sm">'+ic('out')+'匯出</span><span class="btn sm">'+ic('scan')+'掃描</span></div></div>'
  +'<div class="row"><div class="search">'+ic('search')+'搜尋姓名、公司、電話…</div></div>'
  +'<div class="gchips"><span class="gc on">全部 32</span><span class="gc">★ 星號 6</span><span class="gc">客戶 14</span><span class="gc">供應商 9</span><span class="gc">展會 2026 11</span><span class="gc">合作夥伴 5</span></div>'
  +'<div class="remind panel"><div class="row" style="justify-content:space-between"><b>'+ic('bell')+' 今天要聯絡 2 人</b><span class="small">逾期 1</span></div><div class="ri"><span class="ava">陳</span>陳柏翰 · 回覆報價<span class="when tag hot">今天</span></div><div class="ri"><span class="ava">佐</span>佐藤 美咲 · 寄樣品資料<span class="when tag">逾期 2 天</span></div></div>'
  +'<div class="tiles">'+P.map(p=>'<div class="tile"><div class="th">'+mc(p)+'</div><div><b>'+p.n+'</b><span class="small">'+p.t+' · '+p.c+'</span><div class="tg">'+p.g.map(g=>'<span class="tag">'+g+'</span>').join('')+'</div></div><span class="star'+(p.s?'':' off')+'">★</span></div>').join('')+'</div></div></div>'},
 {id:'detail',name:'名片詳細頁',desc:'點進一張名片：放大正反面原圖，一鍵撥號、寄信、開地圖，設定跟進提醒。',html:()=>
  '<div class="scr">'+top('名片夾')+'<div class="body"><span class="small row">'+ic('back')+'名片夾</span><div class="dt">'
  +'<div class="cards" style="display:grid;gap:12px">'+mc(P[2])+mc(P[2],1)+'<span class="small">正面與背面原圖，點一下可放大</span></div>'
  +'<div class="dside"><div class="dhead"><div class="row" style="justify-content:space-between"><h2>佐藤 美咲</h2><span class="star">★</span></div><p>営業部 課長 · 株式会社ミナト計測</p><div class="tg row" style="margin-top:8px"><span class="tag">客戶</span><span class="tag">日本</span></div></div>'
  +'<div class="acts4">'+[['phone','撥號'],['mail','寄信'],['pin','地圖'],['bell','提醒']].map(a=>'<span class="a4">'+ic(a[0])+a[1]+'</span>').join('')+'</div>'
  +'<dl class="dl panel"><dt>手機</dt><dd>+81 90-4412-7731</dd><dt>Email</dt><dd>m.sato@minato-keisoku.jp</dd><dt>地址</dt><dd>東京都港区芝浦 3-5-1</dd><dt>英文名</dt><dd>Misaki Sato</dd><dt>建立</dt><dd>2026-11-18 · 東京展會</dd></dl>'
  +'<div class="note panel"><h3>跟進提醒</h3><div class="row" style="justify-content:space-between"><span>寄樣品資料</span><span class="tag hot">逾期 2 天</span></div></div>'
  +'<div class="note panel"><h3>備註</h3><p>對桌上型量測儀有興趣，十二月中旬會來台灣。</p></div></div></div></div></div>'},
 {id:'qr',name:'電子名片',desc:'自己的數位名片：給對方用手機相機一掃，就存進通訊錄，不需要裝任何東西。',html:()=>
  '<div class="scr">'+top('電子名片')+'<div class="body"><div class="h"><h2>我的電子名片</h2><span class="btn ghost sm">編輯名片</span></div><div class="qrw">'
  +'<div class="ecard panel"><div class="av">林</div><h2>林雨晴</h2><p class="ti">產品經理 · 青嶼設計有限公司</p><div class="ln">'+ic('phone')+'0912-386-415</div><div class="ln">'+ic('mail')+'yuqing@qingyu-design.tw</div><div class="ln">'+ic('globe')+'qingyu-design.tw</div></div>'
  +'<div class="qcol"><div class="qrbox">'+QR+'</div><p class="cap">請對方用手機相機掃描，就能把你存進通訊錄。</p><div class="row" style="justify-content:center"><span class="btn">'+ic('full')+'全螢幕顯示</span><span class="btn ghost">下載圖片</span></div><p class="small">QR Code 為示意圖</p></div></div></div></div>'}
];

/* ===== 組出比較頁 ===== */
const $=id=>document.getElementById(id);
$('pick').innerHTML=STYLES.map(s=>'<button type="button" data-s="'+s.id+'" aria-pressed="false"><span class="sw">'+s.colors.map(c=>'<i style="background:'+c[0]+'"></i>').join('')+'</span><span><b>風格 '+s.id.toUpperCase()+'：'+s.name+'</b><small>'+s.hint+'</small></span></button>').join('');
$('jump').innerHTML=SCREENS.map(s=>'<a href="#'+s.id+'">'+s.name+'</a>').join('');
$('screens').innerHTML=SCREENS.map(s=>'<section class="sc" id="'+s.id+'"><h2>'+s.name+'</h2><p>'+s.desc+'</p><div class="pair"><div><p class="lbl">手機 375px</p><div class="phone"><div class="frame">'+s.html()+'</div></div></div><div><p class="lbl">桌機 1280px（縮小顯示）</p><div class="deskwrap"><div class="desk frame">'+s.html()+'</div></div></div></div></section>').join('');
function setStyle(id){
  const s=STYLES.find(x=>x.id===id)||STYLES[0];
  $('screens').dataset.s=s.id;
  document.querySelectorAll('#pick button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.s===s.id)));
  $('about').innerHTML='<div><h2>風格 '+s.id.toUpperCase()+'：'+s.name+'</h2><p>'+s.feel+'</p></div><div><h3>主色</h3><div class="chips" style="flex-direction:column">'+s.colors.map(c=>'<span class="chip"><i style="background:'+c[0]+'"></i>'+c[1]+' '+c[0]+'</span>').join('')+'</div></div><div><h3>字體</h3><p>'+s.fonts+'</p></div>';
  try{localStorage.setItem('stackcard-style',s.id)}catch(_){}
  fit();
}
$('pick').addEventListener('click',e=>{const b=e.target.closest('button[data-s]');if(b)setStyle(b.dataset.s)});
function fit(){document.querySelectorAll('.deskwrap').forEach(w=>{const d=w.firstElementChild;const k=w.clientWidth/1280;d.style.transform='scale('+k+')';w.style.height=Math.ceil(d.offsetHeight*k)+'px'})}
const ro=new ResizeObserver(fit);document.querySelectorAll('.deskwrap').forEach(w=>ro.observe(w));
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fit);
let start='a';try{start=localStorage.getItem('stackcard-style')||'a'}catch(_){}
setStyle(start);
}
