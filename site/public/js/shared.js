/* 瀏覽器與伺服器共用：欄位、文字、跳脫、vCard */
export const FIELDS = ['name', 'nameAlt', 'title', 'company', 'dept', 'mobile', 'phone', 'email', 'website', 'line', 'address', 'social', 'bio'];
export const WIDE = new Set(['address', 'social', 'bio']);

const T = {
  'zh-Hant': {
    name: '姓名', nameAlt: '其他語言姓名', title: '職稱', company: '公司', dept: '部門', mobile: '手機', phone: '市話', email: 'Email', website: '網站', address: '地址', line: 'LINE ID', social: '其他社群帳號', bio: '自我介紹',
    docTitle: 'Stackcard 電子名片', langLabel: '介面語言',
    heroTitle: '掃一下，名片就存進對方手機', heroLead: '對方不用裝 App，也不用註冊。換了電話或公司，改一次就好，連結不變。',
    login: '用 Google 登入，做我的名片', loginFail: '登入沒有完成，請再試一次。', logout: '登出', sampleName: '林雅文', sampleTitle: '業務經理', sampleCompany: '晨光設計有限公司',
    editTitle: '我的名片', editLead: '填好後按「儲存」，就能把 QR code 給人掃。', show: '公開', showAria: '公開「{f}」', nameNeed: '請先填姓名。',
    save: '儲存', saving: '儲存中…', saved: '已儲存', unsaved: '有修改還沒儲存', saveFail: '沒有存成功，請檢查網路後再按一次「儲存」。', loadFail: '讀不到你的名片，請檢查網路後重試。', retry: '重試', loading: '讀取中…',
    qrNeed: '儲存後，這裡會出現你的 QR code。', qrStale: 'QR code 打開的是上次儲存的內容。', qrFull: '全螢幕顯示 QR code', qrAlt: '名片連結的 QR code', open: '看對方看到的畫面', copy: '複製連結', copied: '已複製連結', copyFail: '沒辦法自動複製，請長按連結複製：', share: '分享', close: '關閉',
    rotate: '換掉連結', rotateTitle: '要換掉這個連結嗎？', rotateBody: '舊的連結和 QR code 會立刻失效，印出去或傳出去的都不能再用。', rotateYes: '換掉連結', cancel: '取消', conflictTitle: '這張名片在別的地方改過', conflictBody: '下面是最新的內容。可以改用最新版，或只把你剛剛改過的欄位套上去再儲存。', useNew: '改用最新版', useMine: '套用我改的欄位', accountChanged: '登入的帳號變了，這次沒有儲存。', inApp: '這個 App 裡不能用 Google 登入。請點選單，用手機的瀏覽器打開這個網頁。', rotated: '已換成新連結，舊的已失效', rotateFail: '沒有換成功，請再試一次。',
    preview: '對方會看到', cardSave: '存進通訊錄', cardMake: '做一張自己的名片', call: '撥號', noCardTitle: '找不到這張名片', noCard: '連結可能打錯了，或名片主人已經換掉連結。請向對方要新的。', cardErrTitle: '現在讀不到這張名片', cardErr: '請稍等一下再重新整理。', cardDoc: '{n} 的名片', configFail: '網站設定不完整，暫時不能登入。', back: '回首頁', leave: '有修改還沒儲存，確定要登出嗎？'
  },
  en: {
    name: 'Name', nameAlt: 'Name in another language', title: 'Job title', company: 'Company', dept: 'Department', mobile: 'Mobile', phone: 'Phone', email: 'Email', website: 'Website', address: 'Address', line: 'LINE ID', social: 'Other social accounts', bio: 'About me',
    docTitle: 'Stackcard digital business card', langLabel: 'Language',
    heroTitle: 'One scan puts your card in their phone', heroLead: 'They need no app and no account. When your number or company changes, edit it once and the link stays the same.',
    login: 'Sign in with Google to make my card', loginFail: 'Sign-in was not completed. Please try again.', logout: 'Sign out', sampleName: 'Yawen Lin', sampleTitle: 'Sales Manager', sampleCompany: 'Morninglight Design',
    editTitle: 'My card', editLead: 'Fill it in and save, then let people scan the QR code.', show: 'Public', showAria: 'Make “{f}” public', nameNeed: 'Enter your name first.',
    save: 'Save', saving: 'Saving…', saved: 'Saved', unsaved: 'You have unsaved changes', saveFail: 'Not saved. Check your connection and press Save again.', loadFail: 'Could not load your card. Check your connection and try again.', retry: 'Try again', loading: 'Loading…',
    qrNeed: 'Your QR code appears here after you save.', qrStale: 'The QR code opens the last saved version.', qrFull: 'Show QR code full screen', qrAlt: 'QR code linking to your card', open: 'See what others see', copy: 'Copy link', copied: 'Link copied', copyFail: 'Could not copy automatically. Press and hold to copy:', share: 'Share', close: 'Close',
    rotate: 'Replace link', rotateTitle: 'Replace this link?', rotateBody: 'The old link and QR code stop working right away, including any you have printed or sent.', rotateYes: 'Replace link', cancel: 'Cancel', conflictTitle: 'This card was changed somewhere else', conflictBody: 'Below is the latest version. Use it, or apply only the fields you just changed and save?', useNew: 'Use latest version', useMine: 'Apply my changes', accountChanged: 'The signed-in account changed, so nothing was saved.', inApp: 'Google sign-in does not work inside this app. Open the menu and choose to open this page in your browser.', rotated: 'New link ready. The old one no longer works', rotateFail: 'The link was not replaced. Please try again.',
    preview: 'What others will see', cardSave: 'Save to contacts', cardMake: 'Make your own card', call: 'Call', noCardTitle: 'Card not found', noCard: 'The link may be mistyped, or its owner has replaced it. Ask them for the new one.', cardErrTitle: 'This card cannot be loaded right now', cardErr: 'Please wait a moment and refresh.', cardDoc: '{n}’s card', configFail: 'The site is not fully set up, so sign-in is unavailable.', back: 'Home', leave: 'You have unsaved changes. Sign out anyway?'
  }
};
export const LANGS = Object.keys(T);
export const pickLang = s => /^\s*zh/i.test(s || '') ? 'zh-Hant' : 'en';
export const tr = (lang, k, v) => { const s = T[lang]?.[k] ?? T['zh-Hant'][k] ?? k; return v ? s.replace(/\{(\w+)\}/g, (_, n) => v[n] ?? '') : s; };

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const parts = s => String(s || '').split(/\s+\/\s+|\s*[\n；;]\s*/).map(x => x.trim()).filter(Boolean);

