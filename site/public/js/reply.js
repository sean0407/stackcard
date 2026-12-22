/* 公開名片頁：回傳自己的名片、和有帳號的人交換、檢舉。名片本體由伺服器畫好，這支檔案慢一點載入也不影響看名片。 */
import { cardHTML, esc, tr } from './shared.js';
const $ = id => document.getElementById(id), lang = document.documentElement.lang, t = (k, v) => tr(lang, k, v);
const { slug, name } = document.body.dataset, cfg = window.STACKCARD || {};
let key = null, sb = null, me = null, mine = null, sending = false;

const uuid = () => { // 舊手機沒有 crypto.randomUUID
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
  return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0')).join('');
};
const check = s => { if (s !== 'ok') throw new Error(s || 'empty'); };
async function rpc(fn, body) {
  if (sb) { const { data, error } = await sb.rpc(fn, body); if (error) throw error; return check(data); }
  const c = new AbortController(), timer = setTimeout(() => c.abort(), 15000);
  try {
    const r = await fetch(cfg.url + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: cfg.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: c.signal });
    const d = await r.json().catch(() => null); if (!r.ok) throw new Error(d?.message || 'http ' + r.status); check(d);
  } finally { clearTimeout(timer); }
}
const why = e => t({ rate_limited: 'tooMany', no_card: 'linkGone', cannot_exchange: 'cannotExchange', account_changed: 'exAccount', no_own_card: 'exAccount', own_card: 'ownCard' }[e.message] || 'sendFail');
const say = (el, s) => { el.textContent = s; el.hidden = !s; };
async function send(btn, err, job) {
  if (sending) return; sending = true; btn.disabled = true; say(err, '');
  try { await job(); } catch (e) { console.warn(e.message); say(err, why(e)); }
  finally { sending = false; btn.disabled = false; }
}
function done(k) {
  $('rForm').hidden = true; $('rEx').hidden = true; $('rDone').hidden = false; say($('rDoneText'), t(k, { n: name }));
  $('rBox').hidden = k !== 'exDone'; $('rMake').hidden = k === 'exDone'; $('rDone').focus();
}

/* 有登入紀錄才載入登入套件，沒註冊的人不必多下載 */
async function account() {
  let has = false; try { has = Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k)); } catch { /* 瀏覽器封鎖儲存：當作沒登入 */ }
  if (!has || !cfg.url) return;
  await new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/vendor/supabase.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
  const c = window.supabase.createClient(cfg.url, cfg.key, { auth: { flowType: 'pkce', detectSessionInUrl: false } });
  let who; // 先訂閱再讀：讀到一半在別的分頁換帳號，才不會把兩個人的資料配在一起
  c.auth.onAuthStateChange((_, s) => { const id = s?.user?.id; if (who && id !== who) setTimeout(() => location.reload()); });
  const { data } = await c.auth.getSession(); if (!data.session) return; who = data.session.user.id;
  const r = await c.from('my_cards').select('slug,fields,hidden').order('created_at').limit(3); if (r.error) throw r.error;
  const now = (await c.auth.getSession()).data.session?.user.id; if (now !== who) return location.reload();
  sb = c; me = who; mine = r.data;
}
const ready = account().catch(e => console.warn(e.message));

$('reply').onclick = async () => {
  $('reply').disabled = true; await ready; $('reply').disabled = false;
  if ($('rDone').hidden) {
    const own = mine?.some(c => c.slug === slug), ex = !!mine?.length;
    $('rForm').hidden = ex; $('rEx').hidden = !ex;
    if (me && !ex) $('rLogin').textContent = t('makeFirst');
    if (ex) {
      const c = mine[0];
      $('rMine').innerHTML = own ? `<p>${esc(t('ownCard'))}</p>` : cardHTML(Object.fromEntries(Object.entries(c.fields).filter(([k]) => !c.hidden.includes(k))), lang);
      $('exYes').hidden = $('exNote').hidden = own;
    }
  }
  $('dlgReply').showModal();
};
$('rForm').addEventListener('input', () => { key = null; say($('rErr'), ''); }); // 內容改過就是新的一筆，不能被當成重送而丟掉
$('rForm').onsubmit = e => {
  e.preventDefault();
  const f = {}; for (const i of $('rForm').querySelectorAll('[name]')) { const x = i.value.trim(); if (x) f[i.name] = x; }
  const need = !f.name ? ['name', 'nameNeed'] : !f.mobile && !f.email && !f.line ? ['mobile', 'oneContact'] : f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email) ? ['email', 'emailBad'] : null;
  if (need) { say($('rErr'), t(need[1])); $('rForm').elements[need[0]].focus(); return; }
  key ||= uuid(); const k = key;
  send($('rSend'), $('rErr'), async () => { await rpc('submit_reply', { p_slug: slug, p_fields: f, p_key: k }); $('rForm').reset(); done('sent'); });
};
$('exYes').onclick = () => send($('exYes'), $('exErr'), async () => { await rpc('exchange_cards', { p_owner: me, p_slug: slug }); done('exDone'); });
$('report').onclick = () => { $('repForm').hidden = false; $('repDone').hidden = true; say($('repErr'), ''); $('dlgReport').showModal(); };
$('repForm').onsubmit = e => {
  e.preventDefault(); const f = $('repForm').elements;
  send($('repSend'), $('repErr'), async () => { await rpc('report_card', { p_slug: slug, p_reason: f.reason.value, p_detail: f.detail.value }); $('repForm').reset(); $('repForm').hidden = true; $('repDone').hidden = false; });
};
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
if (location.hash === '#exchange') { history.replaceState(null, '', location.pathname); $('reply').click(); }
