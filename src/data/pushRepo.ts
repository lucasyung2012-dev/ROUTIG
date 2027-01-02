/**
 * Avisos com o app fechado: o app calcula os próximos dias, guarda as frases neste aparelho e manda
 * ao robô só a hora e um código de cada aviso. Quando chega a hora, o robô acorda o aparelho com o
 * código, e o public/push-sw.js mostra a frase guardada.
 */
import { gatherAlertInput } from './notificationsRepo';
import { computeAlerts, inQuietHours, localIso, type Alert, type NotifConfig } from '@/domain/notifications';
import { addDays, parseDateKey, todayKey } from '@/domain/dates';
import { askRobot, hasRobot } from '@/services/robot';

const STATE = 'routig.push';
/** Dias à frente: quem não abre o app nesse tempo para de receber (nada de insistir para sempre). */
export const PUSH_DAYS = 7;
const MAX = 100;
/** Mesmo sem mudança, confirma com o robô uma vez por dia. */
const RESEND_MS = 86_400_000;

interface PushState {
  /** Aviso → código no robô. O código não diz nada sobre o aviso. */
  ids: Record<string, string>;
  hash: string;
  sentAt: number;
}

function load(): PushState {
  try {
    return { ids: {}, hash: '', sentAt: 0, ...(JSON.parse(localStorage.getItem(STATE) ?? '{}') as Partial<PushState>) };
  } catch {
    return { ids: {}, hash: '', sentAt: 0 };
  }
}
function save(s: PushState | null) {
  try {
    if (s) localStorage.setItem(STATE, JSON.stringify(s));
    else localStorage.removeItem(STATE);
  } catch {
    /* sem armazenamento */
  }
}

/** O robô já cuida deste aviso? Então o app aberto não repete. */
export const robotHandles = (key: string) => !!load().ids[key];

export const pushSupported = () => hasRobot() && typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof window !== 'undefined' && 'PushManager' in window;

/* ---------- Frases guardadas no aparelho ---------- */

export interface PushText {
  title: string;
  body: string;
  tag: string;
  path: string;
}

function textsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('routig-push', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('texts');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error('idb'));
  });
}

async function saveTexts(items: Array<[string, PushText]>): Promise<void> {
  const db = await textsDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('texts', 'readwrite');
      const store = tx.objectStore('texts');
      store.clear();
      for (const [id, text] of items) store.put(text, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('idb'));
    });
  } finally {
    db.close();
  }
}

/* ---------- O que avisar nos próximos dias ---------- */

/** Os dias seguintes só levam o que tem data; lembretes de rotina ficam perto, para não insistir. */
const FAR: Alert['category'][] = ['events', 'tasks', 'assessments', 'goals'];

export async function upcomingAlerts(cfg: NotifConfig, weekStartsOn: 0 | 1, now = new Date()): Promise<Alert[]> {
  const today = todayKey(now);
  const out = new Map<string, Alert>();
  for (let d = 0; d < PUSH_DAYS; d++) {
    const at = d === 0 ? now : parseDateKey(addDays(today, d));
    // Tudo aqui ainda vai tocar: o que falta se conta de quando toca, e não da hora em que este dia foi olhado.
    for (const a of computeAlerts({ ...(await gatherAlertInput(weekStartsOn, at)), now: localIso(now) }, cfg)) {
      if (d > 1 && !(FAR.includes(a.category) || (a.category === 'route' && d < 3))) continue;
      // "Atrasadas" de um dia futuro contaria tarefas que ainda dá tempo de fazer.
      if (d > 0 && a.key.startsWith('tasks-overdue')) continue;
      const when = new Date(a.at);
      if (when <= now || inQuietHours(cfg, when) || (cfg.muteUntil && when < new Date(cfg.muteUntil))) continue;
      out.set(a.key, a);
    }
  }
  return [...out.values()].sort((a, b) => a.at.localeCompare(b.at)).slice(0, MAX);
}

/* ---------- Ligar, atualizar e desligar ---------- */

const bytes = (b64u: string) => Uint8Array.from(atob(b64u.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function subscribe(): Promise<PushSubscription> {
  const reg = await navigator.serviceWorker.ready;
  const old = await reg.pushManager.getSubscription();
  if (old) return old;
  const { chaveDosAvisos } = await askRobot<{ chaveDosAvisos: string }>('/');
  if (!chaveDosAvisos) throw new Error('robot-sem-banco');
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(chaveDosAvisos) });
}

/** Deixa o robô igual ao aparelho. Sem mudança desde a última vez, não manda nada. */
export async function updatePush(alerts: Alert[], textOf: (a: Alert) => { title: string; body: string }, testText: PushText): Promise<void> {
  const s = load();
  const ids: Record<string, string> = {};
  for (const a of alerts) ids[a.key] = s.ids[a.key] ?? crypto.randomUUID();
  await saveTexts([['teste-do-robo', testText], ...alerts.map((a): [string, PushText] => [ids[a.key]!, { ...textOf(a), tag: a.key, path: a.path }])]);
  const list = alerts.map((a) => [new Date(a.at).getTime(), ids[a.key]!]);
  const sub = await subscribe();
  const hash = JSON.stringify([sub.endpoint, list]);
  if (hash === s.hash && Date.now() - s.sentAt < RESEND_MS) return;
  await askRobot('/avisos', { aparelho: sub.toJSON(), avisos: list });
  save({ ids, hash, sentAt: Date.now() });
}

/** Para de receber neste aparelho e apaga os horários do robô. */
export async function stopPush(): Promise<void> {
  const reg = await navigator.serviceWorker?.getRegistration?.();
  const sub = await reg?.pushManager?.getSubscription();
  save(null);
  await saveTexts([]);
  if (!sub) return;
  await askRobot('/avisos/apagar', { endereco: sub.endpoint }).catch(() => undefined);
  await sub.unsubscribe();
}

/** Pede ao robô um aviso agora: testa o caminho inteiro. */
export async function testPush(): Promise<boolean> {
  try {
    await askRobot('/avisos/teste', { aparelho: (await subscribe()).toJSON() });
    return true;
  } catch {
    return false;
  }
}
