import { getDb } from './db';
import { completeStop } from './routeRepo';
import { loadSettings } from './settingsRepo';
import { createSport, saveActivity, softDeleteActivity } from './sportsRepo';
import { doneSets, isGym, newRecords, nextPlan, prepare, type GymExercise, type GymPlan, type GymSet, type LiveWorkout } from '@/domain/gym';
import { newId, nowIso } from '@/domain/ids';
import { activityInputOf, emptyActivityInput, type Sport, type SportActivity } from '@/domain/sports';
import type { DateKey } from '@/domain/dates';

const PLANS = 'gym.plans';
const LIVE = 'gym.live';
const read = async <T,>(key: string) => (await getDb().kv.get(key))?.value as T | undefined;
const write = (key: string, value: unknown) => getDb().kv.put({ key, value, updatedAt: nowIso() });

export async function loadPlans(): Promise<GymPlan[]> {
  const v = await read<GymPlan[]>(PLANS);
  return Array.isArray(v) ? v.filter((p) => p && typeof p.id === 'string' && Array.isArray(p.exercises)) : [];
}
export const savePlans = (plans: GymPlan[]) => write(PLANS, plans.slice(0, 12));
export async function savePlan(plan: GymPlan): Promise<void> {
  const all = await loadPlans();
  await savePlans(all.some((p) => p.id === plan.id) ? all.map((p) => (p.id === plan.id ? plan : p)) : [...all, plan]);
}

export const findGym = async (): Promise<Sport | null> => (await getDb().sports.filter((s) => !s.deletedAt && isGym(s)).toArray()).sort((a, b) => a.order - b.order)[0] ?? null;
/** O esporte "Academia"; o primeiro treino já cria. */
export const ensureGym = async (): Promise<Sport> => (await findGym()) ?? createSport({ name: 'Academia', kind: 'other', color: '#D2600F', notes: '' });
export async function gymActs(): Promise<SportActivity[]> {
  const g = await findGym();
  return g ? getDb().sportActivities.where('sportId').equals(g.id).filter((a) => !a.deletedAt).toArray() : [];
}

/* ---------- Treino em andamento ---------- */

export const loadLive = async (): Promise<LiveWorkout | null> => {
  const v = await read<LiveWorkout | null>(LIVE);
  return v && Array.isArray(v.items) ? v : null;
};
export const saveLive = (w: LiveWorkout | null) => write(LIVE, w);

/** Começa pela ficha pedida ou pela da vez. Um treino já aberto continua de onde parou. */
export async function startWorkout(planId?: string, from?: LiveWorkout['from']): Promise<LiveWorkout | null> {
  const open = await loadLive();
  if (open && (!planId || open.planId === planId)) return open;
  const [plans, acts] = await Promise.all([loadPlans(), gymActs()]);
  const plan = plans.find((p) => p.id === planId) ?? nextPlan(plans, acts);
  if (!plan) return null;
  // Trocou de ficha no meio: o que já foi feito fica guardado antes.
  if (open && doneSets(open).length) await finishWorkout(open);
  const w: LiveWorkout = { planId: plan.id, name: plan.name, startedAt: nowIso(), items: prepare(plan.exercises, acts, (await loadSettings()).locale), restUntil: null, ...(from ? { from } : {}) };
  await saveLive(w);
  return w;
}

export interface Finished {
  activity: SportActivity;
  records: GymSet[];
}
/** Guarda o treino em Esportes; o hábito e o objetivo da academia se marcam por lá. */
export async function finishWorkout(w: LiveWorkout): Promise<Finished | null> {
  const sets = doneSets(w);
  if (!sets.length) return null;
  const [gym, before] = [await ensureGym(), await gymActs()];
  const start = new Date(w.startedAt);
  const date = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
  const today = new Date();
  const now = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  // Esquecido aberto: mais de 4 horas não é tempo de treino.
  const min = Math.max(1, Math.round((Date.now() - start.getTime()) / 60_000));
  if (w.from && !(await getDb().routeLogs.where('date').equals(w.from.date).filter((l) => l.kind === 'done' && !l.deletedAt && (l.of === `${w.from!.stop.source}:${w.from!.stop.refId}` || (l.source === w.from!.stop.source && l.refId === w.from!.stop.refId))).count())) await completeStop(w.from.stop, w.from.date, Math.min(min, 240));
  const activity = await saveActivity(null, { ...emptyActivityInput(gym.id, 'training', date), title: w.name.slice(0, 120), durationMin: min > 240 ? null : min, planId: w.planId, sets }, now);
  await saveLive(null);
  return { activity, records: newRecords(sets, before) };
}

/** "Fiz supino 3x10 com 20 quilos": entra no treino daquele dia. Devolve como desfazer. */
export async function addLifts(list: readonly GymExercise[], date: DateKey, today: DateKey): Promise<{ records: GymSet[]; undo: () => Promise<unknown> }> {
  const sets: GymSet[] = list.flatMap((e) => Array.from({ length: e.sets }, () => ({ ex: e.name, reps: e.reps, kg: e.kg, ...(e.unit ? { unit: e.unit } : {}) })));
  const gym = await ensureGym();
  const acts = await gymActs();
  const records = newRecords(sets, acts);
  const cur = acts.filter((a) => a.date === date && a.type === 'training').sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (cur) {
    const before = activityInputOf(cur);
    await saveActivity(cur.id, { ...before, sets: [...(cur.sets ?? []), ...sets] }, today);
    return { records, undo: () => saveActivity(cur.id, { ...before, sets: cur.sets ?? [] }, today) };
  }
  const a = await saveActivity(null, { ...emptyActivityInput(gym.id, 'training', date), sets }, today);
  return { records, undo: () => softDeleteActivity(a.id) };
}
export const newPlan = (name: string, exercises: GymExercise[]): GymPlan => ({ id: newId('gym'), name, exercises });
