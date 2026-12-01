import time, bcrypt, jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from .config import settings
from .db import get_db
from .models import User

bearer = HTTPBearer()

def hash_pw(p: str) -> str:
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()

def check_pw(p: str, h: str) -> bool:
    return bcrypt.checkpw(p.encode(), h.encode())

def make_token(uid: int) -> str:
    return jwt.encode({"sub": str(uid), "exp": time.time() + 7 * 86400}, settings.jwt_secret, "HS256")

async def current_user(c: HTTPAuthorizationCredentials = Depends(bearer),
                       db: AsyncSession = Depends(get_db)) -> User:
    try:
        uid = int(jwt.decode(c.credentials, settings.jwt_secret, ["HS256"])["sub"])
    except Exception:
        raise HTTPException(401, "Token invalide")
    user = await db.get(User, uid)
    if not user:
        raise HTTPException(401, "Utilisateur introuvable")
    return user
