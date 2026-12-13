import { json, bad, currentUser, loadSettings, saveSettings , preflight } from './_lib.js';

/* GET /api/settings  读当前登录用户的设置
   PUT /api/settings  整份覆盖保存（D1 落地 + KV 缓存） */

export async function onRequestGet({ request, env }) {
  const s = await currentUser(request, env);
  if (!s) return bad('未登录', 401);
  const settings = await loadSettings(env, s.uid);
  return json({ name: s.name, settings: settings });
}

export async function onRequestPut({ request, env }) {
  const s = await currentUser(request, env);
  if (!s) return bad('未登录', 401);
  let data;
  try { data = await request.json(); } catch (e) { return bad('格式不对'); }
  if (!data || typeof data !== 'object') return bad('格式不对');
  const text = JSON.stringify(data);
  if (text.length > 900 * 1024) return bad('设置太大（超过 900KB）', 413);
  await saveSettings(env, s.uid, data);
  return json({ ok: true, bytes: text.length, updatedAt: Date.now() });
}

/* 跨域预检 */
export async function onRequestOptions() { return preflight(); }
