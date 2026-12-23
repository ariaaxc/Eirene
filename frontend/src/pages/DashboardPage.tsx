import React from 'react';
import { Link } from 'react-router-dom';
import { PushSettings, VoiceRecorder } from '../components';
import './dashboard.css';
export function DashboardPage() {
  return <div className="dashboard"><header className="dashboard__heading"><p>ВАШ ПОМОЩНИК В ПИТАНИИ</p><h1>Обзор</h1><span>Всё необходимое для заботы о питании — в одном месте</span></header><VoiceRecorder /><PushSettings /><div className="dashboard__links"><Link to="/fridge"><strong>Холодильник</strong><span>Ваши продукты и их свежесть</span></Link><Link to="/diary"><strong>Дневник питания</strong><span>Съеденное и показатели за день</span></Link><Link to="/meal-plan"><strong>План питания</strong><span>Цели и идеи для рациона</span></Link></div></div>;
}
