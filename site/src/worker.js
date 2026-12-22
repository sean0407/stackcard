import { neon } from '@neondatabase/serverless';
import { handle } from './app.js';
/* 一次請求一個 https 往返：所有語句包成一筆交易送出。 */
const runner = url => { const sql = neon(url); return list => sql.transaction(list.map(s => sql.query(s.text, s.params)), { isolationLevel: 'ReadCommitted' }); };
export default {
  async fetch(req, env) {
    return await handle(req, { run: runner(env.DATABASE_URL), ip: req.headers.get('cf-connecting-ip') || '', clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET })
      ?? env.ASSETS.fetch(req);
  }
};
