from datetime import date, timedelta
from sqlalchemy import select
from app.core.database import session_factory
from app.models import UserFridge


async def get_expiring_product_ids(user_id: int) -> list[int]:
    """
    Возвращает список ID продуктов, которые испортятся в ближайшие 48 часов.
    """
    warning_date = date.today() + timedelta(days=2)

    async with session_factory() as session:
        query = select(UserFridge.product_id).where(
            UserFridge.user_id == user_id,
            UserFridge.expiration_date.is_not(None),
            UserFridge.expiration_date <= warning_date,
            UserFridge.expiration_date >= date.today(),
        )
        result = await session.execute(query)
        return list(result.scalars().all())
