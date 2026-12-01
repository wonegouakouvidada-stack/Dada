export default {
  async fetch(request) {
    const url = new URL(request.url);
    const headers = {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, OPTIONS",
      "access-control-allow-headers": "content-type, authorization"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    if (request.method === "GET" && (url.pathname === "/health" || url.pathname === "/api/health")) {
      return new Response(JSON.stringify({
        ok: true,
        service: "DADA WORLD",
        component: "Cloudflare Worker",
        stage: "foundation",
        timestamp: new Date().toISOString()
      }), { status: 200, headers });
    }

    return new Response(JSON.stringify({
      ok: false,
      service: "DADA WORLD",
      error: "Route not found"
    }), { status: 404, headers });
  }
};
