import { z } from 'zod';
import { emojiOf } from './emoji';
import { iconFor, plain, type RouteIcon } from './routeIcons';
import { DAY_PARTS, type DayPart } from './route';
import { isExamTitle } from './study';
import { addDays, diffDays, startOfWeek, toDateKey, type DateKey } from './dates';

/* ---------- Notificações (Parte 23) ---------- */

/** Categorias (Parte 23.1). Compromissos são os eventos do Calendar; metas são os objetivos do Goals. */
export const NOTIF_CATEGORIES = ['tasks', 'assessments', 'events', 'habits', 'goals', 'focus', 'backup', 'storage', 'report', 'route'] as const;
export type NotifCategory = (typeof NOTIF_CATEGORIES)[number];

const time = z.string().regex(/^\d{2}:\d{2}$/);

/** Configuração (Parte 23.2): tipo, horário, antecedência, módulo, frequência, silêncio e concentração. */
export const notifConfigSchema = z.object({
  enabled: z.record(z.enum(NOTIF_CATEGORIES), z.boolean()),
  /** Horário do resumo do dia (tarefas de hoje, provas e prazos chegando, backup). */
  dailyTime: time,
  /** Horário do lembrete dos hábitos que faltam hoje. */
  habitTime: time,
  /** Lembretes do Relatório da semana na segunda (tarde e noite), depois que ela fechou. null = desligado. */
  reportAfternoon: time.nullable(),
  reportNight: time.nullable(),
  /** De manhã, o relatório de ontem que ainda não foi visto. null = desligado. */
  dayReport: time.nullable(),
  /** Avisar provas com quantos dias de antecedência. */
  assessmentDays: z.number().int().min(0).max(30),
  /** Avisar prazos de objetivos com quantos dias de antecedência. */
  goalDays: z.number().int().min(0).max(60),
  /** Eventos sem lembrete próprio: avisar com esta antecedência em minutos (0 = só os que têm lembrete). */
  eventDefaultMin: z.number().int().min(0).max(1440),
  /** Silêncio diário (ex.: 22:00 às 07:00). */
  quiet: z.object({ on: z.boolean(), from: time, to: time }),
  /** Silenciar tudo até este instante (ISO). */
  muteUntil: z.string().nullable(),
  /** Não avisar com uma sessão do Focus em andamento (Parte 23.2: períodos de concentração). */
  pauseDuringFocus: z.boolean(),
  /** Avisos do aparelho sem o conteúdo (Parte 23.3). */
  hideContent: z.boolean(),
  /** Usar os avisos do aparelho (além da central dentro do app). */
  system: z.boolean(),
});
export type NotifConfig = z.infer<typeof notifConfigSchema>;

export const DEFAULT_NOTIF_CONFIG: NotifConfig = {
  enabled: { tasks: true, assessments: true, events: true, habits: true, goals: true, focus: true, backup: true, storage: true, report: true, route: true },
  dailyTime: '07:30',
  habitTime: '19:00',
  reportAfternoon: '16:00',
  reportNight: '20:00',
  dayReport: '08:00',
  assessmentDays: 3,
  goalDays: 7,
  eventDefaultMin: 0,
  quiet: { on: true, from: '22:00', to: '07:00' },
  muteUntil: null,
  pauseDuringFocus: true,
  hideContent: false,
  system: false,
};

export function migrateNotifConfig(raw: unknown): NotifConfig {
  const r = raw && typeof raw === 'object' ? (raw as Partial<NotifConfig>) : {};
  const merged = { ...DEFAULT_NOTIF_CONFIG, ...r, enabled: { ...DEFAULT_NOTIF_CONFIG.enabled, ...(r.enabled ?? {}) }, quiet: { ...DEFAULT_NOTIF_CONFIG.quiet, ...(r.quiet ?? {}) } };
  // Tocava às 21:30, antes de o dia fechar.
  if (merged.dayReport === '21:30') merged.dayReport = DEFAULT_NOTIF_CONFIG.dayReport;
  const p = notifConfigSchema.safeParse(merged);
  return p.success ? p.data : { ...DEFAULT_NOTIF_CONFIG };
}

