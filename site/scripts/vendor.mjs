/* 把前端用到的套件複製到 public/vendor，網站不必連外部 CDN。更新套件後執行 npm run vendor。 */
import { copyFileSync, mkdirSync } from 'node:fs';
const r = new URL('..', import.meta.url);
mkdirSync(new URL('public/vendor', r), { recursive: true });
copyFileSync(new URL('node_modules/@supabase/supabase-js/dist/umd/supabase.js', r), new URL('public/vendor/supabase.js', r));
copyFileSync(new URL('node_modules/qrcode-generator/qrcode.js', r), new URL('public/vendor/qrcode.js', r));
