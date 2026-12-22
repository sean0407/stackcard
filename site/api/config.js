/* 前端需要的公開設定。這把 publishable key 本來就會出現在瀏覽器，權限由資料庫規則控制。 */
export default function handler(req, res) {
  const c = { url: process.env.SUPABASE_URL || '', key: process.env.SUPABASE_PUBLISHABLE_KEY || '' };
  res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.end('window.STACKCARD=' + JSON.stringify(c).replace(/</g, '\\u003c') + ';');
}
