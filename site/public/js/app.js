/* 登入、直接在名片上編輯、翻面顯示 QR code */
import { BASE, FIELDS, HEAD, LANGS, LINES, badField, cardHTML, esc, pickLang, seal, tr, uuid } from './shared.js';
import { call } from './api.js';
import { contactBox } from './contacts.js';
const $ = id => document.getElementById(id);
const pref = v => { try { if (v) localStorage.setItem('sc-lang', v); return localStorage.getItem('sc-lang'); } catch { return v || null; } }; // 瀏覽器封鎖儲存時也要能用
let lang = LANGS.includes(pref()) ? pref() : pickLang(navigator.language);
const t = (k, v) => tr(lang, k, v);
let user = null, card = null, dirty = false, busy = false, view = 'loading', stateKey = 'loading', edits = 0, latest = null, rev = 0, base = null, syncNo = 0, syncLater = false; // base：畫面載入時的內容，用來分辨使用者改了哪些
let whoNo = 0, flipped = false, typed = null, asked = false; // typed：剛打開、還沒問到是誰之前就先打的內容
const store = (k, v) => { try { if (v === null) sessionStorage.removeItem(k); else if (v !== undefined) sessionStorage.setItem(k, v); return sessionStorage.getItem(k); } catch { return null; } };
const seen = on => { try { if (on === undefined) return !!localStorage.getItem('sc-in'); on ? localStorage.setItem('sc-in', '1') : localStorage.removeItem('sc-in'); } catch { return true; } }; // 這個瀏覽器登入過沒有：沒有就直接顯示首頁，不必等伺服器回答
/* 每次都帶上頁面目前的帳號；伺服器說換人了，就重新認人 */
const api = async (fn, body) => { const u = user, r = await call(fn, body, u?.id); if (user === u && ['account_changed', 'signed_out'].includes(r.error?.message)) setTimeout(recheck); return r; };

/* 從別人的名片頁過來登入或做名片，做完要回去交換。只收名片碼，不收網址 */
const SLUG = /^[A-Za-z0-9_-]{16}$/;
let next = new URLSearchParams(location.search).get('next');
try { if (SLUG.test(next || '')) sessionStorage.setItem('sc-next', next); else next = sessionStorage.getItem('sc-next'); } catch { /* 存不了就只用網址上的 */ }
if (!SLUG.test(next || '')) next = null;
function goNext() { const s = next; next = null; try { sessionStorage.removeItem('sc-next'); } catch { /* 同上 */ } edits = 0; location.replace('/c/' + s + '#exchange'); }

/* 還沒登入就先填好的名片，按下登入時暫存在這個分頁；一打開頁面就取出並刪掉，超過十分鐘不用。
   登入完成帶回同一個編號（d）才算同一個人填的，可以替他存檔；hold 是按頁首「登入」過來的：只帶入內容，不替他存。登入取消或按上一頁只填回首頁；其他情況一律丟掉，免得存到別人的帳號 */
const back = new URLSearchParams(location.search), kept = (() => { const d = store('sc-draft'); store('sc-draft', null); try { const x = JSON.parse(d); return x && Date.now() - x.at < 6e5 && x.fields ? x : null; } catch { return null; } })();
let mine = kept && back.get('d') === kept.id ? kept.fields : null;
const again = kept && !mine && (back.has('error') || performance.getEntriesByType('navigation')[0]?.type === 'back_forward') ? kept.fields : null;
if (back.has('d')) { back.delete('d'); history.replaceState(null, '', '/' + (back.size ? '?' + back : '') + location.hash); }
let toBox = location.hash === '#box';

