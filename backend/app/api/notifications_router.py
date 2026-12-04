from typing import List
from fastapi import APIRouter
from sqlalchemy import select

from app.core.database import session_factory
from app.models import Notification, NotificationSettings
from app.schemas import NotificationSettingsUpdate, NotificationResponse

router = APIRouter(prefix="/notifications", tags=["Уведомления"])

@router.post("/settings/{user_id}")
async def save_settings(user_id: int, settings: NotificationSettingsUpdate):
    async with session_factory() as session:
        query = select(NotificationSettings).where(NotificationSettings.user_id == user_id)
        result = await session.execute(query)
        db_settings = result.scalar_one_or_none()

        if db_settings:
            db_settings.push_enabled = settings.push_enabled
            db_settings.expiry_alerts = settings.expiry_alerts
            db_settings.telegram_alerts = settings.telegram_alerts
        else:
            db_settings = NotificationSettings(
                user_id=user_id,
                push_enabled=settings.push_enabled,
                expiry_alerts=settings.expiry_alerts,
                telegram_alerts=settings.telegram_alerts,
            )
            session.add(db_settings)

        await session.commit()
        return {"status": "success", "message": "Настройки сохранены"}

@router.get("/{user_id}", response_model=List[NotificationResponse])
async def get_notifications(user_id: int):
    async with session_factory() as session:
        query = (
            select(Notification)
            .where(Notification.user_id == user_id)
            .order_by(Notification.created_at.desc())
        )
        result = await session.execute(query)
        return result.scalars().all()
