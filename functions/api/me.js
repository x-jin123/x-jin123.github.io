import { json, currentUser, loadSettings, preflight, guard } from './_lib.js';

/* GET /api/me  → 用 token 换回用户名 + 一整套设置
   设置跟着一起返回，页面启动只要一次请求（跨域每个来回都不便宜） */
export async function onRequestGet({ request, env }) {
  const g = guard(request);
  if (g) return g;
  const s = await currentUser(request, env);
  if (!s) return json({ ok: false }, 401);
  const settings = await loadSettings(env, s.uid);
  return json({ ok: true, name: s.name, settings: settings || null });
}

/* 跨域预检 */
export async function onRequestOptions({ request }) { return preflight(request); }