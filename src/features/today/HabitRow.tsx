import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Apple, BedDouble, Check, Footprints, GlassWater, Moon, PenLine, Pill, Plus, ShowerHead, Smartphone, Wind, X, type LucideIcon } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { createHabit, softDeleteHabit } from '@/data/habitsRepo';
import type { DayHabit } from '@/data/routeRepo';
import { todayKey } from '@/domain/dates';
import { emptyHabitInput } from '@/domain/habits';
import { iconFor, plain } from '@/domain/routeIcons';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';
import { useToast } from '@/ui/toast';
import { Confetti } from './Celebrate';
import { ROUTE_LOOK } from './routeLook';

const DRAWN: Array<[RegExp, LucideIcon]> = [
  [/\b(agua|water)/, GlassWater],
  [/\b(cama|bed$)/, BedDouble],
  [/\b(dormir|sono|sleep|go to bed)/, Moon],
  [/\b(celular|tela|phone|screen)/, Smartphone],
  [/\b(fruta|salada|fruit)/, Apple],
  [/\b(banho|rosto|shower)/, ShowerHead],
  [/\b(caminhar|passos|walk|steps)/, Footprints],
  [/\b(remedio|vitamina|medicine|vitamin)/, Pill],
  [/\b(meditar|respirar|meditate|breathe)/, Wind],
  [/\b(diario|gratidao|escrever|journal|write)/, PenLine],
];
const iconOf = (name: string): LucideIcon => DRAWN.find(([re]) => re.test(plain(name)))?.[1] ?? ROUTE_LOOK[iconFor(name, 'habit')].icon;

const HOLD = 550;
const HIDE_KEY = 'routig.habits.ideasOff';
const R = 29;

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
    <section className="relative mt-6" aria-labelledby="habit-row">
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
      <ul className="-mx-4 mt-3 flex gap-1 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {habits.map((h) => (
          <Bubble key={h.id} habit={h} onDone={() => onToggle(h)} onShort={() => setHint(true)} />
        ))}
        <li className="w-[4.75rem] shrink-0">
          <button type="button" onClick={() => navigate('/habits')} className="flex w-full flex-col items-center gap-1.5 text-center transition active:scale-95">
            <span className="flex h-[4.25rem] w-[4.25rem] items-center justify-center">
              <span className="flex h-[3.25rem] w-[3.25rem] items-center justify-center rounded-full border-2 border-dashed border-line text-muted">
                <Plus className="h-6 w-6" aria-hidden />
              </span>
            </span>
            <span className="text-xs font-semibold text-muted">{t('habitRow.new')}</span>
          </button>
        </li>
      </ul>
    </section>
  );
}

function Bubble({ habit: h, onDone, onShort }: { habit: DayHabit; onDone: () => void; onShort: () => void }) {
  const { t } = useSettings();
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
  const color = h.goalIcon ? ROUTE_LOOK[h.goalIcon].from : h.color;
  const len = 2 * Math.PI * R;
  return (
    <li className="w-[4.75rem] shrink-0">
      <button
        type="button"
        aria-pressed={h.done}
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
        className="flex w-full select-none flex-col items-center gap-1.5 text-center [-webkit-touch-callout:none] [touch-action:pan-x_pan-y]"
      >
        <span className={cn('relative flex h-[4.25rem] w-[4.25rem] items-center justify-center transition-transform duration-300', holding && 'scale-90')}>
          <svg viewBox="0 0 68 68" className="absolute inset-0 -rotate-90" aria-hidden>
            <circle cx="34" cy="34" r={R} fill="none" stroke="rgb(var(--surface-3))" strokeWidth="5" />
            <circle cx="34" cy="34" r={R} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={len} strokeDashoffset={h.done || holding ? 0 : len} style={{ transition: `stroke-dashoffset ${holding ? HOLD : 200}ms linear` }} />
          </svg>
          <span key={String(h.done)} className={cn('flex h-12 w-12 items-center justify-center rounded-full', h.done && 'animate-pop text-white')} style={h.done ? { backgroundColor: color } : { color, backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)` }}>
            {h.done ? <Check className="h-6 w-6" strokeWidth={3} aria-hidden /> : <Icon className="h-6 w-6" aria-hidden />}
          </span>
        </span>
        <span className={cn('line-clamp-2 text-xs font-semibold leading-tight', h.done ? 'text-muted' : 'text-fg')}>{h.name}</span>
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

