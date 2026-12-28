import os
import re
import requests
from datetime import date, timedelta
from decimal import Decimal
from typing import List, Optional

import pymorphy3
from dotenv import load_dotenv
from fastapi import HTTPException
from rapidfuzz import process, fuzz
from sqlalchemy import select

from app.core.database import session_factory
from app.models import Product, UserFridge
from app.schemas import VoiceParseOut, VoiceParsedItemOut

load_dotenv()

YANDEX_API_KEY = (os.getenv("YANDEX_API_KEY") or "").strip()
YANDEX_FOLDER_ID = (os.getenv("YANDEX_FOLDER_ID") or "").strip()
YANDEX_STT_URL = "https://" + "stt.api.cloud.yandex.net/speech/v1/stt:recognize"

morph = pymorphy3.MorphAnalyzer()

UNIT_NORMALIZE_MAP = {
    "г": ("г", 1.0),
    "гр": ("г", 1.0),
    "грамм": ("г", 1.0),
    "кг": ("кг", 1.0),
    "килограмм": ("кг", 1.0),
    "л": ("кг", 1.0),
    "литр": ("кг", 1.0),
    "мл": ("г", 1.0),
    "миллилитр": ("г", 1.0),
    "шт": ("шт", 1.0),
    "штука": ("шт", 1.0),
    "упаковка": ("шт", 1.0),
    "пачка": ("шт", 1.0),
    "банка": ("шт", 1.0),
    "бутылка": ("шт", 1.0),
    "коробка": ("шт", 1.0),
    "буханка": ("шт", 1.0),
    "батон": ("шт", 1.0),
    "пучок": ("шт", 1.0),
    "головка": ("шт", 1.0),
    "зубчик": ("шт", 1.0),
    "стакан": ("г", 200.0),
    "ложка": ("г", 15.0),
}

SAVE_MULTIPLIERS = {
    "г": 1.0,
    "кг": 1000.0,
    "шт": 100.0,
}

WORD_NUMBERS = {
    "полкило": (0.5, "кг"),
    "полкилограмма": (0.5, "кг"),
    "поллитра": (0.5, "кг"),
    "пол-литра": (0.5, "кг"),
    "полтора": (1.5, "шт"),
    "полторы": (1.5, "шт"),
    "четверть": (250.0, "г"),
    "полдесятка": (5.0, "шт"),
    "десяток": (10.0, "шт"),
    "десятка": (10.0, "шт"),
    "дюжина": (12.0, "шт"),
    "дюжину": (12.0, "шт"),
    "пара": (2.0, "шт"),
    "пару": (2.0, "шт"),
    "один": (1.0, "шт"),
    "одна": (1.0, "шт"),
    "одно": (1.0, "шт"),
    "одну": (1.0, "шт"),
    "два": (2.0, "шт"),
    "две": (2.0, "шт"),
    "три": (3.0, "шт"),
    "четыре": (4.0, "шт"),
    "пять": (5.0, "шт"),
    "шесть": (6.0, "шт"),
    "семь": (7.0, "шт"),
    "восемь": (8.0, "шт"),
    "девять": (9.0, "шт"),
    "десять": (10.0, "шт"),
    "сто": (100.0, "г"),
    "двести": (200.0, "г"),
    "триста": (300.0, "г"),
    "четыреста": (400.0, "г"),
    "пятьсот": (500.0, "г"),
}

MONTHS_MAP = {
    "январь": 1, "января": 1,
    "февраль": 2, "февраля": 2,
    "март": 3, "марта": 3,
    "апрель": 4, "апреля": 4,
    "май": 5, "мая": 5,
    "июнь": 6, "июня": 6,
    "июль": 7, "июля": 7,
    "август": 8, "августа": 8,
    "сентябрь": 9, "сентября": 9,
    "октябрь": 10, "октября": 10,
    "ноябрь": 11, "ноября": 11,
    "декабрь": 12, "декабря": 12,
}

