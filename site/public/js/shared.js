/* 瀏覽器與伺服器共用：欄位、文字、跳脫、vCard */
export const FIELDS = ['name', 'nameAlt', 'title', 'company', 'dept', 'mobile', 'phone', 'email', 'website', 'line', 'address', 'social', 'bio'];
/* 編輯時的排列：上半部是抬頭，下半部是聯絡方式；BASE 一開始就看得到，其他要用時再加 */
export const HEAD = ['company', 'dept', 'name', 'nameAlt', 'title'], LINES = ['mobile', 'phone', 'email', 'line', 'website', 'address', 'social', 'bio'];
export const BASE = new Set(['company', 'name', 'title', 'mobile']);

const T = {
  'zh-Hant': {
    name: '姓名', nameAlt: '其他語言姓名', title: '職稱', company: '公司', dept: '部門', mobile: '手機', phone: '市話', email: 'Email', website: '網站', address: '地址', line: 'LINE ID', social: '社群帳號', bio: '自我介紹',
    docTitle: 'Stackcard 電子名片', langLabel: '介面語言',
    heroA: '填好這張，', heroB: '翻面就能給人掃',
    login: '用 Google 登入，翻面拿 QR code', signIn: '登入', loginFail: '登入沒有完成，請再試一次。', logout: '登出', logoutFail: '沒有登出成功，請檢查網路後再試一次。', offline: '連不上 Stackcard，請檢查網路後重試。',
    editTitle: '我的名片', nameHint: '你的姓名', add: '加上{f}', hiddenTag: '不公開', showAria: '公開「{f}」', nameNeed: '請先填姓名。',
    save: '儲存', flipGet: '翻面，拿 QR code', flipSave: '儲存並翻面', flipShow: '翻面給人掃', flipBack: '翻回正面修改', faceBack: '名片背面，QR code', telBad: '電話好像不對，請再看一次。', webBad: '網址好像不對，請寫成 example.com 這樣。', hadCard: '你已經有名片了，這是原本那張', saving: '儲存中…', saved: '已儲存', unsaved: '有修改還沒儲存', saveFail: '沒有存成功，請檢查網路後再按一次。', loadFail: '讀不到你的名片，請檢查網路後重試。', retry: '重試', loading: '讀取中…',
    qrFull: '全螢幕顯示 QR code', qrAlt: '名片連結的 QR code', open: '對方看到的', copy: '複製連結', copied: '已複製連結', copyFail: '沒辦法自動複製，請長按連結複製：', share: '分享', close: '關閉',
    rotate: 'QR code 外流了？換一個', rotateTitle: '要換掉這個連結嗎？', rotateBody: '舊的連結和 QR code 會立刻失效，印出去或傳出去的都不能再用。', rotateYes: '換掉連結', cancel: '取消', conflictTitle: '這張名片在別的地方改過', conflictBody: '下面是最新的內容。可以改用最新版，或只把你剛剛改過的欄位套上去再儲存。', useNew: '改用最新版', useMine: '套用我改的欄位', accountChanged: '登入的帳號變了，這次沒有儲存。', inApp: '這個 App 裡不能用 Google 登入。請點選單，用手機的瀏覽器打開這個網頁。', rotated: '已換成新連結，舊的已失效', rotateFail: '沒有換成功，請再試一次。',
    cardSave: '存進通訊錄', cardMake: '做一張自己的名片', call: '撥號', noCardTitle: '找不到這張名片', noCard: '連結可能打錯了，或名片主人已經換掉連結。請向對方要新的。', cardErrTitle: '現在讀不到這張名片', cardErr: '請稍等一下再重新整理。', cardDoc: '{n} 的名片', back: '回首頁',
    reply: '回傳我的名片', replyTitle: '把你的名片給{n}', sentTitle: '名片送出了', exDoneTitle: '交換完成', replyNote: '這些資料會交給「{n}」，放進對方的名片匣，用來認識和聯絡你。Stackcard 不會公開，也不會拿去做別的用途。之後想刪除，請直接告訴對方。', contactHint: '手機、Email、LINE 填一種就可以。', optional: '（可不填）', LINE: 'LINE', send: '送出', haveAccount: '有帳號？登入後一鍵交換', makeFirst: '先做一張自己的名片，之後一鍵交換',
    oneContact: '手機、Email、LINE 請至少填一種。', emailBad: 'Email 格式好像不對，請再看一次。', tooMany: '短時間內送出太多次，請過一陣子再試。', linkGone: '這張名片的連結已經失效，請向對方要新的。', sendFail: '沒有送出，請檢查網路後再按一次。你填的內容還在。', sent: '{n}收下後，就會出現在對方的名片匣。',
    exTitle: '會給對方這張名片', exNote: '按下後，你們的名片匣會各有對方的名片。你設為不公開的欄位不會給對方。', exYes: '交換名片', exDone: '你和{n}的名片匣都有對方了。', goBox: '打開名片匣', ownCard: '這是你自己的名片，不能和自己交換。', cannotExchange: '目前不能和這個人交換名片。', exAccount: '登入的帳號或名片有變動，請重新整理這一頁。', nextNote: '名片存好後，會帶你回去交換。',
    report: '檢舉', reportCard: '檢舉這張名片', reportTitle: '檢舉名片', reportNote: 'Stackcard 管理者會看到這張名片的內容和你寫的說明。對方不會收到通知。', reason: '原因', impersonation: '冒用別人的身分', spam: '騷擾或廣告', offensive: '不當內容', other: '其他', detail: '補充說明（可不填）', reported: '已收到檢舉', repSend: '送出檢舉',
    tabBox: '名片匣', wait: '有 {n} 張新名片', find: '找姓名、公司或電話', findNone: '找不到「{q}」', today: '今天', yesterday: '昨天', mailTo: '寄信', waitFull: '待確認已滿 300 張，別人暫時送不進來。請先收下或刪除一些。', keptNone: '對方回傳的名片會放在這裡', keep: '收下', kept: '已放進名片匣', del: '刪除', deleted: '已刪除', block: '封鎖', blocked: '已封鎖', unblock: '解除封鎖', unblocked: '已解除封鎖', blockedN: '封鎖名單（{n}）', more: '顯示更多', boxFail: '讀不到名片匣，請檢查網路後重試。', actFail: '沒有完成，請再試一次。',
    fromUser: '{d} 交換', fromGuest: '{d} 由對方填寫回傳，身分未經確認', delTitle: '要刪除{n}的名片嗎？', delBody: '刪除後不能復原。', blockTitle: '要封鎖{n}嗎？', blockBody: '這張名片會刪除。之後用同一個帳號、電話、Email 或 LINE 回傳的名片，你都不會收到。', leave: '有修改還沒儲存，確定要登出嗎？'
  },
  en: {
    name: 'Name', nameAlt: 'Name in another language', title: 'Job title', company: 'Company', dept: 'Department', mobile: 'Mobile', phone: 'Phone', email: 'Email', website: 'Website', address: 'Address', line: 'LINE ID', social: 'Social', bio: 'About me',
    docTitle: 'Stackcard digital business card', langLabel: 'Language',
    heroA: 'Fill in the card.', heroB: 'Flip it and let them scan.',
    login: 'Sign in with Google to get my QR code', signIn: 'Sign in', loginFail: 'Sign-in was not completed. Please try again.', logout: 'Sign out', logoutFail: 'You are still signed in. Check your connection and try again.', offline: 'Could not reach Stackcard. Check your connection and try again.',
    editTitle: 'My card', nameHint: 'Your name', add: 'Add {f}', hiddenTag: 'Private', showAria: 'Make “{f}” public', nameNeed: 'Enter your name first.',
    save: 'Save', flipGet: 'Flip for my QR code', flipSave: 'Save and flip', flipShow: 'Flip to show QR code', flipBack: 'Flip back to edit', faceBack: 'Back of card, QR code', telBad: 'That phone number does not look right. Please check it.', webBad: 'That web address does not look right. Write it like example.com.', hadCard: 'You already have a card. This is the one you saved', saving: 'Saving…', saved: 'Saved', unsaved: 'You have unsaved changes', saveFail: 'Not saved. Check your connection and try again.', loadFail: 'Could not load your card. Check your connection and try again.', retry: 'Try again', loading: 'Loading…',
    qrFull: 'Show QR code full screen', qrAlt: 'QR code linking to your card', open: 'What they see', copy: 'Copy link', copied: 'Link copied', copyFail: 'Could not copy automatically. Press and hold to copy:', share: 'Share', close: 'Close',
    rotate: 'QR code leaked? Replace it', rotateTitle: 'Replace this link?', rotateBody: 'The old link and QR code stop working right away, including any you have printed or sent.', rotateYes: 'Replace link', cancel: 'Cancel', conflictTitle: 'This card was changed somewhere else', conflictBody: 'Below is the latest version. Use it, or apply only the fields you just changed and save?', useNew: 'Use latest version', useMine: 'Apply my changes', accountChanged: 'The signed-in account changed, so nothing was saved.', inApp: 'Google sign-in does not work inside this app. Open the menu and choose to open this page in your browser.', rotated: 'New link ready. The old one no longer works', rotateFail: 'The link was not replaced. Please try again.',
    cardSave: 'Save to contacts', cardMake: 'Make your own card', call: 'Call', noCardTitle: 'Card not found', noCard: 'The link may be mistyped, or its owner has replaced it. Ask them for the new one.', cardErrTitle: 'This card cannot be loaded right now', cardErr: 'Please wait a moment and refresh.', cardDoc: '{n}’s card', back: 'Home',
    reply: 'Send my card', replyTitle: 'Give your card to {n}', sentTitle: 'Card sent', exDoneTitle: 'Cards exchanged', replyNote: 'These details go to “{n}” and into their contacts here, so they know who you are and can reach you. Stackcard does not publish them or use them for anything else. To have them deleted later, ask that person.', contactHint: 'One of mobile, email or LINE is enough.', optional: ' (optional)', LINE: 'LINE', send: 'Send', haveAccount: 'Have an account? Sign in to exchange', makeFirst: 'Make your own card first, then exchange in one tap',
    oneContact: 'Enter at least one of mobile, email or LINE.', emailBad: 'That email address does not look right. Please check it.', tooMany: 'Too many attempts in a short time. Please try again later.', linkGone: 'This card’s link no longer works. Ask them for the new one.', sendFail: 'Not sent. Check your connection and try again. What you typed is still here.', sent: 'Once {n} accepts it, your card appears in their contacts.',
    exTitle: 'They will get this card', exNote: 'You will each have the other’s card in your contacts. Fields you keep private are not shared.', exYes: 'Exchange cards', exDone: 'You and {n} now have each other’s card.', goBox: 'Open my contacts', ownCard: 'This is your own card, so there is nothing to exchange.', cannotExchange: 'You cannot exchange cards with this person right now.', exAccount: 'Your account or card has changed. Please refresh this page.', nextNote: 'After you save your card, we will take you back to exchange.',
    report: 'Report', reportCard: 'Report this card', reportTitle: 'Report card', reportNote: 'Stackcard’s administrator will see this card and your note. The other person is not notified.', reason: 'Reason', impersonation: 'Pretending to be someone else', spam: 'Spam or harassment', offensive: 'Inappropriate content', other: 'Other', detail: 'More detail (optional)', reported: 'Report received', repSend: 'Send report',
    tabBox: 'Contacts', wait: 'New cards: {n}', find: 'Search name, company or phone', findNone: 'No match for “{q}”', today: 'Today', yesterday: 'Yesterday', mailTo: 'Email', waitFull: 'You have 300 cards waiting, so new ones cannot arrive. Accept or delete some first.', keptNone: 'Cards people send you will appear here', keep: 'Accept', kept: 'Added to your contacts', del: 'Delete', deleted: 'Deleted', block: 'Block', blocked: 'Blocked', unblock: 'Unblock', unblocked: 'Unblocked', blockedN: 'Blocked ({n})', more: 'Show more', boxFail: 'Could not load your contacts. Check your connection and try again.', actFail: 'That did not work. Please try again.',
    fromUser: 'Exchanged {d}', fromGuest: 'Sent {d}. Filled in by them, identity not verified', delTitle: 'Delete {n}’s card?', delBody: 'This cannot be undone.', blockTitle: 'Block {n}?', blockBody: 'This card is deleted. You will not receive cards sent from the same account, phone, email or LINE.', leave: 'You have unsaved changes. Sign out anyway?'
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

export const tel = v => { const n = String(v || '').split(/#|ext\.?|分機/i)[0].replace(/[^\d+]/g, ''); return n.length >= 3 ? 'tel:' + n : ''; };
export const mail = v => /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(v) ? 'mailto:' + v : '';
const lineUrl = v => /^[\w.-]+$/.test(v || '') ? 'https://line.me/ti/p/~' + v : '';
/* 名片匣一按就聯絡：手機、市話、Email、LINE，有哪個用哪個 */
export function reach(c) {
  for (const x of [...parts(c.mobile), ...parts(c.phone)]) if (tel(x)) return { k: 'call', href: tel(x) };
  for (const x of parts(c.email)) if (mail(x)) return { k: 'mailTo', href: mail(x) };
  return lineUrl(c.line) ? { k: 'LINE', href: lineUrl(c.line) } : null;
}
/* 存檔前檢查對方真的用得到的格式；回傳第一個有問題的欄位與說明 */
export function badField(f) {
  if (!f.name) return ['name', 'nameNeed'];
  for (const k of ['mobile', 'phone']) if (parts(f[k]).some(x => !tel(x))) return [k, 'telBad'];
  if (parts(f.email).some(x => !mail(x))) return ['email', 'emailBad'];
  return urls(f.website).some(x => !webUrl(x)) ? ['website', 'webBad'] : null;
}
export const seal = n => `<span class="seal" aria-hidden="true">${esc([...String(n || '').trim()][0]?.toUpperCase())}</span>`;

/* 名片畫面：公開頁、名片匣與視窗共用同一份，避免長得不一樣。tag 是姓名的標題層級 */
export function cardHTML(c, lang, tag = 'h1') {
  const t = k => tr(lang, k), rows = [];
  const add = (k, v, href) => rows.push(`<div class="ln"><dt>${esc(t(k))}</dt><dd>${href ? `<a href="${esc(href)}"${/^https/.test(href) ? ' target="_blank" rel="noopener noreferrer nofollow"' : ''}>${esc(v)}</a>` : esc(v)}</dd></div>`);
  for (const k of ['mobile', 'phone']) parts(c[k]).forEach(v => add(k, v, tel(v)));
  parts(c.email).forEach(v => add('email', v, mail(v)));
  if (c.line) add('line', c.line, lineUrl(c.line));
  urls(c.website).forEach(v => add('website', v, webUrl(v)));
  if (c.address) add('address', c.address, 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c.address));
  if (c.social) add('social', c.social);
  const org = [c.company, c.dept].filter(Boolean).join(' ');
  return `<article class="card">${seal(c.name)}<div class="head">${org ? `<p class="org">${esc(org)}</p>` : ''}<${tag} class="nm">${esc(c.name)}</${tag}>${c.nameAlt ? `<p class="alt">${esc(c.nameAlt)}</p>` : ''}`
    + (c.title ? `<p class="role">${esc(c.title)}</p>` : '') + '</div>' + (c.bio ? `<p class="bio">${esc(c.bio)}</p>` : '') + (rows.length ? `<dl>${rows.join('')}</dl>` : '') + '</article>';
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
export const uuid = () => { // 舊手機沒有 crypto.randomUUID
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
  return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0')).join('');
};
