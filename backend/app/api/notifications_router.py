from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy import select

from app.api.auth_router import get_current_user
from app.core.database import session_factory
from app.models import Notification, NotificationSettings, User
from app.schemas import NotificationSettingsUpdate, NotificationResponse

router = APIRouter(prefix="/notifications", tags=["Уведомления"])


@router.post("/settings")
async def save_settings(
    settings: NotificationSettingsUpdate,
    current_user: User = Depends(get_current_user),
):
    async with session_factory() as session:
        query = select(NotificationSettings).where(
            NotificationSettings.user_id == current_user.id
        )
        result = await session.execute(query)
        db_settings = result.scalar_one_or_none()

        if db_settings:
            db_settings.push_enabled = settings.push_enabled
            db_settings.expiry_alerts = settings.expiry_alerts
            db_settings.telegram_alerts = settings.telegram_alerts
        else:
            db_settings = NotificationSettings(
                user_id=current_user.id,
                push_enabled=settings.push_enabled,
                expiry_alerts=settings.expiry_alerts,
                telegram_alerts=settings.telegram_alerts,
            )
            session.add(db_settings)

        await session.commit()
        return {"status": "success", "message": "Настройки сохранены"}


@router.get("", response_model=List[NotificationResponse])
async def get_notifications(current_user: User = Depends(get_current_user)):
    async with session_factory() as session:
        query = (
            select(Notification)
            .where(Notification.user_id == current_user.id)
            .order_by(Notification.created_at.desc())
        )
        result = await session.execute(query)
        return result.scalars().all()
