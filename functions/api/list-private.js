export async function onRequestGet({ request, env }) {
  const sid = request.headers.get("x-session-id");
  if (!sid || await env.SESSION_STORE.get(sid) !== "ok") {
    return Response.json({error:"未登录"}, {status:403});
  }
  const { results } = await env.DB.prepare("SELECT * FROM collections").all();
  return Response.json(results);
}
