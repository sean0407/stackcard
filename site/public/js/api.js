/* 和伺服器說話。as 是頁面以為自己登入的帳號，伺服器發現不同就會回 account_changed。 */
export async function call(fn, body = {}, as = null) {
  const c = new AbortController(), timer = setTimeout(() => c.abort(), 15000);
  try {
    const r = await fetch('/api/' + fn, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(as && { 'X-As': as }) }, body: JSON.stringify(body), signal: c.signal });
    const d = await r.json().catch(() => null);
    return r.ok && d ? { data: d.data, error: null } : { data: null, error: new Error(d?.error || 'http ' + r.status) };
  } catch (error) { return { data: null, error }; }
  finally { clearTimeout(timer); }
}
