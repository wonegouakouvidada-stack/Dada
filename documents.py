from typing import Literal
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool
from ..db import get_db
from ..models import Document, User
from ..security import current_user
from ..services.pdf import render_pdf

router = APIRouter(prefix="/documents", tags=["documents"])

class DocIn(BaseModel):
    kind: Literal["cv", "letter"]
    data: dict

async def _own(db, doc_id, user) -> Document:
    d = await db.get(Document, doc_id)
    if not d or d.user_id != user.id:
        raise HTTPException(404, "Document introuvable")
    return d

@router.post("")
async def create(body: DocIn, db: AsyncSession = Depends(get_db), user: User = Depends(current_user)):
    d = Document(user_id=user.id, kind=body.kind, data=body.data)
    db.add(d); await db.commit()
    return {"id": d.id, "paid": d.paid}

@router.get("/{doc_id}")
async def read(doc_id: int, db: AsyncSession = Depends(get_db), user: User = Depends(current_user)):
    d = await _own(db, doc_id, user)
    return {"id": d.id, "kind": d.kind, "data": d.data, "paid": d.paid}

@router.put("/{doc_id}")
async def save(doc_id: int, body: DocIn, db: AsyncSession = Depends(get_db), user: User = Depends(current_user)):
    d = await _own(db, doc_id, user)
    d.data = body.data; await db.commit()
    return {"id": d.id, "paid": d.paid}

@router.get("/{doc_id}/pdf")
async def pdf(doc_id: int, db: AsyncSession = Depends(get_db), user: User = Depends(current_user)):
    d = await _own(db, doc_id, user)
    if not d.paid:
        raise HTTPException(402, "Paiement requis pour exporter ce document")
    content = await run_in_threadpool(render_pdf, d.kind, d.data)  # WeasyPrint est bloquant
    return Response(content, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{d.kind}-{d.id}.pdf"'})