STOP_WORDS = {
    "купить", "купил", "купила", "добавить", "добавь", "положить", "положи",
    "холодильник", "в", "на", "еще", "ещё", "также", "потом", "затем",
    "пожалуйста", "мне", "нужно", "надо", "взять", "взял", "взяла",
    "годен", "годны", "сроком", "до", "числа"
}

def recognize_speech_yandex(audio_bytes: bytes, content_type: str = "") -> str:
    if not YANDEX_API_KEY or not YANDEX_FOLDER_ID:
        raise HTTPException(
            status_code=500,
            detail="Не заданы YANDEX_API_KEY или YANDEX_FOLDER_ID в .env",
        )

    audio_format = "oggopus"
    if "wav" in content_type or "pcm" in content_type:
        audio_format = "lpcm"
    elif "mp3" in content_type or "mpeg" in content_type:
        audio_format = "mp3"

    headers = {"Authorization": f"Api-Key {YANDEX_API_KEY}"}
    params = {"folderId": YANDEX_FOLDER_ID, "lang": "ru-RU", "format": audio_format}

    try:
        response = requests.post(
            YANDEX_STT_URL,
            headers=headers,
            params=params,
            data=audio_bytes,
            timeout=(10, 30),
        )
        response.raise_for_status()
        return response.json().get("result", "").strip()
    except requests.exceptions.RequestException as e:
        error_detail = e.response.text if getattr(e, "response", None) is not None else str(e)
        raise HTTPException(
            status_code=502,
            detail=f"Ошибка Yandex SpeechKit STT: {error_detail}",
        )

def normalize_word(word: str) -> str:
    parsed = morph.parse(word.lower())
    return parsed[0].normal_form if parsed else word.lower()

def normalize_phrase(text: str) -> str:
    words = re.findall(r"[а-яёa-z]+", text.lower())
    return " ".join(normalize_word(w) for w in words)

def get_word_stem(word: str) -> str:
    w = normalize_word(word)
    if len(w) <= 3:
        return w
    return w[:-2] if len(w) > 5 else w[:-1]

def split_into_segments(text: str) -> List[str]:
    prepared = re.sub(
        r"\s+(?:и|а\s+также|а\s+ещ[её]|ещ[её]|плюс|потом|затем)\s+",
        ", ",
        text.lower(),
    )
    return [s.strip() for s in re.split(r"[,;.\n]+", prepared) if s.strip()]

def extract_expiration_date(segment: str) -> tuple[Optional[date], str]:
    text = segment.lower()
    today = date.today()

    if re.search(r"\b(?:до\s+)?послезавтра\b", text):
        text = re.sub(r"\b(?:годен\s+)?(?:до\s+)?послезавтра\b", " ", text)
        return today + timedelta(days=2), text
    if re.search(r"\b(?:до\s+)?завтра\b", text):
        text = re.sub(r"\b(?:годен\s+)?(?:до\s+)?завтра\b", " ", text)
        return today + timedelta(days=1), text
    if re.search(r"\b(?:до\s+)?сегодня\b", text):
        text = re.sub(r"\b(?:годен\s+)?(?:до\s+)?сегодня\b", " ", text)
        return today, text

    week_match = re.search(
        r"\b(?:на|через)\s+(?:(\d+|одну|две|три|четыре)\s+)?недел[юиь]\b", text
    )
    if week_match:
        raw_w = week_match.group(1)
        weeks = 1
        if raw_w:
            if raw_w.isdigit():
                weeks = int(raw_w)
            elif raw_w in WORD_NUMBERS:
                weeks = int(WORD_NUMBERS[raw_w][0])
        text = text.replace(week_match.group(0), " ", 1)
        return today + timedelta(weeks=weeks), text

    days_match = re.search(
        r"\b(?:на|через)\s+(\d+|один|два|две|три|четыре|пять|шесть|семь|десять)\s+(?:день|дня|дней)\b",
        text,
    )
    if days_match:
        raw_d = days_match.group(1)
        days = int(raw_d) if raw_d.isdigit() else int(WORD_NUMBERS[raw_d][0])
        text = text.replace(days_match.group(0), " ", 1)
        return today + timedelta(days=days), text

    months_pattern = "|".join(MONTHS_MAP.keys())
    month_date_match = re.search(
        rf"\b(?:до\s+)?(\d{{1,2}})\s+({months_pattern})(?:\s+(\d{{4}}))?\b",
        text,
    )
    if month_date_match:
        day = int(month_date_match.group(1))
        month = MONTHS_MAP[month_date_match.group(2)]
        year_str = month_date_match.group(3)
        year = int(year_str) if year_str else today.year
        try:
            parsed_date = date(year, month, day)
            if not year_str and parsed_date < today:
                parsed_date = date(year + 1, month, day)
            text = text.replace(month_date_match.group(0), " ", 1)
            return parsed_date, text
        except ValueError:
            pass

    num_date_match = re.search(
        r"\b(?:до\s+)?(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\b", text
    )
    if num_date_match:
        day = int(num_date_match.group(1))
        month = int(num_date_match.group(2))
        year_str = num_date_match.group(3)
        if year_str:
            year = int(year_str) + 2000 if len(year_str) == 2 else int(year_str)
        else:
            year = today.year
        try:
            parsed_date = date(year, month, day)
            if not year_str and parsed_date < today:
                parsed_date = date(year + 1, month, day)
            text = text.replace(num_date_match.group(0), " ", 1)
            return parsed_date, text
        except ValueError:
            pass

    day_only_match = re.search(r"\bдо\s+(\d{1,2})(?:-?го|\s+числа)\b", text)
    if day_only_match:
        day = int(day_only_match.group(1))
        year, month = today.year, today.month
        if day < today.day:
            month += 1
            if month > 12:
                month = 1
                year += 1
        try:
            parsed_date = date(year, month, day)
            text = text.replace(day_only_match.group(0), " ", 1)
            return parsed_date, text
        except ValueError:
            pass

    return None, text

