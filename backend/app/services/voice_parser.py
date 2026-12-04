import re
import pymorphy3
from sqlalchemy import select
from app.core.database import session_factory
from app.models import Product
from app.schemas import VoiceParseOut, VoiceParsedItemOut

morph = pymorphy3.MorphAnalyzer()

UNIT_MULTIPLIERS = {
    "кг": 1000.0,
    "килограмм": 1000.0,
    "л": 1000.0,
    "литр": 1000.0,
    "мл": 1.0,
    "миллилитр": 1.0,
    "г": 1.0,
    "гр": 1.0,
    "грамм": 1.0,
    "шт": 100.0,
    "штука": 100.0,
    "стакан": 200.0,
    "ложка": 15.0,
}


def normalize_phrase(text: str) -> str:
    words = re.findall(r"[а-яёa-z]+", text.lower())
    normalized_words = []
    for word in words:
        parsed = morph.parse(word)
        if parsed:
            normalized_words.append(parsed[0].normal_form)
    return " ".join(normalized_words)


def extract_amount(text: str, root: str) -> tuple[float, str]:
    pattern_before = rf"(\d+(?:[.,]\d+)?)\s*([а-яёa-z]*)\s+{re.escape(root)}[а-яёa-z]*"
    pattern_after = rf"{re.escape(root)}[а-яёa-z]*\s+(\d+(?:[.,]\d+)?)\s*([а-яёa-z]*)"

    match = re.search(pattern_before, text) or re.search(pattern_after, text)
    if not match:
        return 100.0, "г"

    value = float(match.group(1).replace(",", "."))
    raw_unit = match.group(2).strip()
    norm_unit = normalize_phrase(raw_unit) if raw_unit else "г"

    multiplier = UNIT_MULTIPLIERS.get(norm_unit, 1.0)
    unit_label = norm_unit if norm_unit in UNIT_MULTIPLIERS else "г"
    return value * multiplier, unit_label


async def parse_voice_text(user_id: int, text: str) -> VoiceParseOut:
    clean_text = text.lower()
    normalized_text = normalize_phrase(text)
    items = []

    async with session_factory() as session:
        result = await session.execute(select(Product))
        products = result.scalars().all()

        for product in products:
            norm_prod = normalize_phrase(product.name)
            if norm_prod and norm_prod in normalized_text:
                words = product.name.lower().split()
                first_word = words[0] if words else ""
                root = first_word[:4]
                grams, unit = extract_amount(clean_text, root)
                items.append(
                    VoiceParsedItemOut(
                        product_id=product.id,
                        name=product.name,
                        grams=grams,
                        unit=unit,
                    )
                )

    return VoiceParseOut(user_id=user_id, raw_text=text, items=items)
