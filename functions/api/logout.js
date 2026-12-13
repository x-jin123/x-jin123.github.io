import { json, currentUser, preflight, guard } from './_lib.js';

export async function onRequestPost({ request, env }) {
  const g = guard(request);
  if (g) return g;
  const s = await currentUser(request, env);
  if (s && s.token) {
    await env.SESSIONS.delete('sess:' + s.token);
  }
  return json({ ok: true });
}

/* 跨域预检 */
export async function onRequestOptions({ request }) { return preflight(request); }