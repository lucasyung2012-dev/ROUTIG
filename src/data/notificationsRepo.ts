import { getDb } from './db';
import { nowIso } from '@/domain/ids';
import { addDays, todayKey, weekday, type DateKey } from '@/domain/dates';
import { occurrencesInRange } from '@/domain/events';
import { isClosedKind, statusKind } from '@/domain/tasks';
import { todayStatus } from '@/domain/habits';
import { isOpenGoal } from '@/domain/goals';
import { hasUserData, isBackupStale } from '@/domain/backup';
import { localIso, migrateNotifConfig, pruneKeys, type AlertInput, type NotifConfig } from '@/domain/notifications';
import { loadTasksConfig } from './tasksRepo';
import { currentCounts, listExports, loadBackupPrefs } from './backupRepo';
import { loadReportPrefs } from './weeklyReportRepo';
import { loadRouteDay, loadStreak } from './routeRepo';
import { loadWeekPlan } from './historyRepo';
import { shortName } from '@/domain/route';
import { nightAt } from '@/domain/night';
import { toMinutes } from '@/domain/events';
import { dayReportSeen } from './dayReportSeen';
import { reportDueToday, reportWeek } from '@/domain/weeklyReport';

const CONFIG_KEY = 'notifications';
const STATE_KEY = 'notifications.state';

export async function loadNotifConfig(): Promise<NotifConfig> {
  return migrateNotifConfig((await getDb().kv.get(CONFIG_KEY))?.value);
}

export async function saveNotifConfig(cfg: NotifConfig): Promise<void> {
  await getDb().kv.put({ key: CONFIG_KEY, value: migrateNotifConfig(cfg), updatedAt: nowIso() });
}

/** O que já foi visto (dispensado na central) e o que já foi avisado pelo aparelho: cada aviso, uma vez só. */
export interface NotifState {
  dismissed: Record<string, DateKey>;
  delivered: Record<string, DateKey>;
}

export async function loadNotifState(): Promise<NotifState> {
  const v = (await getDb().kv.get(STATE_KEY))?.value as Partial<NotifState> | undefined;
  return { dismissed: v?.dismissed ?? {}, delivered: v?.delivered ?? {} };
}

export async function saveNotifState(s: NotifState): Promise<void> {
  const today = todayKey();
  await getDb().kv.put({ key: STATE_KEY, value: { dismissed: pruneKeys(s.dismissed, today), delivered: pruneKeys(s.delivered, today) }, updatedAt: nowIso() });
}

/** Até onde olhar: "2 dias antes" precisa do compromisso de depois de amanhã. Menos que os 14 dias em que fica guardado o que já foi visto. */
const daysAhead = (reminders: readonly number[]) => Math.min(13, Math.max(1, ...reminders.map((m) => Math.ceil(m / 1440))));

/** Junta os dados reais de cada módulo para calcular os avisos de hoje. */
/** "Dormir à meia-noite" de hoje avisa na virada, e não na madrugada que já passou. */
const lateDay = (title: string, date: DateKey, time: string) => (nightAt(title, toMinutes(time)) >= 1440 ? addDays(date, 1) : date);

