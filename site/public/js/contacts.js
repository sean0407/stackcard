/* 名片匣：新名片、已收下（可搜尋、直接聯絡）、封鎖名單 */
import { cardHTML, esc, parts, reach, seal, vcard } from './shared.js';
const $ = id => document.getElementById(id), PAGE = 100;

export function contactBox({ api, user, t, lang, toast, changed }) {
  let wait = [], kept = [], blocked = [], more = false, state = 'loading', seq = 0, cur = null, job = null, busy = false, q = '', all = null, cut = false; // cut：搜尋時沒把全部名片讀完
  // 接著上一筆往下讀，讀到一半有新名片進來也不會重複或漏掉
  const list = (status, n, last) => api('contacts', { status, n, last: last && { id: last.id, created_at: last.created_at } });
  async function many(n) { // 資料庫一次最多給 1000 筆
    let data = [];
    while (data.length <= n) { const ask = Math.min(500, n + 1 - data.length), r = await list('kept', ask, data.at(-1)); if (r.error) return r; data = [...data, ...r.data]; if (r.data.length < ask) break; }
    return { data: data.slice(0, n), more: data.length > n }; // 多讀一筆，才知道後面還有沒有
  }
  const find = id => [...wait, ...kept].find(c => c.id === id);
  const link = (c, cls) => { const r = reach(c.fields); return r ? `<a class="btn ${cls}" href="${esc(r.href)}"${/^https/.test(r.href) ? ' target="_blank" rel="noopener noreferrer"' : ''} aria-label="${esc(t(r.k) + ' ' + c.fields.name)}">${esc(t(r.k))}</a>` : ''; };
  const row = c => `<li>${seal(c.fields.name)}<button class="who" data-open="${c.id}"><b>${esc(c.fields.name)}</b><span>${esc([c.fields.title, c.fields.company].filter(Boolean).join(' · ') || c.fields.mobile || c.fields.phone || c.fields.email || c.fields.line || '')}</span></button>`
    + (c.status === 'pending' ? `<button class="btn sm" data-keep="${c.id}" aria-label="${esc(t('keep') + ' ' + c.fields.name)}">${esc(t('keep'))}</button>` : link(c, 'ghost sm')) + '</li>';
  /* 依收到的日子分組：今天、昨天，再往前用月份 */
  const day = d => { const x = new Date(d), n = new Date(), ago = Math.round((new Date(n).setHours(0, 0, 0, 0) - new Date(x).setHours(0, 0, 0, 0)) / 864e5); return ago <= 0 ? t('today') : ago === 1 ? t('yesterday') : x.toLocaleDateString(lang() === 'en' ? 'en' : 'zh-TW', { year: 'numeric', month: 'long' }); };
  const norm = s => s.normalize('NFKC').toLowerCase(), digits = s => s.replace(/\D/g, '');
  const hit = c => { const k = norm(q), n = digits(k), num = /^[\d\s+()-]+$/.test(k), all = Object.values(c.fields).map(norm), s = all.join('\n'); return (num ? all.some(x => x.includes(k)) : k.split(/\s+/).every(w => s.includes(w))) || (n.length > 2 && n.length === k.replace(/[\s+()-]/g, '').length && [...parts(c.fields.mobile), ...parts(c.fields.phone)].some(x => digits(x).includes(n))); };

  function draw() {
    const at = document.activeElement, was = $('boxBody').contains(at) && at.closest('li')?.querySelector('[data-open]')?.dataset.open, on = at?.matches?.('[data-open]') ? '[data-open]' : '.btn';
    if (!more) cut = false;
    const n = wait.length, found = q ? kept.filter(hit) : kept, groups = [];
    for (const c of found) { const d = day(c.created_at); if (groups.at(-1)?.d !== d) groups.push({ d, rows: [] }); groups.at(-1).rows.push(row(c)); }
    $('waitN').textContent = n ? t('wait', { n }) : '';
    $('boxState').hidden = state === 'ok'; $('boxState').textContent = t(state === 'err' ? 'boxFail' : 'loading'); $('boxRetry').hidden = state !== 'err'; $('boxBody').hidden = state !== 'ok';
    $('waitSec').hidden = !n; $('waitFull').hidden = n < 300; $('waitList').innerHTML = wait.map(row).join('');
    $('find').hidden = !kept.length; $('keptList').innerHTML = groups.map(g => `<h3 class="day">${esc(g.d)}</h3><ul class="list">${g.rows.join('')}</ul>`).join('');
    $('keptNone').textContent = !kept.length ? n ? '' : t('keptNone') : q && cut ? t('boxFail') : found.length ? '' : t(all ? 'loading' : 'findNone', { q }); $('more').hidden = !more || (!!q && !cut); $('more').textContent = t(q && cut ? 'retry' : 'more');
    $('blockSec').hidden = !blocked.length; $('blockSum').textContent = t('blockedN', { n: blocked.length });
    $('blockList').innerHTML = blocked.map(b => `<li><span class="who">${esc(b.label)}</span><button class="btn ghost sm" data-un="${b.id}">${esc(t('unblock'))}</button></li>`).join('');
    // 名單會在背景更新重畫，鍵盤位置要留在同一個人身上
    if (was && !at.isConnected) { const b = $('boxBody').querySelector(`[data-open="${was}"]`); (b?.closest('li').querySelector(on) || b)?.focus({ preventScroll: true }); }
    changed();
  }
  /* 搜尋要找得到全部的名片，不只已經讀進畫面的那些 */
  function readAll() {
    if (!more || all) return; cut = false;
    const u = user(), n = seq, job = all = (async () => {
      const r = await many(Infinity); if (all !== job) return; all = null; if (user() !== u) return; if (n !== seq) return q && readAll();
      if (r.error) { cut = true; return draw(); } kept = r.data; more = false; draw();
    })();
  }
  async function load() {
    const u = user(), n = ++seq; if (!u) return;
    const want = Math.max(PAGE, kept.length); // 已經往下翻過就讀到同樣多，不收合
    const [a, b, c] = await Promise.all([list('pending', 300), many(want), api('blocks')]);
    if (n !== seq || user() !== u) return;
    if (a.error || b.error || c.error) { if (state !== 'ok') { state = 'err'; draw(); } return; }
    wait = a.data; kept = b.data; more = b.more; blocked = c.data; state = 'ok'; if (q) readAll(); draw();
  }
  async function act(fn, ok) {
    if (busy) return false; busy = true; const u = user();
    try {
      const { data, error } = await fn(); if (user() !== u) return false; if (error || data === null) throw error || new Error('gone');
      if (ok) toast(ok); return true;
    } catch (e) { console.error(e.message); if (user() === u) toast(e.message === 'rate_limited' ? 'tooMany' : 'actFail'); return false; }
    finally { busy = false; }
  }
  const drop = id => { wait = wait.filter(c => c.id !== id); kept = kept.filter(c => c.id !== id); draw(); };
  async function keep(id) {
    const c = find(id);
    if (!c || !await act(() => api('keep', { id }), 'kept')) return;
    wait = wait.filter(x => x.id !== id); kept = [{ ...c, status: 'kept' }, ...kept].sort((a, b) => a.created_at < b.created_at ? 1 : -1); draw(); $('dlgContact').close();
    ($('waitList').querySelector('[data-keep]') || $('keptList').querySelector(`[data-open="${id}"]`) || $('find')).focus({ preventScroll: true }); load();
  }
  function show(id) {
    cur = find(id); if (!cur) return;
    const p = cur.status === 'pending', r = p ? null : reach(cur.fields);
    $('cCard').innerHTML = cardHTML(cur.fields, lang(), 'h2'); $('cKeep').hidden = !p; $('cVcf').hidden = p; $('cVcf').className = 'btn ' + (r ? 'ghost' : 'red');
    $('cCall').hidden = !r; if (r) { $('cCall').textContent = t(r.k); $('cCall').href = r.href; if (/^https/.test(r.href)) { $('cCall').target = '_blank'; $('cCall').rel = 'noopener noreferrer'; } else $('cCall').removeAttribute('target'); }
    $('cFrom').textContent = t(cur.registered ? 'fromUser' : 'fromGuest', { d: new Date(cur.created_at).toLocaleDateString(lang() === 'en' ? 'en' : 'zh-TW') });
    $('dlgContact').showModal(); $('dlgContact').scrollTop = 0;
  }
  function ask(kind, c) {
    cur = c; job = kind; const n = c.fields.name;
    $('askTitle').textContent = t(kind + 'Title', { n }); $('askBody').textContent = t(kind + 'Body'); $('askYes').textContent = t(kind === 'del' ? 'del' : 'block'); $('dlgAsk').showModal();
  }
  function clear() { seq++; wait = []; kept = []; blocked = []; more = false; state = 'loading'; cur = job = all = null; cut = false; q = $('find').value = ''; draw(); for (const i of ['cCard', 'cFrom', 'askTitle', 'cCall']) $(i).textContent = ''; $('cCall').removeAttribute('href'); $('repForm').reset(); }

  $('box').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.open) show(d.open); else if (d.keep) keep(d.keep); else if (d.un) act(() => api('unblock', { id: d.un }), 'unblocked').then(ok => ok && load());
  };
  $('find').oninput = () => { q = $('find').value.trim(); if (q) readAll(); draw(); };
  $('boxRetry').onclick = () => { state = 'loading'; draw(); load(); };
  $('more').onclick = async () => {
    if (q) { readAll(); return draw(); }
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
    if (!await act(() => k === 'del' ? api('delete_contact', { p_contact: id }) : api('block_contact', { p_contact: id }), k === 'del' ? 'deleted' : 'blocked')) return;
    $('dlgAsk').close(); $('dlgContact').close(); drop(id); load();
  };
  $('cReport').onclick = () => $('dlgReport').showModal();
  $('repForm').onsubmit = async e => {
    e.preventDefault(); const f = $('repForm').elements, id = cur.id;
    if (await act(() => api('report_contact', { p_contact: id, p_reason: f.reason.value, p_detail: f.detail.value }), 'reported')) { $('repForm').reset(); $('dlgReport').close(); }
  };
  return { load, draw, clear, any: () => state === 'ok' && !!(wait.length || kept.length || blocked.length) };
}
