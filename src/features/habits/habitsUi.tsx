import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Check, Minus, Plus, Trash2 } from 'lucide-react';
import { iconFor } from '@/domain/routeIcons';
import { habitColor, lookFor, paint } from '@/features/today/routeLook';
import { useSettings } from '@/app/SettingsProvider';
import { HabitRuleError, restoreHabitLog, setHabitLog, softDeleteHabitLog } from '@/data/habitsRepo';
import { toggleHabitOn } from '@/data/journalRepo';
import { addDays, formatDateKey, parseDateKey, startOfWeek, todayKey, type DateKey } from '@/domain/dates';
import {
  dayState,
  logMeets,
  scheduleAt,
  type DayState,
  type Habit,
  type HabitFrequency,
  type HabitInput,
  type HabitLog,
} from '@/domain/habits';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Field, Input, Textarea } from '@/ui/Field';
import { useToast } from '@/ui/toast';
import { cn } from '@/ui/cn';

/* ---------- Textos ---------- */

/** O desenho do hábito, na cor dele. */
export function HabitIcon({ name, className }: { name: string; className?: string }) {
  const look = lookFor(name, iconFor(name, 'habit'));
  return (
    <span style={paint(look)} className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white', className)} aria-hidden>
      <look.icon className="h-1/2 w-1/2" style={look.ink ? { color: look.ink } : undefined} />
    </span>
  );
}

export function useWeekdayNames(): string[] {
  const { settings } = useSettings();
  // 2026-11-01 é domingo.
  return Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(settings.locale, { weekday: 'short' }).format(parseDateKey(addDays('2026-11-01', i))).replace('.', ''));
}

/** "Todo dia", "seg, qua, sex", "3× por semana", "a cada 2 dias", com a meta. */
export function useFrequencyLabel() {
  const { t } = useSettings();
  const names = useWeekdayNames();
  return (f: HabitFrequency, h: Pick<Habit, 'method' | 'unit'>): string => {
    const base =
      f.period === 'day'
        ? f.weekdays.length === 0 || f.weekdays.length === 7
          ? t('habits.freq.everyDay')
          : f.weekdays.map((d) => names[d]).join(', ')
        : f.period === 'interval'
          ? t('habits.freq.everyN', { n: f.intervalDays })
          : t(`habits.freq.times.${f.period}`, { count: f.times });
    if (f.target === null) return base;
    return `${base} · ${h.method === 'duration' ? t('habits.minutes', { min: f.target }) : `${f.target} ${h.unit}`.trim()}`;
  };
}

export function useValueLabel() {
  const { t } = useSettings();
  return (h: Pick<Habit, 'method' | 'unit' | 'scaleMax'>, value: number): string => {
    switch (h.method) {
      case 'check':
        return t('habits.done');
      case 'duration':
        return t('habits.minutes', { min: value });
      case 'scale':
        return `${value}/${h.scaleMax}`;
      default:
        return `${value} ${h.unit}`.trim();
    }
  };
}

/* ---------- Cores dos dias ---------- */

export function dayLook(state: DayState, color: string): { className: string; style?: CSSProperties } {
  switch (state) {
    case 'met':
      return { className: '', style: { background: color } };
    case 'partial':
      return { className: '', style: { background: `${color}66` } };
    case 'empty':
      return { className: 'bg-surface-3' };
    case 'paused':
      return { className: 'bg-surface-2 ring-1 ring-inset ring-line', style: { backgroundImage: 'repeating-linear-gradient(135deg, transparent 0 3px, rgb(var(--line) / 0.6) 3px 4px)' } };
    case 'off':
      return { className: 'bg-surface-2/50' };
    default:
      return { className: 'bg-transparent ring-1 ring-inset ring-line/40' };
  }
}

