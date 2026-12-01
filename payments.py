import httpx
from ..config import settings

def _h():
    return {"Authorization": f"Bearer {settings.fedapay_secret_key}"}

async def create_checkout(doc_id: int, email: str) -> tuple[str, str]:
    """Crée la transaction FedaPay (Mobile Money / carte) et retourne (tx_id, url de paiement)."""
    async with httpx.AsyncClient(base_url=settings.fedapay_base_url, headers=_h(), timeout=20) as c:
        r = await c.post("/transactions", json={
            "description": f"Export PDF document #{doc_id}",
            "amount": settings.price_xof,
            "currency": {"iso": "XOF"},
            "callback_url": f"{settings.app_url}/paiement/retour?doc={doc_id}",
            "customer": {"email": email},
        })
        r.raise_for_status()
        tx = r.json()["v1/transaction"]
        t = await c.post(f"/transactions/{tx['id']}/token")
        t.raise_for_status()
        return str(tx["id"]), t.json()["url"]

async def fetch_status(tx_id: str) -> str:
    """Source de vérité : on interroge FedaPay, on ne fait pas confiance au corps du webhook."""
    async with httpx.AsyncClient(base_url=settings.fedapay_base_url, headers=_h(), timeout=20) as c:
        r = await c.get(f"/transactions/{tx_id}")
        r.raise_for_status()
        return r.json()["v1/transaction"]["status"]  # approved | pending | declined...
