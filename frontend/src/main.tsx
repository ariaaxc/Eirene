import React from 'react';
import { createRoot } from 'react-dom/client';
import { AppRouter } from './router';
import { canUsePush, registerPushWorker } from './notifications/serviceWorker';
import './app.css';

createRoot(document.getElementById('root')!).render(<React.StrictMode><AppRouter /></React.StrictMode>);

if (canUsePush()) {
  void registerPushWorker().catch(() => { /* The notification settings will surface registration errors on retry. */ });
}
