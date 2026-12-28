from datetime import datetime, date
from typing import List, Optional
from pydantic import BaseModel, ConfigDict

# --- ПОЛЬЗОВАТЕЛИ И АВТОРИЗАЦИЯ ---


class UserCreate(BaseModel):
    username: str
    email: str
    password: str


class UserOut(BaseModel):
    id: int
    username: str
    email: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class TokenData(BaseModel):
    user_id: Optional[int] = None


# --- РЕЦЕПТЫ ---


class RecipeIngredientOut(BaseModel):
    product_id: int
    name: str
    quantity: float

class RecipeOut(BaseModel):
    id: int
    name: str
    instructions: str
    calories: Optional[float] = None
    ingredients: list[RecipeIngredientOut] = []

    class Config:
        from_attributes = True


class WhatToCookOut(BaseModel):
    id: int
    name: str
    instructions: str
    calories: float | None = None
    total_ingredients: int
    available_ingredients: int
    earliest_expiration: date | None = None


# --- ДНЕВНИК ПИТАНИЯ ---


class MealLogCreate(BaseModel):
    product_id: int
    quantity: float
    unit: str = "г"
    meal_type: str



class MealLogOut(BaseModel):
    id: int
    user_id: int
    product_id: int
    quantity: float
    meal_type: str
    eaten_at: datetime
    total_calories: float = 0.0
    total_proteins: float = 0.0
    total_fats: float = 0.0
    total_carbs: float = 0.0


# --- ЧЕКИ И ПОКУПКИ ---


class ReceiptItemOut(BaseModel):
    id: int
    product_id: int | None = None
    raw_name: str
    quantity: float
    price: float


class ReceiptOut(BaseModel):
    id: int
    user_id: int
    total_amount: float
    store_name: str | None = None
    purchased_at: datetime
    items: list[ReceiptItemOut] = []


# --- РАЦИОН И КБЖУ ---


class RationTargetCreate(BaseModel):
    target_calories: float
    target_proteins: float
    target_fats: float
    target_carbs: float


class RationItemOut(BaseModel):
    product_id: int
    name: str
    grams: float
    calories: float
    proteins: float
    fats: float
    carbs: float


class RationOut(BaseModel):
    target_calories: float
    eaten_today: float
    remaining_deficit: float
    ration_calories: float
    recipes: list[str]


# --- ГОЛОСОВОЙ ВВОД И ПАРСИНГ ---


class VoiceParseRequest(BaseModel):
    text: str


class VoiceParsedItemOut(BaseModel):
    product_id: int
    name: str
    grams: float
    unit: str
    expiration_date: Optional[date] = None


class VoiceParseOut(BaseModel):
    user_id: int
    raw_text: str
    items: list[VoiceParsedItemOut]



# --- ХОЛОДИЛЬНИК И ПРОДУКТЫ (ЧАСТЬ ПОДРУГИ) ---


class ProductShort(BaseModel):
    id: int
    name: str
    category: str
    calories: float
    proteins: float
    fats: float
    carbs: float

    model_config = ConfigDict(from_attributes=True)


class FridgeItemAdd(BaseModel):
    product_id: int
    quantity: float
    unit: str = "г"
    added_date: date = date.today()
    expiration_date: Optional[date] = None


class FridgeItemResponse(BaseModel):
    id: int
    quantity: float
    unit: str = "г"
    added_date: date
    expiration_date: Optional[date] = None
    product: Optional[ProductShort] = None

    model_config = ConfigDict(from_attributes=True)


class AlternativeProduct(BaseModel):
    id: int
    name: str
    calories: float
    health_score: Optional[int] = None

    model_config = ConfigDict(from_attributes=True)


class AlternativesResponse(BaseModel):
    original_product: str
    category: str
    alternatives: List[AlternativeProduct]


# --- УВЕДОМЛЕНИЯ (ЧАСТЬ ПОДРУГИ) ---


class NotificationSettingsUpdate(BaseModel):
    push_enabled: bool = True
    expiry_alerts: bool = True
    telegram_alerts: bool = False


class NotificationResponse(BaseModel):
    id: int
    title: str
    message: str
    is_read: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
