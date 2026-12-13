import { json, currentUser , preflight } from './_lib.js';

export async function onRequestPost({ request, env }) {
  const s = await currentUser(request, env);
  if (s && s.token) {
    await env.SESSIONS.delete('sess:' + s.token);
  }
  return json({ ok: true });
}

/* 跨域预检 */
export async function onRequestOptions() { return preflight(); }
