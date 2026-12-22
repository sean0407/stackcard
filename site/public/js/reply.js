/* 公開名片頁：回傳自己的名片、和有帳號的人交換、檢舉。名片本體由伺服器畫好，這支檔案慢一點載入也不影響看名片。 */
import { call } from './api.js';
import { cardHTML, esc, tr } from './shared.js';
const $ = id => document.getElementById(id), lang = document.documentElement.lang, t = (k, v) => tr(lang, k, v);
const { slug, name } = document.body.dataset;
let key = null, me = null, mine = null, sending = false, asked = 0, stale = false;

const uuid = () => { // 舊手機沒有 crypto.randomUUID
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
  return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0')).join('');
};
const rpc = async (fn, body) => { const { data, error } = await call(fn, body, me); if (['account_changed', 'signed_out'].includes(error?.message)) { me = null; mine = null; stale = true; $('rMine').textContent = ''; } if (error) throw error; if (data !== 'ok') throw new Error(data || 'empty'); };
const why = e => t({ rate_limited: 'tooMany', no_card: 'linkGone', cannot_exchange: 'cannotExchange', account_changed: 'exAccount', signed_out: 'exAccount', no_own_card: 'exAccount', own_card: 'ownCard' }[e.message] || 'sendFail');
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

/* 有登入過的瀏覽器才問，沒註冊的人不多一次往返。帳號與名片同一次讀回，不會配錯人 */
async function account() {
  const n = ++asked, { data, error } = await call('mine'); if (n !== asked) return;
  stale = !!error; if (error || data?.id !== me) forget();
  if (error) console.warn(error.message); else if (data) { me = data.id; mine = data.cards; }
}
/* 換人或登出後，前一個人的名片與輸入都不能留在頁面裡 */
function forget() {
  if (!me) return;
  me = null; mine = null; key = null; $('rMine').textContent = ''; $('rForm').reset();
  if (!$('rEx').hidden || !$('rDone').hidden) $('dlgReply').close();
  $('rEx').hidden = $('rDone').hidden = true;
}
let ready = 'in' in document.body.dataset ? account() : Promise.resolve();
if (window.BroadcastChannel) new BroadcastChannel('stackcard').onmessage = e => { const id = e.data?.auth; if (id === undefined || id === me) return; forget(); asked++; if (id) ready = account(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && me) ready = account(); });
addEventListener('pageshow', e => { if (e.persisted && me) { forget(); ready = account(); } });

$('reply').onclick = async () => {
  $('reply').disabled = true; if (stale) ready = account(); for (let r; r !== ready;) { r = ready; await r; } $('reply').disabled = false;
  if ($('rDone').hidden) {
    const own = mine?.some(c => c.slug === slug), ex = !!mine?.length;
    $('rForm').hidden = ex; $('rEx').hidden = !ex;
    $('rLogin').textContent = t(me && !ex ? 'makeFirst' : 'haveAccount');
    if (ex) {
      const c = mine[0];
      $('rMine').innerHTML = own ? `<p>${esc(t('ownCard'))}</p>` : cardHTML(c.fields, lang);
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
$('exYes').onclick = () => send($('exYes'), $('exErr'), async () => { const m = me; await rpc('exchange_cards', { p_owner: m, p_slug: slug }); if (me === m) done('exDone'); });
$('report').onclick = () => { $('repForm').hidden = false; $('repDone').hidden = true; say($('repErr'), ''); $('dlgReport').showModal(); };
$('repForm').onsubmit = e => {
  e.preventDefault(); const f = $('repForm').elements;
  send($('repSend'), $('repErr'), async () => { await rpc('report_card', { p_slug: slug, p_reason: f.reason.value, p_detail: f.detail.value }); $('repForm').reset(); $('repForm').hidden = true; $('repDone').hidden = false; });
};
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
if (location.hash === '#exchange') { history.replaceState(null, '', location.pathname); $('reply').click(); }
