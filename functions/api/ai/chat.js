const SUPABASE_URL = "https://rwpveonpnsalhbykzucn.supabase.co";

export async function onRequestGet({ env }) {
  return Response.json({ ok: true, ai_binding: Boolean(env.AI), auth_key_configured: Boolean(env.VITE_SUPABASE_PUBLISHABLE_KEY) });
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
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
  const documentText = typeof body.documentText === "string" ? body.documentText.slice(0, 18000) : "";
  const imageData = typeof body.imageData === "string" ? body.imageData : "";
  const language = body.language === "en" ? "en" : "fr";
  if ((!message && !documentText && !imageData) || message.length > 4000) {
    return Response.json({ error: "A task or document is required" }, { status: 400 });
  }
  if (!env.AI) return Response.json({ error: "Le moteur Workers AI n'est pas attaché à cette version de Pages. Vérifiez le binding AI dans Cloudflare Pages." }, { status: 503 });

  try {
    const system = language === "fr"
      ? "Tu es Dada AI, l'assistante de travail de DADA WORLD. Tu aides à réaliser les tâches demandées, pas seulement à discuter. Si un texte de document est fourni, travaille uniquement à partir de ce contenu, respecte la demande (résumer, corriger, reformuler, traduire, structurer) et ne prétends jamais avoir modifié le fichier original. Si des informations indispensables manquent pour un CV ou une lettre, demande-les clairement. Réponds en français, de façon professionnelle, claire et honnête."
      : "You are Dada AI, DADA WORLD's task assistant. Help complete the requested work, not just chat. If document text is provided, work from that content and follow the requested task (summarize, proofread, rewrite, translate, structure). Never claim to have modified the original file. Ask clearly for essential missing details for a CV or letter. Reply professionally, clearly and honestly in English.";
    const userContent = [message || (language === "fr" ? "Analyse ce document." : "Analyze this document."), documentText ? "\n\nDOCUMENT TEXT:\n" + documentText : ""].join("");
    let result;
    if (imageData) {
      if (!/^data:image\/(png|jpeg|webp|gif);base64,/i.test(imageData) || imageData.length > 8 * 1024 * 1024) return Response.json({ error: "Image invalide ou trop volumineuse pour l’analyse (maximum 6 Mo)." }, { status: 413 });
      const model = "@cf/meta/llama-3.2-11b-vision-instruct";
      await env.AI.run(model, { prompt: "agree" });
      result = await env.AI.run(model, {
        messages: [
          { role: "system", content: system },
          { role: "user", content: [{ type: "text", text: userContent || (language === "fr" ? "Décris et analyse cette image." : "Describe and analyze this image.") }, { type: "image_url", image_url: { url: imageData } }] }
        ],
        max_tokens: 1800,
        temperature: 0.35
      });
    } else {
      result = await env.AI.run("@cf/meta/llama-3.1-8b-instruct-fast", {
        messages: [{ role: "system", content: system }, { role: "user", content: userContent }],
        max_tokens: 1800,
        temperature: 0.35
      });
    }
    const reply = typeof result?.response === "string" ? result.response : (typeof result?.result === "string" ? result.result : "");
    if (!reply) return Response.json({ error: "Le moteur IA n'a retourné aucune réponse." }, { status: 502 });
    return Response.json({ reply });
  } catch (error) {
    return Response.json({ error: "Dada AI a rencontré une erreur du moteur IA.", detail: String(error?.message || "Erreur inconnue").slice(0, 300) }, { status: 502 });
  }
}