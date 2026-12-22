/* 名片匣：待確認、已收下、封鎖名單 */
import { cardHTML, esc, vcard } from './shared.js';
const $ = id => document.getElementById(id), COLS = 'id,status,fields,registered,created_at', PAGE = 100;

export function contactBox({ sb, user, t, lang, toast }) {
  let wait = [], kept = [], blocked = [], more = false, state = 'loading', seq = 0, cur = null, job = null, busy = false;
  const list = (s, n, last) => { // 接著上一筆往下讀，讀到一半有新名片進來也不會重複或漏掉
    const q = sb.from('contacts').select(COLS).eq('status', s);
    return (last ? q.or(`created_at.lt."${last.created_at}",and(created_at.eq."${last.created_at}",id.gt.${last.id})`) : q).order('created_at', { ascending: false }).order('id').limit(n);
  };
  async function many(n) { // 資料庫一次最多給 1000 筆
    let data = [];
    while (data.length <= n) { const ask = Math.min(500, n + 1 - data.length), r = await list('kept', ask, data.at(-1)); if (r.error) return r; data = [...data, ...r.data]; if (r.data.length < ask) break; }
    return { data: data.slice(0, n), more: data.length > n }; // 多讀一筆，才知道後面還有沒有
  }
  const find = id => [...wait, ...kept].find(c => c.id === id);
  const row = c => `<li><button class="who" data-open="${c.id}"><b>${esc(c.fields.name)}</b><span>${esc([c.fields.title, c.fields.company].filter(Boolean).join(' · ') || c.fields.mobile || c.fields.phone || c.fields.email || c.fields.line || '')}</span></button>`
    + (c.status === 'pending' ? `<div class="row"><button class="btn sm" data-keep="${c.id}">${esc(t('keep'))}</button><button class="btn ghost sm" data-del="${c.id}">${esc(t('del'))}</button></div>` : '') + '</li>';

  function draw() {
    const n = wait.length; $('waitN').textContent = n || ''; $('waitN').hidden = !n;
    $('tabBox').setAttribute('aria-label', n ? t('tabBoxN', { n }) : t('tabBox'));
    $('boxState').hidden = state === 'ok'; $('boxState').textContent = t(state === 'err' ? 'boxFail' : 'loading'); $('boxRetry').hidden = state !== 'err'; $('boxBody').hidden = state !== 'ok';
    $('waitSec').hidden = !n; $('waitFull').hidden = n < 300; $('waitList').innerHTML = wait.map(row).join('');
    $('keptList').innerHTML = kept.map(row).join(''); $('keptNone').hidden = kept.length > 0; $('more').hidden = !more;
    $('blockSec').hidden = !blocked.length; $('blockSum').textContent = t('blockedN', { n: blocked.length });
    $('blockList').innerHTML = blocked.map(b => `<li><span class="who">${esc(b.label)}</span><button class="btn ghost sm" data-un="${b.id}">${esc(t('unblock'))}</button></li>`).join('');
  }
  async function load() {
    const u = user(), n = ++seq; if (!u) return;
    const want = Math.max(PAGE, kept.length); // 已經往下翻過就讀到同樣多，不收合
    const [a, b, c] = await Promise.all([list('pending', 300), many(want), sb.from('blocks').select('id,label').order('created_at', { ascending: false }).limit(200)]);
    if (n !== seq || user() !== u) return;
    if (a.error || b.error || c.error) { if (state !== 'ok') { state = 'err'; draw(); } return; }
    wait = a.data; kept = b.data; more = b.more; blocked = c.data; state = 'ok'; draw();
  }
  async function act(fn, ok) {
    if (busy) return false; busy = true; const u = user();
    try {
      const { error } = await fn(); if (user() !== u) return false; if (error) throw error;
      if (ok) toast(ok); return true;
    } catch (e) { console.error(e.message); if (user() === u) toast(e.message === 'rate_limited' ? 'tooMany' : 'actFail'); return false; }
    finally { busy = false; }
  }
  const drop = id => { wait = wait.filter(c => c.id !== id); kept = kept.filter(c => c.id !== id); draw(); };
  async function keep(id) {
    const c = find(id);
    if (!c || !await act(() => sb.from('contacts').update({ status: 'kept' }).eq('id', id).select('id').single(), 'kept')) return;
    drop(id); kept = [{ ...c, status: 'kept' }, ...kept].sort((a, b) => a.created_at < b.created_at ? 1 : -1); draw(); $('dlgContact').close(); load();
  }
  function show(id) {
    cur = find(id); if (!cur) return;
    $('cCard').innerHTML = cardHTML(cur.fields, lang()); $('cKeep').hidden = cur.status !== 'pending'; $('cVcf').hidden = cur.status === 'pending';
    $('cFrom').textContent = t(cur.registered ? 'fromUser' : 'fromGuest', { d: new Date(cur.created_at).toLocaleDateString(lang() === 'en' ? 'en' : 'zh-TW') });
    $('dlgContact').showModal(); $('dlgContact').scrollTop = 0;
  }
  function ask(kind, c) {
    cur = c; job = kind; const n = c.fields.name;
    $('askTitle').textContent = t(kind + 'Title', { n }); $('askBody').textContent = t(kind + 'Body'); $('askYes').textContent = t(kind === 'del' ? 'del' : 'block'); $('dlgAsk').showModal();
  }
  function clear() { seq++; wait = []; kept = []; blocked = []; more = false; state = 'loading'; cur = job = null; draw(); for (const i of ['cCard', 'cFrom', 'askTitle']) $(i).textContent = ''; $('repForm').reset(); }

  $('box').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.open) show(d.open); else if (d.keep) keep(d.keep); else if (d.del) ask('del', find(d.del));
    else if (d.un) act(() => sb.from('blocks').delete().eq('id', d.un), 'unblocked').then(ok => ok && load());
  };
  $('boxRetry').onclick = () => { state = 'loading'; draw(); load(); };
  $('more').onclick = async () => {
    const u = user(), n = seq, { data, error } = await list('kept', PAGE + 1, kept.at(-1)); if (user() !== u || n !== seq) return;
    if (error) return toast('boxFail');
    kept = [...kept, ...data.slice(0, PAGE).filter(c => !find(c.id))]; more = data.length > PAGE; draw();
  };
  $('cKeep').onclick = () => keep(cur.id); $('cDel').onclick = () => ask('del', cur); $('cBlock').onclick = () => ask('block', cur);
  $('cVcf').onclick = () => {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([vcard(cur.fields)], { type: 'text/vcard' }));
    a.href = url; a.download = 'contact.vcf'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  $('askYes').onclick = async () => {
    const id = cur.id, k = job;
    if (!await act(() => k === 'del' ? sb.rpc('delete_contact', { p_contact: id }) : sb.rpc('block_contact', { p_contact: id }), k === 'del' ? 'deleted' : 'blocked')) return;
    $('dlgAsk').close(); $('dlgContact').close(); drop(id); load();
  };
  $('cReport').onclick = () => $('dlgReport').showModal();
  $('repForm').onsubmit = async e => {
    e.preventDefault(); const f = $('repForm').elements, id = cur.id;
    if (await act(() => sb.rpc('report_contact', { p_contact: id, p_reason: f.reason.value, p_detail: f.detail.value }), 'reported')) { $('repForm').reset(); $('dlgReport').close(); }
  };
  return { load, draw, clear };
}
