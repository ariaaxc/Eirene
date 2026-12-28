from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, func, and_

from app.api.auth_router import get_current_user
from app.core.database import session_factory
from app.models import Recipe, RecipeIngredient, Product, UserFridge, User
from app.schemas import RecipeOut, WhatToCookOut

router = APIRouter(prefix="/recipes", tags=["Рецепты"])


async def _attach_ingredients(session, recipes: list[Recipe]) -> list[dict]:
    """Подтягивает ингредиенты с названиями продуктов и граммовкой для списка рецептов."""
    if not recipes:
        return []

    recipe_ids = [r.id for r in recipes]
    ing_query = (
        select(
            RecipeIngredient.recipe_id,
            RecipeIngredient.product_id,
            Product.name,
            RecipeIngredient.quantity,
        )
        .join(Product, Product.id == RecipeIngredient.product_id)
        .where(RecipeIngredient.recipe_id.in_(recipe_ids))
    )
    ing_result = await session.execute(ing_query)

    ingredients_by_recipe: dict[int, list[dict]] = {r_id: [] for r_id in recipe_ids}
    for row in ing_result.all():
        ingredients_by_recipe[row.recipe_id].append(
            {
                "product_id": row.product_id,
                "name": row.name,
                "quantity": float(row.quantity),
            }
        )

    return [
        {
            "id": r.id,
            "name": r.name,
            "instructions": r.instructions,
            "calories": float(r.calories) if r.calories is not None else None,
            "ingredients": ingredients_by_recipe.get(r.id, []),
        }
        for r in recipes
    ]


@router.get("", response_model=list[RecipeOut])
async def get_recipes(skip: int = 0, limit: int = 20):
    async with session_factory() as session:
        query = select(Recipe).order_by(Recipe.id.asc()).offset(skip).limit(limit)
        result = await session.execute(query)
        recipes = result.scalars().all()
        return await _attach_ingredients(session, recipes)


@router.get("/what-to-cook", response_model=list[WhatToCookOut])
async def get_what_to_cook(
    only_ready: bool = False, current_user: User = Depends(get_current_user)
):
    async with session_factory() as session:
        total_cnt = func.count(RecipeIngredient.product_id)
        avail_cnt = func.count(UserFridge.id)
        earliest_exp = func.min(UserFridge.expiration_date)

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
            query = query.having(total_cnt == avail_cnt)

        result = await session.execute(query)
        return result.all()


@router.get("/{recipe_id}", response_model=RecipeOut)
async def get_recipe_by_id(recipe_id: int):
    async with session_factory() as session:
        recipe = await session.get(Recipe, recipe_id)
        if not recipe:
            raise HTTPException(status_code=404, detail="Рецепт не найден")
        items = await _attach_ingredients(session, [recipe])
        return items[0]
