
const SUPABASE_URL = "https://rwpveonpnsalhbykzucn.supabase.co";

function response(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...headers,
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer"
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const allowedOrigin = env.FRONTEND_ORIGIN || "*";

    const headers = {
      "access-control-allow-origin": allowedOrigin,
      "access-control-allow-methods": "GET, OPTIONS",
      "access-control-allow-headers": "authorization, content-type",
      "access-control-max-age": "86400",
      "vary": "Origin"
    };

    if (allowedOrigin !== "*" && origin && origin !== allowedOrigin) {
      return response({ ok: false, error: "Origin not allowed" }, 403, headers);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    if (request.method === "GET" &&
        ["/health", "/api/health"].includes(url.pathname)) {
      return response({
        ok: true,
        service: "DADA WORLD",
        component: "Cloudflare Worker",
        stage: "supabase-auth",
        timestamp: new Date().toISOString()
      }, 200, headers);
    }

    if (request.method === "GET" && url.pathname === "/api/me") {
      const authorization = request.headers.get("Authorization") || "";

      if (!authorization.startsWith("Bearer ")) {
        return response({
          ok: false,
          error: "Missing bearer token"
        }, 401, headers);
      }

      if (!env.SUPABASE_PUBLISHABLE_KEY) {
        return response({
          ok: false,
          error: "Authentication service not configured"
        }, 503, headers);
      }

      try {
        const authResponse = await fetch(
          `${SUPABASE_URL}/auth/v1/user`,
          {
            method: "GET",
            headers: {
              "apikey": env.SUPABASE_PUBLISHABLE_KEY,
              "Authorization": authorization,
              "Accept": "application/json"
            },
            cache: "no-store"
          }
        );

        if (!authResponse.ok) {
          return response({
            ok: false,
            error: "Invalid or expired access token"
          }, 401, headers);
        }

        const user = await authResponse.json();

        return response({
          ok: true,
          user: {
            id: user.id,
            email: user.email || null,
            created_at: user.created_at || null
          }
        }, 200, headers);

      } catch (error) {
        return response({
          ok: false,
          error: "Authentication service unavailable"
        }, 502, headers);
      }
    }

    return response({
      ok: false,
      service: "DADA WORLD",
      error: "Route not found"
    }, 404, headers);
  }
};
