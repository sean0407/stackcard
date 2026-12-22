/* 登入、編輯自己的名片、QR code */
import { FIELDS, WIDE, LANGS, cardHTML, esc, pickLang, tr } from './shared.js';
import { call } from './api.js';
import { contactBox } from './contacts.js';
const $ = id => document.getElementById(id);
const pref = v => { try { if (v) localStorage.setItem('sc-lang', v); return localStorage.getItem('sc-lang'); } catch { return v || null; } }; // 瀏覽器封鎖儲存時也要能用
let lang = LANGS.includes(pref()) ? pref() : pickLang(navigator.language);
const t = (k, v) => tr(lang, k, v);
let user = null, card = null, dirty = false, busy = false, view = 'loading', stateKey = 'loading', edits = 0, latest = null, rev = 0, base = null, syncNo = 0, syncLater = false; // base：畫面載入時的內容，用來分辨使用者改了哪些
let whoNo = 0;
/* 每次都帶上頁面目前的帳號；伺服器說換人了，就重新認人 */
const api = async (fn, body) => { const u = user, r = await call(fn, body, u?.id); if (user === u && ['account_changed', 'signed_out'].includes(r.error?.message)) setTimeout(recheck); return r; };

/* 從別人的名片頁過來登入或做名片，做完要回去交換。只收名片碼，不收網址 */
const SLUG = /^[A-Za-z0-9_-]{16}$/;
let next = new URLSearchParams(location.search).get('next');
try { if (SLUG.test(next || '')) sessionStorage.setItem('sc-next', next); else next = sessionStorage.getItem('sc-next'); } catch { /* 存不了就只用網址上的 */ }
if (!SLUG.test(next || '')) next = null;
function goNext() { const s = next; next = null; try { sessionStorage.removeItem('sc-next'); } catch { /* 同上 */ } edits = 0; location.replace('/c/' + s + '#exchange'); }

let tab = location.hash === '#box' ? 'box' : 'card';
function setTab(v) { tab = v; history.replaceState(null, '', v === 'box' ? '#box' : location.pathname); show(view); scrollTo(0, 0); if (v === 'box') box.load(); }

/* ---- 畫面 ---- */
function show(v, key) {
  view = v; if (key) stateKey = key;
  const inBox = !!user && tab === 'box';
  $('home').hidden = v !== 'home'; $('edit').hidden = v !== 'edit' || inBox; $('logout').hidden = !user;
  $('tabs').hidden = !user; $('box').hidden = !inBox; $('nextNote').hidden = !next;
  $('tabCard').setAttribute('aria-current', !inBox); $('tabBox').setAttribute('aria-current', inBox);
  $('state').hidden = inBox || (v !== 'loading' && v !== 'error'); $('state').textContent = t(stateKey);
  $('retry').hidden = inBox || v !== 'error';
}
function applyLang() {
  document.documentElement.lang = lang; document.title = t('docTitle'); $('lang').value = lang;
  document.querySelectorAll('[data-i]').forEach(e => { e.textContent = t(e.dataset.i); });
  document.querySelectorAll('[data-ia]').forEach(e => e.setAttribute('aria-label', t(e.dataset.ia)));
  $('state').textContent = t(stateKey); box.draw();
  $('sample').innerHTML = cardHTML({ name: t('sampleName'), title: t('sampleTitle'), company: t('sampleCompany'), mobile: '0900-000-000', email: 'hello@example.com' }, lang);
  if (view === 'edit') { document.querySelectorAll('[data-h]').forEach(e => e.setAttribute('aria-label', t('showAria', { f: t(e.dataset.h) }))); drawOut(); saveState(dirty ? 'unsaved' : ''); }
}
let toastTimer;
function toast(k) { $('toast').textContent = t(k); $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3500); }
const saveState = (k, bad) => { $('saveState').textContent = k ? t(k) : ''; $('saveState').className = bad ? 'err' : ''; };

