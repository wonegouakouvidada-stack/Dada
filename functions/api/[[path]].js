export async function onRequest({ request, env }) {
  const base = (env.VITE_FILES_API_URL || "https://dada-world-api.dada-world.workers.dev").replace(/\/+$/, "");
  const incoming = new URL(request.url);
  const target = base + incoming.pathname + incoming.search;
  const headers = new Headers(request.headers);
  // The Pages Function calls the Worker server-to-server, so browser CORS is not needed.
  headers.delete("origin");
  headers.delete("host");
  headers.delete("cf-connecting-ip");
  const init = { method: request.method, headers, redirect: "manual" };
  if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;
  try {
    const upstream = await fetch(target, init);
    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.delete("access-control-allow-origin");
    responseHeaders.delete("access-control-allow-credentials");
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders
    });
  } catch (error) {
    return new Response(JSON.stringify({
      ok: false,
      error: "API proxy unavailable",
      detail: String(error?.message || error)
    }), { status: 502, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
  }
}