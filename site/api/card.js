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

const page = (lang, title, body) => `<!DOCTYPE html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title><link rel="icon" href="/icon.svg"><link rel="stylesheet" href="/css/site.css"></head>
<body class="pub">${body}</body></html>`;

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
  res.end(page(lang, t('cardDoc', { n: c.name }), `<main>${cardHTML(c, lang)}</main>
<div class="act"><a class="btn red" href="/c/${slug}.vcf${ext}">${esc(t('cardSave'))}</a></div>
<footer><a href="/${ext}">${esc(t('cardMake'))}</a></footer>`));
}
