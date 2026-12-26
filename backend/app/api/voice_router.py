from datetime import date
from typing import List, Optional
from fastapi import APIRouter, Depends, UploadFile, File
from pydantic import BaseModel

from app.api.auth_router import get_current_user
from app.models import User
from app.schemas import VoiceParseRequest, VoiceParseOut
from app.services.voice_service import (
    parse_voice_text,
    recognize_speech_yandex,
    save_voice_items_to_fridge,
)

router = APIRouter(prefix="/voice", tags=["Голосовой ввод"])


class VoiceConfirmItem(BaseModel):
    product_id: Optional[int] = None
    name: str = ""
    grams: float
    unit: str = "г"
    expiration_date: Optional[date] = None


class VoiceConfirmRequest(BaseModel):
    items: List[VoiceConfirmItem]


@router.post("/recognize", response_model=VoiceParseOut)
async def recognize_voice_audio(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    audio_bytes = await file.read()
    recognized_text = recognize_speech_yandex(
        audio_bytes, content_type=file.content_type or ""
    )
    return await parse_voice_text(user_id=current_user.id, text=recognized_text)


@router.post("/parse", response_model=VoiceParseOut)
async def parse_voice(
    payload: VoiceParseRequest,
    current_user: User = Depends(get_current_user),
):
    return await parse_voice_text(user_id=current_user.id, text=payload.text)


@router.post("/confirm")
async def confirm_voice_items(
    payload: VoiceConfirmRequest,
    current_user: User = Depends(get_current_user),
):
    saved_count = await save_voice_items_to_fridge(
        user_id=current_user.id, items=payload.items
    )
    return {
        "status": "success",
        "message": f"Добавлено в холодильник: {saved_count} шт.",
        "saved_count": saved_count,
    }

