import { json, bad, readJson, randHex, hashPassword, newSession, loadSettings , preflight } from './_lib.js';

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await readJson(request, 4096); } catch (e) { return bad(e.message); }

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
export async function onRequestOptions() { return preflight(); }