/* ---- 畫面 ---- */
function show(v, key) {
  view = v; if (key) stateKey = key;
  const home = v === 'home', edit = v === 'edit';
  $('app').className = user ? 'in' : 'out'; $('home').hidden = !home; $('edit').hidden = !home && !edit; $('editTitle').hidden = home;
  $('logout').hidden = !user; $('signIn').hidden = !home; $('nextNote').hidden = !next;
  $('wait0').hidden = home || edit; $('state').hidden = v !== 'loading' && v !== 'error'; $('state').textContent = t(stateKey); $('retry').hidden = v !== 'error';
  bars(); showBox();
}
/* 第一次做名片時先不放名片匣，免得分心；已經有人給名片就照樣顯示 */
const showBox = () => { $('box').hidden = !user || (!card && !box.any()); };
function bars() {
  $('front').inert = flipped; $('back').inert = !flipped; $('flip').classList.toggle('on', flipped);
  $('frontBar').hidden = flipped; $('acts').hidden = !flipped; $('login').hidden = !!user; $('save').hidden = !user;
  $('save').textContent = t(!card ? 'flipGet' : dirty ? 'flipSave' : 'flipShow');
  $('share').hidden = !navigator.share; chips();
}
function chips() {
  $('more1').hidden = flipped || !user;
  $('more1').innerHTML = [...HEAD, ...LINES].filter(k => $('row-' + k)?.hidden).map(k => `<button type="button" class="btn ghost sm" data-add="${k}" aria-label="${esc(t('add', { f: t(k) }))}">＋ ${esc(t(k))}</button>`).join('');
}
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let turned = 0; const justTurned = () => Date.now() - turned < 400; // 快按兩下時，第二下會落在另一面的按鈕上，不算
/* 翻面。兩面高度不同，翻的時候順著變高變矮 */
function flip(on, move = true) {
  const f = $('flip'), was = flipped, h = f.offsetHeight; if (was !== on && move) turned = Date.now(); flipped = on; bars(); if (!on) grow();
  if (was === on || !move) return;
  if (!calm.matches && h) { const to = f.offsetHeight; f.style.height = h + 'px'; void f.offsetHeight; f.style.height = to + 'px'; setTimeout(() => { f.style.height = ''; }, 520); }
  $(on ? 'back' : 'front').focus({ preventScroll: true });
  if (f.getBoundingClientRect().top < 0) $('edit').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
}
function applyLang() {
  document.documentElement.lang = lang; document.title = t('docTitle'); $('lang').value = lang;
  document.querySelectorAll('[data-i]').forEach(e => { e.textContent = t(e.dataset.i); });
  document.querySelectorAll('[data-ia]').forEach(e => e.setAttribute('aria-label', t(e.dataset.ia)));
  document.querySelectorAll('[data-ip]').forEach(e => e.setAttribute('placeholder', t(e.dataset.ip)));
  document.querySelectorAll('[data-h]').forEach(e => e.setAttribute('aria-label', t('showAria', { f: t(e.dataset.h) })));
  $('state').textContent = t(stateKey); box.draw(); bars(); if (card) drawOut(); saveState(''); fault();
}
let toastTimer;
function toast(k) { $('toast').textContent = t(k); $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3500); }
const saveState = (k, bad) => { $('saveState').textContent = k ? t(k) : ''; $('saveState').className = bad ? 'err' : ''; };

