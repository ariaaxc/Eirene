from typing import List
from fastapi import APIRouter, Query, HTTPException
from sqlalchemy import select, or_

from app.core.database import session_factory
from app.models import Product
from app.schemas import ProductShort, AlternativesResponse

router = APIRouter(prefix="/products", tags=["Справочник продуктов"])


@router.get("", response_model=List[ProductShort])
async def search_products(
    query: str = Query("", description="Поиск по названию для автокомплита"),
    limit: int = 20,
):
    async with session_factory() as session:
        stmt = select(Product).where(Product.name.ilike(f"%{query}%")).limit(limit)
        result = await session.execute(stmt)
        return result.scalars().all()


@router.get("/{product_id}/alternatives", response_model=AlternativesResponse)
async def get_healthy_alternatives(product_id: int):
    async with session_factory() as session:
        product = await session.get(Product, product_id)
        if not product:
            raise HTTPException(status_code=404, detail="Продукт не найден")

        stmt = (
            select(Product)
            .where(
                Product.category == product.category,
                Product.id != product.id,
                or_(
                    Product.calories < product.calories,
                    Product.health_score > product.health_score,
                ),
            )
            .order_by(Product.calories.asc())
            .limit(5)
        )
        result = await session.execute(stmt)
        alternatives = result.scalars().all()

        return {
            "original_product": product.name,
            "category": product.category,
            "alternatives": alternatives,
        }
