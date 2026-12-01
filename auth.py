from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from ..db import get_db
from ..models import User
from ..security import hash_pw, check_pw, make_token

router = APIRouter(prefix="/auth", tags=["auth"])

class Creds(BaseModel):
    email: EmailStr
    password: str

@router.post("/register")
async def register(c: Creds, db: AsyncSession = Depends(get_db)):
    if (await db.execute(select(User).where(User.email == c.email))).scalar():
        raise HTTPException(409, "Email déjà utilisé")
    u = User(email=c.email, password_hash=hash_pw(c.password))
    db.add(u); await db.commit()
    return {"token": make_token(u.id)}

@router.post("/login")
async def login(c: Creds, db: AsyncSession = Depends(get_db)):
    u = (await db.execute(select(User).where(User.email == c.email))).scalar()
    if not u or not check_pw(c.password, u.password_hash):
        raise HTTPException(401, "Identifiants incorrects")
    return {"token": make_token(u.id)}
