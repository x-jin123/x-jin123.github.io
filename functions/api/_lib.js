/* X-jin 云端账号 · 公共工具（Cloudflare Pages Functions） */

/* 跨域：GitHub Pages（x-jin123.github.io）要调用这里的接口。
   会话走 Authorization: Bearer，前端 credentials 为 omit，不使用 cookie，
   所以用 * 放开来源既够用也不会被别的站借走登录态。 */
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
  'access-control-allow-headers': 'content-type, authorization',
  'access-control-max-age': '86400'
};

export function preflight() {
  return new Response(null, { status: 204, headers: CORS });
}

export function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: Object.assign({
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store'
    }, CORS)
  });
}

export function bad(msg, status) {
  return json({ error: msg }, status || 400);
}

export async function readJson(request, maxBytes) {
  const len = Number(request.headers.get('content-length') || 0);
  if (len && len > (maxBytes || 1024 * 1024)) throw new Error('内容太大');
  const text = await request.text();
  if (text.length > (maxBytes || 1024 * 1024)) throw new Error('内容太大');
  try { return JSON.parse(text || '{}'); } catch (e) { throw new Error('格式不对'); }
}

export function bufToHex(buf) {
  const b = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i++) s += b[i].toString(16).padStart(2, '0');
  return s;
}

export function randHex(n) {
  const b = crypto.getRandomValues(new Uint8Array(n || 16));
  return bufToHex(b.buffer);
}

function hexToBuf(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

/* PBKDF2-SHA256，10 万次（Workers 的 WebCrypto 上限就是 10 万，再多直接抛错）；
   每个用户独立盐，数据库里只存盐和结果 */
export async function hashPassword(pass, saltHex, iter) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    salt: hexToBuf(saltHex),
    iterations: iter || 100000,
    hash: 'SHA-256'
  }, key, 256);
  return bufToHex(bits);
}

export const SESSION_TTL = 60 * 60 * 24 * 30;   /* 会话 30 天 */

export async function newSession(env, uid, name) {
  const token = randHex(24);
  await env.SESSIONS.put('sess:' + token, JSON.stringify({ uid: uid, name: name, at: Date.now() }), {
    expirationTtl: SESSION_TTL
  });
  return token;
}

export async function currentUser(request, env) {
  /* 令牌优先从 ?t= 取：带 Authorization 头会让浏览器先发一次 OPTIONS 预检，
     跨域时等于多一个往返；用 query 就是"简单请求"，直接发主请求。 */
  let raw = '';
  try { raw = (new URL(request.url).searchParams.get('t') || '').trim(); } catch (e) {}
  if (!raw) {
    const h = request.headers.get('authorization') || '';
    const m = /^Bearer\s+([a-f0-9]{16,})$/i.exec(h);
    if (m) raw = m[1];
  }
  if (!/^[a-f0-9]{16,}$/i.test(raw)) return null;
  const tok = raw.toLowerCase();
  const s = await env.SESSIONS.get('sess:' + tok);
  if (!s) return null;
  try {
    const o = JSON.parse(s);
    if (!o || !o.uid) return null;
    o.token = tok;
    return o;
  } catch (e) {
    return null;
  }
}

export async function loadSettings(env, uid) {
  try {
    const cached = await env.SESSIONS.get('set:' + uid);
    if (cached) return JSON.parse(cached);
  } catch (e) { /* 缓存坏了就回 D1 */ }
  const row = await env.DB.prepare('SELECT json FROM settings WHERE user_id = ?').bind(uid).first();
  if (!row || !row.json) return null;
  try { return JSON.parse(row.json); } catch (e) { return null; }
}

export async function saveSettings(env, uid, data) {
  const text = JSON.stringify(data);
  const now = Date.now();
  await env.DB.prepare(
    'INSERT INTO settings (user_id, json, updated_at) VALUES (?,?,?) ' +
    'ON CONFLICT(user_id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at'
  ).bind(uid, text, now).run();
  /* KV 里放一份热缓存，读设置不用每次打 D1 */
  await env.SESSIONS.put('set:' + uid, text, { expirationTtl: SESSION_TTL });
}