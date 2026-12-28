import os
import re
import base64
import requests
from datetime import datetime
from typing import List, Optional

from dotenv import load_dotenv
from fastapi import APIRouter, BackgroundTasks, Depends, UploadFile, File, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from rapidfuzz import process, fuzz
from sqlalchemy import select
from sqlalchemy import select, delete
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

YANDEX_API_KEY = (os.getenv("YANDEX_API_KEY") or "").strip()
YANDEX_FOLDER_ID = (os.getenv("YANDEX_FOLDER_ID") or "").strip()
YANDEX_OCR_URL = "https://" + "ocr.api.cloud.yandex.net/ocr/v1/recognizeText"

router = APIRouter(prefix="/receipts", tags=["Чеки и покупки"])


# --- СХЕМЫ ДЛЯ ПОДТВЕРЖДЕНИЯ ЧЕКА ---
class ConfirmItem(BaseModel):
    product_id: Optional[int] = None
    raw_name: str = ""
    quantity: float
    price: float


class ConfirmReceiptRequest(BaseModel):
    store_name: str
    items: List[ConfirmItem]


# --- ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ OCR И ПАРСИНГА ---
def extract_text(image_bytes: bytes, mime_type: str = "image/jpeg") -> str:
    if not YANDEX_API_KEY or not YANDEX_FOLDER_ID:
        raise HTTPException(
            status_code=500,
            detail="Не заданы YANDEX_API_KEY или YANDEX_FOLDER_ID в .env",
        )

    encoded_image = base64.b64encode(image_bytes).decode("utf-8")
    headers = {
        "Authorization": f"Api-Key {YANDEX_API_KEY}",
        "x-folder-id": YANDEX_FOLDER_ID,
        "Content-Type": "application/json",
    }
    payload = {
        "mimeType": mime_type if mime_type in ["image/jpeg", "image/png"] else "image/jpeg",
        "languageCodes": ["ru", "en"],
        "model": "page",
        "content": encoded_image,
    }
    try:
        response = requests.post(
            YANDEX_OCR_URL, headers=headers, json=payload, timeout=(10, 60)
        )
        response.raise_for_status()
        result = response.json()
        return (
            result.get("result", {})
            .get("textAnnotation", {})
            .get("fullText", "")
        )
    except requests.exceptions.RequestException as e:
        error_detail = e.response.text if getattr(e, "response", None) is not None else str(e)
        raise HTTPException(
            status_code=502,
            detail=f"Ошибка Yandex Vision OCR: {error_detail}",
        )


def extract_store_name(raw_text: str) -> str:
    lines = [line.strip() for line in raw_text.replace("\\n", "\n").split("\n") if line.strip()]
    for line in lines[:5]:
        if any(
            k in line.upper()
            for k in [
                "ООО", "АО", "ИП", "ПАО", "МАГНИТ", "ПЯТЕРОЧКА",
                "ПЕРЕКРЕСТОК", "ЛЕНТА", "АШАН", "ВКУСВИЛЛ", "ДИКСИ", "ОКЕЙ"
            ]
        ):
            return line.strip('" ')
    return lines[1] if len(lines) > 1 else "Неизвестный магазин"


def get_word_stem(word: str) -> str:
    """Грубое отсечение окончаний для русских слов (ЯБЛОКИ -> ЯБЛОК, КУРИНОЕ -> КУРИН)."""
    w = word.lower()
    if len(w) <= 3:
        return w
    if len(w) > 5:
        return w[:-2]
    return w[:-1]


def match_product(clean_name: str, product_names: list, product_dict: dict):
    """Трехэтапный поиск товара из чека в базе продуктов."""
    if not product_names:
        return None, 0.0

    # Этап 1: Прямое нечеткое сравнение всей фразы
    best_full = process.extractOne(clean_name, product_names, scorer=fuzz.WRatio)
    if best_full and best_full[1] >= 72:
        return product_dict[best_full[0]], round(best_full[1], 2)

    words = [w for w in clean_name.split() if len(w) >= 3]
    if not words:
        return None, round(best_full[1], 2) if best_full else 0.0

    # Этап 2: Поиск по корню ПЕРВОГО главного слова в начале названия продукта из БД
    first_stem = get_word_stem(words[0])
    starts_with_candidates = [
        p_name for p_name in product_names if p_name.lower().startswith(first_stem)
    ]
    if starts_with_candidates:
        # Среди подходящих по первому слову выбираем наиболее близкий по остальным словам
        best_sub = process.extractOne(clean_name, starts_with_candidates, scorer=fuzz.WRatio)
        return product_dict[best_sub[0]], 85.0

    # Этап 3: Поиск по корню любого значимого слова из строки чека (если на 1-м месте бренд/вид)
    for w in words:
        stem = get_word_stem(w)
        if len(stem) < 4:
            continue
        contains_candidates = [
            p_name for p_name in product_names if stem in p_name.lower()
        ]
        if contains_candidates:
            best_sub = process.extractOne(clean_name, contains_candidates, scorer=fuzz.WRatio)
            return product_dict[best_sub[0]], 78.0

    return None, round(best_full[1], 2) if best_full else 0.0


