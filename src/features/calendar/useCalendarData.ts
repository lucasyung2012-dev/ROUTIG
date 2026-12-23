import { useMemo, type CSSProperties } from 'react';
import { isSeason, SEASON_COLOR, seasonKind } from '@/domain/seasons';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { loadCalendarConfig, migrateCalendarConfig, type CalendarConfig } from '@/data/eventsRepo';
import { addDays, type DateKey } from '@/domain/dates';
import { isExpectedDay, isPausedOn, logMeets, scheduleAt } from '@/domain/habits';
import { isOpenGoal } from '@/domain/goals';
import { findConflicts, occurrencesInRange, toMinutes, type CalendarEvent, type EventCategory, type EventOccurrence, type EventTone } from '@/domain/events';
import { isClosedKind, statusKind, type Task } from '@/domain/tasks';
import { useTasksData, type TasksData } from '@/features/tasks/useTasksData';
import { habitColor } from '@/features/today/routeLook';
import { focusCalendarItems, languageCalendarItems, musicCalendarItems, sportCalendarItems } from './moduleItems';

/** Um item no calendário: ocorrência de evento ou tarefa com prazo (o registro original, nunca uma cópia). */
export interface CalendarItem {
  key: string;
  kind: 'event' | 'task' | 'milestone' | 'assessment' | 'study' | 'habit' | 'goal' | 'sport' | 'language' | 'music' | 'focus';
  date: DateKey;
  endDate: DateKey;
  allDay: boolean;
  /** Minutos desde 0h; null em dia inteiro. */
  start: number | null;
  end: number | null;
  title: string;
  location: string;
  tone: EventTone;
  /** Cor própria (categoria com cor da paleta, ou a cor do projeto no marco). */
  color?: string;
  categoryId: string | null;
  done: boolean;
  occurrence?: EventOccurrence;
  task?: Task;
  /** Marco de projeto: abre o projeto. */
  projectId?: string;
  /** Disciplina da Academy (sessão de estudo e avaliação). */
  subjectId?: string;
  /** Avaliação da Academy: abre a própria avaliação. */
  assessmentId?: string;
  /** Hábito: abre o hábito. */
  habitId?: string;
  /** Prazo ou marco de objetivo: abre o objetivo. */
  goalId?: string;
  /** Atividade esportiva: abre o esporte. */
  sportId?: string;
  /** Sessão de idioma: abre o idioma. */
  languageId?: string;
  /** Treino de música: abre a música (quando foi uma só) ou o instrumento. */
  instrumentId?: string;
  songId?: string;
  conflictWith: string[];
}

export interface CalendarData {
  loading: boolean;
  events: CalendarEvent[];
  trash: CalendarEvent[];
  config: CalendarConfig;
  tasks: TasksData;
  itemsInRange: (from: DateKey, to: DateKey, opts: { showTasks: boolean; categoryId: string | null }) => CalendarItem[];
}

const TASK_DURATION = 30;

/**
 * `range`: período visível. Só com ele entram Esportes, Idiomas e Focus, lidos apenas desse período
 * (os outros usos do calendário, como o Dashboard, seguem como antes).
 */
