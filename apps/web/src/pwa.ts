import { useEffect, useState } from 'react';
import type { GameId } from './games.ts';

let waiting: ServiceWorker | null = null;
/** Games whose files are on this device, so they open without a network. */
let offline: readonly GameId[] = [];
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
  ask({ type: 'packs' });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) location.reload();
  });
}

/** Sends a request about game files to the service worker, which answers with the games it now holds. */
function ask(message: { type: 'packs' } | { type: 'pack'; game: GameId; on: boolean }) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.ready.then((reg) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = (e: MessageEvent<GameId[]>) => {
      offline = e.data;
      notify();
      port1.close();
    };
    reg.active?.postMessage(message, [port2]);
  }).catch(() => undefined);
}

export const keepOffline = (game: GameId) => ask({ type: 'pack', game, on: true });
export const removeOffline = (game: GameId) => ask({ type: 'pack', game, on: false });

export const applyUpdate = () => waiting?.postMessage('activate-update');

export function usePwa() {
  const [, bump] = useState(0);
  useEffect(() => {
    const l = () => bump((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return { updateReady: waiting !== null, offline };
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
