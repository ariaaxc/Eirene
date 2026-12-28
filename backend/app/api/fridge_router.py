from datetime import date, timedelta
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import selectinload
from sqlalchemy import select, func, delete


from app.api.auth_router import get_current_user
from app.core.database import session_factory
from app.models import UserFridge, Product, User
from app.schemas import FridgeItemAdd, FridgeItemResponse

router = APIRouter(prefix="/fridge", tags=["Холодильник"])


UNIT_MULTIPLIERS = {"г": 1.0, "кг": 1000.0, "шт": 100.0}

def _format_fridge_items(items: List[UserFridge]) -> List[dict]:
    formatted = []
    for row in items:
        u = (getattr(row, "unit", "г") or "г").lower().strip()
        divisor = UNIT_MULTIPLIERS.get(u, 1.0)
        formatted.append(
            {
                "id": row.id,
                "quantity": round(float(row.quantity) / divisor, 2),
                "unit": u,
                "added_date": row.added_date,
                "expiration_date": row.expiration_date,
                "product": row.product,
            }
        )
    return formatted

@router.get("", response_model=List[FridgeItemResponse])
async def get_user_fridge(current_user: User = Depends(get_current_user)):
    async with session_factory() as session:
        query = (
            select(UserFridge)
            .where(UserFridge.user_id == current_user.id)
            .options(selectinload(UserFridge.product))
        )
        result = await session.execute(query)
        items = result.scalars().all()
        return _format_fridge_items(items)


@router.post("", response_model=FridgeItemResponse)
async def add_to_fridge(
    item: FridgeItemAdd, current_user: User = Depends(get_current_user)
):
    async with session_factory() as session:
        product = await session.get(Product, item.product_id)
        if not product:
            raise HTTPException(status_code=404, detail="Продукт не найден в базе")

        unit_clean = (item.unit or "г").lower().strip()
        if unit_clean not in UNIT_MULTIPLIERS:
            unit_clean = "г"
        final_grams = item.quantity * UNIT_MULTIPLIERS[unit_clean]

        exp_date = item.expiration_date
        if exp_date is None and product.shelf_life_days:
            exp_date = item.added_date + timedelta(days=product.shelf_life_days)

        new_item = UserFridge(
            user_id=current_user.id,
            product_id=item.product_id,
            quantity=final_grams,
            unit=unit_clean,
            added_date=item.added_date,
            expiration_date=exp_date,
        )
        session.add(new_item)
        await session.commit()

        query = (
            select(UserFridge)
            .where(UserFridge.id == new_item.id)
            .options(selectinload(UserFridge.product))
        )
        result = await session.execute(query)
        created_item = result.scalar_one()
        return _format_fridge_items([created_item])[0]



@router.delete("/{id}")
async def delete_from_fridge(id: int, current_user: User = Depends(get_current_user)):
    async with session_factory() as session:
        item = await session.get(UserFridge, id)
        if not item or item.user_id != current_user.id:
            raise HTTPException(status_code=404, detail="Запись не найдена")

        await session.delete(item)
        await session.commit()
        return {"message": "Продукт удален из холодильника"}


@router.get("/volume")
async def get_fridge_volume(current_user: User = Depends(get_current_user)):
    TOTAL_LIMIT = 10000.0
    async with session_factory() as session:
        query = select(func.sum(UserFridge.quantity)).where(
            UserFridge.user_id == current_user.id
        )
        result = await session.execute(query)
        total_weight = result.scalar() or 0.0

        percentage = min(round((float(total_weight) / TOTAL_LIMIT) * 100, 2), 100.0)
        return {"total_weight": float(total_weight), "fill_percentage": percentage}


@router.get("/expiring", response_model=List[FridgeItemResponse])
async def get_expiring_products(current_user: User = Depends(get_current_user)):
    warning_date = date.today() + timedelta(days=2)
    async with session_factory() as session:
        query = (
            select(UserFridge)
            .where(
                UserFridge.user_id == current_user.id,
                UserFridge.expiration_date.is_not(None),
                UserFridge.expiration_date <= warning_date,
            )
            .options(selectinload(UserFridge.product))
        )
        result = await session.execute(query)
        items = result.scalars().all()
        return _format_fridge_items(items)


@router.delete("")
async def clear_fridge(current_user: User = Depends(get_current_user)):
    """Удаляет абсолютно все продукты из холодильника текущего пользователя."""
    async with session_factory() as session:
        query = delete(UserFridge).where(UserFridge.user_id == current_user.id)
        result = await session.execute(query)
        await session.commit()
        return {
            "status": "success",
            "message": "Холодильник полностью очищен",
            "deleted_count": result.rowcount,
        }


@router.delete("/expired/all")
async def delete_expired_products(current_user: User = Depends(get_current_user)):
    """Удаляет только просроченные продукты (где expiration_date < сегодня)."""
    async with session_factory() as session:
        query = delete(UserFridge).where(
            UserFridge.user_id == current_user.id,
            UserFridge.expiration_date.is_not(None),
            UserFridge.expiration_date < date.today(),
        )
        result = await session.execute(query)
        await session.commit()
        return {
            "status": "success",
            "message": "Просроченные продукты удалены",
            "deleted_count": result.rowcount,
        }
