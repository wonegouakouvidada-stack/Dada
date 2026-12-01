import httpx
from fastapi import Header, HTTPException
from .config import SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY

async def require_user(authorization: str | None = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith('Bearer '):
        raise HTTPException(status_code=401, detail='Connexion requise.')
    if not SUPABASE_URL or not SUPABASE_PUBLISHABLE_KEY:
        raise HTTPException(status_code=503, detail='Authentification serveur non configurée.')
    async with httpx.AsyncClient(timeout=15) as client:
        try:
            response = await client.get(f'{SUPABASE_URL}/auth/v1/user', headers={
                'apikey': SUPABASE_PUBLISHABLE_KEY,
                'Authorization': authorization,
                'Accept': 'application/json'
            })
        except httpx.HTTPError:
            raise HTTPException(status_code=502, detail='Service de connexion indisponible.')
    if response.status_code != 200:
        raise HTTPException(status_code=401, detail='Session invalide ou expirée.')
    return response.json()