def extract_segment_amount_and_query(
    segment: str,
) -> tuple[float, str, str, Optional[date]]:
    exp_date, text = extract_expiration_date(segment)
    text = text.strip()
    amount = 100.0
    unit_label = "г"

    multipliers_words = {
        "десяток": (10.0, "шт"),
        "десятка": (10.0, "шт"),
        "десятков": (10.0, "шт"),
        "дюжина": (12.0, "шт"),
        "дюжины": (12.0, "шт"),
        "дюжин": (12.0, "шт"),
        "сотня": (100.0, "г"),
        "сотни": (100.0, "г"),
        "сотен": (100.0, "г"),
    }
    mult_pattern = "|".join(multipliers_words.keys())
    compound_match = re.search(
        rf"\b(\d+(?:[.,]\d+)?|один|одна|одно|одну|два|две|три|четыре|пять|шесть|семь|восемь|девять|полтора|полторы)\s+({mult_pattern})\b",
        text,
    )
    if compound_match:
        raw_num = compound_match.group(1)
        mult_word = compound_match.group(2)
        base_val = (
            float(raw_num.replace(",", "."))
            if re.match(r"^\d", raw_num)
            else WORD_NUMBERS[raw_num][0]
        )
        factor, u_label = multipliers_words[mult_word]
        amount = base_val * factor
        unit_label = u_label
        text = text.replace(compound_match.group(0), " ", 1)
    else:
        for word_num, (val, default_unit) in WORD_NUMBERS.items():
            if re.search(rf"\b{re.escape(word_num)}\b", text):
                unit_after = re.search(rf"\b{re.escape(word_num)}\s+([а-яё]+)", text)
                norm_u = normalize_word(unit_after.group(1)) if unit_after else ""
                if norm_u in UNIT_NORMALIZE_MAP:
                    std_unit, mult = UNIT_NORMALIZE_MAP[norm_u]
                    amount = val * mult
                    unit_label = std_unit
                    text = re.sub(
                        rf"\b{re.escape(word_num)}\s+[а-яё]+\b", " ", text, count=1
                    )
                else:
                    amount = val
                    unit_label = default_unit
                    text = re.sub(rf"\b{re.escape(word_num)}\b", " ", text, count=1)
                break

    num_match = re.search(r"(\d+(?:[.,]\d+)?)\s*([а-яёa-z]*)", text)
    if num_match:
        val = float(num_match.group(1).replace(",", "."))
        raw_unit = num_match.group(2).strip()
        norm_unit = normalize_word(raw_unit) if raw_unit else ""

        if norm_unit in UNIT_NORMALIZE_MAP:
            std_unit, mult = UNIT_NORMALIZE_MAP[norm_unit]
            amount = val * mult
            unit_label = std_unit
            text = text.replace(num_match.group(0), " ", 1)
        else:
            if val >= 15:
                amount = val
                unit_label = "г"
            else:
                amount = val
                unit_label = "шт"
            text = re.sub(r"\b\d+(?:[.,]\d+)?\b", " ", text, count=1)

    words = re.findall(r"[а-яёa-z]+", text)
    clean_words = [
        w for w in words if w not in STOP_WORDS and normalize_word(w) not in STOP_WORDS
    ]
    product_query = " ".join(clean_words).strip()

    return amount, unit_label, product_query, exp_date




