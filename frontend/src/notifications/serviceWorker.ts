let workerPromise: Promise<ServiceWorkerRegistration> | null = null;

export function canUsePush(): boolean {
  return window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export function registerPushWorker(): Promise<ServiceWorkerRegistration> {
  if (!canUsePush()) return Promise.reject(new Error('Push-уведомления недоступны'));
  if (!workerPromise) {
    workerPromise = navigator.serviceWorker.register(`${import.meta.env.BASE_URL}service-worker.js`)
      .then(() => navigator.serviceWorker.ready)
      .catch(error => { workerPromise = null; throw error; });
  }
  return workerPromise;
}
