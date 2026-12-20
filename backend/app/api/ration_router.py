from fastapi import APIRouter, Depends
from app.api.auth_router import get_current_user
from app.models import User
from app.schemas import RationTargetCreate, RationOut
from app.services.ration_service import build_greedy_ration

router = APIRouter(prefix="/ration", tags=["Генератор рациона"])


@router.post("/generate", response_model=RationOut)
async def generate_ration(
    target: RationTargetCreate, current_user: User = Depends(get_current_user)
):
    return await build_greedy_ration(
        user_id=current_user.id,
        target_calories=target.target_calories,
    )
