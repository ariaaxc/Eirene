import re
from sqlalchemy import select
from app.core.database import session_factory
from app.models import Product
from app.schemas import VoiceParseOut, VoiceParsedItemOut


async def parse_voice_text(user_id: int, text: str) -> VoiceParseOut:
    clean_text = text.lower()
    items = []

    async with session_factory() as session:
        result = await session.execute(select(Product))
        products = result.scalars().all()

        for product in products:
            prod_name = product.name.lower()
            if prod_name in clean_text:
                match = re.search(
                    rf"(\d+)\s*(?:г|гр|грамм\w*)?\s*{re.escape(prod_name)}|{re.escape(prod_name)}\s*(\d+)",
                    clean_text,
                )
                grams = float(match.group(1) or match.group(2)) if match else 100.0
                items.append(
                    VoiceParsedItemOut(
                        product_id=product.id, name=product.name, grams=grams
                    )
                )

    return VoiceParseOut(user_id=user_id, raw_text=text, items=items)