export function useCalendarData(range?: { from: DateKey; to: DateKey }): CalendarData {
  const { t } = useSettings();
  const rangeFrom = range?.from ?? null;
  const rangeTo = range?.to ?? null;
  const sports = useLiveQuery(async () => (rangeFrom ? getDb().sports.filter((s) => !s.deletedAt).toArray() : []), [rangeFrom]);
  const sportActs = useLiveQuery(
    async () => (rangeFrom && rangeTo ? getDb().sportActivities.where('date').between(rangeFrom, rangeTo, true, true).filter((a) => !a.deletedAt).toArray() : []),
    [rangeFrom, rangeTo],
  );
  const languages = useLiveQuery(async () => (rangeFrom ? getDb().languages.filter((l) => !l.deletedAt).toArray() : []), [rangeFrom]);
  const langSessions = useLiveQuery(
    async () => (rangeFrom && rangeTo ? getDb().languageSessions.where('date').between(rangeFrom, rangeTo, true, true).filter((s) => !s.deletedAt).toArray() : []),
    [rangeFrom, rangeTo],
  );
  const music = useLiveQuery(async () => {
    if (!rangeFrom || !rangeTo) return null;
    const db = getDb();
    const [instruments, songs, practice] = await Promise.all([db.instruments.toArray(), db.songs.toArray(), db.practiceSessions.where('date').between(rangeFrom, rangeTo, true, true).toArray()]);
    return { instruments, songs, practice };
  }, [rangeFrom, rangeTo]);
  const focusSessions = useLiveQuery(
    async () => (rangeFrom && rangeTo ? getDb().focusSessions.where('date').between(rangeFrom, rangeTo, true, true).filter((s) => !s.deletedAt).toArray() : []),
    [rangeFrom, rangeTo],
  );
  const all = useLiveQuery(() => getDb().events.toArray(), []);
  const config = useLiveQuery(() => loadCalendarConfig(), []);
  const projects = useLiveQuery(() => getDb().projects.filter((p) => !p.deletedAt).toArray(), []);
  const assessments = useLiveQuery(() => getDb().assessments.filter((a) => !a.deletedAt && !!a.date).toArray(), []);
  const subjects = useLiveQuery(() => getDb().subjects.filter((s) => !s.deletedAt).toArray(), []);
  const sessions = useLiveQuery(() => getDb().studySessions.filter((s) => !s.deletedAt).toArray(), []);
  const habits = useLiveQuery(() => getDb().habits.filter((h) => !h.deletedAt && !h.archived && h.showInCalendar).toArray(), []);
  const habitLogs = useLiveQuery(() => getDb().habitLogs.filter((l) => !l.deletedAt).toArray(), []);
  const goals = useLiveQuery(() => getDb().goals.filter((g) => !g.deletedAt && isOpenGoal(g)).toArray(), []);
  const tasks = useTasksData();

  return useMemo(() => {
    const events = (all ?? []).filter((e) => !e.deletedAt);
    const cfg = config ?? migrateCalendarConfig(undefined);
    const toneOf = (id: string) => cfg.categories.find((c) => c.id === id)?.tone ?? 'neutral';
    const colorOf = (id: string) => cfg.categories.find((c) => c.id === id)?.color ?? undefined;

    const itemsInRange: CalendarData['itemsInRange'] = (from, to, opts) => {
      const items: CalendarItem[] = [];
      for (const e of events) {
        for (const o of occurrencesInRange(e, from, to)) {
          if (opts.categoryId && o.categoryId !== opts.categoryId) continue;
          const start = o.startTime ? toMinutes(o.startTime) : null;
          items.push({
            key: `e:${e.id}:${o.seriesDate}`,
            kind: 'event',
            date: o.date,
            endDate: o.endDate,
            allDay: o.allDay,
            start,
            end: start === null ? null : Math.min(start + o.durationMin, 24 * 60),
            title: o.title,
            location: o.location,
            tone: toneOf(o.categoryId),
            color: isSeason(e) ? SEASON_COLOR[seasonKind(e)] : colorOf(o.categoryId),
            categoryId: o.categoryId,
            done: false,
            occurrence: o,
            conflictWith: [],
          });
        }
      }
      // O filtro de categoria vale só para eventos: os itens dos outros módulos não têm categoria e continuam visíveis.
      if (opts.showTasks) {
        for (const t of tasks.active) {
          if (!t.dueDate || t.dueDate < from || t.dueDate > to) continue;
          const start = t.dueTime ? toMinutes(t.dueTime) : null;
          items.push({
            key: `t:${t.id}`,
            kind: 'task',
            date: t.dueDate,
            endDate: t.dueDate,
            allDay: start === null,
            start,
            end: start === null ? null : Math.min(start + TASK_DURATION, 24 * 60),
            title: t.title,
            location: '',
            tone: 'violet',
            categoryId: null,
            done: isClosedKind(statusKind(tasks.config, t.statusId)),
            task: t,
            conflictWith: [],
          });
        }
      }
      // Marcos de projetos (dia inteiro), lidos do próprio projeto, sem cópia.
      {
        for (const p of projects ?? []) {
          for (const m of p.milestones) {
            if (!m.date || m.date < from || m.date > to) continue;
            items.push({
              key: `m:${p.id}:${m.id}`,
              kind: 'milestone',
              date: m.date,
              endDate: m.date,
              allDay: true,
              start: null,
              end: null,
              title: `◆ ${m.title} · ${p.name}`,
              location: '',
              tone: 'amber',
              color: p.color,
              categoryId: null,
              done: m.done,
              projectId: p.id,
              conflictWith: [],
            });
          }
        }
        // Provas e trabalhos da Academy, lidos da própria avaliação (Parte 1.2: aparecem no Calendar, sem cópia).
        const subjectById = new Map((subjects ?? []).map((s) => [s.id, s]));
        for (const a of assessments ?? []) {
          const s = subjectById.get(a.subjectId);
          if (!s || !a.date || a.date < from || a.date > to) continue;
          const start = a.time ? toMinutes(a.time) : null;
          items.push({
            key: `a:${a.id}`,
            kind: 'assessment',
            date: a.date,
            endDate: a.date,
            allDay: start === null,
            start,
            end: start === null ? null : Math.min(start + 60, 24 * 60),
            title: `${a.name} · ${s.name}`,
            location: '',
            tone: 'rose',
            color: s.color,
            categoryId: null,
            done: a.score !== null,
            subjectId: s.id,
            assessmentId: a.id,
            conflictWith: [],
          });
        }
        // Sessões de estudo planejadas (Parte 9.8); as puladas não aparecem.
        for (const ss of sessions ?? []) {
          const s = subjectById.get(ss.subjectId);
          if (!s || ss.status === 'skipped' || ss.date < from || ss.date > to) continue;
          const start = ss.time ? toMinutes(ss.time) : null;
          items.push({
            key: `s:${ss.id}`,
            kind: 'study',
            date: ss.date,
            endDate: ss.date,
            allDay: start === null,
            start,
            end: start === null ? null : Math.min(start + ss.durationMin, 24 * 60),
            title: `${ss.kind === 'review' ? '↻' : '✎'} ${s.name}`,
            location: '',
            tone: 'teal',
            color: s.color,
            categoryId: null,
            done: ss.status === 'done',
            subjectId: s.id,
            conflictWith: [],
          });
        }
        // Hábitos marcados para aparecer no Calendar (Parte 14.5): só os de dias certos, lidos do próprio hábito.
        const doneDays = new Set((habitLogs ?? []).map((l) => `${l.habitId}:${l.date}`));
        const logValue = new Map((habitLogs ?? []).map((l) => [`${l.habitId}:${l.date}`, l.value]));
        for (const h of habits ?? []) {
          for (let d = from < h.startDate ? h.startDate : from; d <= to; d = addDays(d, 1)) {
            const s = scheduleAt(h, d);
            if (!s || (s.period !== 'day' && s.period !== 'interval') || !isExpectedDay(s, d) || isPausedOn(h, d)) continue;
            const start = h.time ? toMinutes(h.time) : null;
            const key = `${h.id}:${d}`;
            items.push({
              key: `h:${key}`,
              kind: 'habit',
              date: d,
              endDate: d,
              allDay: start === null,
              start,
              end: start === null ? null : Math.min(start + 30, 24 * 60),
              title: `↻ ${h.name}`,
              location: '',
              tone: 'teal',
              color: habitColor(h),
              categoryId: null,
              done: doneDays.has(key) && logMeets(h.method, s, logValue.get(key) ?? 0),
              habitId: h.id,
              conflictWith: [],
            });
          }
        }
        // Prazos e marcos com data dos objetivos em aberto (Parte 15), lidos do próprio objetivo.
        for (const g of goals ?? []) {
          const dated: Array<{ key: string; date: string; title: string; done: boolean }> = [];
          if (g.deadline) dated.push({ key: `g:${g.id}`, date: g.deadline, title: `◎ ${g.name}`, done: false });
          for (const m of g.milestones) if (m.date) dated.push({ key: `gm:${g.id}:${m.id}`, date: m.date, title: `◇ ${m.title} · ${g.name}`, done: m.done });
          for (const d of dated) {
            if (d.date < from || d.date > to) continue;
            items.push({ key: d.key, kind: 'goal', date: d.date, endDate: d.date, allDay: true, start: null, end: null, title: d.title, location: '', tone: 'amber', categoryId: null, done: d.done, goalId: g.id, conflictWith: [] });
          }
        }
        // Esportes, Idiomas e Focus: só leitura, do próprio registro (fora da lixeira e de pai apagado).
        items.push(
          ...sportCalendarItems(sports ?? [], sportActs ?? [], from, to, {
            type: (x) => t(`sports.types.${x}`),
            outcome: (x) => t(`sports.outcomes.${x}`),
          }),
          ...languageCalendarItems(languages ?? [], langSessions ?? [], from, to, (x) => t(`languages.activities.${x}`)),
          ...(music ? musicCalendarItems(music.instruments, music.songs, music.practice, from, to) : []),
          ...focusCalendarItems(focusSessions ?? [], from, to, (kind, min) => `${t('modules.focus')}: ${t(`focus.kinds.${kind}`)} · ${min} min`),
        );
      }
      // Conflitos: só entre eventos com horário (tarefas não ocupam agenda).
      const slots = items
        .filter((i) => i.kind === 'event' && i.start !== null && i.end !== null)
        .map((i) => ({ key: i.key, date: i.date, start: i.start!, end: i.end!, title: i.title }));
      const byKey = new Map(items.map((i) => [i.key, i]));
      for (const [a, b] of findConflicts(slots)) {
        byKey.get(a.key)?.conflictWith.push(b.title);
        byKey.get(b.key)?.conflictWith.push(a.title);
      }
      return items.sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? -1) - (b.start ?? -1) || a.title.localeCompare(b.title));
    };

    return {
      loading: all === undefined || config === undefined || tasks.loading,
      events,
      trash: (all ?? []).filter((e) => e.deletedAt).sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? '')),
      config: cfg,
      tasks,
      itemsInRange,
    };
  }, [all, config, tasks, projects, assessments, subjects, sessions, habits, habitLogs, goals, sports, sportActs, languages, langSessions, music, focusSessions, t]);
}

