export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(()=>{});
  if (!body || body.password !== env.AUTH_PASSWORD) {
    return new Response(JSON.stringify({error:"密码错误"}), {status:401, headers:{"Content-Type":"application/json"}});
  }
  const sessionId = crypto.randomUUID();
  // 7 天有效期
  await env.SESSION_STORE.put(sessionId, "ok", { expirationTtl: 86400 * 7 });
  return new Response(JSON.stringify({ ok:true, sessionId }), {headers:{"Content-Type":"application/json"}});
}
