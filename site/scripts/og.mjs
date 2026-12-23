/* 產生貼連結時的預覽圖 public/og.png。改了名片樣式才需要重跑：node scripts/og.mjs */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { seal } from '../public/js/shared.js';
const css = readFileSync(new URL('../public/css/site.css', import.meta.url), 'utf8'), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await p.setContent(`<style>${css}body{background:#f5f4f1;display:grid;place-items:center;height:630px}.card{width:760px;min-height:430px;padding:64px;zoom:1}.card .seal{width:104px;height:104px;font-size:62px;border-radius:11px;right:60px;top:60px}b{font:700 76px/1.3 var(--fh);margin-top:auto}i{font:500 30px var(--fb);color:var(--mute);font-style:normal;margin-top:10px}</style><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@500&family=Noto+Serif+TC:wght@700&display=swap"><div class="card">${seal('名')}<b>Stackcard</b><i>電子名片</i></div>`, { waitUntil: 'networkidle' });
await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: fileURLToPath(new URL('../public/og.png', import.meta.url)) }); await b.close();
