from datetime import date, timedelta
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload

from app.api.auth_router import get_current_user
from app.core.database import session_factory
from app.models import UserFridge, Product, User
from app.schemas import FridgeItemAdd, FridgeItemResponse

router = APIRouter(prefix="/fridge", tags=["Холодильник"])


@router.get("", response_model=List[FridgeItemResponse])
async def get_user_fridge(current_user: User = Depends(get_current_user)):
    async with session_factory() as session:
        query = (
            select(UserFridge)
            .where(UserFridge.user_id == current_user.id)
            .options(selectinload(UserFridge.product))
        )
        result = await session.execute(query)
        return result.scalars().all()


@router.post("", response_model=FridgeItemResponse)
async def add_to_fridge(
    item: FridgeItemAdd, current_user: User = Depends(get_current_user)
):
    async with session_factory() as session:
        product = await session.get(Product, item.product_id)
        if not product:
            raise HTTPException(status_code=404, detail="Продукт не найден в базе")

        new_item = UserFridge(
            user_id=current_user.id,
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
        return result.scalars().all()
