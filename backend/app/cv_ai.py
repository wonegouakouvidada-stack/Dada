import json
from anthropic import AsyncAnthropic
from ..config import settings

client = AsyncAnthropic(api_key=settings.anthropic_api_key)

SYSTEM = ("Tu es un expert en recrutement. Tu rédiges en français professionnel, "
          "concis, factuel, sans inventer de diplômes, employeurs ou chiffres : "
          "tu ne reformules et n'améliores que ce que fournit le candidat.")

PROMPTS = {
    "summary": "Rédige un résumé de profil de 3 à 4 lignes pour le poste « {job} ».\nProfil : {profile}",
    "experience": ("Réécris ces expériences en 3 puces d'impact maximum chacune, verbes d'action, "
                   "adaptées au poste « {job} ».\nExpériences : {profile}\n"
                   'Réponds en JSON : {{"bullets": ["..."]}}'),
    "letter": ("Rédige une lettre de motivation (250 mots max) pour le poste « {job} ».\n"
               "Annonce : {offer}\nProfil : {profile}\nRéponds avec le corps de la lettre uniquement."),
}

async def generate(section: str, job: str, profile: dict, offer: str = "") -> dict:
    msg = await client.messages.create(
        model=settings.ai_model, max_tokens=900, system=SYSTEM,
        messages=[{"role": "user", "content": PROMPTS[section].format(
            job=job, offer=offer or "non fournie", profile=json.dumps(profile, ensure_ascii=False))}],
    )
    text = "".join(b.text for b in msg.content if b.type == "text").strip()
    if section == "experience":
        try:
            return json.loads(text.replace("```json", "").replace("```", ""))
        except json.JSONDecodeError:
            return {"bullets": [l.lstrip("-• ") for l in text.splitlines() if l.strip()]}
    return {"text": text}
