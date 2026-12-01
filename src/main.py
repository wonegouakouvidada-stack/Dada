from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .config import settings
from .db import engine, Base
from .routers import auth, ai, documents, payments

@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:  # dev uniquement : passer à Alembic en production
        await conn.run_sync(Base.metadata.create_all)
    yield

app = FastAPI(title="CV & Lettre API", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins.split(","),
                   allow_methods=["*"], allow_headers=["*"])
for r in (auth, ai, documents, payments):
    app.include_router(r.router)

@app.get("/health")
async def health():
    return {"ok": True}
