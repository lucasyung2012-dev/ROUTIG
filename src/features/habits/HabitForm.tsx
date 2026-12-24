import { useState, type ReactNode } from 'react';
import { CalendarCheck, CalendarDays, CalendarRange, Check, Gauge, Hash, ListChecks, NotebookPen, Palette, Repeat, Sun, Tag, Timer, type LucideIcon } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { createHabit, HabitRuleError, updateHabit } from '@/data/habitsRepo';
import { todayKey } from '@/domain/dates';
import { DEFAULT_HABIT_COLOR, emptyHabitInput, HABIT_METHODS, habitInputOf, type Habit, type HabitFrequency, type HabitInput, type HabitMethod } from '@/domain/habits';
import { iconFor } from '@/domain/routeIcons';
import { dye, lookFor, paint } from '@/features/today/routeLook';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { ColorPicker } from '@/ui/ColorPicker';
import { Dialog } from '@/ui/Dialog';
import { Field, Input, Textarea } from '@/ui/Field';
import { SquareTabs } from '@/ui/SquareTabs';
import { Stepper } from '@/ui/Stepper';
import { Switch } from '@/ui/Switch';
import { TimePick } from '@/ui/TimePick';
import { useToast } from '@/ui/toast';
import { StepsEditor } from './StepsEditor';
import { useFrequencyLabel, useWeekdayNames } from './habitsUi';

const IDEAS = ['water', 'read', 'bed', 'stretch', 'phone', 'sleep'] as const;
const METHOD_ICON: Record<HabitMethod, LucideIcon> = { check: Check, quantity: Hash, duration: Timer, scale: Gauge };
type Mode = 'every' | 'days' | 'week' | 'interval' | 'month' | 'year';
const MODES: Array<{ id: Mode; icon: LucideIcon; freq: Partial<HabitFrequency> }> = [
  { id: 'every', icon: Sun, freq: { period: 'day', weekdays: [], times: 1 } },
  { id: 'days', icon: CalendarCheck, freq: { period: 'day', weekdays: [1, 2, 3, 4, 5], times: 1 } },
  { id: 'week', icon: CalendarDays, freq: { period: 'week', weekdays: [], times: 3 } },
  { id: 'interval', icon: Repeat, freq: { period: 'interval', weekdays: [], times: 1, intervalDays: 2 } },
  { id: 'month', icon: CalendarRange, freq: { period: 'month', weekdays: [], times: 4 } },
  { id: 'year', icon: CalendarRange, freq: { period: 'year', weekdays: [], times: 12 } },
];
const modeOf = (f: HabitFrequency): Mode => (f.period === 'day' ? (f.weekdays.length ? 'days' : 'every') : f.period);

