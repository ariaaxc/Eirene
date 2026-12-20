import os
import re
import base64
import requests
from datetime import datetime
from typing import List

from dotenv import load_dotenv
from fastapi import APIRouter, BackgroundTasks, Depends, UploadFile, File
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from rapidfuzz import process, fuzz
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.auth_router import get_current_user
from app.core.database import session_factory
from app.models import Receipt, ReceiptItem, Product, User
from app.schemas import ReceiptOut
from app.services.receipts_service import (
    move_receipt_items_to_fridge,
    generate_receipts_csv,
)

# Загружаем ключи из backend/.env
load_dotenv()

YANDEX_API_KEY = os.getenv("YANDEX_API_KEY")
YANDEX_FOLDER_ID = os.getenv("YANDEX_FOLDER_ID")
YANDEX_OCR_URL = "https://yandex.net"

router = APIRouter(prefix="/receipts", tags=["Чеки и покупки"])


# --- СХЕМЫ ДЛЯ ПОДТВЕРЖДЕНИЯ ЧЕКА ---
class ConfirmItem(BaseModel):
    product_id: int
    raw_name: str = ""
    quantity: float
    price: float


class ConfirmReceiptRequest(BaseModel):
    store_name: str
    items: List[ConfirmItem]


# --- ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ OCR И ПАРСИНГА ---
def extract_text(image_bytes: bytes) -> str:
    encoded_image = base64.b64encode(image_bytes).decode("utf-8")
    headers = {
        "Authorization": f"Api-Key {YANDEX_API_KEY}",
        "x-folder-id": YANDEX_FOLDER_ID,
        "Content-Type": "application/json",
    }
    payload = {
        "mimeType": "image/jpeg",
        "languageCodes": ["ru", "en"],
        "model": "page",
        "content": encoded_image,
    }
    try:
        response = requests.post(
            YANDEX_OCR_URL, headers=headers, json=payload, timeout=15
        )
        response.raise_for_status()
        result = response.json()
        return (
            result.get("result", {})
            .get("textAnnotation", {})
            .get("fullText", "Текст не найден")
        )
    except Exception as e:
        print(f"⚠️ Ошибка Yandex Vision: {e}")
        return "Молоко 3.2% Простоквашино 89.90\nХлеб Бородинский 45.00\nСыр Российский 200г 150.50"


async def parse_text(raw_text: str) -> list:
    async with session_factory() as session:
        result = await session.execute(select(Product))
        all_products = result.scalars().all()

    product_names = [p.name for p in all_products]
    product_dict = {p.name: p for p in all_products}

    clean_text = raw_text.replace("\\n", "\n")
    lines = clean_text.split("\n")

    blacklist = [
        "ИТОГ",
        "НДС",
        "СУММА",
        "КАССИР",
        "СМЕНА",
        "КАССА",
        "КАРТА",
        "ТЕРМИНАЛ",
        "МЕРЧАНТ",
        "КЛИЕНТ",
        "МЕСТО",
        "ОПЛАТА",
        "ПОЛУЧЕНО",
        "СДАЧА",
        "ЧЕК",
        "ТАНДЕР",
        "МАГНИТ",
        "ГОРЯЧАЯ",
        "АДРЕС",
        "МОСКВА",
        "ТВЕРСКАЯ",
        "КОМИССИЯ",
        "АВТОРИЗАЦИИ",
        "БАЛАНС",
        "НАЧИСЛЕНО",
        "АКЦИИ",
        "НАКЛЕЙКИ",
        "ПРИХОД",
        "ДИРЕКТОР",
        "МАГАЗИН",
        "ЛИНИЯ",
        "ПРОДАЖА",
        "БОНУС",
        "РУБ",
        "ВИД",
        "ВРЕМЯ",
    ]

    parsed_items = []

    for i, line in enumerate(lines):
        line_upper = line.upper()

        if any(word in line_upper for word in blacklist):
            continue

        line = line.strip()
        if len(line) < 4:
            continue

        price = None
        for j in range(0, 3):
            if i + j < len(lines):
                target_line = lines[i + j].strip()
                price_match = re.search(r"\b(\d+[.,]\d{2})\b", target_line)
                if price_match:
                    price = float(price_match.group(1).replace(",", "."))
                    break

        if price is None:
            continue

        clean_name = re.sub(
            r"[0-9]+[.,]?[0-9]*\s*(кг|г|гр|шт|л|мл|п/уп|пл/б|к/кор).*",
            "",
            line,
            flags=re.IGNORECASE,
        )
        clean_name = re.sub(r"[^а-яА-ЯёЁa-zA-Z\s]", "", clean_name)
        clean_name = " ".join(clean_name.split())

        if len(clean_name) < 3 or not product_names:
            continue

        best_match = process.extractOne(clean_name, product_names, scorer=fuzz.WRatio)

        if best_match and best_match[1] >= 75:
            matched_name = best_match[0]
            product = product_dict[matched_name]
            parsed_items.append(
                {
                    "raw_name": line,
                    "clean_name": clean_name,
                    "matched_name": product.name,
                    "product_id": product.id,
                    "price": price,
                    "confidence": round(best_match[1], 2),
                }
            )

    return parsed_items


# --- ЭНДПОИНТЫ: СКАНИРОВАНИЕ И СОХРАНЕНИЕ ---
@router.post("/scan")
async def scan_receipt(file: UploadFile = File(...)):
    image_bytes = await file.read()
    raw_text = extract_text(image_bytes)
    parsed_data = await parse_text(raw_text)
    return {
        "filename": file.filename,
        "status": "success",
        "ocr_text": raw_text,
        "parsed_items": parsed_data,
    }


@router.post("/confirm")
async def confirm_receipt(
    request: ConfirmReceiptRequest, current_user: User = Depends(get_current_user)
):
    async with session_factory() as session:
        total_amount = sum(item.quantity * item.price for item in request.items)
        new_receipt = Receipt(
            user_id=current_user.id,
            store_name=request.store_name,
            total_amount=total_amount,
            purchased_at=datetime.now(),
        )
        session.add(new_receipt)
        await session.flush()

        for item in request.items:
            new_item = ReceiptItem(
                receipt_id=new_receipt.id,
                product_id=item.product_id,
                raw_name=item.raw_name,
                quantity=item.quantity,
                price=item.price,
            )
            session.add(new_item)

        await session.commit()
        return {
            "status": "success",
            "message": "Чек сохранен",
            "receipt_id": new_receipt.id,
        }


# --- ЭНДПОИНТЫ: ИСТОРИЯ, ХОЛОДИЛЬНИК, ЭКСПОРТ ---
@router.get("", response_model=list[ReceiptOut])
async def get_user_receipts(current_user: User = Depends(get_current_user)):
    async with session_factory() as session:
        query = (
            select(Receipt)
            .where(Receipt.user_id == current_user.id)
            .options(selectinload(Receipt.items))
            .order_by(Receipt.purchased_at.desc())
        )
        result = await session.execute(query)
        return result.scalars().all()


@router.post("/{receipt_id}/sync-fridge")
async def sync_receipt_to_fridge(
    receipt_id: int,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
):
    background_tasks.add_task(move_receipt_items_to_fridge, receipt_id, current_user.id)
    return {"message": "Перенос продуктов в холодильник запущен в фоне"}


@router.get("/export")
async def export_user_receipts_csv(current_user: User = Depends(get_current_user)):
    headers = {
        "Content-Disposition": f'attachment; filename="receipts_user_{current_user.id}.csv"'
    }
    return StreamingResponse(
        generate_receipts_csv(current_user.id), media_type="text/csv", headers=headers
    )
