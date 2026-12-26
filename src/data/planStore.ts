import { addDays, startOfWeek, type DateKey } from '@/domain/dates';
import { nowIso } from '@/domain/ids';
import { getDb } from './db';

/* O dia montado: a hora de cada parada, guardada à parte. Nada do que a pessoa criou muda. */

export interface DayPlan {
  at: Record<string, number>;
  /** Tempo de tela com hora marcada. */
  treat: { at: number; minutes: number } | null;
  /** O que o plano tirou do dia, para dar para voltar atrás depois. Tarefa leva o dia em que estava. */
  out?: PlanOut[];
}
export type PlanOut = { source: 'task'; id: string; due: DateKey | null } | { source: 'skip'; id: string; of: string };
const KEY = 'dayPlans';
const isPlan = (v: unknown): v is DayPlan => !!v && typeof v === 'object' && !!(v as DayPlan).at && typeof (v as DayPlan).at === 'object';

async function readAll(): Promise<Record<DateKey, DayPlan>> {
  const v = (await getDb().kv.get(KEY))?.value;
  return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter((e): e is [string, DayPlan] => isPlan(e[1]))) : {};
}
/** Os dias que tiveram plano. */
export const plannedDays = async (): Promise<Set<DateKey>> => new Set(Object.keys(await readAll()));
export const loadPlan = async (date: DateKey): Promise<DayPlan | null> => (await readAll())[date] ?? null;

/** Guarda (ou tira, com null) o plano de um dia. Os que já passaram saem. */
export async function putPlan(date: DateKey, plan: DayPlan | null): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.kv, async () => {
    const all = Object.fromEntries(Object.entries(await readAll()).filter(([d]) => d >= addDays(date, -14) && d !== date));
    await db.kv.put({ key: KEY, value: plan ? { ...all, [date]: plan } : all, updatedAt: nowIso() });
  });
}

/** Muda a hora de uma parada dentro do plano. */
export async function movePlanned(key: string, date: DateKey, at: number): Promise<() => Promise<unknown>> {
  const plan = await loadPlan(date);
  if (!plan) return async () => undefined;
  const was = plan.at[key];
  await putPlan(date, { ...plan, at: { ...plan.at, [key]: at } });
  return async () => {
    const now = await loadPlan(date);
    if (now && was !== undefined) await putPlan(date, { ...now, at: { ...now.at, [key]: was } });
  };
}

/** As escolhas da semana que valem neste dia: primeiro as que ficaram nele. */
export async function weekFirst(date: DateKey, weekStartsOn: 0 | 1): Promise<string[]> {
  const v = (await getDb().kv.get('weekPlan'))?.value as { week?: unknown; goalIds?: unknown; days?: Record<string, unknown> } | undefined;
  if (v?.week !== startOfWeek(date, weekStartsOn) || !Array.isArray(v.goalIds)) return [];
  const ids = v.goalIds.filter((x): x is string => typeof x === 'string');
  const here = ids.filter((id) => Array.isArray(v.days?.[id]) && (v.days![id] as unknown[]).includes(date));
  return here.length ? here : ids;
}

/** Até que horas dá para usar o dia, e quanto tempo de tela entra nele. */
export interface PlanPrefs {
  until: number | null;
  treat: number;
}
const PREFS = 'planPrefs';
export async function loadPlanPrefs(): Promise<PlanPrefs> {
  const v = (await getDb().kv.get(PREFS))?.value as Partial<PlanPrefs> | undefined;
  return { until: typeof v?.until === 'number' && v.until > 0 && v.until <= 1440 ? v.until : null, treat: v?.treat === 30 || v?.treat === 60 ? v.treat : 0 };
}
export const savePlanPrefs = async (p: PlanPrefs): Promise<void> => void (await getDb().kv.put({ key: PREFS, value: p, updatedAt: nowIso() }));