/* 名片正面：每一格都能直接改。13 個欄位都在，沒內容的先收起來，按「＋」才出現 */
function drawForm(f, hidden) {
  const auto = { name: 'name', nameAlt: 'off', email: 'email', mobile: 'tel', title: 'organization-title', company: 'organization', website: 'url', address: 'street-address' };
  const mode = { mobile: 'tel', phone: 'tel', email: 'email', website: 'url' };
  const one = k => { const head = HEAD.includes(k);
    return `<div class="fld f-${k}" id="row-${k}"${BASE.has(k) || f[k] ? '' : ' hidden'}><label for="f-${k}" data-i="${k}"${head ? ' class="sr"' : ''}>${esc(t(k))}</label>`
      + `<textarea id="f-${k}" data-f="${k}" maxlength="500" rows="1"${head ? ` data-ip="${k === 'name' ? 'nameHint' : k}" placeholder="${esc(t(k === 'name' ? 'nameHint' : k))}"` : ' placeholder=" "'}${k === 'name' ? ' required' : ''}${mode[k] ? ` inputmode="${mode[k]}"` : ''}${/email|website|line/.test(k) ? ' autocapitalize="off" spellcheck="false"' : ''} autocomplete="${auto[k] || 'off'}">${esc(f[k])}</textarea>`
      + (k === 'name' ? '' : `<label class="eye"><input type="checkbox" data-h="${k}" aria-label="${esc(t('showAria', { f: t(k) }))}"${hidden.includes(k) ? '' : ' checked'}><i aria-hidden="true"></i><span data-i="hiddenTag" aria-hidden="true">${esc(t('hiddenTag'))}</span></label>`) + '</div>'; };
  $('fields').innerHTML = `<span id="seal">${seal(f.name)}</span><div class="head">${HEAD.map(one).join('')}</div><div class="lines">${LINES.map(one).join('')}</div>`;
  fault(); grow(); chips();
}
/* 內容多長，格子就多高 */
function grow(only) { for (const e of only ? [only] : $('fields').querySelectorAll('textarea')) { e.style.height = 'auto'; if (e.scrollHeight) e.style.height = e.scrollHeight + 'px'; } }
const MULTI = new Set(['address', 'social', 'bio']);
function read() {
  const fields = {}, hidden = [];
  $('fields').querySelectorAll('[data-f]').forEach(i => { const k = i.dataset.f, x = (MULTI.has(k) ? i.value : i.value.replace(/\s*\n\s*/g, ' ')).trim(); if (x) fields[k] = x; });
  $('fields').querySelectorAll('[data-h]').forEach(i => { if (!i.checked) hidden.push(i.dataset.h); });
  return { fields, hidden };
}
/* 把有問題的那一格標出來，不只在按鈕旁邊寫字 */
function fault(k) {
  $('fields').querySelectorAll('[aria-invalid]').forEach(e => { e.removeAttribute('aria-invalid'); e.removeAttribute('aria-describedby'); });
  if (!k) return; const e = $('f-' + k); $('row-' + k).hidden = false; chips(); e.setAttribute('aria-invalid', 'true'); e.setAttribute('aria-describedby', 'saveState'); e.focus();
}
const link = () => location.origin + '/c/' + card.slug;
function qrSvg(text) {
  const q = window.qrcode(0, 'M'); q.addData(text, 'Byte'); q.make();
  const n = q.getModuleCount(), p = 4, N = n + p * 2; let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + p} ${r + p}h1v1h-1z`;
  return `<svg viewBox="0 0 ${N} ${N}" role="img" aria-label="${esc(t('qrAlt'))}" shape-rendering="crispEdges"><rect width="${N}" height="${N}" fill="#fff"/><path d="${d}" fill="#1b1b1f"/></svg>`;
}
function drawOut() {
  if (!card) return;
  $('qr').innerHTML = qrSvg(link()); $('open').href = link(); $('backName').textContent = card.fields.name; $('backSeal').innerHTML = seal(card.fields.name);
  if ($('dlgFull').open) drawFull();
}

const drawFull = () => { $('fullQr').innerHTML = qrSvg(link()); $('fullName').textContent = card.fields.name; };
function adopt(row) { card = row; base = row; dirty = false; edits = 0; drawForm(row.fields, row.hidden); drawOut(); saveState(''); bars(); }
const fetchCard = () => api('my_card');

const box = contactBox({ api, user: () => user, t, lang: () => lang, toast, changed: () => { showBox(); if (toBox && !$('box').hidden && box.any()) { toBox = false; $('box').scrollIntoView(); } } });

/* ---- 資料 ---- */
async function load() {
  const u = user; show('loading', 'loading');
  const { data, error } = await fetchCard();
  if (user !== u) return; // 讀取途中換人或登出
  if (error) return show('error', 'loadFail');
  const d = mine, own = d || typed; mine = typed = null; if (data && next) return goNext();
  if (data) { show('edit'); adopt(data); flip(true, false); showBox(); if (own) toast('hadCard'); return; }
  card = null; dirty = true; edits = 0; flipped = false; show('edit');
  // 第一次使用：先帶入剛才填的內容，和 Google 帳號的姓名與 Email。Email 可能是私人信箱，預設不公開，由使用者自己打開
  drawForm({ name: u.name || '', email: u.email || '', ...own }, u.email ? ['email'] : []); base = read(); saveState(''); bars();
  if (d && !kept.hold) save(); // 按「登入，翻面拿 QR code」過來的：直接完成他要的事
}
async function save(e) {
  e?.preventDefault(); if (busy) return; if (!user) return startLogin();
  if (card && !dirty) return justTurned() || flip(true);
  const body = read(), u = user, at = edits;
  const bad = badField(body.fields); if (bad) { saveState(bad[1], true); return fault(bad[0]); }
  setBusy(true); rev++; saveState('saving');
  try {
    const { data, error } = await api('save_card', { p_owner: u.id, p_card: card?.id ?? null, p_version: card?.version ?? null, p_fields: body.fields, p_hidden: body.hidden });
    if (user !== u) return;
    if (error?.message === 'card_conflict') return await conflict(u);
    if (error?.message === 'account_changed') return saveState('accountChanged', true);
    if (error) throw error;
    const first = !card; card = data; base = data; dirty = edits !== at; drawOut(); showBox(); tell();
    if (next && !dirty) return goNext();
    saveState(dirty ? 'unsaved' : ''); if (dirty) return bars();
    $('back').classList.toggle('stamp', first); flip(true); toast('saved');
  } catch (err) { console.error(err.message); if (user === u) saveState('saveFail', true); }
  finally { setBusy(false); }
}
async function conflict(u) {
  const { data, error } = await fetchCard();
  if (user !== u) return;
  if (error) throw error;
  latest = data; saveState('unsaved');
  if (!latest) { card = null; bars(); return saveState('saveFail', true); } // 名片已在別處刪除：再按一次就會重新建立
  $('latest').innerHTML = cardHTML(Object.fromEntries(Object.entries(latest.fields).filter(([k]) => !latest.hidden.includes(k))), lang, 'h3');
  $('dlgConflict').showModal();
}
function setBusy(b) { busy = b; for (const i of ['save', 'rotate', 'rotYes']) $(i).disabled = b; if (!b) resync(); }
/* 只套用使用者真的改過的欄位與公開設定，其他一律用最新版，才不會把別處已隱藏的資料又公開 */
function merge(row) {
  const mine = read(), fields = { ...row.fields }, hidden = [];
  for (const k of FIELDS) {
    if ((mine.fields[k] || '') !== (base.fields[k] || '')) { if (mine.fields[k]) fields[k] = mine.fields[k]; else delete fields[k]; }
    const h = mine.hidden.includes(k), changed = h !== base.hidden.includes(k);
    if (changed ? h : row.hidden.includes(k)) hidden.push(k);
  }
  return { fields, hidden };
}

/* 別的分頁存檔或換連結後，這裡也要跟上，才不會拿失效的 QR code 給人掃 */
const chan = window.BroadcastChannel ? new BroadcastChannel('stackcard') : null;
const tell = (what = 'card') => chan?.postMessage(what);
async function sync() {
  if (!user || view !== 'edit') return;
  if (busy || document.querySelector('dialog[open]:not(#dlgFull)')) { syncLater = true; return; } // 忙完或關掉視窗再補
  const u = user, r = rev, n = ++syncNo, { data, error } = await fetchCard();
  if (n !== syncNo || user !== u) return; // 只採用最後一次的回應
  if (busy || rev !== r) { syncLater = true; resync(); return; }
  if (error || !data) return;
  const row = data;
  if ((!dirty || !edits) && row.version !== card?.version) return adopt(row);
  if (card && card.id === row.id && card.slug !== row.slug) { card.slug = row.slug; drawOut(); }
}
function resync() { if (syncLater && !busy && !document.querySelector('dialog[open]:not(#dlgFull)')) { syncLater = false; sync(); } }
async function rotate() {
  if (busy) return; const u = user;
  setBusy(true); rev++; $('rotErr').hidden = true;
  try {
    const { data, error } = await api('rotate_card_slug', { p_card: card.id });
    if (error || !data) throw error || new Error('no card');
    if (user !== u) return;
    card.slug = data; drawOut(); $('dlgRotate').close(); toast('rotated'); tell();
  } catch (err) { console.error(err.message); $('rotErr').textContent = t('rotateFail'); $('rotErr').hidden = false; }
  finally { setBusy(false); }
}
/* 問伺服器現在是誰登入。連不上時不當成登出，免得清掉輸入 */
let doubt = false; // 有證據顯示登入的人變了
async function who() {
  const n = ++whoNo, { data, error } = await call('me');
  if (n !== whoNo) return false;
  if (error) { const home = view === 'home'; if (doubt) session(null); if (!user && !home) show('error', 'offline'); return false; }
  session(data); return true;
}
/* 已經知道換人或登出：先把畫面蓋住再問；問不到就清掉，不留前一個人的資料 */
function recheck() { doubt = true; document.body.classList.add('veil'); return who(); }
function authNews(id) { if (id === (user?.id ?? null)) return; asked = true; if (id) return recheck(); session(null); who(); }
function session(u) {
  const first = !asked && !doubt; asked = true; doubt = false; document.body.classList.remove('veil');
  if (u && u.id === user?.id) return; // 切回分頁時不要重畫，避免清掉輸入
  seen(!!u); if (!u && !user && view === 'home') return;
  typed = first && u && view === 'home' && edits ? read().fields : null;
  if (user || !u) mine = null; // 登出或換人：先填的內容也不能留
  user = u; card = null; base = null; syncLater = false; latest = null; dirty = false; edits = 0; flipped = false; rev++;
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  // 共用電腦：上一位使用者的資料不能留在頁面裡
  for (const i of ['fields', 'qr', 'backName', 'backSeal', 'fullQr', 'fullName', 'copyUrl', 'latest', 'saveState', 'rotErr']) $(i).textContent = '';
  $('open').removeAttribute('href'); $('toast').hidden = true; box.clear(); $('back').classList.remove('stamp');
  if (user) { load(); box.load(); } else home(first && again);
}

function home(f) { drawForm(f || {}, []); show('home'); grow(); }

/* ---- 事件 ---- */
$('lang').onchange = () => { lang = $('lang').value; pref(lang); applyLang(); };
$('form').onsubmit = save;
$('fields').addEventListener('input', e => {
  grow(e.target.dataset.f ? e.target : null); // 切換公開時格子會變窄，也要重算高度 if (e.target.dataset.f === 'name') $('seal').innerHTML = seal(e.target.value);
  edits++; dirty = true; fault(); say(''); saveState(''); bars();
});
$('fields').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target.dataset.f && !MULTI.has(e.target.dataset.f)) { e.preventDefault(); const all = [...$('fields').querySelectorAll('textarea')].filter(i => i.offsetParent); (all[all.indexOf(e.target) + 1] || $(user ? 'save' : 'login')).focus(); } }); // 只跳到下一格：存檔就是公開，一定要自己按按鈕
$('more1').onclick = e => { const k = e.target.closest('[data-add]')?.dataset.add; if (!k) return; $('row-' + k).hidden = false; chips(); grow($('f-' + k)); $('f-' + k).focus(); };
$('flipBack').onclick = () => { if (!justTurned()) flip(false); };
const inLine = () => / Line\//.test(navigator.userAgent) && !location.search.includes('openExternalBrowser'), toOutside = () => { location.replace('/?openExternalBrowser=1' + (next ? '&next=' + next : '')); };
function startLogin() { const f = read().fields, bad = badField(f); if (bad) { saveState(bad[1], true); return fault(bad[0]); } go(f); }
function go(fields, hold) {
  // Google 不允許在 App 內建的瀏覽器登入：LINE 可以要求改用外部瀏覽器，其他 App 只能請使用者自己開
  if (inLine()) return toOutside();
  if (/ Line\/|FBAN|FBAV|Instagram/.test(navigator.userAgent)) { return loginFail('inApp'); }
  const d = fields && Object.keys(fields).length ? uuid() : ''; store('sc-draft', d ? JSON.stringify({ id: d, at: Date.now(), hold, fields }) : null);
  $('login').disabled = $('signIn').disabled = true; say(''); seen(true); const q = new URLSearchParams({ ...(next && { next }), ...(d && { d }) }); location.href = '/auth/login' + (q.size ? '?' + q : '');
}
$('login').onclick = startLogin; $('signIn').onclick = () => go(read().fields, true);
const say = k => { $('loginErr').textContent = k ? t(k) : ''; $('loginErr').hidden = !k; };
function loginFail(k = 'loginFail') { $('login').disabled = $('signIn').disabled = false; say(k); $('loginErr').scrollIntoView({ block: 'nearest' }); }
addEventListener('pageshow', e => { $('login').disabled = $('signIn').disabled = false; if (e.persisted) { store('sc-draft', null); if (user) recheck(); } }); // 按上一頁回來的舊畫面
$('logout').onclick = async () => { if (dirty && edits && !confirm(t('leave'))) return; const { error } = await call('logout', {}, user?.id); if (error?.message === 'account_changed') return recheck(); if (error) return toast('logoutFail'); whoNo++; edits = 0; session(null); tell({ auth: null }); };
$('retry').onclick = () => { if (user) return load(); show('loading', 'loading'); who(); };
$('full').onclick = () => { drawFull(); $('dlgFull').showModal(); };
$('useNew').onclick = () => { $('dlgConflict').close(); adopt(latest); };
$('useMine').onclick = () => { const m = merge(latest); card = latest; base = latest; drawForm(m.fields, m.hidden); dirty = true; drawOut(); $('dlgConflict').close(); save(); };
document.querySelectorAll('dialog').forEach(d => d.addEventListener('close', () => setTimeout(resync)));
if (chan) chan.onmessage = e => e.data?.auth !== undefined ? authNews(e.data.auth) : sync();
document.addEventListener('visibilitychange', async () => { if (document.hidden) return; const u = user; if (await who() && u && user === u) { sync(); box.load(); } });
let wide = innerWidth; addEventListener('resize', () => { if (innerWidth !== wide) { wide = innerWidth; grow(); } }); document.fonts?.addEventListener('loadingdone', () => grow());
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(link()); toast('copied'); } catch { $('copyUrl').textContent = link(); $('dlgCopy').showModal(); } };
$('share').onclick = () => navigator.share({ title: t('cardDoc', { n: card.fields.name }), url: link() }).catch(() => {});
$('rotate').onclick = () => { $('rotErr').hidden = true; $('dlgRotate').showModal(); };
$('rotYes').onclick = rotate;
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
addEventListener('beforeunload', e => { if (user && edits && dirty) e.preventDefault(); });

applyLang();
if (!seen()) { if (inLine()) toOutside(); home(again); }
const bad = /[?&]error=/.test(location.search);
if (await who()) {
  if (bad && !user) loginFail();
  if (user) tell({ auth: user.id }); // 剛登入：其他分頁可能還停在上一個帳號
}
if (bad) history.replaceState(null, '', '/' + location.hash);
