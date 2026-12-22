import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Button } from '../components';
import { getRecipes, type Recipe } from '../recipes/recipesApi';
import './recipes.css';
export function RecipesPage() {
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<'loading'|'ready'|'error'>('loading');
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  useEffect(() => { const controller = new AbortController(); setState('loading'); getRecipes(page, controller.signal).then(data => { setRecipes(data); setState('ready'); }).catch(error => { if (!controller.signal.aborted && !axios.isCancel(error)) setState('error'); }); return () => controller.abort(); }, [page, attempt]);
  return <div className="recipes-page"><p className="fridge-kicker">ИДЕИ ДЛЯ ВАШЕГО СТОЛА</p><h1>Рецепты</h1><p className="recipes-intro">Вдохновение для домашних блюд</p>
    {state === 'loading' ? <section className="recipes-message" role="status">Загружаем рецепты…</section> : state === 'error' ? <section className="recipes-message" role="alert"><h2>Не удалось загрузить рецепты</h2><Button type="button" variant="secondary" onClick={() => setAttempt(i => i + 1)}>Повторить</Button></section> : recipes.length ? <div className="recipes-list">{recipes.map(recipe => <article key={recipe.id} className="recipe-card"><span className="recipe-card__accent">✳</span><div><h2>{recipe.name}</h2>{typeof recipe.calories === 'number' && <span className="recipe-card__calories">{new Intl.NumberFormat('ru-RU').format(recipe.calories)} ккал</span>}<p>{recipe.instructions}</p></div></article>)}</div> : <section className="recipes-message"><h2>Рецептов пока нет</h2></section>}
    <div className="recipes-pagination"><Button type="button" variant="secondary" onClick={() => setPage(n => Math.max(1, n - 1))} disabled={page === 1 || state === 'loading'}>Назад</Button><span>Страница {page}</span><Button type="button" variant="secondary" onClick={() => setPage(n => n + 1)} disabled={recipes.length < 10 || state !== 'ready'}>Далее</Button></div>
  </div>;
}