/** Criar e editar um hábito: o cartão de cima mostra como ele vai ficar; embaixo, tudo em quatro partes. */
export function HabitDialog({ habit, preset, hasLogs, categories, onClose, onSaved }: { habit?: Habit; preset?: Partial<HabitInput>; hasLogs?: boolean; categories: string[]; onClose: () => void; onSaved?: (h: Habit) => void }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const names = useWeekdayNames();
  const freqLabel = useFrequencyLabel();
  const [input, setInput] = useState<HabitInput>(() => (habit ? habitInputOf(habit) : emptyHabitInput(todayKey(), preset)));
  const [saving, setSaving] = useState(false);
  const set = (p: Partial<HabitInput>) => setInput((i) => ({ ...i, ...p }));
  const setFreq = (p: Partial<HabitFrequency>) => (playSfx('tap'), setInput((i) => ({ ...i, frequency: { ...i.frequency, ...p } })));
  const f = input.frequency;
  const mode = modeOf(f);
  const order = Array.from({ length: 7 }, (_, i) => (i + settings.weekStartsOn) % 7);
  const auto = input.color.toUpperCase() === DEFAULT_HABIT_COLOR;
  const own = lookFor(input.name, iconFor(input.name, 'habit'));
  const look = auto ? own : dye(own, input.color);
  const Icon = look.icon;
  const dated = f.period === 'day' || f.period === 'interval';

  const save = async () => {
    if (saving || !input.name.trim()) return;
    setSaving(true);
    try {
      const h = habit ? await updateHabit(habit.id, input) : await createHabit(input);
      if (!habit) playSfx('added');
      toast.show(t(habit ? 'habits.saved' : 'habits.created'), 'success');
      onSaved?.(h);
      onClose();
    } catch (e) {
      setSaving(false);
      const code = e instanceof HabitRuleError ? e.code : 'invalid';
      toast.show(t(code === 'duplicate' ? 'habits.errors.duplicate' : code === 'method_locked' ? 'habits.errors.methodLocked' : 'habits.errors.invalid'), 'error');
    }
  };

  const pill = (on: boolean) => cn('min-h-12 min-w-0 rounded-2xl px-1 text-sm font-bold leading-tight transition active:scale-95', on ? 'animate-pop bg-accent text-white' : 'bg-surface-2 text-fg');
  const tile = (id: string, on: boolean, I: LucideIcon, label: ReactNode, onClick: () => void) => (
    <button key={id} type="button" role="radio" aria-checked={on} onClick={onClick} className={cn(pill(on), 'flex min-h-[4.25rem] flex-col items-center justify-center gap-1.5')}>
      <I className={cn('h-5 w-5', !on && 'text-accent')} aria-hidden />
      <span>{label}</span>
    </button>
  );

  return (
    <Dialog
      open
      form
      module="habits"
      onClose={onClose}
      closeLabel={t('common.close')}
      size="lg"
      title={t(habit ? 'habits.edit' : 'habits.new')}
      footer={
        <Button variant="primary" size="lg" className="w-full" loading={saving} disabled={!input.name.trim()} onClick={() => void save()}>
          {t(habit ? 'common.save' : 'habits.form.create')}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-3.5 rounded-3xl bg-surface-2 p-4">
          <span key={`${look.icon.displayName}${look.from}`} style={paint(look)} className="flex h-16 w-16 shrink-0 animate-pop items-center justify-center rounded-2xl text-white" aria-hidden>
            <Icon className="h-8 w-8" style={look.ink ? { color: look.ink } : undefined} />
          </span>
          <div className="min-w-0 flex-1">
            <input
              autoFocus={!habit}
              aria-label={t('habits.fields.name')}
              placeholder={t('habits.namePlaceholder')}
              value={input.name}
              maxLength={120}
              onChange={(e) => set({ name: e.target.value })}
              className="h-11 w-full min-w-0 border-b-2 border-line bg-transparent text-xl font-bold text-fg outline-none placeholder:font-medium placeholder:text-subtle focus:border-accent"
            />
            <p className="mt-1.5 text-sm text-muted">{[freqLabel(f, input), (input.showInCalendar || input.steps?.length) && dated ? input.time : null, input.category].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
        {!habit && !input.name.trim() && (
          <div role="group" aria-label={t('habits.form.ideas')} className="flex flex-wrap gap-2">
            {IDEAS.map((k) => {
              const name = t(`habits.ideas.${k}`);
              const L = lookFor(name, 'habit');
              return (
                <button key={k} type="button" onClick={() => set({ name })} className="flex min-h-11 items-center gap-2 rounded-2xl bg-surface-2 px-3.5 text-sm font-semibold text-fg transition active:scale-95">
                  <L.icon className="h-4 w-4" style={{ color: L.from }} aria-hidden />
                  {name}
                </button>
              );
            })}
          </div>
        )}
        <SquareTabs
          label={t('forms.parts')}
          tabs={[
            {
              id: 'when',
              label: t('forms.when'),
              icon: CalendarDays,
              body: (
                <>
                  <div role="radiogroup" aria-label={t('habits.fields.frequency')} className="grid grid-cols-3 gap-2">
                    {MODES.map((m) => tile(m.id, mode === m.id, m.icon, t(`habits.form.modes.${m.id}`), () => mode !== m.id && setFreq(m.freq)))}
                  </div>
                  {mode === 'days' && (
                    <div role="group" aria-label={t('habits.fields.weekdays')} className="grid animate-fade-up grid-cols-7 gap-1.5">
                      {order.map((d) => {
                        const on = f.weekdays.includes(d);
                        // O último dia não sai: um hábito precisa de pelo menos um.
                        return (
                          <button key={d} type="button" aria-pressed={on} onClick={() => (on ? f.weekdays.length > 1 && setFreq({ weekdays: f.weekdays.filter((x) => x !== d) }) : setFreq({ weekdays: f.weekdays.length === 6 ? [] : [...f.weekdays, d] }))} className={cn(pill(on), 'capitalize')}>
                            {names[d]}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {mode === 'week' && (
                    <div role="group" aria-label={t('habits.fields.timesPer.week')} className="grid animate-fade-up grid-cols-7 gap-1.5">
                      {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                        <button key={n} type="button" aria-pressed={f.times === n} onClick={() => setFreq({ times: n })} className={cn(pill(f.times === n), 'text-lg')}>
                          {n}
                        </button>
                      ))}
                    </div>
                  )}
                  {mode === 'interval' && <Stepper label={t('habits.fields.intervalDays')} value={f.intervalDays} min={2} max={365} onChange={(intervalDays) => setFreq({ intervalDays })} />}
                  {(mode === 'month' || mode === 'year') && <Stepper label={t(`habits.fields.timesPer.${mode}`)} value={f.times} min={1} max={mode === 'month' ? 31 : 366} onChange={(times) => setFreq({ times })} />}
                  {dated && (
                    <>
                      <Switch checked={input.showInCalendar} onChange={(v) => set({ showInCalendar: v })} label={t('habits.form.reserve')} hint={t('habits.form.reserveHint')} />
                      {input.showInCalendar && <TimePick label={t('habits.fields.time')} value={input.time} onChange={(time) => set({ time })} />}
                    </>
                  )}
                  {habit && <p className="text-sm text-muted">{t('habits.frequencyChangeHint')}</p>}
                </>
              ),
            },
            {
              id: 'how',
              label: t('habits.form.how'),
              icon: Gauge,
              filled: input.method !== 'check',
              body: (
                <>
                  <div role="radiogroup" aria-label={t('habits.fields.method')} className="grid grid-cols-2 gap-2">
                    {HABIT_METHODS.map((m) => tile(m, input.method === m, METHOD_ICON[m], t(`habits.form.methods.${m}`), () => (hasLogs && m !== input.method ? toast.show(t('habits.errors.methodLocked'), 'error') : (playSfx('tap'), set({ method: m })))))}
                  </div>
                  <p className="text-sm text-muted">{t(`habits.methodHints.${input.method}`)}</p>
                  {input.method === 'quantity' && <Field label={t('habits.fields.unit')}>{(id) => <Input id={id} value={input.unit} maxLength={30} placeholder={t('habits.unitPlaceholder')} onChange={(e) => set({ unit: e.target.value })} />}</Field>}
                  {(input.method === 'quantity' || input.method === 'duration') && (
                    <Field label={t(input.method === 'duration' ? 'habits.fields.targetMinutes' : 'habits.fields.target')} optionalLabel={t('common.optional')} hint={t('habits.targetFieldHint')}>
                      {(id, d) => <Input id={id} aria-describedby={d} type="number" inputMode="decimal" min={0} step="any" value={f.target ?? ''} onChange={(e) => setInput((i) => ({ ...i, frequency: { ...i.frequency, target: e.target.value ? Number(e.target.value) : null } }))} />}
                    </Field>
                  )}
                  {input.method === 'scale' && (
                    <div role="group" aria-label={t('habits.fields.scaleMax')} className="grid grid-cols-5 gap-2">
                      {[3, 4, 5, 7, 10].map((n) => (
                        <button key={n} type="button" aria-pressed={input.scaleMax === n} onClick={() => set({ scaleMax: n })} className={pill(input.scaleMax === n)}>
                          1–{n}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ),
            },
            {
              id: 'steps',
              label: t('routine.steps'),
              icon: ListChecks,
              filled: !!input.steps?.length,
              body: (
                <>
                  <p className="text-sm text-muted">{t('routine.stepsHint')}</p>
                  <StepsEditor items={input.steps ?? []} onChange={(steps) => set({ steps })} />
                  {!!input.steps?.length && <TimePick label={t('routine.when')} value={input.time} onChange={(time) => set({ time })} />}
                </>
              ),
            },
            {
              id: 'look',
              label: t('habits.fields.color'),
              icon: Palette,
              filled: !auto,
              body: (
                <>
                  <button type="button" aria-pressed={auto} onClick={() => set({ color: DEFAULT_HABIT_COLOR })} className={cn('flex min-h-14 items-center gap-3 rounded-2xl px-4 text-left font-semibold transition active:scale-[0.98]', auto ? 'bg-accent/10 text-fg ring-2 ring-accent' : 'bg-surface-2 text-fg')}>
                    <span style={paint(own)} className="h-8 w-8 shrink-0 rounded-full" aria-hidden />
                    <span className="min-w-0 flex-1">
                      {t('habits.form.autoColor')}
                      <span className="block text-sm font-normal text-muted">{t('habits.form.autoColorHint')}</span>
                    </span>
                    {auto && <Check className="h-5 w-5 text-accent" aria-hidden />}
                  </button>
                  <ColorPicker value={auto ? null : input.color} onChange={(color) => (playSfx('tap'), set({ color }))} label={t('habits.fields.color')} />
                </>
              ),
            },
            {
              id: 'more',
              label: t('forms.more'),
              icon: NotebookPen,
              filled: !!(input.description || input.notes || input.category),
              body: (
                <>
                  <Field label={t('habits.fields.category')} optionalLabel={t('common.optional')}>
                    {(id) => <Input id={id} value={input.category} maxLength={60} placeholder={t('habits.categoryPlaceholder')} onChange={(e) => set({ category: e.target.value })} />}
                  </Field>
                  {categories.length > 0 && (
                    <div className="-mt-3 flex flex-wrap gap-2">
                      {categories.slice(0, 8).map((c) => (
                        <button key={c} type="button" aria-pressed={input.category === c} onClick={() => set({ category: input.category === c ? '' : c })} className={cn('flex min-h-11 items-center gap-1.5 rounded-2xl px-3.5 text-sm font-semibold transition active:scale-95', input.category === c ? 'bg-accent text-white' : 'bg-surface-2 text-fg')}>
                          <Tag className="h-3.5 w-3.5" aria-hidden />
                          {c}
                        </button>
                      ))}
                    </div>
                  )}
                  <Field label={t('habits.fields.description')} optionalLabel={t('common.optional')}>
                    {(id) => <Textarea id={id} rows={2} maxLength={2000} value={input.description} placeholder={t('habits.descriptionPlaceholder')} onChange={(e) => set({ description: e.target.value })} />}
                  </Field>
                  <Field label={t('habits.fields.notes')} optionalLabel={t('common.optional')}>
                    {(id) => <Textarea id={id} rows={3} maxLength={20000} value={input.notes} onChange={(e) => set({ notes: e.target.value })} />}
                  </Field>
                  <Field label={t('habits.fields.startDate')}>{(id) => <Input id={id} type="date" value={input.startDate} onChange={(e) => e.target.value && set({ startDate: e.target.value })} />}</Field>
                </>
              ),
            },
          ]}
        />
      </div>
    </Dialog>
  );
}
