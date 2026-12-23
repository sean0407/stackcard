/* Google 登入（授權碼加 PKCE）。登入碼只放在瀏覽器腳本讀不到的 cookie，資料庫只存雜湊。 */
export const GOOGLE = { auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token' };
export const SESSION = '__Host-sc', FLOW = '__Host-oauth', FILLED = '__Host-draft'; // FILLED：這次登入是從哪一張先填的名片過來的，和登入碼同一次發、同一次換，才不會對到別人
const attrs = 'Path=/; Secure; HttpOnly; SameSite=Lax';
export const setCookie = (k, v, age) => `${k}=${v}; ${attrs}; Max-Age=${age}`;
export const cookie = (req, k) => { const m = (req.headers.get('cookie') || '').split(/;\s*/).find(x => x.startsWith(k + '=')); return m ? m.slice(k.length + 1) : null; };
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rnd = () => b64(crypto.getRandomValues(new Uint8Array(32)));
const go = (to, cookies) => { const h = new Headers({ Location: to, 'Cache-Control': 'no-store' }); cookies.forEach(c => h.append('Set-Cookie', c)); return new Response(null, { status: 302, headers: h }); };
const SLUG = /^[A-Za-z0-9_-]{16}$/;
const DRAFT = /^[0-9a-f-]{36}$/;
/* mine：確定是目前這次登入才清掉流程 cookie；別的分頁的舊回應不能打斷正在進行的登入 */
const fail = (why, mine = true) => { console.warn('login', why); return go('/?error=login', mine ? [setCookie(FLOW, '', 0)] : []); };

export async function login(req, { clientId, google }) {
  if (!clientId) return fail('config');
  const next = new URL(req.url).searchParams.get('next') || ''; // 登入後要回去交換的名片碼；有些手機登入後會換分頁，不能只靠分頁記住
  const state = rnd(), verifier = rnd(), nonce = rnd();
  const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const q = new URLSearchParams({ client_id: clientId, redirect_uri: new URL('/auth/callback', req.url).href, response_type: 'code', scope: 'openid email profile', state, nonce, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account' });
  const d = new URL(req.url).searchParams.get('d') || ''; // 登入前先填的名片的編號（內容不送出）
  return go(google.auth + '?' + q, [setCookie(FLOW, [state, verifier, nonce, SLUG.test(next) ? next : '', DRAFT.test(d) ? d : ''].join('.'), 600)]);
}

/* 權杖是伺服器自己用 https 向 Google 換來的，依 OpenID Connect Core 3.1.3.7 可以不驗簽章，但發行者、對象、時效、nonce 都要對。 */
export function claims(idToken, { clientId, nonce, now = Date.now() / 1000 }) {
  const p = String(idToken).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  const c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(p), x => x.charCodeAt(0))));
  if (!['https://accounts.google.com', 'accounts.google.com'].includes(c.iss) || c.aud !== clientId || !(c.exp > now) || !nonce || c.nonce !== nonce || typeof c.sub !== 'string' || !c.sub) throw new Error('claims');
  return c;
}

export async function callback(req, { clientId, clientSecret, google, run }) {
  const u = new URL(req.url), [state, verifier, nonce, next, d] = (cookie(req, FLOW) || '').split('.');
  const code = u.searchParams.get('code');
  if (!state || u.searchParams.get('state') !== state) return fail('state', false);
  if (!code) return fail('cancelled');
  try {
    const r = await fetch(google.token, { method: 'POST', signal: AbortSignal.timeout(10000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', code, client_id: clientId, client_secret: clientSecret, redirect_uri: u.origin + '/auth/callback', code_verifier: verifier }) });
    if (!r.ok) return fail('token ' + r.status);
    const c = claims((await r.json()).id_token, { clientId, nonce });
    const [[row]] = await run([{ text: 'select app.sign_in($1::text, $2::text, $3::text, $4::text) as t', params: [c.sub, c.email_verified === true ? c.email : '', c.name || '', cookie(req, SESSION)] }]);
    return go(SLUG.test(next || '') ? '/?next=' + next : '/', [setCookie(FLOW, '', 0), setCookie(SESSION, row.t, 60 * 86400), DRAFT.test(d || '') ? setCookie(FILLED, d, 600) : setCookie(FILLED, '', 0)]);
  } catch (e) { return fail(e.message === 'claims' ? 'claims' : 'server ' + (e.code || e.name)); }
}
