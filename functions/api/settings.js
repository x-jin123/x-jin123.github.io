import { json, bad, currentUser, loadSettings, saveSettings, preflight, guard } from './_lib.js';

/* GET /api/settings  读当前登录用户的设置
   PUT /api/settings  整份覆盖保存（D1 落地 + KV 缓存） */

/* 同一个账号 1.5 秒内重复保存直接忽略：
   免费的 KV 每天只有 1000 次写额度，前端万一循环触发保存，
   靠这一层兜底，不至于把额度打光或把 D1 写满 */
const lastWrite = new Map();

export async function onRequestGet({ request, env }) {
  const g = guard(request);
  if (g) return g;
  const s = await currentUser(request, env);
  if (!s) return bad('未登录', 401);
  const settings = await loadSettings(env, s.uid);
  return json({ name: s.name, settings: settings });
}

export async function onRequestPut({ request, env }) {
  const g = guard(request);
  if (g) return g;
  const s = await currentUser(request, env);
  if (!s) return bad('未登录', 401);

  const now = Date.now();
  const prev = lastWrite.get(s.uid) || 0;
  if (now - prev < 1500) return json({ ok: true, skipped: 'too-fast' });
  lastWrite.set(s.uid, now);
  if (lastWrite.size > 5000) {
    for (const [k, v] of lastWrite) if (now - v > 60000) lastWrite.delete(k);
  }

  let data;
  try { data = await request.json(); } catch (e) { return bad('格式不对'); }
  if (!data || typeof data !== 'object') return bad('格式不对');
  const text = JSON.stringify(data);
  if (text.length > 900 * 1024) return bad('设置太大（超过 900KB）', 413);
  await saveSettings(env, s.uid, data);
  return json({ ok: true, bytes: text.length, updatedAt: now });
}

/* 跨域预检 */
export async function onRequestOptions({ request }) { return preflight(request); }