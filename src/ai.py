from anthropic import AsyncAnthropic
from fastapi import HTTPException
from .config import ANTHROPIC_API_KEY, AI_MODEL

SYSTEM_PROMPT = (
    'Tu es Dada AI, l’assistante intelligente de DADA WORLD. '
    'Tu réponds avec gentillesse, clarté et professionnalisme. '
    'Adapte-toi à la langue demandée. N’invente pas de faits. '
    'Si tu ne sais pas, dis-le simplement.'
)

async def answer(message: str, language: str) -> str:
    if not ANTHROPIC_API_KEY:
        raise HTTPException(status_code=503, detail='Dada AI n’est pas encore configurée sur le serveur.')
    try:
        client = AsyncAnthropic(api_key=ANTHROPIC_API_KEY)
        result = await client.messages.create(
            model=AI_MODEL,
            max_tokens=900,
            system=SYSTEM_PROMPT,
            messages=[{'role':'user','content':f'Langue de réponse : {language}.\nQuestion : {message}'}]
        )
        return '\n'.join(block.text for block in result.content if getattr(block,'type','')=='text').strip()
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=502, detail='Dada AI ne peut pas répondre pour le moment.')
