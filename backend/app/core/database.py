import os
from collections.abc import AsyncGenerator
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

# 1. Адрес БД: в Docker берется из docker-compose.yml, локально — запасной вариант
DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "mysql+aiomysql://root:root_password@127.0.0.1:3307/eirene",
)

# 2. Асинхронный движок с проверкой соединения перед запросом
engine = create_async_engine(
    DATABASE_URL,
    pool_pre_ping=True,
)

# 3. Фабрика сессий с expire_on_commit=False
session_factory = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
)

# 4. Базовый класс для всех моделей
class Base(DeclarativeBase):
    pass

# 5. Корректная выдача и автоматическое закрытие сессии после каждого запроса
async def get_session() -> AsyncGenerator[AsyncSession, None]:
    async with session_factory() as session:
        yield session