export function useCategoryName() {
  const { t } = useSettings();
  return (c: EventCategory | undefined): string => {
    if (!c) return '—';
    if (c.name) return c.name;
    switch (c.id) {
      case 'appointment':
      case 'class':
      case 'exam':
      case 'deadline':
      case 'holiday':
      case 'vacation':
      case 'travel':
      case 'extracurricular':
      case 'other':
        return t(`calendar.categories.${c.id}`);
      default:
        return c.id;
    }
  };
}

/** Classes por cor (literais, para o Tailwind encontrar). */
export const TONE_ITEM: Record<EventTone, { chip: string; bar: string; dot: string }> = {
  violet: { chip: 'bg-violet/15 text-fg', bar: 'bg-violet', dot: 'bg-violet' },
  blue: { chip: 'bg-blue/15 text-fg', bar: 'bg-blue', dot: 'bg-blue' },
  teal: { chip: 'bg-teal/15 text-fg', bar: 'bg-teal', dot: 'bg-teal' },
  amber: { chip: 'bg-amber/15 text-fg', bar: 'bg-amber', dot: 'bg-amber' },
  rose: { chip: 'bg-rose/15 text-fg', bar: 'bg-rose', dot: 'bg-rose' },
  neutral: { chip: 'bg-surface-3 text-fg', bar: 'bg-subtle', dot: 'bg-subtle' },
};

export const EVENT_TONES: EventTone[] = ['violet', 'blue', 'teal', 'amber', 'rose', 'neutral'];

type Look = { className: string; style?: CSSProperties };

/** Classes e estilo de um item: tom do tema (claro/escuro) ou a cor própria da paleta. */
export function toneLook(tone: EventTone, color?: string | null): { chip: Look; bar: Look; dot: Look } {
  if (!color) return { chip: { className: TONE_ITEM[tone].chip }, bar: { className: TONE_ITEM[tone].bar }, dot: { className: TONE_ITEM[tone].dot } };
  const solid = { className: 'ring-1 ring-inset ring-line/60', style: { background: color } };
  // Fundo do pedaço: a cor com 15% de opacidade, igual aos tons do tema.
  return { chip: { className: 'text-fg', style: { background: `${color}26` } }, bar: solid, dot: solid };
}