export async function gatherAlertInput(weekStartsOn: 0 | 1, now = new Date()): Promise<AlertInput> {
  const db = getDb();
  const today = todayKey(now);
  const yesterday = addDays(today, -1);
  const [tasks, tasksCfg, events, assessments, subjects, habits, habitLogs, goals, backupPrefs, exports, counts, reportPrefs] = await Promise.all([
    db.tasks.filter((t) => !t.deletedAt).toArray(),
    loadTasksConfig(),
    db.events.filter((e) => !e.deletedAt).toArray(),
    db.assessments.filter((a) => !a.deletedAt && a.score === null && !!a.date).toArray(),
    db.subjects.toArray(),
    db.habits.filter((h) => !h.deletedAt && !h.archived).toArray(),
    // O período de um hábito pode ser a semana, o mês ou o ano: o que já foi feito nele conta.
    db.habitLogs.where('date').between(addDays(today, -366), today, true, true).filter((l) => !l.deletedAt).toArray(),
    db.goals.filter((g) => !g.deletedAt).toArray(),
    loadBackupPrefs(),
    listExports(),
    currentCounts(),
    loadReportPrefs(),
  ]);
  const subjectName = new Map(subjects.map((s) => [s.id, s.name]));
  const logsByHabit = new Map<string, Map<DateKey, (typeof habitLogs)[number]>>();
  for (const l of habitLogs) {
    const m = logsByHabit.get(l.habitId) ?? new Map();
    m.set(l.date, l);
    logsByHabit.set(l.habitId, m);
  }
  let storageUse: number | null = null;
  try {
    const est = await navigator.storage?.estimate?.();
    if (est?.quota) storageUse = (est.usage ?? 0) / est.quota;
  } catch {
    storageUse = null;
  }
  // "Hoje não": o que a pessoa tirou do dia também não vira notificação.
  const skips = new Set((await db.routeLogs.where('date').anyOf([addDays(today, -1), today]).filter((l) => l.kind === 'skip' && !l.deletedAt).toArray()).map((l) => `${l.date}|${l.source}:${l.refId}`));
  const off = (ref: string, date: DateKey = today) => skips.has(`${date}|${ref}`);
  const [streak, day] = await Promise.all([loadStreak(today, weekStartsOn), loadRouteDay(today, today, weekStartsOn)]);
  return {
    today,
    now: localIso(now),
    openTasks: tasks.filter((t) => !off(`task:${t.id}`) && !(t.dueDate && t.dueDate < today && lateDay(t.title, t.dueDate, t.dueTime ?? '12:00') === today && off(`task:${t.id}`, t.dueDate)) && !isClosedKind(statusKind(tasksCfg, t.statusId))).map((t) => ({ id: t.id, title: t.title, dueDate: t.dueDate && t.dueTime ? lateDay(t.title, t.dueDate, t.dueTime) : t.dueDate, dueTime: t.dueTime })),
    assessments: assessments.filter((a) => a.date! >= today && a.date! <= addDays(today, 30)).map((a) => ({ id: a.id, name: a.name, subject: subjectName.get(a.subjectId) ?? '', date: a.date!, time: a.time })),
    events: events.flatMap((e) => occurrencesInRange(e, addDays(today, -1), addDays(today, daysAhead(e.reminders))).filter((o) => !off(`event:${e.id}:${o.seriesDate}`, o.date)).map((o) => ({ id: e.id, title: o.title, date: o.startTime ? lateDay(o.title, o.date, o.startTime) : o.date, startTime: o.startTime, ...(o.seriesDate !== o.date ? { series: o.seriesDate } : {}), reminders: e.reminders, approx: e.approx }))),
    habitsDue: habits.filter((h) => {
      if (off(`habit:${h.id}`)) return false;
      const st = todayStatus(h, logsByHabit.get(h.id) ?? new Map(), today, weekStartsOn);
      return st.due && !st.loggedToday;
    }),
    goals: goals.filter((g) => !off(`goal:${g.id}`) && isOpenGoal(g) && !!g.deadline).map((g) => ({ id: g.id, name: g.name, deadline: g.deadline! })),
    backupStale: isBackupStale(exports[0]?.at ?? null, backupPrefs, hasUserData(counts), now),
    storageUse,
    // Dia fora não tem convite.
    toGo: day.mode === 'away' ? [] : day.stops.filter((s) => !s.done && s.source === 'goal').map((s) => ({ id: s.refId, title: shortName(s.title), chapter: s.short ? null : (/^chapter:(\d+)$/.exec(s.from)?.[1] ?? null), icon: s.icon, minutes: s.minutes, part: day.parts.get(s.refId) ?? null })),
    dayReportDue: !dayReportSeen(yesterday) && (await loadRouteDay(yesterday, yesterday, weekStartsOn)).stops.some((s) => s.done),
    weeklyReportDue: reportDueToday(today, reportPrefs),
    ...(weekday(today) === 1 && (streak.days > 0 || goals.some((g) => isOpenGoal(g))) && (await loadWeekPlan()).closed !== reportWeek(today).to ? { weekOpen: true } : {}),
    // Só lembra quem já usa a rota (tem objetivo ou já concluiu alguma parada).
    ...(!streak.todayCounts && (streak.days > 0 || goals.some((g) => isOpenGoal(g))) ? { routePending: { streak: streak.days } } : {}),
  };
}

/* ---------- Avisos do aparelho (Parte 23.4) ---------- */

export type DeviceSupport = 'unsupported' | 'default' | 'granted' | 'denied';

/** O que este navegador permite. No iPad e no iPhone, só com o app adicionado à Tela de Início (iOS 16.4 ou mais novo). */
export function deviceSupport(): DeviceSupport {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission as DeviceSupport;
}

export async function requestDevicePermission(): Promise<DeviceSupport> {
  if (deviceSupport() === 'unsupported') return 'unsupported';
  try {
    return (await Notification.requestPermission()) as DeviceSupport;
  } catch {
    return deviceSupport();
  }
}

/** Mostra um aviso do aparelho (pelo service worker, quando houver). Devolve se conseguiu. */
export async function showDeviceNotification(title: string, body: string, tag: string, path = '/'): Promise<boolean> {
  if (deviceSupport() !== 'granted') return false;
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    if (reg) await reg.showNotification(title, { body, tag, data: { path }, icon: `${import.meta.env.BASE_URL}brand/routig-logo-original.png` });
    else new Notification(title, { body, tag });
    return true;
  } catch {
    return false;
  }
}
