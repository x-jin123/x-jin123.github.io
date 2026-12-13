import { json, bad, readJson, hashPassword, newSession, loadSettings , preflight } from './_lib.js';

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await readJson(request, 4096); } catch (e) { return bad(e.message); }

  const name = String(body.name || '').trim();
  const pass = String(body.pass || '');
  if (!name || !pass) return bad('用户名和密码都要填');

  const u = await env.DB.prepare('SELECT id, name, salt, hash FROM users WHERE name = ?').bind(name).first();
  if (!u) return bad('没有这个账号，先注册', 404);

  const h = await hashPassword(pass, u.salt);
  if (h !== u.hash) return bad('密码不对', 401);

  const token = await newSession(env, u.id, u.name);
  const settings = await loadSettings(env, u.id);
  return json({ token: token, name: u.name, settings: settings });
}

/* 跨域预检 */
export async function onRequestOptions() { return preflight(); }
