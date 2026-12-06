export async function onRequestGet({ env }) {
  const { results } = await env.DB.prepare("SELECT * FROM collections WHERE is_public = 1").all();
  return Response.json(results);
}
