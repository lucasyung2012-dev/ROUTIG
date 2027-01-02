import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Plus, X, type LucideIcon, LoaderCircle } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { createHabit, softDeleteHabit } from '@/data/habitsRepo';
import type { DayHabit } from '@/data/routeRepo';
import { todayKey } from '@/domain/dates';
import { emptyHabitInput } from '@/domain/habits';
import { iconFor } from '@/domain/routeIcons';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';
import { useToast } from '@/ui/toast';
import { useGoing } from '@/ui/inFlight';
import { Confetti } from './Celebrate';
import { forWhite, habitColor, lookFor } from './routeLook';

const iconOf = (name: string): LucideIcon => lookFor(name, iconFor(name, 'habit')).icon;

const HOLD = 550;
const HIDE_KEY = 'routig.habits.ideasOff';

/** Os hábitos do dia, em bolinhas em cima da rota. Segurar enche de cor; um toque sem querer não marca nada. */
export function HabitRow({ habits, onToggle }: { habits: DayHabit[]; onToggle: (h: DayHabit) => void }) {
  const { t } = useSettings();
  const navigate = useNavigate();
  const done = habits.filter((h) => h.done).length;
  const all = habits.length > 0 && done === habits.length;
  const [hint, setHint] = useState(false);
  const [party, setParty] = useState(false);
  const before = useRef(all);
  useEffect(() => {
    if (all && !before.current) {
      setParty(true);
      playSfx('finish');
      const id = window.setTimeout(() => setParty(false), 1800);
      before.current = all;
      return () => window.clearTimeout(id);
    }
    before.current = all;
  }, [all]);
  useEffect(() => {
    if (!hint) return;
    const id = window.setTimeout(() => setHint(false), 2600);
    return () => window.clearTimeout(id);
  }, [hint]);
  if (!habits.length) return <Ideas />;
  return (
    <section className="relative mt-4 rounded-3xl bg-surface p-5 shadow-soft" aria-labelledby="habit-row">
      {party && (
        <span className="absolute left-1/2 top-1/2">
          <Confetti count={30} reach={190} />
        </span>
      )}
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="habit-row" className="text-xl font-bold tracking-tight text-fg">
          {t('habitRow.title')}
        </h2>
        <p aria-live="polite" className={cn('text-sm font-semibold', hint ? 'animate-pop text-accent' : all ? 'text-success' : 'text-muted')}>
          {hint ? t('habitRow.hold') : all ? t('habitRow.all') : t('habitRow.count', { done, total: habits.length })}
        </p>
      </div>
      <ul className="-mx-5 mt-3 flex snap-x gap-2.5 overflow-x-auto px-5 pb-1 [scroll-padding:1.25rem] [scrollbar-width:none]">
        {habits.map((h) => (
          <Tile key={h.id} habit={h} few={habits.length < 3} onDone={() => onToggle(h)} onShort={() => setHint(true)} />
        ))}
        <li className="shrink-0 snap-start">
          <button type="button" onClick={() => navigate('/habits')} className="flex h-[7.25rem] w-16 flex-col items-center justify-center gap-1.5 rounded-2xl bg-surface-2 text-xs font-semibold text-muted transition active:scale-95">
            <Plus className="h-6 w-6" aria-hidden />
            {t('habitRow.new')}
          </button>
        </li>
      </ul>
    </section>
  );
}

