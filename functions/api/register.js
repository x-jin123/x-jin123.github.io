import { json, bad, readJson, randHex, hashPassword, newSession, loadSettings, preflight, guard } from './_lib.js';

/* 注册名额制：环境变量 REG_MAX = 允许存在的账号总数，默认 1。
   - REG_MAX=1（默认）：库里已有 1 个账号后，自助注册永久关闭（现状）
   - REG_MAX=3：现有 1 个，还能再注册 2 个；满 3 个后自动关闭
   改名额只要在 Pages 项目改 REG_MAX 再重新部署，不用动代码。
   可选 REG_CODE：一旦配置，网页注册必须带上同样的 code（前端默认不传，
   配了就等于只允许用接口开号），用于不想让任何访客自助注册的场合。 */
export async function onRequestPost({ request, env }) {
  const g = guard(request);
  if (g) return g;

  let body;
  try { body = await readJson(request, 4096); } catch (e) { return bad(e.message); }

  const max = Math.max(1, Math.min(50, parseInt(env.REG_MAX, 10) || 1));
  const cnt = await env.DB.prepare('SELECT COUNT(*) AS c FROM users').first();
  const n = (cnt && cnt.c) || 0;
  if (n >= max) return bad('注册已关闭', 403);

  const code = (env.REG_CODE || '').trim();
  if (code) {
    const given = String(body.code || '').trim();
    if (given !== code) return bad('需要邀请码', 403);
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