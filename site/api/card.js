/* 公開名片頁 /c/<slug> 與聯絡人檔 /c/<slug>.vcf。伺服器只拿得到允許公開的欄位。 */
import { cardHTML, esc, pickLang, tr, vcard } from '../public/js/shared.js';

async function load(slug) {
  if (!/^[A-Za-z0-9_-]{16}$/.test(slug)) return null;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  const r = await fetch(process.env.SUPABASE_URL + '/rest/v1/rpc/public_card', {
    method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_slug: slug }), signal: AbortSignal.timeout(8000)
  });
  if (!r.ok) throw new Error('rpc ' + r.status);
  return r.json();
}

const page = (lang, title, body, attrs = '') => `<!DOCTYPE html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title><link rel="icon" href="/icon.svg"><link rel="stylesheet" href="/css/site.css"></head>
<body class="pub"${attrs}>${body}</body></html>`;

export default async function handler(req, res) {
  const u = new URL(req.url, 'http://x'), q = req.query || Object.fromEntries(u.searchParams);
  const slug = String(q.slug || ''), vcf = q.format === 'vcf';
  const lang = pickLang(req.headers['accept-language']), t = (k, v) => tr(lang, k, v);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Vary', 'Accept-Language');
  const fail = (code, a, b) => {
    res.statusCode = code; res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(page(lang, t(a), `<main class="miss"><h1>${esc(t(a))}</h1><p>${esc(t(b))}</p><a class="btn ghost" href="/">${esc(t('back'))}</a></main>`));
  };
  let c;
  try { c = await load(slug); } catch (e) { console.error('public_card', e.message); return fail(503, 'cardErrTitle', 'cardErr'); }
  if (!c) return fail(404, 'noCardTitle', 'noCard');
  if (vcf) {
    res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
    // inline：iPhone 會直接打開聯絡人預覽，少按一次
    res.setHeader('Content-Disposition', `inline; filename="contact.vcf"; filename*=UTF-8''${encodeURIComponent([...c.name].slice(0, 60).join("").toWellFormed()).replace(/['()*]/g, x => '%' + x.charCodeAt(0).toString(16).toUpperCase())}.vcf`);
    return res.end(vcard(c));
  }
  // LINE 內建瀏覽器常常不能下載檔案，請它改用手機的瀏覽器開
  const ext = / Line\//.test(req.headers['user-agent'] || '') ? '?openExternalBrowser=1' : '';
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const x = k => esc(t(k)), n = { n: c.name };
  const fld = (k, attrs, opt) => `<label><span>${x(k)}${opt ? ` <small>${x('optional')}</small>` : ''}</span><input name="${k}" maxlength="200" ${attrs}></label>`;
  res.end(page(lang, t('cardDoc', { n: c.name }), `<main>${cardHTML(c, lang)}</main>
<div class="act"><a class="btn red" href="/c/${slug}.vcf${ext}">${x('cardSave')}</a><button class="btn ghost" id="reply">${x('reply')}</button></div>
<footer><a href="/${ext}">${x('cardMake')}</a><button id="report">${x('reportCard')}</button></footer>
<dialog id="dlgReply" aria-labelledby="rT"><h2 id="rT">${esc(t('replyTitle', n))}</h2>
<form id="rForm" class="stack" novalidate>${fld('name', 'autocomplete="name" required')}<p class="small">${x('contactHint')}</p>${fld('mobile', 'autocomplete="tel" inputmode="tel"')}${fld('email', 'autocomplete="email" inputmode="email" autocapitalize="off"')}${fld('line', 'autocomplete="off" autocapitalize="off"')}${fld('company', 'autocomplete="organization"', 1)}${fld('title', 'autocomplete="organization-title"', 1)}
<p class="small">${esc(t('replyNote', n))}</p><p class="err" id="rErr" role="alert" hidden></p><button class="btn red" id="rSend">${x('send')}</button><a class="more" id="rLogin" href="/?next=${slug}${ext.replace('?', '&amp;')}">${x('haveAccount')}</a></form>
<div id="rEx" class="stack" hidden><p class="small">${x('exTitle')}</p><div id="rMine"></div><p class="small" id="exNote">${x('exNote')}</p><p class="err" id="exErr" role="alert" hidden></p><button class="btn red" id="exYes">${x('exYes')}</button></div>
<div id="rDone" class="stack" role="status" tabindex="-1" hidden><p id="rDoneText"></p><a class="btn" id="rBox" href="/#box">${x('goBox')}</a><a class="btn" id="rMake" href="/${ext}">${x('cardMake')}</a></div>
<button class="btn ghost" data-close>${x('close')}</button></dialog>
<dialog id="dlgReport" aria-labelledby="rpT"><h2 id="rpT">${x('reportTitle')}</h2><form id="repForm" class="stack"><p class="small">${x('reportNote')}</p>
<label><span>${x('reason')}</span><select name="reason">${['impersonation', 'spam', 'offensive', 'other'].map(k => `<option value="${k}">${x(k)}</option>`).join('')}</select></label>
<label><span>${x('detail')}</span><textarea name="detail" rows="3" maxlength="500"></textarea></label><p class="err" id="repErr" role="alert" hidden></p><button class="btn red" id="repSend">${x('repSend')}</button></form>
<p id="repDone" role="status" hidden>${x('reported')}</p><button class="btn ghost" data-close>${x('close')}</button></dialog>
<script src="/config.js" defer></script><script type="module" src="/js/reply.js"></script>`, ` data-slug="${slug}" data-name="${esc(c.name)}"`));
}
