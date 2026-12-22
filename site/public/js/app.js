/* 登入、編輯自己的名片、QR code */
import { FIELDS, WIDE, LANGS, cardHTML, esc, pickLang, tr } from './shared.js';
const $ = id => document.getElementById(id);
let lang = LANGS.includes(localStorage.getItem('sc-lang')) ? localStorage.getItem('sc-lang') : pickLang(navigator.language);
const t = (k, v) => tr(lang, k, v);
let user = null, card = null, dirty = false, busy = false, view = 'loading', stateKey = 'loading', edits = 0;

const cfg = window.STACKCARD || {};
const sb = cfg.url && cfg.key && window.supabase ? window.supabase.createClient(cfg.url, cfg.key, { auth: { flowType: 'pkce' } }) : null;

/* ---- 畫面 ---- */
function show(v, key) {
  view = v; if (key) stateKey = key;
  $('home').hidden = v !== 'home'; $('edit').hidden = v !== 'edit'; $('logout').hidden = !user;
  $('state').hidden = v !== 'loading' && v !== 'error'; $('state').textContent = t(stateKey);
  $('retry').hidden = v !== 'error' || !sb;
}
function applyLang() {
  document.documentElement.lang = lang; document.title = t('docTitle'); $('lang').value = lang;
  document.querySelectorAll('[data-i]').forEach(e => { e.textContent = t(e.dataset.i); });
  document.querySelectorAll('[data-ia]').forEach(e => e.setAttribute('aria-label', t(e.dataset.ia)));
  $('state').textContent = t(stateKey);
  $('sample').innerHTML = cardHTML({ name: t('sampleName'), title: t('sampleTitle'), company: t('sampleCompany'), mobile: '0900-000-000', email: 'hello@example.com' }, lang);
  if (view === 'edit') { const d = read(); drawForm(d.fields, d.hidden); drawOut(); saveState(dirty ? 'unsaved' : ''); }
}
let toastTimer;
function toast(k) { $('toast').textContent = t(k); $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3500); }
const saveState = (k, bad) => { $('saveState').textContent = k ? t(k) : ''; $('saveState').className = bad ? 'err' : ''; };

