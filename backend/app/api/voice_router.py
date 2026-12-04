from fastapi import APIRouter
from app.schemas import VoiceParseRequest, VoiceParseOut
from app.services.voice_service import parse_voice_text

router = APIRouter(prefix="/voice", tags=["Голосовой ввод"])


@router.post("/parse", response_model=VoiceParseOut)
async def parse_voice(payload: VoiceParseRequest):
    return await parse_voice_text(user_id=payload.user_id, text=payload.text)
