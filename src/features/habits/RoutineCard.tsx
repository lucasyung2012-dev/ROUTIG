import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Play, SkipForward } from 'lucide-react';
import { MODULE_COLORS } from '@/app/moduleColors';
import { useSettings } from '@/app/SettingsProvider';
import { habitStop } from '@/data/journalRepo';
import { loadSteps, stepsOf, toggleStep } from '@/data/routineRepo';
import { completeStop } from '@/data/routeRepo';
import { todayKey } from '@/domain/dates';
import type { Habit } from '@/domain/habits';
import { iconFor } from '@/domain/routeIcons';
import { stepMinutes, turnOf } from '@/domain/routineRun';
import { lookFor } from '@/features/today/routeLook';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';
import { once } from '@/ui/inFlight';

interface Run {
  id: string;
  date: string;
  step: string;
  since: number;
  /** Passos pulados: voltam no fim da fila. */
  later: string[];
}
const KEY = 'routig.routineRun';
const read = (): Run | null => {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Run | null;
    return r?.date === todayKey() ? r : null;
  } catch {
    return null;
  }
};
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Uma rotina, um passo por vez: o tempo correndo, pular ou seguir. Hábito é uma coisa só e não passa por aqui. */
export function RoutineCards({ due }: { due: Habit[] }) {
  const today = todayKey();
  const done = useLiveQuery(() => loadSteps(today), [today]);
  const [run, setRun] = useState<Run | null>(read);
  useEffect(() => {
    try {
      if (run) localStorage.setItem(KEY, JSON.stringify(run));
      else localStorage.removeItem(KEY);
    } catch {
      /* sem armazenamento: a rotina só não lembra o passo ao fechar */
    }
  }, [run]);
  if (!done || !due.length) return null;
  const list = [...due].sort((a, b) => Number(b.id === run?.id) - Number(a.id === run?.id) || (a.time ?? '99').localeCompare(b.time ?? '99'));
  return (
    <div className="flex flex-col gap-4">
      {list.map((h) => (
        <RoutineCard key={h.id} habit={h} steps={stepsOf(h, done)} run={run?.id === h.id ? run : null} onRun={setRun} />
      ))}
    </div>
  );
}

function RoutineCard({ habit, steps, run, onRun }: { habit: Habit; steps: Array<{ id: string; text: string; done: boolean }>; run: Run | null; onRun: (r: Run | null) => void }) {
  const { t } = useSettings();
  const today = todayKey();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!run) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [run]);
  const left = steps.filter((s) => !s.done);
  const cur = turnOf(steps, run?.later ?? [], run?.step);
  if (!cur) return null;
  const min = stepMinutes(cur.text);
  const secs = run ? Math.max(0, Math.floor((now - run.since) / 1000)) : 0;
  const part = Math.min(1, secs / (min * 60));
  const over = secs > min * 60;
  const Icon = lookFor(cur.text, iconFor(cur.text, 'task')).icon;
  const total = left.reduce((n, s) => n + stepMinutes(s.text), 0);
  const c = 2 * Math.PI * 52;
  const go = (step: string, later: string[]) => onRun({ id: habit.id, date: today, step, since: Date.now(), later });
  const next = () => once(`habit:${habit.id}`, async () => {
    const rest = steps.map((s) => (s.id === cur.id ? { ...s, done: true } : s));
    const all = await toggleStep({ source: 'habit', refId: habit.id }, cur.id, today);
    if (all) {
      playSfx('finish');
      onRun(null);
      await completeStop(habitStop(habit, false), today, 0);
      return;
    }
    playSfx('done');
    const later = (run?.later ?? []).filter((x) => x !== cur.id);
    const n = turnOf(rest, later);
    if (n) go(n.id, later);
  });
  const tick = (id: string) => once(`habit:${habit.id}`, async () => {
    if (!(await toggleStep({ source: 'habit', refId: habit.id }, id, today))) return;
    onRun(null);
    await completeStop(habitStop(habit, false), today, 0);
  });
  const skip = () => {
    const later = [...(run?.later ?? []).filter((x) => x !== cur.id), cur.id];
    const n = turnOf(steps, later);
    playSfx('tap');
    if (n) go(n.id, later);
  };
  return (
    <section aria-label={habit.name} className="overflow-hidden rounded-[2rem] p-5 text-white" style={{ backgroundColor: MODULE_COLORS.habits[1] }}>
      <h2 className="font-display text-2xl font-bold leading-tight">{habit.name}</h2>
      <p className="mt-0.5 font-medium">{run ? t('routineRun.at', { n: steps.indexOf(steps.find((s) => s.id === cur.id)!) + 1, total: steps.length }) : [habit.time, t('routineRun.left', { count: left.length }), t('today.minutes', { count: total })].filter(Boolean).join(' · ')}</p>
      {run && (
        <div className="mt-4 flex flex-col items-center gap-2 text-center" aria-live="polite">
          <span className="relative flex h-44 w-44 items-center justify-center">
            <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90" aria-hidden>
              <circle cx="60" cy="60" r="52" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="9" />
              <circle cx="60" cy="60" r="52" fill="none" stroke={over ? '#FFD45C' : '#fff'} strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - part)} className="transition-[stroke-dashoffset] duration-1000 ease-linear" />
            </svg>
            <span className="flex flex-col items-center gap-1">
              <Icon className="h-12 w-12" strokeWidth={1.9} aria-hidden />
              <span className="font-display text-3xl font-bold tabular">{clock(over ? secs - min * 60 : min * 60 - secs)}</span>
            </span>
          </span>
          <p className="font-display text-3xl font-bold leading-tight">{cur.text}</p>
          {over && <p className="font-semibold text-[#FFE39A]">{t('routineRun.over')}</p>}
        </div>
      )}
      <ol className="mt-4 flex flex-col">
        {steps.map((s, i) => (
          <li key={s.id}>
            <button type="button" aria-pressed={s.done} onClick={() => (s.id === cur.id && !s.done && run ? void next() : void tick(s.id))} className={cn('flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left font-medium', run && s.id === cur.id && 'bg-white/15 font-bold')}>
              <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-white text-sm font-bold', s.done && 'bg-white text-[#0A6672]')}>{s.done ? <Check className="h-4 w-4" strokeWidth={3.5} aria-hidden /> : i + 1}</span>
              <span className={cn('min-w-0 flex-1', s.done && 'line-through')}>{s.text}</span>
              <span className="text-sm tabular">{t('today.minutes', { count: stepMinutes(s.text) })}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="mt-4 flex gap-2">
        {run ? (
          <>
            {left.length > 1 && (
              <button type="button" onClick={skip} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-black/25 px-5 text-lg font-bold active:scale-95">
                <SkipForward className="h-5 w-5" aria-hidden />
                {t('routineRun.skip')}
              </button>
            )}
            <button type="button" onClick={() => void next()} className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-white px-4 text-lg font-bold text-[#0A4C55] active:scale-95">
              <Check className="h-6 w-6" strokeWidth={3} aria-hidden />
              {t(left.length > 1 ? 'routineRun.next' : 'routineRun.last')}
            </button>
          </>
        ) : (
          <button type="button" onClick={() => (playSfx('start'), go(cur.id, []))} className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-white px-4 text-lg font-bold text-[#0A4C55] active:scale-95">
            <Play className="h-5 w-5 fill-current" aria-hidden />
            {t(left.length < steps.length ? 'routineRun.resume' : 'routineRun.start')}
          </button>
        )}
      </div>
    </section>
  );
}
