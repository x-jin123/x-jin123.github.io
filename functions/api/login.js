import { json, bad, readJson, hashPassword, newSession, loadSettings, preflight, guard } from './_lib.js';

/* 登录失败限流：同一个 IP 10 分钟内最多错 8 次。
   只存在内存里（每个 isolate 一份），脚本刷不穿，
   而且不消耗 D1/KV 的任何额度。 */
const FAIL_WINDOW = 10 * 60 * 1000;
const FAIL_MAX = 8;
const fails = new Map();

function ipOf(request) {
  return request.headers.get('cf-connecting-ip')
    || (request.headers.get('x-forwarded-for') || '').split(',')[0].trim()
    || 'local';
}

function locked(ip) {
  const r = fails.get(ip);
  return !!(r && r.until > Date.now() && r.n >= FAIL_MAX);
}

function noteFail(ip) {
  const now = Date.now();
  const r = fails.get(ip);
  const n = (r && r.until > now ? r.n : 0) + 1;
  fails.set(ip, { n: n, until: now + FAIL_WINDOW });
  if (fails.size > 5000) {
    for (const [k, v] of fails) if (v.until < now) fails.delete(k);
  }
}

export async function onRequestPost({ request, env }) {
  const g = guard(request);
  if (g) return g;

  const ip = ipOf(request);
  if (locked(ip)) return bad('尝试次数过多，请 10 分钟后再试', 429);

  let body;
  try { body = await readJson(request, 4096); } catch (e) { return bad(e.message); }

  const name = String(body.name || '').trim();
  const pass = String(body.pass || '');
  if (!name || !pass) return bad('用户名和密码都要填');

  const u = await env.DB.prepare('SELECT id, name, salt, hash FROM users WHERE name = ?').bind(name).first();

  /* 用户不存在也算一遍哈希：既不让响应时间暴露"账号是否存在"，
     也让脚本枚举的代价和真实登录一样高 */
  if (!u) {
    await hashPassword(pass, '0123456789abcdef0123456789abcdef');
    noteFail(ip);
    return bad('用户名或密码不对', 401);
  }

  const h = await hashPassword(pass, u.salt);
  if (h !== u.hash) {
    noteFail(ip);
    return bad('用户名或密码不对', 401);
  }

  fails.delete(ip);

  const token = await newSession(env, u.id, u.name);
  const settings = await loadSettings(env, u.id);
  return json({ token: token, name: u.name, settings: settings });
}

/* 跨域预检 */
export async function onRequestOptions({ request }) { return preflight(request); }