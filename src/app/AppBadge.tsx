import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSettings } from '@/app/SettingsProvider';
import { loadRouteDay } from '@/data/routeRepo';
import { todayKey } from '@/domain/dates';

/** Quantas paradas faltam hoje, no ícone do app. Cada aparelho tem a sua escolha. */
const KEY = 'routig.badge';
const EVENT = 'routig:badge';
type BadgeNav = Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
export const badgeSupported = () => typeof navigator !== 'undefined' && typeof (navigator as BadgeNav).setAppBadge === 'function';
export const badgeOn = () => {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
};
export function setBadgeOn(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    /* sem armazenamento */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function AppBadge() {
  return badgeSupported() ? <Sync /> : null;
}

function Sync() {
  const { settings } = useSettings();
  const [on, setOn] = useState(badgeOn);
  const [today, setToday] = useState(todayKey);
  useEffect(() => {
    const change = () => setOn(badgeOn());
    // Voltar ao app no dia seguinte: refaz a conta.
    const wake = () => setToday(todayKey());
    window.addEventListener(EVENT, change);
    document.addEventListener('visibilitychange', wake);
    return () => {
      window.removeEventListener(EVENT, change);
      document.removeEventListener('visibilitychange', wake);
    };
  }, []);
  const left = useLiveQuery(async () => (await loadRouteDay(today, today, settings.weekStartsOn)).stops.filter((s) => !s.done).length, [today, settings.weekStartsOn]);
  useEffect(() => {
    if (left === undefined) return;
    const nav = navigator as BadgeNav;
    void (on && left > 0 ? nav.setAppBadge!(left) : nav.clearAppBadge?.())?.catch(() => undefined);
  }, [left, on]);
  return null;
}