/* 網址本身可以有 / 和 ;，只在換行、「空白/空白」，或分號後面接空白、http 時拆開 */
export const urls = s => String(s || '').split(/\s+\/\s+|\s*\n\s*|[;；](?=\s|https?:\/\/)/i).map(x => x.trim()).filter(Boolean);

/* 只放行 http／https；沒寫開頭的網域補 https */
export function webUrl(s) {
  s = String(s || '').trim();
  if (!s || /\s/.test(s)) return '';
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s;
  try { const u = new URL(s); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') && !u.username ? u.href : ''; } catch { return ''; }
}

/* 名片畫面：公開頁與編輯預覽共用同一份，避免兩邊長得不一樣 */
export function cardHTML(c, lang) {
  const t = k => tr(lang, k), rows = [];
  const add = (k, v, href) => rows.push(`<div class="ln"><dt>${esc(t(k))}</dt><dd>${href ? `<a href="${esc(href)}"${/^https/.test(href) ? ' target="_blank" rel="noopener noreferrer nofollow"' : ''}>${esc(v)}</a>` : esc(v)}</dd></div>`);
  const tel = v => { const n = v.split(/#|ext\.?|分機/i)[0].replace(/[^\d+]/g, ''); return n.length >= 3 ? 'tel:' + n : ''; };
  for (const k of ['mobile', 'phone']) parts(c[k]).forEach(v => add(k, v, tel(v)));
  parts(c.email).forEach(v => add('email', v, /^[^\s@?&#]+@[^\s@?&#]+$/.test(v) ? 'mailto:' + v : ''));
  if (c.line) add('line', c.line, /^[\w.-]+$/.test(c.line) ? 'https://line.me/ti/p/~' + c.line : '');
  urls(c.website).forEach(v => add('website', v, webUrl(v)));
  if (c.address) add('address', c.address, 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c.address));
  if (c.social) add('social', c.social);
  const org = [c.company, c.dept].filter(Boolean).join(' ');
  return `<article class="card"><h1>${esc(c.name)}</h1>${c.nameAlt ? `<p class="alt">${esc(c.nameAlt)}</p>` : ''}`
    + (c.title ? `<p class="role">${esc(c.title)}</p>` : '') + (org ? `<p class="org">${esc(org)}</p>` : '')
    + (c.bio ? `<p class="bio">${esc(c.bio)}</p>` : '') + (rows.length ? `<dl>${rows.join('')}</dl>` : '') + '</article>';
}

const v = s => String(s || '').replace(/\\/g, '\\\\').replace(/\r\n?|\n/g, '\\n').replace(/[,;]/g, m => '\\' + m);
export function vcard(c) {
  const L = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + v(c.name), 'N:' + v(c.name) + ';;;;'];
  if (c.nameAlt) L.push('NICKNAME:' + v(c.nameAlt));
  if (c.company || c.dept) L.push('ORG:' + v(c.company) + (c.dept ? ';' + v(c.dept) : ''));
  if (c.title) L.push('TITLE:' + v(c.title));
  parts(c.mobile).forEach(x => L.push('TEL;TYPE=CELL:' + v(x)));
  parts(c.phone).forEach(x => L.push('TEL;TYPE=WORK,VOICE:' + v(x)));
  parts(c.email).forEach(x => L.push('EMAIL;TYPE=INTERNET:' + v(x)));
  urls(c.website).map(webUrl).filter(Boolean).forEach(x => L.push('URL:' + x));
  if (c.address) L.push('ADR;TYPE=WORK:;;' + v(c.address) + ';;;;');
  const note = [c.bio, c.line && 'LINE: ' + c.line, c.social].filter(Boolean).join('\n');
  if (note) L.push('NOTE:' + v(note));
  return [...L, 'END:VCARD', ''].join('\r\n');
}
