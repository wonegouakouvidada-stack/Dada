from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from .config import FRONTEND_ORIGIN
from .auth import require_user
from .ai import answer

@asynccontextmanager
async def lifespan(app: FastAPI):
    yield

app=FastAPI(title='DADA WORLD API', version='1.0.0', lifespan=lifespan)
origins=[origin.strip() for origin in FRONTEND_ORIGIN.split(',') if origin.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True,
                   allow_methods=['GET','POST','OPTIONS'], allow_headers=['Authorization','Content-Type'])

class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=6000)
    language: str = Field(default='fr', pattern='^(fr|en)$')

@app.get('/health')
async def health():
    return {'ok':True,'service':'DADA WORLD API'}

@app.get('/api/me')
async def me(user: dict = Depends(require_user)):
    return {'id':user.get('id'),'email':user.get('email')}

@app.post('/api/ai/chat')
async def chat(body: ChatRequest, user: dict = Depends(require_user)):
    return {'reply':await answer(body.message, body.language)}
