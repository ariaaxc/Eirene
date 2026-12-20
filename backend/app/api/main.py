from app.api.auth_router import router as auth_router
from app.api.fridge_router import router as fridge_router
from app.api.meals_router import router as meals_router
from app.api.notifications_router import router as notifications_router
from app.api.products_router import router as products_router
from app.api.ration_router import router as ration_router
from app.api.receipts_router import router as receipts_router
from app.api.recipes_router import router as recipes_router
from app.api.voice_router import router as voice_router
from fastapi import FastAPI
from prometheus_fastapi_instrumentator import Instrumentator
import uvicorn

app = FastAPI(title="Дневник питания и рецептов")

Instrumentator().instrument(app).expose(app)

app.include_router(meals_router, prefix="/api")
app.include_router(recipes_router, prefix="/api")
app.include_router(receipts_router, prefix="/api")
app.include_router(ration_router, prefix="/api")
app.include_router(voice_router, prefix="/api")
app.include_router(products_router, prefix="/api")
app.include_router(fridge_router, prefix="/api")
app.include_router(notifications_router, prefix="/api")
app.include_router(auth_router, prefix="/api")


@app.get("/")
async def root():
    return {"message": "Бэкенд-сервер Eirene успешно запущен и работает!"}


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8001)
