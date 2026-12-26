from app.api.main import app
from app.services.meals_service import calculate_total_kbzhu
from app.services.voice_parser import extract_amount, normalize_phrase
from fastapi.testclient import TestClient

client = TestClient(app)


# 1. Тест подсчета суммарного КБЖУ за день
def test_calculate_total_kbzhu():
  meals = [
      {"calories": 500, "proteins": 30, "fats": 15, "carbs": 60},
      {"calories": 350, "proteins": 20, "fats": 10, "carbs": 40},
  ]
  result = calculate_total_kbzhu(meals)

  assert result["calories"] == 850
  assert result["proteins"] == 50
  assert result["fats"] == 25
  assert result["carbs"] == 100


def test_calculate_total_kbzhu_empty():
  # Проверяем, что пустой список не ломает расчеты
  result = calculate_total_kbzhu([])
  assert result == {"calories": 0, "proteins": 0, "fats": 0, "carbs": 0}


# 2. Тесты голосового парсера (лемматизация и извлечение веса)
def test_normalize_phrase():
  assert normalize_phrase("Куриной грудки и гречки") == "куриный грудка и гречка"


def test_extract_amount_grams_and_kg():
  # Проверяем граммы перед словом
  grams, unit = extract_amount("добавь 250 грамм гречки", "греч")
  assert grams == 250.0
  assert unit == "грамм"

  # Проверяем перевод килограммов в граммы
  grams_kg, unit_kg = extract_amount("купил 1.5 кг яблок", "ябло")
  assert grams_kg == 1500.0
  assert unit_kg == "кг"


def test_extract_amount_default():
  # Если вес не указан, должно возвращаться 100 г по умолчанию
  grams, unit = extract_amount("съел банан", "бана")
  assert grams == 100.0
  assert unit == "г"


# 3. Интеграционный тест API (проверка запуска приложения и защиты эндпоинта)
def test_root_endpoint():
  response = client.get("/")
  assert response.status_code == 200
  assert "Eirene" in response.json()["message"]


def test_generate_ration_requires_auth():
  # Без токена авторизации генератор рациона должен вернуть 401
  response = client.post("/api/ration/generate", json={"target_calories": 2000})
  assert response.status_code == 401