function drawForm(f, hidden) {
  const auto = { name: 'name', email: 'email', mobile: 'tel', title: 'organization-title', company: 'organization', website: 'url', address: 'street-address' };
  const mode = { mobile: 'tel', phone: 'tel', email: 'email', website: 'url' };
  $('fields').innerHTML = FIELDS.map(k => {
    const a = `id="f-${k}" data-f="${k}" maxlength="500"`;
    return `<div class="fld${WIDE.has(k) ? ' w' : ''}"><div class="lab"><label for="f-${k}">${esc(t(k))}</label>`
      + (k === 'name' ? '' : `<label class="pubk"><input type="checkbox" data-h="${k}" aria-label="${esc(t('showAria', { f: t(k) }))}"${hidden.includes(k) ? '' : ' checked'}>${esc(t('show'))}</label>`) + '</div>'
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
  if (card) { $('qr').innerHTML = qrSvg(link()); $('open').href = link(); }
  $('qrNote').textContent = !card ? t('qrNeed') : dirty ? t('qrStale') : '';
}

/* ---- 資料 ---- */
async function load() {
  const u = user; show('loading', 'loading');
  const { data, error } = await sb.from('my_cards').select('id,slug,fields,hidden').order('created_at').limit(1);
  if (user !== u) return; // 讀取途中換人或登出
  if (error) return show('error', 'loadFail');
  card = data[0] || null; dirty = !card; edits = 0;
  // 第一次使用：先帶入 Google 帳號的姓名與 Email，使用者可以改
  const m = u.user_metadata || {};
  drawForm(card ? card.fields : { name: m.full_name || m.name || '', email: u.email || '' }, card ? card.hidden : []);
  show('edit'); drawOut(); saveState('');
}
async function save(e) {
  e.preventDefault(); if (busy) return;
  const body = read(), u = user, at = edits;
  if (!body.fields.name) { saveState('nameNeed', true); $('f-name').focus(); return; }
  busy = true; $('save').disabled = true; saveState('saving');
  try {
    if (!card) { // 另一個分頁可能剛建好，避免重複建立
      const r = await sb.from('my_cards').select('id').order('created_at').limit(1); if (r.error) throw r.error;
      if (r.data[0]) card = { id: r.data[0].id, slug: '' };
    }
    const q = card ? sb.from('my_cards').update(body).eq('id', card.id) : sb.from('my_cards').insert(body);
    const { data, error } = await q.select('id,slug,fields,hidden').single();
    if (error) throw error;
    if (user !== u) return;
    card = data; dirty = edits !== at; drawOut(); saveState(dirty ? 'unsaved' : 'saved');
  } catch (err) { console.error(err.message); if (card && !card.slug) card = null; if (user === u) saveState('saveFail', true); }
  finally { busy = false; $('save').disabled = false; }
}
async function rotate() {
  if (busy) return; const u = user;
  busy = true; $('rotYes').disabled = true; $('rotErr').hidden = true;
  try {
    const { data, error } = await sb.rpc('rotate_card_slug', { p_card: card.id });
    if (error || !data) throw error || new Error('no card');
    if (user !== u) return;
    card.slug = data; drawOut(); $('dlgRotate').close(); toast('rotated');
  } catch (err) { console.error(err.message); $('rotErr').textContent = t('rotateFail'); $('rotErr').hidden = false; }
  finally { busy = false; $('rotYes').disabled = false; }
}
function session(s) {
  const id = s?.user?.id;
  if (id && id === user?.id) return; // 換新權杖或切回分頁時不要重畫，避免清掉輸入
  user = s?.user || null; card = null; dirty = false; $('fields').innerHTML = '';
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  if (user) load(); else show('home');
}

/* ---- 事件 ---- */
$('lang').onchange = () => { lang = $('lang').value; localStorage.setItem('sc-lang', lang); applyLang(); };
$('form').onsubmit = save;
$('fields').addEventListener('input', () => { edits++; dirty = true; saveState('unsaved'); drawPreview(); $('qrNote').textContent = t(card ? 'qrStale' : 'qrNeed'); });
$('login').onclick = async () => {
  $('login').disabled = true; $('loginErr').hidden = true;
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + '/' } });
  if (error) loginFail();
};
function loginFail() { $('login').disabled = false; $('loginErr').textContent = t('loginFail'); $('loginErr').hidden = false; }
addEventListener('pageshow', () => { $('login').disabled = false; });
$('logout').onclick = async () => { if (dirty && edits && !confirm(t('leave'))) return; edits = 0; await sb.auth.signOut({ scope: 'local' }); session(null); };
$('retry').onclick = load;
$('full').onclick = () => { $('fullQr').innerHTML = qrSvg(link()); $('fullName').textContent = card.fields.name; $('dlgFull').showModal(); };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(link()); toast('copied'); } catch { $('copyUrl').textContent = link(); $('dlgCopy').showModal(); } };
$('share').onclick = () => navigator.share({ title: t('cardDoc', { n: card.fields.name }), url: link() }).catch(() => {});
$('rotate').onclick = () => { $('rotErr').hidden = true; $('dlgRotate').showModal(); };
$('rotYes').onclick = rotate;
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
addEventListener('beforeunload', e => { if (user && edits && dirty) e.preventDefault(); });

applyLang();
if (!sb) show('error', 'configFail');
else {
  const bad = /[?&#]error(_code|_description)?=/.test(location.search + location.hash);
  sb.auth.onAuthStateChange((ev, s) => {
    // 回呼裡不能直接再呼叫 supabase，延後一拍
    setTimeout(() => { session(s); if (bad && ev === 'INITIAL_SESSION' && !s) { loginFail(); history.replaceState(null, '', '/'); } });
  });
}