def find_best_product(query: str, products: list, norm_product_map: dict):
    if not query or not products:
        return None

    norm_query = normalize_phrase(query)
    if not norm_query:
        return None

    if norm_query in norm_product_map:
        return norm_product_map[norm_query]

    all_norm_names = list(norm_product_map.keys())
    words = [w for w in norm_query.split() if len(w) >= 3]

    if words:
        first_stem = get_word_stem(words[0])[:4]
        starts_candidates = [
            n_name for n_name in all_norm_names if n_name.strip().startswith(first_stem)
        ]
        if starts_candidates:
            if len(words) == 1:
                best_name = min(starts_candidates, key=len)
                return norm_product_map[best_name]
            best_sub = process.extractOne(norm_query, starts_candidates, scorer=fuzz.WRatio)
            return norm_product_map[best_sub[0]]

    best_full = process.extractOne(norm_query, all_norm_names, scorer=fuzz.WRatio)
    if best_full and best_full[1] >= 75:
        return norm_product_map[best_full[0]]

    if words:
        for w in words:
            stem = get_word_stem(w)
            if len(stem) < 4:
                continue
            contains_candidates = [
                n_name for n_name in all_norm_names if stem in n_name
            ]
            if contains_candidates:
                best_sub = process.extractOne(norm_query, contains_candidates, scorer=fuzz.WRatio)
                return norm_product_map[best_sub[0]]

    return None

async def parse_voice_text(user_id: int, text: str) -> VoiceParseOut:
    items: List[VoiceParsedItemOut] = []
    if not text or not text.strip():
        return VoiceParseOut(user_id=user_id, raw_text=text or "", items=[])

    async with session_factory() as session:
        result = await session.execute(select(Product))
        products = result.scalars().all()

    norm_product_map = {}
    for p in products:
        norm_name = normalize_phrase(p.name)
        if norm_name and norm_name not in norm_product_map:
            norm_product_map[norm_name] = p

    segments = tokenize_and_split_without_commas(text, norm_product_map)

    for segment in segments:
        amount, unit_label, product_query, spoken_exp_date = (
            extract_segment_amount_and_query(segment)
        )
        if not product_query:
            continue

        matched_product = find_best_product(product_query, products, norm_product_map)
        if matched_product:
            final_exp_date = spoken_exp_date
            if final_exp_date is None and matched_product.shelf_life_days:
                final_exp_date = date.today() + timedelta(
                    days=matched_product.shelf_life_days
                )

            items.append(
                VoiceParsedItemOut(
                    product_id=matched_product.id,
                    name=matched_product.name,
                    grams=round(amount, 2),
                    unit=unit_label,
                    expiration_date=final_exp_date,
                )
            )

    return VoiceParseOut(user_id=user_id, raw_text=text, items=items)


