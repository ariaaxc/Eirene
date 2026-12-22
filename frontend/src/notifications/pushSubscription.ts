import { api } from '../api';
import { registerPushWorker } from './serviceWorker';

const publicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY?.trim() || '';
const subscriptionPath = import.meta.env.VITE_PUSH_SUBSCRIPTION_PATH?.trim() || '';

/** Configuration must be supplied by the backend team. Never put the private key in the frontend. */
export function isPushConfigured(): boolean {
  return Boolean(publicKey && subscriptionPath.startsWith('/') && !subscriptionPath.startsWith('//') && !subscriptionPath.includes('://'));
}

function decodeKey(key: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/.test(key)) throw new Error('Некорректный открытый ключ уведомлений.');
  const padded = (key + '='.repeat((4 - key.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const bytes = Uint8Array.from(atob(padded), char => char.charCodeAt(0));
  if (bytes.length !== 65 || bytes[0] !== 4) throw new Error('Некорректный открытый ключ уведомлений.');
  return bytes;
}

export async function enablePush(): Promise<void> {
  if (!isPushConfigured()) throw new Error('Серверная регистрация уведомлений ещё не настроена.');
  const key = decodeKey(publicKey);
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error(permission === 'denied' ? 'Уведомления заблокированы в настройках браузера.' : 'Разрешение на уведомления не предоставлено.');
  const registration = await registerPushWorker();
  let subscription = await registration.pushManager.getSubscription();
  let created = false;
  if (subscription) {
    const currentKey = subscription.options.applicationServerKey;
    if (!currentKey || new Uint8Array(currentKey).length !== key.length || !new Uint8Array(currentKey).every((value, index) => value === key[index])) throw new Error('Подписка браузера использует другой ключ уведомлений. Обратитесь к администратору.');
  } else {
    subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    created = true;
  }
  try {
    await api.post(subscriptionPath, subscription.toJSON());
  } catch {
    if (created) { try { await subscription.unsubscribe(); } catch { /* Keep the error visible if rollback fails. */ } }
    throw new Error('Не удалось зарегистрировать подписку на сервере. Попробуйте позже.');
  }
}
