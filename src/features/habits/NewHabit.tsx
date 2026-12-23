import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { createHabit, HabitRuleError } from '@/data/habitsRepo';
import { todayKey } from '@/domain/dates';
import { emptyHabitInput, type Habit, type HabitFrequency, type HabitInput } from '@/domain/habits';
import { lookFor, paint } from '@/features/today/routeLook';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { Dialog } from '@/ui/Dialog';
import { Input } from '@/ui/Field';
import { useToast } from '@/ui/toast';
import { useWeekdayNames } from './habitsUi';

const IDEAS = ['water', 'read', 'bed', 'stretch', 'phone', 'sleep'] as const;

/** Criar um hábito: o nome e os dias. O resto o app escolhe, e dá para mudar depois no lápis. */
export function NewHabit({ preset, onClose, onSaved }: { preset?: Partial<HabitInput>; onClose: () => void; onSaved?: (h: Habit) => void }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const names = useWeekdayNames();
  const [input, setInput] = useState<HabitInput>(() => emptyHabitInput(todayKey(), preset));
  const [saving, setSaving] = useState(false);
  const f = input.frequency;
  const setFreq = (p: Partial<HabitFrequency>) => (playSfx('tap'), setInput((i) => ({ ...i, frequency: { ...i.frequency, ...p } })));
  const some = f.period === 'day' && f.weekdays.length > 0;
  const mode = f.period === 'week' ? 'week' : some ? 'days' : 'every';
  const order = Array.from({ length: 7 }, (_, i) => (i + settings.weekStartsOn) % 7);
  const look = lookFor(input.name, 'habit');
  const Icon = look.icon;
  const save = async () => {
    if (saving || !input.name.trim()) return;
    setSaving(true);
    try {
      const h = await createHabit(input);
      playSfx('added');
      toast.show(t('habits.created'), 'success');
      onSaved?.(h);
      onClose();
    } catch (e) {
      setSaving(false);
      toast.show(t(e instanceof HabitRuleError && e.code === 'duplicate' ? 'habits.errors.duplicate' : 'habits.errors.invalid'), 'error');
    }
  };
  const pill = (on: boolean) => cn('min-h-12 min-w-0 rounded-2xl px-1 text-sm font-bold leading-tight transition active:scale-95', on ? 'animate-pop bg-accent text-accent-fg' : 'bg-surface-2 text-fg');
  return (
    <Dialog open module="habits" onClose={onClose} closeLabel={t('common.close')} size="sm" title={t('habits.new')}>
      <form
        className="flex flex-col gap-6 pb-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="flex items-center gap-3">
          <span key={look.icon.displayName} style={paint(look)} className="flex h-14 w-14 shrink-0 animate-pop items-center justify-center rounded-2xl text-white" aria-hidden>
            <Icon className="h-7 w-7" />
          </span>
          <Input autoFocus aria-label={t('habits.fields.name')} placeholder={t('habits.namePlaceholder')} value={input.name} maxLength={120} onChange={(e) => setInput((i) => ({ ...i, name: e.target.value }))} className="min-w-0 flex-1 text-lg font-semibold" />
        </div>
        {!input.name.trim() && (
          <div className="-mt-3 flex flex-wrap gap-2">
            {IDEAS.map((k) => {
              const name = t(`habits.ideas.${k}`);
              const L = lookFor(name, 'habit');
              return (
                <button key={k} type="button" onClick={() => setInput((i) => ({ ...i, name }))} className="flex min-h-11 items-center gap-2 rounded-2xl bg-surface-2 px-3.5 text-sm font-semibold text-fg transition active:scale-95">
                  <L.icon className="h-4 w-4" style={{ color: L.from }} aria-hidden />
                  {name}
                </button>
              );
            })}
          </div>
        )}
        <div className="flex flex-col gap-3">
          <div role="radiogroup" aria-label={t('habits.fields.frequency')} className="grid grid-cols-3 gap-2">
            <button type="button" role="radio" aria-checked={mode === 'every'} onClick={() => setFreq({ period: 'day', weekdays: [], times: 1 })} className={pill(mode === 'every')}>
              {t('habits.simple.every')}
            </button>
            <button type="button" role="radio" aria-checked={mode === 'days'} onClick={() => mode !== 'days' && setFreq({ period: 'day', weekdays: [1, 2, 3, 4, 5], times: 1 })} className={pill(mode === 'days')}>
              {t('habits.simple.days')}
            </button>
            <button type="button" role="radio" aria-checked={mode === 'week'} onClick={() => mode !== 'week' && setFreq({ period: 'week', weekdays: [], times: 3 })} className={pill(mode === 'week')}>
              {t('habits.simple.week')}
            </button>
          </div>
          {mode === 'days' && (
            <div role="group" aria-label={t('habits.fields.weekdays')} className="grid animate-fade-up grid-cols-7 gap-1.5">
              {order.map((d) => {
                const on = f.weekdays.includes(d);
                // O último dia não sai: um hábito precisa de pelo menos um.
                return (
                  <button key={d} type="button" aria-pressed={on} onClick={() => (on ? f.weekdays.length > 1 && setFreq({ weekdays: f.weekdays.filter((x) => x !== d) }) : f.weekdays.length === 6 ? setFreq({ weekdays: [] }) : setFreq({ weekdays: [...f.weekdays, d] }))} className={cn(pill(on), 'capitalize')}>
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
        </div>
        <Button type="submit" variant="primary" size="lg" loading={saving} disabled={!input.name.trim()} icon={<Plus className="h-5 w-5" aria-hidden />}>
          {t('habits.simple.create')}
        </Button>
        <p className="-mt-3 text-center text-sm text-muted">{t('habits.simple.later')}</p>
      </form>
    </Dialog>
  );
}
