from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, func, and_, text
from sqlalchemy.orm import selectinload

from app.api.auth_router import get_current_user
from app.core.database import session_factory
from app.models import Recipe, RecipeIngredient, UserFridge, Product, User
from app.schemas import RecipeOut, WhatToCookOut

router = APIRouter(prefix="/recipes", tags=["Каталог рецептов"])


@router.get("", response_model=list[RecipeOut])
async def get_recipes_catalog(page: int = 1, limit: int = 10):
    async with session_factory() as session:
        query = (
            select(Recipe)
            .options(selectinload(Recipe.ingredients))
            .offset((page - 1) * limit)
            .limit(limit)
        )
        result = await session.execute(query)
        return result.scalars().all()


@router.get("/what-to-cook", response_model=list[WhatToCookOut])
async def get_what_to_cook(
    only_ready: bool = False, current_user: User = Depends(get_current_user)
):
    async with session_factory() as session:
        total_cnt = func.count(RecipeIngredient.product_id)
        avail_cnt = func.count(UserFridge.id)

        exp_date = func.date_add(
            UserFridge.added_date, text("INTERVAL products.shelf_life_days DAY")
        )
        earliest_exp = func.min(exp_date)

        has_product = and_(
            UserFridge.product_id == RecipeIngredient.product_id,
            UserFridge.user_id == current_user.id,
            UserFridge.quantity >= RecipeIngredient.quantity,
        )

        query = (
            select(
                Recipe.id,
                Recipe.name,
                Recipe.instructions,
                Recipe.calories,
                total_cnt.label("total_ingredients"),
                avail_cnt.label("available_ingredients"),
                earliest_exp.label("earliest_expiration"),
            )
            .join(RecipeIngredient, Recipe.id == RecipeIngredient.recipe_id)
            .join(Product, Product.id == RecipeIngredient.product_id)
            .outerjoin(UserFridge, has_product)
            .group_by(Recipe.id)
            .order_by(avail_cnt.desc(), earliest_exp.is_(None), earliest_exp.asc())
        )

        if only_ready:
            query = query.having(and_(total_cnt == avail_cnt))

        result = await session.execute(query)
        return result.all()


@router.get("/{recipe_id}", response_model=RecipeOut)
async def get_recipe_detail(recipe_id: int):
    async with session_factory() as session:
        query = (
            select(Recipe)
            .where(Recipe.id == recipe_id)
            .options(selectinload(Recipe.ingredients))
        )
        result = await session.execute(query)
        recipe = result.scalar_one_or_none()

        if not recipe:
            raise HTTPException(status_code=404, detail="Рецепт не найден")
        return recipe