/** Um hábito num bloco da cor dele: segurar enche o bloco de baixo para cima, como um copo. */
function Tile({ habit: h, few, onDone, onShort }: { habit: DayHabit; few: boolean; onDone: () => void; onShort: () => void }) {
  const { t } = useSettings();
  const wait = useGoing().has(`habit:${h.id}`);
  const [holding, setHolding] = useState(false);
  const timer = useRef(0);
  const from = useRef({ x: 0, y: 0 });
  const fired = useRef(false);
  const cancel = () => {
    window.clearTimeout(timer.current);
    setHolding(false);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const down = (e: RPointerEvent) => {
    if (e.button > 0) return;
    fired.current = false;
    from.current = { x: e.clientX, y: e.clientY };
    setHolding(true);
    timer.current = window.setTimeout(() => {
      fired.current = true;
      setHolding(false);
      navigator.vibrate?.(30);
      onDone();
    }, HOLD);
  };
  const Icon = iconOf(h.name);
  const color = forWhite(habitColor(h));
  const full = h.done || holding;
  return (
    <li className={cn('snap-start', few ? 'min-w-[8.5rem] flex-1' : 'w-[6.75rem] shrink-0')}>
      <button
        type="button"
        aria-pressed={h.done}
        aria-busy={wait || undefined}
        aria-label={h.goalName ? t('habitRow.ofGoal', { name: h.name, goal: h.goalName }) : h.name}
        onPointerDown={down}
        onPointerMove={(e) => Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y) > 10 && cancel()}
        onPointerUp={cancel}
        onPointerCancel={cancel}
        onPointerLeave={cancel}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          // Teclado e leitor de tela não seguram: um acionamento vale. Com o dedo, só segurando.
          if (e.detail === 0) onDone();
          else if (!fired.current) onShort();
        }}
        className={cn('relative flex h-[7.25rem] w-full select-none flex-col justify-between overflow-hidden rounded-2xl p-3 text-left transition duration-300 [-webkit-touch-callout:none] [touch-action:pan-x_pan-y]', holding && 'scale-95')}
        style={{ backgroundColor: `color-mix(in srgb, ${color} var(--tint), rgb(var(--surface)))` }}
      >
        <span className="absolute inset-0 origin-bottom transition-transform ease-out" style={{ background: `linear-gradient(200deg, color-mix(in srgb, ${color} 88%, white), ${color} 55%)`, transform: `scaleY(${full ? 1 : (h.part ?? 0)})`, transitionDuration: holding ? `${HOLD}ms` : '350ms' }} aria-hidden />
        <span className="relative flex items-start justify-between">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface shadow-soft" style={{ color: `color-mix(in srgb, ${color} 72%, rgb(var(--fg)))` }}>
            <Icon className="h-5 w-5" aria-hidden />
          </span>
          <span className={cn('flex h-7 w-7 items-center justify-center rounded-full', h.done ? 'animate-pop bg-white' : 'border-2 border-muted/50')} style={{ color }}>
            {wait ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : h.done && <Check className="h-4 w-4" strokeWidth={3.5} aria-hidden />}
          </span>
        </span>
        <span className={cn('relative line-clamp-2 text-[0.9375rem] font-semibold leading-tight transition-colors duration-300', full || (h.part ?? 0) > 0.35 ? 'text-white' : 'text-fg')}>{h.name}</span>
      </button>
    </li>
  );
}

const IDEAS = ['water', 'bed', 'sleep', 'phone'] as const;
const IDEA_COLORS: Record<(typeof IDEAS)[number], string> = { water: '#2F8FE0', bed: '#C9701A', sleep: '#6A4BE8', phone: '#D6457A' };

/** Sem hábitos ainda: quatro ideias pequenas a um toque, ou dispensar de vez. */
function Ideas() {
  const { t } = useSettings();
  const toast = useToast();
  const navigate = useNavigate();
  const [off, setOff] = useState(() => {
    try {
      return !!localStorage.getItem(HIDE_KEY);
    } catch {
      return false;
    }
  });
  const busy = useRef(false);
  if (off) return null;
  const hide = () => {
    setOff(true);
    try {
      localStorage.setItem(HIDE_KEY, '1');
    } catch {
      /* sem armazenamento: aparece de novo na próxima vez */
    }
  };
  const add = async (k: (typeof IDEAS)[number]) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const h = await createHabit(emptyHabitInput(todayKey(), { name: t(`habitRow.ideas.${k}`), color: IDEA_COLORS[k] }));
      playSfx('added');
      toast.show(t('habitRow.added', { name: h.name }), 'success', { label: t('today.undo'), run: () => void softDeleteHabit(h.id) });
    } catch {
      toast.show(t('today.failed'), 'error');
    } finally {
      busy.current = false;
    }
  };
  return (
    <section className="mt-6 rounded-3xl bg-surface p-4 shadow-soft ring-1 ring-line/70" aria-labelledby="habit-ideas">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="habit-ideas" className="text-lg font-bold tracking-tight text-fg">
            {t('habitRow.askTitle')}
          </h2>
          <p className="text-sm text-muted">{t('habitRow.askHint')}</p>
        </div>
        <button type="button" onClick={hide} aria-label={t('habitRow.hide')} className="-mr-2 -mt-2 flex h-11 w-11 items-center justify-center rounded-full text-muted transition active:scale-90">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="mt-3 grid grid-cols-5 gap-1">
        {IDEAS.map((k) => {
          const name = t(`habitRow.ideas.${k}`);
          const Icon = iconOf(name);
          return (
            <button key={k} type="button" onClick={() => void add(k)} className="flex flex-col items-center gap-1.5 text-center text-xs font-semibold leading-tight text-fg transition active:scale-90">
              <span className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-dashed" style={{ color: IDEA_COLORS[k], borderColor: IDEA_COLORS[k] }}>
                <Icon className="h-6 w-6" aria-hidden />
              </span>
              {name}
            </button>
          );
        })}
        <button type="button" onClick={() => navigate('/habits')} className="flex flex-col items-center gap-1.5 text-center text-xs font-semibold leading-tight text-muted transition active:scale-90">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-dashed border-line">
            <Plus className="h-6 w-6" aria-hidden />
          </span>
          {t('habitRow.other')}
        </button>
      </div>
    </section>
  );
}

