const SUPABASE_URL = "https://rwpveonpnsalhbykzucn.supabase.co";

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400"
  }});
}

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get("Origin");
  const site = new URL(request.url).origin;
  if (origin && origin !== site) return Response.json({ error: "Origin not allowed" }, { status: 403 });
  const auth = request.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ") || !env.VITE_SUPABASE_PUBLISHABLE_KEY) {
    return Response.json({ error: "Authentication required" }, { status: 401 });
  }
  const userResponse = await fetch(SUPABASE_URL + "/auth/v1/user", {
    headers: { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY, Authorization: auth },
    cache: "no-store"
  });
  if (!userResponse.ok) return Response.json({ error: "Authentication required" }, { status: 401 });
  let body;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const language = body.language === "en" ? "en" : "fr";
  if (!message || message.length > 4000) {
    return Response.json({ error: "Message must contain 1 to 4000 characters" }, { status: 400 });
  }
  if (!env.AI) return Response.json({ error: "Dada AI is not configured" }, { status: 503 });
  try {
    const result = await env.AI.run("@cf/meta/llama-3.1-8b-instruct-fast", {
      messages: [
        { role: "system", content: language === "fr"
          ? "Tu es Dada AI, l’assistante intelligente de DADA WORLD. Réponds en français avec gentillesse, clarté et professionnalisme. Sois précise, utile et honnête. N’invente pas de faits."
          : "You are Dada AI, the intelligent assistant of DADA WORLD. Reply in English with kindness, clarity and professionalism. Be accurate, useful and honest. Do not invent facts." },
        { role: "user", content: message }
      ],
      max_tokens: 900,
      temperature: 0.6
    });
    const reply = typeof result?.response === "string" ? result.response : "";
    if (!reply) return Response.json({ error: "No answer was generated" }, { status: 502 });
    return Response.json({ reply });
  } catch {
    return Response.json({ error: "Dada AI is temporarily unavailable" }, { status: 502 });
  }
}