export function Legend({ color = 'rgb(var(--accent))' }: { color?: string }) {
  const { t } = useSettings();
  const items: Array<[DayState, string]> = [
    ['met', t('habits.state.met')],
    ['partial', t('habits.state.partial')],
    ['empty', t('habits.state.empty')],
    ['off', t('habits.state.off')],
    ['paused', t('habits.state.paused')],
  ];
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map(([s, label]) => {
        const look = dayLook(s, color);
        return (
          <span key={s} className="inline-flex items-center gap-1.5">
            <span className={cn('h-3 w-3 rounded-[4px]', look.className)} style={s === 'met' ? { background: color } : s === 'partial' ? { background: color, opacity: 0.4 } : look.style} aria-hidden />
            {label}
          </span>
        );
      })}
    </div>
  );
}

/* ---------- Calendário de consistência (Parte 14.4) ---------- */

/** Semanas em colunas, dias em linhas, como um mapa de calor. Sem sequência: só o que aconteceu. */
export function Heatmap({ habit, logs, from, to, onPick }: { habit: Habit; logs: ReadonlyMap<DateKey, HabitLog>; from: DateKey; to: DateKey; onPick?: (date: DateKey) => void }) {
  const { settings } = useSettings();
  const today = todayKey();
  const label = useValueLabel();
  const names = useWeekdayNames();
  const first = startOfWeek(from, settings.weekStartsOn);
  const weeks: DateKey[][] = [];
  for (let w = first; w <= to; w = addDays(w, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(w, i)));
  const month = new Intl.DateTimeFormat(settings.locale, { month: 'short' });
  // Abre mostrando o fim (os dias mais recentes); o começo fica a um deslize.
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [from, to]);
  return (
    <div ref={scroller} className="overflow-x-auto pb-1">
      <div className="inline-flex gap-[3px]">
        <div className="mr-1 flex flex-col gap-[3px] text-[0.625rem] leading-[13px] text-subtle" aria-hidden>
          <span className="h-[13px]" />
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} className="h-[13px]">
              {i % 2 === 0 ? names[(i + settings.weekStartsOn) % 7] : ''}
            </span>
          ))}
        </div>
        {weeks.map((days, w) => (
          <div key={days[0]} className="flex flex-col gap-[3px]">
            <span className="relative h-[13px] w-[13px] text-[0.625rem] leading-[13px] text-subtle" aria-hidden>
              {days.some((d) => d.endsWith('-01') && d >= from && d <= to) && <span className={cn('absolute whitespace-nowrap', w > weeks.length - 3 ? 'right-0' : 'left-0')}>{month.format(parseDateKey(days.find((d) => d.endsWith('-01'))!)).replace('.', '')}</span>}
            </span>
            {days.map((d) => {
              if (d < from || d > to) return <span key={d} className="h-[13px] w-[13px]" />;
              const log = logs.get(d);
              const state = dayState(habit, log, d, today);
              const look = dayLook(state, habitColor(habit));
              const title = `${formatDateKey(d, settings.locale)}${log ? ` · ${label(habit, log.value)}` : ''}`;
              return onPick && d <= today && d >= habit.startDate ? (
                <button key={d} type="button" title={title} aria-label={title} className={cn('h-[13px] w-[13px] rounded-[3px] transition hover:scale-125', look.className)} style={look.style} onClick={() => onPick(d)} />
              ) : (
                <span key={d} title={title} className={cn('h-[13px] w-[13px] rounded-[3px]', look.className)} style={look.style} />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- Registro rápido ---------- */

/** O controle de hoje: um toque para concluir, a nota da escala, ou abrir o registro de quantidade e duração. */
export function QuickLog({ habit, log, date, onOpen, round }: { round?: boolean; habit: Habit; log: HabitLog | undefined; date: DateKey; onOpen: () => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const label = useValueLabel();
  const s = scheduleAt(habit, date);
  const met = !!log && logMeets(habit.method, s, log.value);

  const fail = (e: unknown) => toast.show(e instanceof HabitRuleError && e.code === 'future' ? t('habits.errors.future') : t('errors.saveFailed'), 'error');

  if (habit.method === 'check') {
    const toggle = () => {
      if (log) void toggleHabitOn(habit, date, true).then(() => toast.show(t('habits.unchecked'), 'success', { label: t('notes.undo'), run: () => void toggleHabitOn(habit, date, false).catch(fail) }), fail);
      else void toggleHabitOn(habit, date, false).then(() => playSfx('done'), fail);
    };
    if (round)
      return (
        <button type="button" aria-pressed={met} aria-label={met ? t('habits.done') : t('habits.markDone')} onClick={toggle} className={cn('flex h-14 w-14 shrink-0 items-center justify-center rounded-full transition active:scale-90', met ? 'animate-pop text-white' : 'text-subtle ring-[3px] ring-inset ring-line hover:bg-surface-2')} style={met ? { background: habitColor(habit) } : undefined}>
          <Check className="h-7 w-7" strokeWidth={3} aria-hidden />
        </button>
      );
    return (
      <Button size="sm" variant={met ? 'primary' : 'secondary'} icon={<Check className="h-4 w-4" />} aria-pressed={met} onClick={toggle}>
        {met ? t('habits.done') : t('habits.markDone')}
      </Button>
    );
  }
  if (habit.method === 'scale') {
    return (
      <div className="flex flex-wrap gap-1" role="group" aria-label={t('habits.rate')}>
        {Array.from({ length: habit.scaleMax }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={log?.value === n}
            className={cn('h-9 min-w-9 rounded-lg px-2 text-sm font-medium ring-1 ring-inset transition', log?.value === n ? 'text-white ring-transparent' : 'bg-surface-2 text-fg ring-line hover:bg-surface-3')}
            style={log?.value === n ? { background: habitColor(habit) } : undefined}
            onClick={() => void setHabitLog(habit.id, date, n, log?.note ?? '').catch(fail)}
          >
            {n}
          </button>
        ))}
      </div>
    );
  }
  return (
    <Button size="sm" variant={met ? 'primary' : 'secondary'} icon={met ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />} onClick={onOpen}>
      {log ? label(habit, log.value) : t('habits.log')}
    </Button>
  );
}

/** Tocar num dia de um hábito de "só marcar" marca ou desmarca na hora. Os que pedem número abrem a janela. */
export function useTapDay(open: (habit: Habit, date: DateKey) => void) {
  const { t } = useSettings();
  const toast = useToast();
  return (habit: Habit, date: DateKey, log: HabitLog | undefined) => {
    if (habit.method !== 'check' || log?.note) return open(habit, date);
    const fail = (e: unknown) => toast.show(e instanceof HabitRuleError && e.code === 'future' ? t('habits.errors.future') : t('errors.saveFailed'), 'error');
    void toggleHabitOn(habit, date, !!log).then(() => {
      if (!log) return playSfx('done');
      toast.show(t('habits.unchecked'), 'success', { label: t('notes.undo'), run: () => void toggleHabitOn(habit, date, false).catch(fail) });
    }, fail);
  };
}

/* ---------- Registro de um dia ---------- */

export function LogDialog({ habit, date: initialDate, log: initialLog, logs, onClose }: { habit: Habit; date: DateKey; log?: HabitLog; logs: ReadonlyMap<DateKey, HabitLog>; onClose: () => void }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const today = todayKey();
  const [date, setDate] = useState(initialDate);
  const existing = date === initialDate ? (initialLog ?? logs.get(date)) : logs.get(date);
  const [value, setValue] = useState<number>(existing?.value ?? (habit.method === 'check' ? 1 : (scheduleAt(habit, date)?.target ?? 0)));
  const [note, setNote] = useState(existing?.note ?? '');
  const s = scheduleAt(habit, date);

  const save = async () => {
    try {
      await setHabitLog(habit.id, date, value, note);
      toast.show(t('habits.logged'));
      onClose();
    } catch (e) {
      toast.show(e instanceof HabitRuleError && e.code === 'future' ? t('habits.errors.future') : t('habits.errors.value'), 'error');
    }
  };
  const remove = async () => {
    if (!existing) return;
    const id = existing.id;
    await softDeleteHabitLog(id);
    toast.show(t('habits.logRemoved'), 'success', { label: t('notes.undo'), run: () => void restoreHabitLog(id) });
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={habit.name}
      description={formatDateKey(date, settings.locale, { weekday: 'long', day: 'numeric', month: 'long' })}
      footer={
        <>
          {existing && (
            <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => void remove()} className="mr-auto">
              {t('habits.removeLog')}
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" onClick={() => void save()}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t('habits.fields.date')}>
          {(id) => (
            <Input
              id={id}
              type="date"
              value={date}
              min={habit.startDate}
              max={today}
              onChange={(e) => {
                const d = e.target.value;
                if (!d) return;
                setDate(d);
                const l = logs.get(d);
                setValue(l?.value ?? (habit.method === 'check' ? 1 : (scheduleAt(habit, d)?.target ?? 0)));
                setNote(l?.note ?? '');
              }}
            />
          )}
        </Field>
        {habit.method === 'check' && <p className="text-sm text-muted">{t('habits.checkHint')}</p>}
        {(habit.method === 'quantity' || habit.method === 'duration') && (
          <Field label={habit.method === 'duration' ? t('habits.fields.minutes') : t('habits.fields.amount', { unit: habit.unit || t('habits.fields.units') })} hint={s?.target ? t('habits.targetHint', { target: s.target }) : undefined}>
            {(id, d) => (
              <div className="flex items-center gap-2">
                <Button variant="secondary" aria-label={t('habits.less')} icon={<Minus className="h-4 w-4" />} onClick={() => setValue((v) => Math.max(0, v - (habit.method === 'duration' ? 5 : 1)))} />
                <Input id={id} aria-describedby={d} type="number" inputMode="decimal" min={0} step="any" value={value || ''} onChange={(e) => setValue(Number(e.target.value))} className="text-center" />
                <Button variant="secondary" aria-label={t('habits.more')} icon={<Plus className="h-4 w-4" />} onClick={() => setValue((v) => v + (habit.method === 'duration' ? 5 : 1))} />
              </div>
            )}
          </Field>
        )}
        {habit.method === 'scale' && (
          <Field label={t('habits.rate')}>
            {() => (
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: habit.scaleMax }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={value === n}
                    className={cn('h-11 min-w-11 rounded-xl px-3 font-semibold ring-1 ring-inset transition', value === n ? 'text-white ring-transparent' : 'bg-surface-2 text-fg ring-line hover:bg-surface-3')}
                    style={value === n ? { background: habitColor(habit) } : undefined}
                    onClick={() => setValue(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            )}
          </Field>
        )}
        <Field label={t('habits.fields.note')} optionalLabel={t('common.optional')}>
          {(id) => <Textarea id={id} rows={3} maxLength={2000} value={note} placeholder={t('habits.notePlaceholder')} onChange={(e) => setNote(e.target.value)} />}
        </Field>
      </div>
    </Dialog>
  );
}

/* ---------- Criar e editar (Partes 14.1 e 14.2) ---------- */

/** Exemplos da própria especificação: abrem o formulário preenchido, nada é criado sem salvar. */
export const HABIT_EXAMPLES: Array<{ key: 'german' | 'reading' | 'guitar' | 'focus'; input: Partial<HabitInput> }> = [
  { key: 'german', input: { method: 'check', color: '#F59E0B', category: 'Idiomas' } },
  { key: 'reading', input: { method: 'quantity', unit: 'páginas', color: '#438BEA', category: 'Leitura', frequency: { period: 'day', times: 1, weekdays: [], intervalDays: 2, target: 20 } } },
  { key: 'guitar', input: { method: 'duration', color: '#EC6695', category: 'Música', frequency: { period: 'week', times: 4, weekdays: [], intervalDays: 2, target: 30 } } },
  { key: 'focus', input: { method: 'scale', color: '#16B8A6', category: 'Estudos', scaleMax: 5 } },
];
