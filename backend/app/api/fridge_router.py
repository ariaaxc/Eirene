from datetime import date, timedelta
from typing import List
from fastapi import APIRouter, HTTPException
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload

from app.core.database import session_factory
from app.models import UserFridge, Product
from app.schemas import FridgeItemAdd, FridgeItemResponse

router = APIRouter(prefix="/fridge", tags=["Холодильник"])

@router.get("/{user_id}", response_model=List[FridgeItemResponse])
async def get_user_fridge(user_id: int):
    async with session_factory() as session:
        query = (
            select(UserFridge)
            .where(UserFridge.user_id == user_id)
            .options(selectinload(UserFridge.product))
        )
        result = await session.execute(query)
        return result.scalars().all()

@router.post("", response_model=FridgeItemResponse)
async def add_to_fridge(user_id: int, item: FridgeItemAdd):
    async with session_factory() as session:
        product = await session.get(Product, item.product_id)
        if not product:
            raise HTTPException(status_code=404, detail="Продукт не найден в базе")

        new_item = UserFridge(
            user_id=user_id,
            product_id=item.product_id,
            quantity=item.quantity,
            added_date=item.added_date,
            expiration_date=item.expiration_date,
        )
        session.add(new_item)
        await session.commit()
        await session.refresh(new_item)
        return new_item

@router.delete("/{id}")
async def delete_from_fridge(id: int):
    async with session_factory() as session:
        item = await session.get(UserFridge, id)
        if not item:
            raise HTTPException(status_code=404, detail="Запись не найдена")

        await session.delete(item)
        await session.commit()
        return {"message": "Продукт удален из холодильника"}

@router.get("/{user_id}/volume")
async def get_fridge_volume(user_id: int):
    TOTAL_LIMIT = 10000.0
    async with session_factory() as session:
        query = select(func.sum(UserFridge.quantity)).where(UserFridge.user_id == user_id)
        result = await session.execute(query)
        total_weight = result.scalar() or 0.0

        percentage = min(round((float(total_weight) / TOTAL_LIMIT) * 100, 2), 100.0)
        return {"total_weight": float(total_weight), "fill_percentage": percentage}

@router.get("/{user_id}/expiring", response_model=List[FridgeItemResponse])
async def get_expiring_products(user_id: int):
    warning_date = date.today() + timedelta(days=2)
    async with session_factory() as session:
        query = (
            select(UserFridge)
            .where(
                UserFridge.user_id == user_id,
                UserFridge.expiration_date.is_not(None),
                UserFridge.expiration_date <= warning_date,
            )
            .options(selectinload(UserFridge.product))
        )
        result = await session.execute(query)
        return result.scalars().all()