async def parse_text(raw_text: str) -> list:
    async with session_factory() as session:
        result = await session.execute(select(Product))
        all_products = result.scalars().all()

    product_names = [p.name for p in all_products]
    product_dict = {p.name: p for p in all_products}

    lines = [
        line.strip()
        for line in raw_text.replace("\\n", "\n").split("\n")
        if line.strip()
    ]

    blacklist = {
        "ИТОГ", "ИТОГО", "НДС", "СУММА", "КАССИР", "СМЕНА", "КАССА",
        "КАРТА", "ТЕРМИНАЛ", "МЕРЧАНТ", "КЛИЕНТ", "ОПЛАТА", "ПОЛУЧЕНО",
        "СДАЧА", "ЧЕК", "ТАНДЕР", "МАГНИТ", "ПЯТЕРОЧКА", "АДРЕС",
        "КОМИССИЯ", "АВТОРИЗАЦИИ", "БАЛАНС", "НАЧИСЛЕНО", "ПРИХОД",
        "ДИРЕКТОР", "МАГАЗИН", "ПРОДАЖА", "БОНУС", "ВРЕМЯ", "ИНН",
        "РН", "ФН", "ФД", "ФП", "БЕЗНАЛИЧНЫМИ", "НАЛИЧНЫМИ",
        "СПАСИБО", "ПОКУПКУ", "ДОБРО", "ПОЖАЛОВАТЬ",
    }

    parsed_items = []
    used_price_indices = set()

    for i, line in enumerate(lines):
        if i in used_price_indices or line.startswith("="):
            continue

        if not re.search(r"[а-яА-ЯёЁa-zA-Z]{3,}", line):
            continue

        words_in_line = set(re.findall(r"[А-ЯЁA-Z]+", line.upper()))
        if words_in_line & blacklist:
            continue

        price = None
        quantity = 1.0
        for j in range(0, 3):
            idx = i + j
            if idx < len(lines) and idx not in used_price_indices:
                qty_price_match = re.search(
                    r"(\d+[.,]\d+)\s*(?:кг|г|гр|шт|л|мл)?\s*[xх*×]\s*(\d+[.,]\d{2})",
                    lines[idx],
                    flags=re.IGNORECASE,
                )
                if qty_price_match:
                    quantity = float(qty_price_match.group(1).replace(",", "."))
                    price = float(qty_price_match.group(2).replace(",", "."))
                    used_price_indices.add(idx)
                    if idx + 1 < len(lines) and lines[idx + 1].startswith("="):
                        used_price_indices.add(idx + 1)
                    break

                prices = re.findall(r"\b(\d+[.,]\d{2})\b", lines[idx])
                if prices:
                    price = float(prices[-1].replace(",", "."))
                    used_price_indices.add(idx)
                    break

        if price is None:
            continue

        # Чистим название от порядкового номера, веса, объема, категорий яиц (С0, С1, С2) и лишних символов
        clean_name = re.sub(r"^\d+[.)]\s*", "", line)
        clean_name = re.sub(
            r"\b\d+[.,]?\d*\s*(кг|г|гр|шт|л|мл|п/уп|пл/б|к/кор|%)\b",
            " ",
            clean_name,
            flags=re.IGNORECASE,
        )
        clean_name = re.sub(r"\b[сc][012в]\b", " ", clean_name, flags=re.IGNORECASE)
        clean_name = re.sub(r"[^а-яА-ЯёЁa-zA-Z\s]", " ", clean_name)
        clean_name = " ".join(clean_name.split())

        if len(clean_name) < 3:
            continue

        matched_product, confidence = match_product(clean_name, product_names, product_dict)

        parsed_items.append(
            {
                "raw_name": line,
                "clean_name": clean_name,
                "name": matched_product.name if matched_product else clean_name,
                "matched_name": matched_product.name if matched_product else None,
                "product_id": matched_product.id if matched_product else None,
                "quantity": quantity,
                "price": price,
                "confidence": confidence,
            }
        )

    return parsed_items

# --- ЭНДПОИНТЫ: СКАНИРОВАНИЕ И СОХРАНЕНИЕ ---
@router.post("/scan")
async def scan_receipt(file: UploadFile = File(...)):
    image_bytes = await file.read()
    raw_text = extract_text(image_bytes, mime_type=file.content_type or "image/jpeg")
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

@router.delete("/{receipt_id}")
async def delete_receipt(
    receipt_id: int, current_user: User = Depends(get_current_user)
):
    """Удаляет конкретный чек (и все его позиции благодаря каскаду) текущего пользователя."""
    async with session_factory() as session:
        query = select(Receipt).where(
            Receipt.id == receipt_id,
            Receipt.user_id == current_user.id,
        )
        result = await session.execute(query)
        receipt = result.scalar_one_or_none()
        if not receipt:
            raise HTTPException(status_code=404, detail="Чек не найден")

        await session.delete(receipt)
        await session.commit()
        return {"status": "success", "message": "Чек удален"}

@router.delete("")
async def clear_all_receipts(current_user: User = Depends(get_current_user)):
    """Удаляет всю историю чеков текущего пользователя."""
    async with session_factory() as session:
        # Сначала удаляем позиции чеков пользователя (на случай, если в БД нет ON DELETE CASCADE)
        user_receipts_subq = select(Receipt.id).where(Receipt.user_id == current_user.id)
        await session.execute(
            delete(ReceiptItem).where(ReceiptItem.receipt_id.in_(user_receipts_subq))
        )

        result = await session.execute(
            delete(Receipt).where(Receipt.user_id == current_user.id)
        )
        await session.commit()
        return {
            "status": "success",
            "message": "История чеков очищена",
            "deleted_count": result.rowcount,
        }
