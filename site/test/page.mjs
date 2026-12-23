/* 畫面測試共用：開瀏覽器、登入、版面檢查 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { site } from './helpers.mjs';
let br, web; export const shots = fileURLToPath(new URL('./shots/', import.meta.url)); mkdirSync(shots, { recursive: true });
export const browser = { async start() { web = await site(); br = await chromium.launch(); return web; }, async stop() { await br?.close(); web?.close(); } };
export const signIn = (cx, u) => cx.addCookies([{ name: '__Host-sc', value: u.token, domain: '127.0.0.1', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
export async function open(u, width, height = 740, extra = {}) {
  const cx = await br.newContext({ viewport: { width, height }, locale: 'zh-TW', ...extra });
  if (u) { await signIn(cx, u); await cx.addInitScript(() => { try { if (!localStorage.getItem('sc-test')) { localStorage.setItem('sc-test', '1'); localStorage.setItem('sc-in', '1'); } } catch {} }); } // 登入過的瀏覽器會有記號
  await cx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  const p = await cx.newPage(); p.errs = []; p.reqs = []; p.on('request', r => p.reqs.push(r.url()));
  p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|404/.test(m.text())) p.errs.push(m.text()); });
  return p;
}
export const fits = async (p, name) => {
  await p.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => {})))); // 等翻面與視窗動畫結束再量
  const r = await p.evaluate(() => { const W = document.documentElement.clientWidth;
    const vis = e => { const b = e.getBoundingClientRect(); return b.width && b.height && getComputedStyle(e).visibility !== 'hidden' ? b : null; };
    return { sw: document.documentElement.scrollWidth, W,
      out: [...document.querySelectorAll('body *')].filter(e => { const b = vis(e); return b && (b.right > W + 1 || b.left < -1); }).map(e => e.tagName + '.' + e.className).slice(0, 5),
      thin: [...document.querySelectorAll('dd,p,button,label,h1,h2,textarea,.who')].filter(e => { const b = vis(e); return b && (e.value ?? e.textContent).trim().length > 3 && b.width < 60 && b.height > 60; }).map(e => e.textContent.slice(0, 20)) }; });
  assert.ok(r.sw <= r.W, name + ' 橫向捲動 ' + r.sw); assert.deepEqual(r.out, [], name); assert.deepEqual(r.thin, [], name);
  await p.screenshot({ path: shots + name + '.png', fullPage: true });
};
/* 名片有兩面：要改內容先翻回正面；存好會自動翻到 QR code 那一面 */
export const front = async p => { await p.locator('#qr svg').waitFor(); if (await p.locator('#flip.on').count()) await p.click('#flipBack'); await p.locator('#flip:not(.on)').waitFor(); };
export const saved = p => p.locator('#flip.on').waitFor();
export const field = async (p, k, v) => { const add = p.locator(`[data-add=${k}]`); if (await add.count()) await add.click(); await p.fill('#f-' + k, v); };
export const LONG = { name: '歐陽范姜雅文芷晴瑪格麗特', nameAlt: 'Margaret Alexandrina Ouyang-Fanjiang', title: '亞太區策略合作暨通路行銷資深副總經理', company: '晨光國際整合行銷設計顧問股份有限公司', dept: '企業永續發展與新創事業合作推廣處', mobile: '+886 912-345-678 / 0988-111-222', phone: '02-2345-6789 分機 12345', email: 'margaret.alexandrina.ouyang.fanjiang@very-long-company-name.example.com', website: 'https://www.very-long-company-name.example.com/teams/asia-pacific/margaret-ouyang', address: '臺北市信義區信義路五段七號八十九樓之三（近捷運台北101/世貿站四號出口）', line: 'margaret_ouyang_fanjiang_2026', social: 'Instagram @margaret.ouyang.official\nFacebook Margaret Ouyang', bio: '二十年通路經驗，專長是跨國品牌合作、展會規劃和零售陳列。\n歡迎聊聊新的合作。' };