/** Um aviso: quando passa a valer, o que diz e para onde leva. */
export interface Alert {
  /** Chave estável: o mesmo aviso não aparece duas vezes. */
  key: string;
  category: NotifCategory;
  /** Uma linha só, com emoji: chave de tradução e variáveis. */
  title: { key: string; vars?: Record<string, string | number> };
  /** A partir de quando o aviso vale (ISO local). */
  at: string;
  path: string;
}

const atTime = (date: DateKey, hhmm: string) => `${date}T${hhmm}:00`;
const minus = (date: DateKey, hhmm: string, min: number) => {
  const d = new Date(`${date}T${hhmm}:00`);
  d.setMinutes(d.getMinutes() - min);
  return localIso(d);
};
export function localIso(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${toDateKey(d)}T${p(d.getHours())}:${p(d.getMinutes())}:00`;
}

export interface AlertInput {
  today: DateKey;
  /** O momento da conta (ISO local): o lembrete visto tarde diz quanto falta de verdade. Sem ele, a antecedência escolhida. */
  now?: string;
  /** Tarefas em aberto (o chamador já tirou as concluídas e as da lixeira). */
  openTasks: Array<{ id: string; title: string; dueDate: DateKey | null; dueTime: string | null }>;
  /** Provas e trabalhos sem nota, com data. */
  assessments: Array<{ id: string; name: string; subject: string; date: DateKey; time: string | null }>;
  /** Ocorrências de eventos de ontem a amanhã, com horário e lembretes (minutos antes). */
  events: Array<{ id: string; title: string; date: DateKey; startTime: string | null; reminders: number[]; approx?: boolean; /** O dia da série, quando esta vez mudou de dia. */ series?: DateKey }>;
  /** Hábitos esperados hoje e ainda sem registro. */
  habitsDue: Array<{ id: string; name: string }>;
  /** Objetivos em aberto com prazo. */
  goals: Array<{ id: string; name: string; deadline: DateKey }>;
  backupStale: boolean;
  /** Fração usada do armazenamento do aparelho (0 a 1), quando o aparelho informa. */
  storageUse: number | null;
  /** É segunda e o Relatório da semana ainda não foi enviado (opcional: sem o campo, sem lembrete). */
  weeklyReportDue?: boolean;
  /** Ontem teve alguma coisa feita e o relatório dele ainda não foi visto. */
  dayReportDue?: boolean;
  /** Segunda e a revisão da semana que fechou no domingo ainda não foi feita. */
  weekOpen?: boolean;
  /** Hoje ainda não tem nada feito: dias seguidos até ontem (opcional: sem o campo, sem lembrete). */
  routePending?: { streak: number };
  /** Objetivos da rota de hoje ainda por fazer, na ordem, com a parte do dia que combina (null = sem costume). */
  toGo?: Array<{ id: string; title: string; chapter: string | null; icon: RouteIcon; minutes: number; part: DayPart | null }>;
}

/* ---------- Frases com graça ---------- */

export type FunKind = 'exam' | 'calm' | 'food' | 'health' | 'trip' | 'party' | 'study' | 'sport' | 'other';
/** Quantas frases existem de cada tipo (notif.fun em pt.ts e en.ts). */
export const FUN_VARIANTS = 3;
const FUN_OF: Partial<Record<RouteIcon, FunKind>> = { food: 'food', health: 'health', trip: 'trip', party: 'party', study: 'study', language: 'study', book: 'study', sport: 'sport' };

/** Escolhe a frase: sempre a mesma para o mesmo aviso, diferente de um dia para o outro. */
export function pickVariant(seed: string, count: number): number {
  let h = 7;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % count;
}

const line = (kind: string, seed: string) => `notif.fun.${kind}.v${pickVariant(seed, FUN_VARIANTS)}`;
/** Assunto sério não leva graça. */
const SERIOUS = /\b(velorio|enterro|funeral|cirurgia|hospital|missa de|surgery|wake)/;
export const funKind = (title: string): FunKind => (SERIOUS.test(plain(title)) ? 'calm' : isExamTitle(title) ? 'exam' : (FUN_OF[iconFor(title)] ?? 'other'));
/** A hora do convite em cada parte do dia; à noite, a do lembrete do fim do dia. */
const PART_TIME: Record<Exclude<DayPart, 'evening'>, string> = { morning: '09:30', afternoon: '15:30' };
/** Tocar no aviso abre o Hoje com esta parada pronta para começar. */
export const goPath = (source: 'goal' | 'task', id: string) => `/?go=${source}:${id}`;

/**
 * Todos os avisos que valem até `nowIso` (e os próximos de hoje), a partir dos dados reais.
 * Nada é guardado aqui: a central decide o que já foi visto.
 */
export function computeAlerts(input: AlertInput, cfg: NotifConfig): Alert[] {
  const { today } = input;
  const out: Alert[] = [];
  const on = (c: NotifCategory) => cfg.enabled[c];
  const add = (category: NotifCategory, key: string, at: string, path: string, text: string, vars?: Record<string, string | number>) => out.push({ key, category, title: { key: text, vars }, at, path });
  const morning = atTime(today, cfg.dailyTime);
  const night = atTime(today, cfg.habitTime);
  if (on('tasks')) {
    const overdue = input.openTasks.filter((t) => t.dueDate && t.dueDate < today);
    if (overdue.length) add('tasks', `tasks-overdue:${today}`, morning, '/tasks', 'notif.a.overdue', { count: overdue.length });
    const mine = input.openTasks.filter((t) => t.dueDate === today);
    for (const t of mine.filter((x) => x.dueTime)) add('tasks', `task:${t.id}:${today}`, minus(today, t.dueTime!, 15), goPath('task', t.id), 'notif.a.taskAt', { e: emojiOf(t.title, 'task'), title: t.title, time: t.dueTime! });
    // Sem hora: um aviso só, por mais tarefas que sejam.
    const loose = mine.filter((x) => !x.dueTime);
    const t = loose[0];
    if (t) add('tasks', loose.length > 1 ? `tasks:${today}` : `task:${t.id}:${today}`, morning, goPath('task', t.id), loose.length > 1 ? 'notif.a.tasks' : line('task', today), { e: emojiOf(t.title, 'task'), title: t.title, count: loose.length });
  }
  if (on('assessments'))
    for (const a of input.assessments) {
      const days = diffDays(a.date, today);
      if (days < 0 || days > cfg.assessmentDays) continue;
      add('assessments', `assessment:${a.id}:${today}`, morning, `/academy/assessments/${a.id}`, days === 0 ? 'notif.a.assessmentToday' : 'notif.a.assessmentIn', { name: a.name, subject: a.subject, count: days });
    }
  if (on('events'))
    for (const e of input.events) {
      if (!e.startTime) continue;
      const leads = e.reminders.length ? e.reminders : cfg.eventDefaultMin > 0 ? [cfg.eventDefaultMin] : [];
      const start = atTime(e.date, e.startTime);
      const now = input.now;
      // Já tocou e ainda não começou: fica só o mais perto, senão o mesmo compromisso apareceria duas vezes igual.
      const due = now ? leads.filter((m) => m > 0 && minus(e.date, e.startTime!, m) <= now) : [];
      for (const m of leads) {
        if (now && (m > 0 ? start <= now || (due.includes(m) && m > Math.min(...due)) : e.date < today)) continue;
        const real = now && due.includes(m) ? Math.max(1, Math.round((new Date(start).getTime() - new Date(now).getTime()) / 60_000)) : m;
        // De longe, hora cheia: "48h", e não "47h59".
        const left = real !== m && real >= 120 ? Math.round(real / 60) * 60 : real;
        const kind = m > 0 ? 'soon' : funKind(e.title);
        // Mudada para um dia que já tem outra vez da série: chave só dela.
        add('events', `event:${e.id}:${e.date}:${m}${e.series ? `:${e.series}` : ''}`, minus(e.date, e.startTime, m), '/calendar', line(kind, `${e.title}${e.date}`), { e: emojiOf(e.title), title: e.title, time: `${e.approx ? '≈ ' : ''}${e.startTime}`, lead: left < 60 ? `${left} min` : `${Math.floor(left / 60)}h${left % 60 ? String(left % 60).padStart(2, '0') : ''}` });
      }
    }
  if (on('habits') && input.habitsDue.length) {
    const more = input.habitsDue.length - 2;
    add('habits', `habits:${today}`, night, '/', more > 0 ? 'notif.a.habitsMore' : 'notif.a.habits', { e: emojiOf(input.habitsDue[0]!.name, 'habit'), names: input.habitsDue.slice(0, 2).map((h) => h.name).join(', '), count: more });
  }
  if (on('goals'))
    for (const g of input.goals) {
      const days = diffDays(g.deadline, today);
      if (days < 0 || days > cfg.goalDays) continue;
      add('goals', `goal:${g.id}:${today}`, morning, `/goals/${g.id}`, days === 0 ? 'notif.a.goalToday' : 'notif.a.goalIn', { name: g.name, count: days });
    }
  // Uma vez por semana basta: visto na segunda, não volta na terça.
  if (on('backup') && input.backupStale) add('backup', `backup:${startOfWeek(today, 1)}`, morning, '/settings/backup', 'notif.a.backup');
  if (on('storage') && input.storageUse !== null && input.storageUse >= 0.8) add('storage', `storage:${today}`, morning, '/library', 'notif.a.storage', { pct: Math.round(input.storageUse * 100) });
  if (on('report') && input.weeklyReportDue)
    for (const [slot, hhmm] of [['afternoon', cfg.reportAfternoon], ['night', cfg.reportNight]] as const) if (hhmm) add('report', `report:${slot}:${today}`, atTime(today, hhmm), '/insights/weekly', slot === 'afternoon' ? 'notif.a.reportAfternoon' : 'notif.a.reportNight');
  // Na segunda, a revisão da semana já basta.
  if (on('report') && input.dayReportDue && !input.weekOpen && cfg.dayReport) add('report', `day:${today}`, atTime(today, cfg.dayReport), `/insights/weekly?dia=${addDays(today, -1)}`, 'notif.a.dayReport');
  if (on('report') && input.weekOpen) add('report', `week:${today}`, morning, '/week', 'notif.a.week');
  if (on('route')) {
    // Convites: um por parte do dia. Sem costume nenhum, um só, à tarde, enquanto o dia está em branco.
    const toGo = input.toGo ?? [];
    const known = DAY_PARTS.flatMap((p) => toGo.filter((g) => g.part === p).slice(0, 1));
    const go = known.length ? known : input.routePending ? toGo.slice(0, 1) : [];
    for (const g of go) {
      const part = g.part ?? 'afternoon';
      add('route', `go:${g.id}:${today}`, atTime(today, part === 'evening' ? cfg.habitTime : PART_TIME[part]), goPath('goal', g.id), g.chapter ? 'notif.a.goChapter' : line('go', `${g.id}${today}`), { e: emojiOf(g.title, g.icon), title: g.title, n: g.chapter ?? '', min: g.minutes });
    }
    // De noite basta um: o convite já faz o papel do lembrete.
    if (input.routePending && !go.some((g) => g.part === 'evening')) {
      const { streak } = input.routePending;
      add('route', `route:${today}`, night, toGo[0] ? goPath('goal', toGo[0].id) : '/', line(streak > 0 ? 'streak' : 'start', today), { count: streak });
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

/** Está no silêncio diário? O período pode virar a noite (22:00 → 07:00). */
export function inQuietHours(cfg: NotifConfig, now: Date): boolean {
  if (!cfg.quiet.on) return false;
  const p = (n: number) => String(n).padStart(2, '0');
  const hm = `${p(now.getHours())}:${p(now.getMinutes())}`;
  const { from, to } = cfg.quiet;
  return from <= to ? hm >= from && hm < to : hm >= from || hm < to;
}

/** Pode avisar pelo aparelho agora? Silêncio, "silenciar até" e concentração seguram o aviso (ele continua na central). */
export function canDeliver(cfg: NotifConfig, now: Date, focusRunning: boolean): boolean {
  if (!cfg.system) return false;
  if (cfg.muteUntil && new Date(cfg.muteUntil) > now) return false;
  if (inQuietHours(cfg, now)) return false;
  if (cfg.pauseDuringFocus && focusRunning) return false;
  return true;
}

/** Chaves velhas saem do registro de vistos (as chaves terminam com a data). */
export function pruneKeys(keys: Record<string, string>, today: DateKey, keepDays = 14): Record<string, string> {
  const limit = addDays(today, -keepDays);
  return Object.fromEntries(Object.entries(keys).filter(([, d]) => d >= limit));
}
