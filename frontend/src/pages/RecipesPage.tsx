import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Button } from '../components';
import { getRecipes, type Recipe } from '../recipes/recipesApi';
import './recipes.css';

const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
export function RecipesPage() {
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<'loading'|'ready'|'error'>('loading');
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  useEffect(() => { const controller = new AbortController(); setState('loading'); getRecipes(page, controller.signal).then(data => { if (!controller.signal.aborted) { setRecipes(data); setState('ready'); } }).catch(error => { if (!controller.signal.aborted && !axios.isCancel(error)) setState('error'); }); return () => controller.abort(); }, [page, attempt]);
  return <div className="recipes-page"><p className="fridge-kicker">ИДЕИ ДЛЯ ВАШЕГО СТОЛА</p><h1>Рецепты</h1><p className="recipes-intro">Вдохновение для домашних блюд</p>
    {state === 'loading' ? <section className="recipes-message" role="status">Загружаем рецепты…</section> : state === 'error' ? <section className="recipes-message" role="alert"><h2>Не удалось загрузить рецепты</h2><Button type="button" variant="secondary" onClick={() => setAttempt(i => i + 1)}>Повторить</Button></section> : recipes.length ? <div className="recipes-list">{recipes.map(recipe => <details key={recipe.id} className="recipe-card">
      <summary className="recipe-card__summary"><span className="recipe-card__accent" aria-hidden="true">✳</span><span className="recipe-card__title">{recipe.name}</span>{recipe.calories !== null && <span className="recipe-card__calories">{number.format(recipe.calories)} ккал</span>}<span className="recipe-card__toggle" aria-hidden="true">Подробнее <span className="recipe-card__arrow">⌄</span></span></summary>
      <div className="recipe-card__body"><section><h2>Ингредиенты</h2>{recipe.ingredients.length ? <ul className="recipe-card__ingredients">{recipe.ingredients.map((ingredient, index) => <li key={`${ingredient.product_id}-${index}`}><span>{ingredient.name}</span><strong>{number.format(ingredient.quantity)} г</strong></li>)}</ul> : <p>Ингредиенты не указаны.</p>}</section><section><h2>Приготовление</h2><p className="recipe-card__instructions">{recipe.instructions.trim() || 'Инструкция не указана.'}</p></section></div>
    </details>)}</div> : <section className="recipes-message"><h2>Рецептов пока нет</h2></section>}
    <div className="recipes-pagination"><Button type="button" variant="secondary" onClick={() => setPage(n => Math.max(1, n - 1))} disabled={page === 1 || state === 'loading'}>Назад</Button><span>Страница {page}</span><Button type="button" variant="secondary" onClick={() => setPage(n => n + 1)} disabled={recipes.length < 10 || state !== 'ready'}>Далее</Button></div>
  </div>;
}
