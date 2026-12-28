import { api } from '../api';
import type { ProductUnit } from '../fridge/units';
export interface Nutrition { calories: number; proteins: number; fats: number; carbs: number }
export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export interface Meal extends Nutrition { id: number | null; productId: number; name: string; eatenAt: string | null; quantity: number | null; mealType: string }
export interface DailyMeals { meals: Meal[]; summary_kbzhu: Nutrition }
interface ServerMeal { id?: number; product_id: number; eaten_at: string; quantity: number; meal_type: string; name?: string; product_name?: string; total_calories: number; total_proteins: number; total_fats: number; total_carbs: number }
function validNumber(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value) && value >= 0; }
export async function getDailyMeals(signal?: AbortSignal): Promise<DailyMeals> {
  const { data } = await api.get<{ meals: ServerMeal[]; summary_kbzhu: Nutrition }>('/meals', { signal });
  if (!data || !Array.isArray(data.meals) || !data.summary_kbzhu || !['calories', 'proteins', 'fats', 'carbs'].every(key => validNumber((data.summary_kbzhu as unknown as Record<string, unknown>)[key])) || !data.meals.every(item => item && validNumber(item.product_id) && ['total_calories','total_proteins','total_fats','total_carbs'].every(key => validNumber((item as unknown as Record<string, unknown>)[key])))) throw new Error('Неожиданный формат данных дневника');
  return { summary_kbzhu: data.summary_kbzhu, meals: data.meals.map(item => ({ id: validNumber(item.id) ? item.id : null, productId: item.product_id, name: item.product_name || item.name || `Продукт №${item.product_id}`, quantity: validNumber(item.quantity) ? item.quantity : null, mealType: typeof item.meal_type === 'string' ? item.meal_type : '', eatenAt: typeof item.eaten_at === 'string' ? item.eaten_at : null, calories: item.total_calories, proteins: item.total_proteins, fats: item.total_fats, carbs: item.total_carbs })) };
}
export async function addMeal(productId: number, quantity: number, mealType: MealType, unit: ProductUnit): Promise<void> { await api.post('/meals', { product_id: productId, quantity, unit, meal_type: mealType }); }
export async function deleteMeal(id: number): Promise<void> { await api.delete(`/meals/${id}`); }
