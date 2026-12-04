from datetime import date
from sqlalchemy import select, func
from app.core.database import session_factory
from app.models import UserFridge, Notification, Product
from app.services.fridge_service import get_expiring_product_ids


async def check_expiry_and_create_notifications() -> int:
    """
    Проходит по всем пользователям, ищет у них просрочку и создает алерты.
    """
    async with session_factory() as session:
        # Находим все уникальные ID пользователей, у которых есть холодильник
        result = await session.execute(select(UserFridge.user_id).distinct())
        user_ids = result.scalars().all()

        total_created = 0

        for user_id in user_ids:
            # Используем нашу асинхронную функцию из fridge_service.py
            expiring_product_ids = await get_expiring_product_ids(user_id)

            if not expiring_product_ids:
                continue

            # Получаем названия продуктов для красивого сообщения
            prod_res = await session.execute(
                select(Product.name).where(Product.id.in_(expiring_product_ids))
            )
            product_names = ", ".join(prod_res.scalars().all())

            # Проверяем, не создавали ли мы уже такое уведомление сегодня
            alert_query = select(Notification).where(
                Notification.user_id == user_id,
                Notification.title == "Внимание! Продукты скоро испортятся",
                func.date(Notification.created_at) == date.today(),
            )
            alert_res = await session.execute(alert_query)
            existing_alert = alert_res.scalar_one_or_none()

            # Если алерта сегодня не было — создаем
            if not existing_alert:
                new_alert = Notification(
                    user_id=user_id,
                    title="Внимание! Продукты скоро испортятся",
                    message=f"Срок годности истекает у: {product_names}. Скорее приготовьте что-нибудь!",
                )
                session.add(new_alert)
                total_created += 1

        await session.commit()
        return total_created
