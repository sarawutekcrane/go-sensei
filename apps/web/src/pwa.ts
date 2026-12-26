import { useEffect, useState } from 'react';

let waiting: ServiceWorker | null = null;
let shellReady = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).then((reg) => {
    const check = () => {
      if (reg.waiting && navigator.serviceWorker.controller) waiting = reg.waiting;
      notify();
    };
    check();
    reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', check));
  }).catch(() => undefined); // The game still works online without a service worker.
  navigator.serviceWorker.ready.then(() => {
    shellReady = true;
    notify();
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) location.reload();
  });
}

export const applyUpdate = () => waiting?.postMessage('activate-update');

export function usePwa() {
  const [, bump] = useState(0);
  useEffect(() => {
    const l = () => bump((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return { updateReady: waiting !== null, shellReady };
}

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const l = () => setOnline(navigator.onLine);
    addEventListener('online', l);
    addEventListener('offline', l);
    return () => {
      removeEventListener('online', l);
      removeEventListener('offline', l);
    };
  }, []);
  return online;
}