function drawForm(f, hidden) {
  const auto = { name: 'name', email: 'email', mobile: 'tel', title: 'organization-title', company: 'organization', website: 'url', address: 'street-address' };
  const mode = { mobile: 'tel', phone: 'tel', email: 'email', website: 'url' };
  $('fields').innerHTML = FIELDS.map(k => {
    const a = `id="f-${k}" data-f="${k}" maxlength="500"`;
    return `<div class="fld${WIDE.has(k) ? ' w' : ''}"><div class="lab"><label for="f-${k}" data-i="${k}">${esc(t(k))}</label>`
      + (k === 'name' ? '' : `<label class="pubk"><input type="checkbox" data-h="${k}" aria-label="${esc(t('showAria', { f: t(k) }))}"${hidden.includes(k) ? '' : ' checked'}><span data-i="show">${esc(t('show'))}</span></label>`) + '</div>'
      + (WIDE.has(k) ? `<textarea ${a} rows="2">${esc(f[k])}</textarea>` : `<input ${a} value="${esc(f[k])}"${k === 'name' ? ' required' : ''}${mode[k] ? ` inputmode="${mode[k]}"` : ''} autocomplete="${auto[k] || 'off'}">`) + '</div>';
  }).join('');
}
function read() {
  const fields = {}, hidden = [];
  $('fields').querySelectorAll('[data-f]').forEach(i => { const x = i.value.trim(); if (x) fields[i.dataset.f] = x; });
  $('fields').querySelectorAll('[data-h]').forEach(i => { if (!i.checked) hidden.push(i.dataset.h); });
  return { fields, hidden };
}
const link = () => location.origin + '/c/' + card.slug;
function qrSvg(text) {
  const q = window.qrcode(0, 'M'); q.addData(text, 'Byte'); q.make();
  const n = q.getModuleCount(), p = 4, N = n + p * 2; let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + p} ${r + p}h1v1h-1z`;
  return `<svg viewBox="0 0 ${N} ${N}" role="img" aria-label="${esc(t('qrAlt'))}" shape-rendering="crispEdges"><rect width="${N}" height="${N}" fill="#fff"/><path d="${d}" fill="#1b1b1f"/></svg>`;
}
function drawPreview() {
  const { fields, hidden } = read();
  $('preview').innerHTML = cardHTML(Object.fromEntries(Object.entries({ name: '…', ...fields }).filter(([k]) => !hidden.includes(k))), lang);
}
function drawOut() {
  drawPreview(); $('cols').classList.toggle('has', !!card);
  $('acts').hidden = !card; $('share').hidden = !navigator.share; $('qr').hidden = !card;
  if (card) { $('qr').innerHTML = qrSvg(link()); $('open').href = link(); if ($('dlgFull').open) drawFull(); }
  $('qrNote').textContent = !card ? t('qrNeed') : dirty ? t('qrStale') : '';
}

const drawFull = () => { $('fullQr').innerHTML = qrSvg(link()); $('fullName').textContent = card.fields.name; };
function adopt(row) { card = row; base = row; dirty = false; edits = 0; drawForm(row.fields, row.hidden); drawOut(); saveState(''); }
const fetchCard = () => api('my_card');

const box = contactBox({ api, user: () => user, t, lang: () => lang, toast });

/* ---- 資料 ---- */
async function load() {
  const u = user; show('loading', 'loading');
  const { data, error } = await fetchCard();
  if (user !== u) return; // 讀取途中換人或登出
  if (error) return show('error', 'loadFail');
  if (data && next) return goNext();
  show('edit');
  if (data) return adopt(data);
  card = null; dirty = true; edits = 0;
  // 第一次使用：先帶入 Google 帳號的姓名與 Email。Email 可能是私人信箱，預設不公開，由使用者自己勾
  drawForm({ name: u.name || '', email: u.email || '' }, u.email ? ['email'] : []); base = read(); drawOut(); saveState('');
}
async function save(e) {
  e?.preventDefault(); if (busy) return;
  const body = read(), u = user, at = edits;
  if (!body.fields.name) { saveState('nameNeed', true); $('f-name').focus(); return; }
  setBusy(true); rev++; saveState('saving');
  try {
    const { data, error } = await api('save_card', { p_owner: u.id, p_card: card?.id ?? null, p_version: card?.version ?? null, p_fields: body.fields, p_hidden: body.hidden });
    if (user !== u) return;
    if (error?.message === 'card_conflict') return await conflict(u);
    if (error?.message === 'account_changed') return saveState('accountChanged', true);
    if (error) throw error;
    card = data; base = data; dirty = edits !== at; drawOut(); saveState(dirty ? 'unsaved' : 'saved'); tell();
    if (next && !dirty) goNext();
  } catch (err) { console.error(err.message); if (user === u) saveState('saveFail', true); }
  finally { setBusy(false); }
}
async function conflict(u) {
  const { data, error } = await fetchCard();
  if (user !== u) return;
  if (error) throw error;
  latest = data; saveState('unsaved');
  if (!latest) { card = null; drawOut(); return saveState('saveFail', true); } // 名片已在別處刪除：再按一次就會重新建立
  $('latest').innerHTML = cardHTML(Object.fromEntries(Object.entries(latest.fields).filter(([k]) => !latest.hidden.includes(k))), lang);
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
  if (error) { if (doubt) session(null); if (!user) show('error', 'offline'); return false; }
  session(data); return true;
}
/* 已經知道換人或登出：先把畫面蓋住再問；問不到就清掉，不留前一個人的資料 */
function recheck() { doubt = true; document.body.classList.add('veil'); return who(); }
function authNews(id) { if (id === (user?.id ?? null)) return; if (id) return recheck(); session(null); who(); }
function session(u) {
  doubt = false; document.body.classList.remove('veil');
  if (u && u.id === user?.id) return; // 切回分頁時不要重畫，避免清掉輸入
  if (!u && !user && view === 'home') return;
  user = u; card = null; base = null; syncLater = false; latest = null; dirty = false; edits = 0; rev++;
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  // 共用電腦：上一位使用者的資料不能留在頁面裡
  for (const i of ['fields', 'preview', 'qr', 'fullQr', 'fullName', 'copyUrl', 'latest', 'saveState', 'qrNote', 'rotErr']) $(i).textContent = '';
  $('open').removeAttribute('href'); $('toast').hidden = true; box.clear();
  if (user) { load(); box.load(); } else show('home');
}

/* ---- 事件 ---- */
$('lang').onchange = () => { lang = $('lang').value; pref(lang); applyLang(); };
$('form').onsubmit = save;
$('fields').addEventListener('input', () => { edits++; dirty = true; saveState('unsaved'); drawPreview(); $('qrNote').textContent = t(card ? 'qrStale' : 'qrNeed'); });
$('login').onclick = () => {
  // Google 不允許在 App 內建的瀏覽器登入：LINE 可以要求改用外部瀏覽器，其他 App 只能請使用者自己開
  const ua = navigator.userAgent;
  if (/ Line\//.test(ua) && !location.search.includes('openExternalBrowser')) { location.href = '/?openExternalBrowser=1' + (next ? '&next=' + next : ''); return; }
  if (/ Line\/|FBAN|FBAV|Instagram/.test(ua)) return loginFail('inApp');
  $('login').disabled = true; $('loginErr').hidden = true; location.href = '/auth/login' + (next ? '?next=' + next : '');
};
function loginFail(k = 'loginFail') { $('login').disabled = false; $('loginErr').textContent = t(k); $('loginErr').hidden = false; }
addEventListener('pageshow', e => { $('login').disabled = false; if (e.persisted && user) recheck(); }); // 按上一頁回來的舊畫面
$('logout').onclick = async () => { if (dirty && edits && !confirm(t('leave'))) return; const { error } = await call('logout', {}, user?.id); if (error?.message === 'account_changed') return recheck(); if (error) return toast('logoutFail'); whoNo++; edits = 0; session(null); tell({ auth: null }); };
$('retry').onclick = () => { if (user) return load(); show('loading', 'loading'); who(); };
$('full').onclick = () => { drawFull(); $('dlgFull').showModal(); };
$('useNew').onclick = () => { $('dlgConflict').close(); adopt(latest); };
$('useMine').onclick = () => { const m = merge(latest); card = latest; base = latest; drawForm(m.fields, m.hidden); drawOut(); $('dlgConflict').close(); save(); };
document.querySelectorAll('dialog').forEach(d => d.addEventListener('close', () => setTimeout(resync)));
if (chan) chan.onmessage = e => e.data?.auth !== undefined ? authNews(e.data.auth) : sync();
document.addEventListener('visibilitychange', async () => { if (document.hidden) return; const u = user; if (await who() && u && user === u) { sync(); box.load(); } });
$('tabCard').onclick = () => setTab('card'); $('tabBox').onclick = () => setTab('box');
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(link()); toast('copied'); } catch { $('copyUrl').textContent = link(); $('dlgCopy').showModal(); } };
$('share').onclick = () => navigator.share({ title: t('cardDoc', { n: card.fields.name }), url: link() }).catch(() => {});
$('rotate').onclick = () => { $('rotErr').hidden = true; $('dlgRotate').showModal(); };
$('rotYes').onclick = rotate;
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
addEventListener('beforeunload', e => { if (user && edits && dirty) e.preventDefault(); });

applyLang();
const bad = /[?&]error=/.test(location.search);
if (await who()) {
  if (bad && !user) loginFail();
  if (user) tell({ auth: user.id }); // 剛登入：其他分頁可能還停在上一個帳號
}
if (bad) history.replaceState(null, '', '/' + location.hash);
