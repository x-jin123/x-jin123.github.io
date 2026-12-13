import { json, bad, readJson, randHex, hashPassword, newSession, loadSettings, preflight, guard } from './_lib.js';

/* 注册默认关闭：库里已有 1 个账号后就不再允许自助注册，
   避免任何人往 D1 里灌数据、把免费的每天 1000 次 KV 写额度耗光。
   确实要给家人开账号时，在 Cloudflare 项目里加环境变量 REG_CODE，
   然后带上同样的 code 调这个接口。 */
export async function onRequestPost({ request, env }) {
  const g = guard(request);
  if (g) return g;

  let body;
  try { body = await readJson(request, 4096); } catch (e) { return bad(e.message); }

  const code = (env.REG_CODE || '').trim();
  const given = String(body.code || '').trim();
  if (code && given === code) {
    /* 邀请码正确，放行 */
  } else {
    const cnt = await env.DB.prepare('SELECT COUNT(*) AS c FROM users').first();
    const n = (cnt && cnt.c) || 0;
    if (n >= 1) return bad('注册已关闭', 403);
  }

  const name = String(body.name || '').trim();
  const pass = String(body.pass || '');
  if (!/^[\w\u4e00-\u9fa5.@-]{2,24}$/.test(name)) return bad('用户名 2–24 位，字母/数字/中文/._@-');
  if (pass.length < 6) return bad('密码至少 6 位');

  const exists = await env.DB.prepare('SELECT id FROM users WHERE name = ?').bind(name).first();
  if (exists) return bad('这个用户名已经注册过', 409);

  const salt = randHex(16);
  const hash = await hashPassword(pass, salt);
  const ins = await env.DB.prepare(
    'INSERT INTO users (name, salt, hash, created_at) VALUES (?,?,?,?)'
  ).bind(name, salt, hash, Date.now()).run();

  const uid = (ins.meta && ins.meta.last_row_id) || null;
  const token = await newSession(env, uid, name);
  const settings = await loadSettings(env, uid);
  return json({ token: token, name: name, settings: settings });
}

/* 跨域预检 */
export async function onRequestOptions({ request }) { return preflight(request); }