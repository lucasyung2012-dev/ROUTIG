import { Minus, Plus, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { setGoalColor, setGoalRoute } from '@/data/routeRepo';
import type { Goal } from '@/domain/goals';
import { DAY_PARTS, routeOf, type DayPart, type GoalRoute } from '@/domain/route';
import { lookFor } from '@/features/today/routeLook';
import { Button } from '@/ui/Button';
import { ColorPicker } from '@/ui/ColorPicker';
import { Input } from '@/ui/Field';
import { IconButton } from '@/ui/IconButton';
import { Segmented } from '@/ui/Segmented';
import { Surface } from '@/ui/Surface';
import { Switch } from '@/ui/Switch';

/** Como o objetivo vira paradas no Hoje: ritmo, passos (marcos) ou livro. Salva na hora. */
export function GoalRouteCard({ goal }: { goal: Goal }) {
  const { t } = useSettings();
  const r = routeOf(goal);
  const set = (p: Partial<GoalRoute>) => void setGoalRoute(goal.id, { ...r, ...p });
  const setBook = (i: number, p: Partial<GoalRoute['books'][number]>) => set({ books: r.books.map((b, k) => (k === i ? { ...b, ...p, read: Math.min(p.read ?? b.read, p.chapters ?? b.chapters) } : b)) });
  return (
    <Surface className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-fg">{t('today.goal.title')}</h2>
        <p className="text-sm text-muted">{t('today.goal.hint')}</p>
      </div>
      <ColorPicker value={lookFor(goal.name, r.icon).from} onChange={(c) => void setGoalColor(goal.id, c)} label={t('today.goal.color')} showLabel />
      <Switch label={t('today.goal.on')} checked={!r.off} onChange={(on) => set({ off: !on })} />
      {!r.off && (
        <>
          <div>
            <Segmented<GoalRoute['kind']> label={t('today.goal.kind')} value={r.kind} onChange={(kind) => set({ kind })} options={(['rhythm', 'steps', 'book'] as const).map((k) => ({ value: k, label: t(`today.goal.kinds.${k}`) }))} />
            <p className="mt-2 text-sm text-muted">{t(`today.goal.kindHints.${r.kind}`)}</p>
          </div>
          <Segmented<DayPart | 'any'> label={t('today.goal.when')} value={r.when ?? 'any'} onChange={(w) => set({ when: w === 'any' ? undefined : w })} options={(['any', ...DAY_PARTS] as const).map((k) => ({ value: k, label: t(`today.parts.${k}`) }))} />
          <Stepper label={t('today.goal.perWeek')} value={r.perWeek} min={1} max={7} onChange={(perWeek) => set({ perWeek })} />
          <Stepper label={t('today.goal.minutes')} value={r.minutes} min={5} max={180} step={5} onChange={(minutes) => set({ minutes })} />
          {r.kind === 'book' && (
            <div className="flex flex-col gap-3">
              <h3 className="font-medium text-fg">{t('today.goal.books')}</h3>
              {r.books.map((b, i) => (
                <div key={i} className="flex flex-col gap-2 rounded-2xl bg-surface-2 p-3">
                  <div className="flex items-center gap-2">
                    <Input key={b.title} defaultValue={b.title} aria-label={t('today.goal.bookName')} maxLength={160} onBlur={(e) => e.target.value.trim() && e.target.value !== b.title && setBook(i, { title: e.target.value.trim() })} />
                    <IconButton label={t('today.goal.removeBook', { name: b.title })} icon={<X className="h-4 w-4" />} onClick={() => set({ books: r.books.filter((_, k) => k !== i) })} />
                  </div>
                  <Stepper label={t('today.goal.chapters')} value={b.chapters} min={1} max={300} onChange={(chapters) => setBook(i, { chapters })} />
                  <Stepper label={t('today.goal.read')} value={b.read} min={0} max={b.chapters} onChange={(read) => setBook(i, { read })} />
                </div>
              ))}
              <Button icon={<Plus className="h-4 w-4" />} onClick={() => set({ books: [...r.books, { title: r.books.length ? t('today.goal.bookName') : goal.name, chapters: 20, read: 0 }] })} className="self-start">
                {t('today.goal.addBook')}
              </Button>
            </div>
          )}
        </>
      )}
    </Surface>
  );
}

function Stepper({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  const { t } = useSettings();
  const to = (v: number) => onChange(Math.max(min, Math.min(max, v)));
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm font-medium text-fg">{label}</span>
      <span className="flex items-center gap-1">
        <IconButton label={t('today.goal.less', { name: label })} icon={<Minus className="h-4 w-4" />} disabled={value <= min} onClick={() => to(value - step)} />
        <input
          type="number"
          inputMode="numeric"
          aria-label={label}
          key={value}
          defaultValue={value}
          min={min}
          max={max}
          onBlur={(e) => {
            const v = Math.round(Number(e.target.value));
            if (e.target.value && Number.isFinite(v) && v !== value) to(v);
          }}
          className="h-11 w-14 animate-pop rounded-xl bg-transparent text-center text-lg font-bold tabular text-fg"
        />
        <IconButton label={t('today.goal.more', { name: label })} icon={<Plus className="h-4 w-4" />} disabled={value >= max} onClick={() => to(value + step)} />
      </span>
    </div>
  );
}
