import { chapterName } from '@/features/library/units';
import { readMark } from '@/domain/route';
import { useEffect, useRef, useState } from 'react';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { focusResult } from '@/data/focusPicksRepo';
import { softDeleteFocusSession, updateFocusSession } from '@/data/focusRepo';
import { markStep } from '@/data/projectsRepo';
import { completeStop, linkSession } from '@/data/routeRepo';
import type { DateKey } from '@/domain/dates';
import { totalFocusMs, type FocusSession, type FocusTimer } from '@/domain/focus';
import { nextStepOf } from '@/domain/projects';
import type { FocusResult } from '@/domain/focusFacts';
import { nextStep, routeOf, shortName, type Stop } from '@/domain/route';
import { iconFor } from '@/domain/routeIcons';
import { useToast } from '@/ui/toast';
import { endHeld, readActive, writeActive, type ActiveStop } from './activeStop';
import { FocusDone } from './FocusDone';
import { useFocus } from './FocusProvider';

const EVENT = 'routig:focus-end';
/** "Encerrar", de qualquer tela: guarda o tempo e mostra o fim. */
export const endFocus = () => window.dispatchEvent(new Event(EVENT));

interface Over {
  session: FocusSession;
  result: FocusResult;
  /** Tempo cumprido não é tarefa terminada: aqui a pessoa diz. */
  ask: Stop | null;
  /** Foco num projeto: o passo que estava na vez. */
  step?: { project: string; id: string; title: string };
  date: DateKey;
  undo?: () => Promise<unknown>;
  /** Para continuar de onde parou. */
  timer: FocusTimer;
  active: ActiveStop | null;
}

/** A tarefa, o capítulo ou o passo em que esta sessão andou, para perguntar se terminou. */
async function stopOf(s: FocusSession): Promise<Stop | null> {
  const base = { from: '', minutes: s.actualMin, at: null, approx: false, done: false, short: false };
  if (s.taskId) {
    const task = await getDb().tasks.get(s.taskId);
    return task && !task.deletedAt && !task.completedAt ? { ...base, key: `task:${task.id}`, source: 'task', refId: task.id, title: task.title, icon: iconFor(task.title, 'task') } : null;
  }
  const g = s.ref?.type === 'goal' ? await getDb().goals.get(s.ref.id) : undefined;
  if (!g || g.deletedAt || routeOf(g).kind === 'rhythm') return null;
  const step = nextStep(g);
  return step.from ? { ...base, key: `goal:${g.id}`, source: 'goal', refId: g.id, title: step.text, from: step.from, icon: routeOf(g).icon } : null;
}

async function projectStep(s: FocusSession): Promise<Over['step']> {
  const p = s.ref?.type === 'project' && !s.taskId ? await getDb().projects.get(s.ref.id) : undefined;
  const m = p && !p.deletedAt ? nextStepOf(p.milestones) : undefined;
  return p && m ? { project: p.id, id: m.id, title: m.title } : undefined;
}

/** O fim do foco mora aqui, fora das telas: o tempo se guarda sozinho onde quer que a pessoa esteja. */
export function FocusEnd() {
  const { t, settings } = useSettings();
  const toast = useToast();
  const focus = useFocus();
  const [over, setOver] = useState<Over | null>(null);
  const busy = useRef(false);

  const run = async () => {
    const timer = focus.timer;
    if (!timer || busy.current) return;
    busy.current = true;
    try {
      const active = readActive();
      if (Math.round(totalFocusMs(timer, Date.now()) / 60_000) < 1) {
        writeActive(null);
        focus.discard();
        toast.show(t('focusMore.short'));
        return;
      }
      const session = await focus.finish('', !active);
      writeActive(null);
      let ask: Stop | null = null;
      let undo: Over['undo'];
      const date = active?.date ?? session.date;
      if (active) {
        const g = active.stop.source === 'goal' ? await getDb().goals.get(active.stop.refId) : undefined;
        // Hábito e objetivo de ritmo são tempo: cumpriu o tempo, cumpriu a parada.
        if (active.stop.source === 'habit' || active.stop.short || (g && routeOf(g).kind === 'rhythm')) undo = await completeStop(active.stop, date, session.actualMin);
        else ask = active.stop;
      } else ask = await stopOf(session);
      const result = await focusResult(session, settings.weekStartsOn);
      setOver({ session, result: { ...result, name: result.name || (active ? shortName(active.stop.title) : '') }, ask, step: ask || active ? undefined : await projectStep(session), date, undo, timer, active });
    } catch {
      toast.show(t('today.failed'), 'error');
    } finally {
      busy.current = false;
    }
  };
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    if (focus.ended && !endHeld()) void latest.current();
  }, [focus.ended]);
  useEffect(() => {
    const on = () => void latest.current();
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);

  if (!over) return null;
  const { session, ask, step, date } = over;
  const close = async (o: { finished?: boolean; note: string; drop?: boolean }) => {
    setOver(null);
    try {
      if (o.drop) {
        await over.undo?.();
        await softDeleteFocusSession(session.id);
        return toast.show(t('focusMore.dropped'));
      }
      if (o.note.trim()) await updateFocusSession(session.id, { notes: o.note.trim() });
      if (step && o.finished) {
        await markStep(step.project, step.id, true);
        toast.show(t('today.done', { title: step.title }), 'success', { label: t('today.undo'), run: () => void markStep(step.project, step.id, false) });
      } else if (ask && o.finished) {
        const back = await completeStop(ask, date, session.actualMin);
        toast.show(t('today.done', { title: ask.title }), 'success', { label: t('today.undo'), run: () => void back() });
      } else if (ask) await linkSession(session.id, ask.title, ask.icon, date, session.actualMin);
    } catch {
      toast.show(t('today.failed'), 'error');
    }
  };
  /** Mais tempo: o fim é desfeito e o mesmo foco segue, com o que já correu. */
  const more = async (n: number) => {
    setOver(null);
    try {
      await over.undo?.();
      await softDeleteFocusSession(session.id);
      const { kind, taskId, ref, environment, sound } = over.timer;
      const total = session.actualMin + n;
      focus.start({ mode: 'custom', kind, taskId, ref, environment, sound, customMin: total, ranMin: session.actualMin });
      if (over.active) writeActive({ ...over.active, stop: { ...over.active.stop, minutes: total } });
    } catch {
      toast.show(t('today.failed'), 'error');
    }
  };
  const chapter = ask && readMark(ask.from);
  return <FocusDone result={over.result} ask={ask ? (chapter ? chapterName(t, ask.title, chapter.n, chapter.unit) : ask.title) : (step?.title ?? null)} onMore={(n) => void more(n)} onClose={(o) => void close(o)} />;
}