async def save_voice_items_to_fridge(user_id: int, items: list) -> int:
    saved_count = 0
    async with session_factory() as session:
        for item in items:
            if not item.product_id:
                continue

            prod_res = await session.execute(
                select(Product).where(Product.id == item.product_id)
            )
            product = prod_res.scalar_one_or_none()
            if not product:
                continue

            exp_date = getattr(item, "expiration_date", None)
            if exp_date is None and product.shelf_life_days:
                exp_date = date.today() + timedelta(days=product.shelf_life_days)

            unit_key = (getattr(item, "unit", "г") or "г").lower().strip()
            if unit_key not in SAVE_MULTIPLIERS:
                unit_key = "г"
            final_grams = float(item.grams) * SAVE_MULTIPLIERS[unit_key]

            session.add(
                UserFridge(
                    user_id=user_id,
                    product_id=product.id,
                    quantity=Decimal(str(round(final_grams, 2))),
                    unit=unit_key,
                    added_date=date.today(),
                    expiration_date=exp_date,
                )
            )
            saved_count += 1

        await session.commit()
    return saved_count


def tokenize_and_split_without_commas(text: str, norm_product_map: dict) -> List[str]:
    prepared = re.sub(
        r"\s+(?:и|а\s+также|а\s+ещ[её]|ещ[её]|плюс|потом|затем)\s+",
        " | ",
        text.lower(),
    )
    prepared = re.sub(r"[,;.\n]+", " | ", prepared)

    raw_chunks = [c.strip() for c in prepared.split("|") if c.strip()]
    final_segments = []

    ignored_catalog_words = {
        "свежий", "сушеный", "копченый", "белый", "черный", "красный", "зеленый", "сладкий"
    }
    product_stems = set()
    for norm_name in norm_product_map.keys():
        for w in norm_name.split():
            if len(w) >= 3 and w not in ignored_catalog_words:
                product_stems.add(get_word_stem(w)[:4])

    number_triggers = set(WORD_NUMBERS.keys())
    multiplier_words = {
        "десяток", "десятка", "десятков",
        "дюжина", "дюжины", "дюжин",
        "сотня", "сотни", "сотен",
    }

    for chunk in raw_chunks:
        words = chunk.split()
        if not words:
            continue

        current_tokens = []
        has_product_in_current = False
        has_number_in_current = False

        i = 0
        while i < len(words):
            w = words[i]
            clean_w = re.sub(r"[^а-яёa-z0-9.,/-]", "", w)
            norm_w = normalize_word(re.sub(r"[^а-яёa-z]", "", clean_w))
            stem_w = get_word_stem(norm_w)[:4] if len(norm_w) >= 3 else ""

            prev_clean = (
                re.sub(r"[^а-яёa-z0-9.,/-]", "", words[i - 1]) if i > 0 else ""
            )
            prev_norm = normalize_word(re.sub(r"[^а-яё]", "", prev_clean))

            is_date_context = i > 0 and prev_norm in {"до", "на", "через"}

            # Если текущее слово "десятка/дюжины/сотни", а перед ним стояло число ("два" или "2") —
            # это единый множитель ("два десятка"), а не новое число
            is_compound_multiplier = (
                i > 0
                and clean_w in multiplier_words
                and (
                    bool(re.match(r"^\d+(?:[.,]\d+)?$", prev_clean))
                    or prev_clean in number_triggers
                )
            )

            is_number_start = (
                not is_date_context
                and not is_compound_multiplier
                and (
                    bool(re.match(r"^\d+(?:[.,]\d+)?$", clean_w))
                    or clean_w in number_triggers
                )
            )

            is_product_word = (
                len(stem_w) >= 3
                and stem_w in product_stems
                and norm_w not in STOP_WORDS
                and clean_w not in number_triggers
                and clean_w not in multiplier_words
                and norm_w not in UNIT_NORMALIZE_MAP
                and norm_w not in MONTHS_MAP
            )

            if (has_product_in_current and is_product_word) or (
                has_product_in_current and has_number_in_current and is_number_start
            ):
                final_segments.append(" ".join(current_tokens))
                current_tokens = [w]
                has_product_in_current = is_product_word
                has_number_in_current = is_number_start
            else:
                current_tokens.append(w)
                if is_product_word:
                    has_product_in_current = True
                if is_number_start:
                    has_number_in_current = True

            i += 1

        if current_tokens:
            final_segments.append(" ".join(current_tokens))

    return final_segments

