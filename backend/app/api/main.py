import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from prometheus_fastapi_instrumentator import Instrumentator

from app.api.auth_router import router as auth_router
from app.api.fridge_router import router as fridge_router
from app.api.meals_router import router as meals_router
from app.api.notifications_router import router as notifications_router
from app.api.products_router import router as products_router
from app.api.ration_router import router as ration_router
from app.api.receipts_router import router as receipts_router
from app.api.recipes_router import router as recipes_router
from app.api.voice_router import router as voice_router

# 1. Инициализация приложения
app = FastAPI(title="Eirene — Дневник питания и рецептов")

# 2. Настройка CORS для фронтенда (Vite)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 3. Метрики для Prometheus
Instrumentator().instrument(app).expose(app)

# 4. Подключение всех роутеров
ROUTERS = [
    auth_router,
    fridge_router,
    meals_router,
    notifications_router,
    products_router,
    ration_router,
    receipts_router,
    recipes_router,
    voice_router,
]

for router in ROUTERS:
    app.include_router(router, prefix="/api")


# 5. Базовый health-check
@app.get("/", tags=["System"])
async def root():
    return {"status": "ok", "message": "Бэкенд-сервер Eirene работает!"}


# 6. Локальный запуск из IDE на едином порту 8000
if __name__ == "__main__":
    uvicorn.run("app.api.main:app", host="127.0.0.1", port=8000, reload=True)
