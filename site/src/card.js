/* 公開名片頁 /c/<slug> 與聯絡人檔 /c/<slug>.vcf。伺服器只拿得到允許公開的欄位。 */
import { SESSION, cookie } from './auth.js';
import { cardHTML, esc, pickLang, tr, vcard } from '../public/js/shared.js';

const page = (lang, title, body, attrs = '', head = '') => `<!DOCTYPE html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title><link rel="icon" href="/icon.svg"><link rel="stylesheet" href="/css/site.css"><script src="/js/fonts.js" async></script>${head}</head>
<body class="pub"${attrs}>${body}</body></html>`;

export async function cardPage(req, seg, load) {
  const vcf = seg.endsWith('.vcf'), slug = vcf ? seg.slice(0, -4) : seg;
  const lang = pickLang(req.headers.get('accept-language')), t = (k, v) => tr(lang, k, v);
  const send = (status, type, body, h) => new Response(body, { status, headers: { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', Vary: 'Accept-Language', ...h } });
  const fail = (code, a, b) => send(code, 'text/html', page(lang, t(a), `<main class="miss"><h1>${esc(t(a))}</h1><p>${esc(t(b))}</p><a class="btn ghost" href="/">${esc(t('back'))}</a></main>`));
  let c = null;
  try { if (/^[A-Za-z0-9_-]{16}$/.test(slug)) c = await load(slug); } catch (e) { console.error('public_card', e.code || e.name); return e.message === 'rate_limited' ? fail(429, 'cardErrTitle', 'tooMany') : fail(503, 'cardErrTitle', 'cardErr'); }
  if (!c) return fail(404, 'noCardTitle', 'noCard');
  // inline：iPhone 會直接打開聯絡人預覽，少按一次
  if (vcf) return send(200, 'text/vcard', vcard(c), { 'Content-Disposition': `inline; filename="contact.vcf"; filename*=UTF-8''${encodeURIComponent([...c.name].slice(0, 60).join('').toWellFormed()).replace(/['()*]/g, x => '%' + x.charCodeAt(0).toString(16).toUpperCase())}.vcf` });
  // LINE 內建瀏覽器常常不能下載檔案，請它改用手機的瀏覽器開
  const ext = / Line\//.test(req.headers.get('user-agent') || '') ? '?openExternalBrowser=1' : '';
  const x = k => esc(t(k)), n = { n: c.name };
  // 回傳表單也是一張空白名片：抬頭的說明寫在格子裡，聯絡方式寫在左邊
  const fld = (k, attrs, head) => `<div class="fld f-${k}"><label for="r-${k}"${head ? ' class="sr"' : ''}>${x(k)}</label><input id="r-${k}" name="${k}" maxlength="200" ${attrs}${head ? ` placeholder="${x(k === 'name' ? 'nameHint' : k)}${k === 'name' ? '' : x('optional')}"` : ' placeholder=" "'}></div>`;
  // 貼到 LINE 等聊天室時的預覽。只用這一頁本來就公開的欄位
  const org = [c.title, c.company].filter(Boolean).join(' · '), og = (k, v) => `<meta property="og:${k}" content="${esc(v)}">`, at = new URL(req.url).origin;
  const head = og('type', 'profile') + og('site_name', 'Stackcard') + og('title', t('cardDoc', n)) + (org ? og('description', org) : '') + og('url', `${at}/c/${slug}`) + og('image', at + '/og.png') + og('image:width', '1200') + og('image:height', '630');
  return send(200, 'text/html', page(lang, t('cardDoc', { n: c.name }), `<main>${cardHTML(c, lang)}</main>
<div class="act"><a class="btn red" href="/c/${slug}.vcf${ext}">${x('cardSave')}</a><button class="btn ghost" id="reply">${x('reply')}</button></div>
<footer><a href="/${ext}">${x('cardMake')}</a><button class="txt" id="report">${x('reportCard')}</button></footer>
<dialog id="dlgReply" aria-labelledby="rT"><h2 id="rT">${esc(t('replyTitle', n))}</h2>
<form id="rForm" class="stack" novalidate><div class="card front"><span id="rSeal"></span><div class="head">${fld('company', 'autocomplete="organization"', 1)}${fld('name', 'autocomplete="name" required autofocus', 1)}${fld('title', 'autocomplete="organization-title"', 1)}</div><div class="lines">${fld('mobile', 'autocomplete="tel" inputmode="tel"')}${fld('email', 'autocomplete="email" inputmode="email" autocapitalize="off"')}${fld('line', 'autocomplete="off" autocapitalize="off"')}</div></div><p class="small">${x('contactHint')}</p>
<p class="small">${esc(t('replyNote', n))}</p><p class="err" id="rErr" role="alert" hidden></p><button class="btn red" id="rSend">${x('send')}</button><a class="more" id="rLogin" href="/?next=${slug}${ext.replace('?', '&amp;')}">${x('haveAccount')}</a></form>
<div id="rEx" class="stack" hidden><p class="small">${x('exTitle')}</p><div id="rMine"></div><p class="small" id="exNote">${x('exNote')}</p><p class="err" id="exErr" role="alert" hidden></p><button class="btn red" id="exYes">${x('exYes')}</button></div>
<div id="rDone" class="stack" role="status" tabindex="-1" hidden><p id="rDoneText"></p><a class="btn" id="rBox" href="/#box">${x('goBox')}</a><a class="btn" id="rMake" href="/${ext}">${x('cardMake')}</a></div>
<button class="btn ghost" data-close>${x('close')}</button></dialog>
<dialog id="dlgReport" aria-labelledby="rpT"><h2 id="rpT">${x('reportTitle')}</h2><form id="repForm" class="stack"><p class="small">${x('reportNote')}</p>
<label><span>${x('reason')}</span><select name="reason">${['impersonation', 'spam', 'offensive', 'other'].map(k => `<option value="${k}">${x(k)}</option>`).join('')}</select></label>
<label><span>${x('detail')}</span><textarea name="detail" rows="3" maxlength="500"></textarea></label><p class="err" id="repErr" role="alert" hidden></p><button class="btn red" id="repSend">${x('repSend')}</button></form>
<p id="repDone" role="status" hidden>${x('reported')}</p><button class="btn ghost" data-close>${x('close')}</button></dialog>
<script type="module" src="/js/reply.js"></script>`, ` data-slug="${slug}" data-name="${esc(c.name)}"${cookie(req, SESSION) ? ' data-in' : ''}`, head));
}
