import React, { useRef, useState } from 'react';
import { Button } from './ui-kit';
import { canUsePush } from '../notifications/serviceWorker';
import { enablePush, isPushConfigured } from '../notifications/pushSubscription';
import './push-settings.css';

export function PushSettings() {
  const supported = canUsePush();
  const configured = isPushConfigured();
  const [state, setState] = useState<'idle' | 'loading' | 'enabled' | 'error'>('idle');
  const [error, setError] = useState('');
  const pending = useRef(false);
  const enable = async () => {
    if (pending.current || state === 'enabled') return;
    pending.current = true; setState('loading'); setError('');
    try { await enablePush(); setState('enabled'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Не удалось включить уведомления.'); setState('error'); }
    finally { pending.current = false; }
  };
  return <section className="push-settings" aria-labelledby="push-settings-title"><div><p className="push-settings__eyebrow">СВЕЖЕСТЬ ПРОДУКТОВ</p><h2 id="push-settings-title">Уведомления о сроках</h2><p>Получайте уведомления, когда продуктам нужно уделить внимание.</p></div>
    {!supported ? <p className="push-settings__notice" role="status">Браузер не поддерживает push-уведомления или приложение открыто не через HTTPS/localhost.</p> : !configured ? <p className="push-settings__notice" role="status">Подключение уведомлений пока недоступно: серверная подписка ещё не настроена.</p> : <div className="push-settings__controls"><Button type="button" variant="secondary" loading={state === 'loading'} disabled={state === 'enabled'} onClick={enable}>{state === 'enabled' ? 'Уведомления подключены' : 'Включить уведомления'}</Button>{state === 'enabled' && <span role="status">Подписка зарегистрирована для этого аккаунта.</span>}{error && <p className="push-settings__error" role="alert">{error}</p>}</div>}
  </section>;
}
