import type { NutritionTargets } from './rationApi';

export type SavedGoals = Partial<NutritionTargets>;
function keyFor(userId: number) { return `eirene_nutrition_goals:${userId}`; }
export function readGoals(userId: number): SavedGoals {
  try {
    const saved = localStorage.getItem(keyFor(userId));
    if (saved !== null) {
      const parsed: unknown = JSON.parse(saved);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      const goals: SavedGoals = {};
      for (const key of ['target_calories', 'target_proteins', 'target_fats', 'target_carbs'] as const) {
        const value = (parsed as Record<string, unknown>)[key];
        if (typeof value === 'number' && Number.isFinite(value) && value > 0) goals[key] = value;
      }
      return goals;
    }
    const legacy = Number(localStorage.getItem('eirene_calorie_goal'));
    return Number.isFinite(legacy) && legacy > 0 ? { target_calories: legacy } : {};
  } catch { return {}; }
}
export function writeGoals(userId: number, goals: SavedGoals): void {
  localStorage.setItem(keyFor(userId), JSON.stringify(goals));
}
