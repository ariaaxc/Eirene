from fastapi import APIRouter, Depends
from app.api.auth_router import get_current_user
from app.models import User
from app.schemas import VoiceParseRequest, VoiceParseOut
from app.services.voice_service import parse_voice_text

router = APIRouter(prefix="/voice", tags=["Голосовой ввод"])


@router.post("/parse", response_model=VoiceParseOut)
async def parse_voice(
    payload: VoiceParseRequest, current_user: User = Depends(get_current_user)
):
    return await parse_voice_text(user_id=current_user.id, text=payload.text)
