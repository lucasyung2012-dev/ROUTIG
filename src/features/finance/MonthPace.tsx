import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import type { DateKey } from '@/domain/dates';
import { typedNumber, typedText, type BudgetCategory, type BudgetEntry, type Currency } from '@/domain/finance';
import { dayBudget, monthBefore, monthRace } from '@/domain/monthPace';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Field, Input } from '@/ui/Field';
import { Money } from './financeUi';

const COLOR = '#0E8F83';

/** Quanto dá para gastar por dia até o mês acabar. */
export function DayBudgetCard({ cats, entries, today, limit, currency, onLimit }: { cats: BudgetCategory[]; entries: BudgetEntry[]; today: DateKey; limit: number; currency: Currency; onLimit: (n: number) => void }) {
  const { t } = useSettings();
  const [editing, setEditing] = useState(false);
  const b = dayBudget(cats, entries, today, limit);
  const last = b ? Number(today.slice(8, 10)) + b.days - 1 : 0;
  return (
    <section className="on-grid flex flex-col gap-1 rounded-3xl p-5 text-white" style={{ backgroundColor: b && b.left < 0 ? '#B4233C' : COLOR }} aria-label={t('finance.pace.title')}>
      {b ? (
        <>
          <p className="font-medium">{t(b.left < 0 ? 'finance.pace.over' : 'finance.pace.title')}</p>
          <p className="font-display text-5xl font-bold tracking-tight">
            <Money value={Math.abs(b.left)} currency={currency} />
          </p>
          {b.left >= 0 && (
            <p className="font-medium">
              {b.days === 1 ? t('finance.pace.lastDay') : t('finance.pace.until', { day: last, days: b.days })}
              {b.days > 1 && (
                <>
                  {'. '}
                  <Money value={b.perDay} currency={currency} /> {t('finance.pace.each')}
                </>
              )}
            </p>
          )}
        </>
      ) : (
        <p className="font-display text-2xl font-bold tracking-tight">{t('finance.pace.ask')}</p>
      )}
      <button type="button" onClick={() => setEditing(true)} className="mt-3 inline-flex min-h-11 w-fit items-center gap-2 rounded-xl bg-black/20 px-4 text-left text-sm font-semibold active:scale-95">
        <Pencil className="h-4 w-4 shrink-0" aria-hidden />
        {b ? (
          <span>
            {t(`finance.pace.from.${b.from}`)} <Money value={b.base} currency={currency} />
          </span>
        ) : (
          t('finance.pace.set')
        )}
      </button>
      {editing && <LimitDialog value={limit} currency={currency} onClose={() => setEditing(false)} onSave={onLimit} />}
    </section>
  );
}

function LimitDialog({ value, currency, onClose, onSave }: { value: number; currency: Currency; onClose: () => void; onSave: (n: number) => void }) {
  const { t, settings } = useSettings();
  const [text, setText] = useState(value ? typedText(value, settings.locale) : '');
  const n = typedNumber(text, settings.locale);
  const ok = Number.isFinite(n) && n >= 0;
  const save = () => {
    if (!ok) return;
    onSave(n);
    onClose();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t('finance.pace.set')}
      footer={
        <Button variant="primary" disabled={!ok} onClick={save}>
          {t('common.save')}
        </Button>
      }
    >
      <Field label={`${t('finance.pace.month')} (${currency})`} hint={t('finance.pace.hint')}>
        {(id, d) => <Input id={id} aria-describedby={d} autoFocus inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />}
      </Field>
    </Dialog>
  );
}

/** Este mês contra o passado, dia a dia: duas linhas e a diferença escrita. */
export function MonthRaceCard({ cats, entries, month, today, currency, hide }: { cats: BudgetCategory[]; entries: BudgetEntry[]; month: string; today: DateKey; currency: Currency; hide: boolean }) {
  const { t, settings } = useSettings();
  const r = monthRace(cats, entries, month, today);
  if (!r || hide) return null;
  const name = (m: string) => new Intl.DateTimeFormat(settings.locale, { month: 'long' }).format(new Date(`${m}-15T12:00`));
  const old = name(monthBefore(month));
  const days = Math.max(r.before.length, 31);
  const top = Math.max(1, ...r.now, ...r.before);
  const x = (d: number) => ((d - 1) / (days - 1)) * 100;
  const y = (v: number) => 96 - (v / top) * 92;
  const path = (l: number[]) => l.map((v, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(2)} ${y(v).toFixed(2)}`).join('');
  const same = Math.abs(r.diff) < 0.5;
  const whole = month !== today.slice(0, 7);
  return (
    <section className="flex flex-col gap-3" aria-label={t('finance.pace.race')}>
      <h2 className="text-xl font-bold tracking-tight text-fg">
        {same ? (
          t('finance.pace.same', { month: old })
        ) : (
          <>
            <Money value={Math.abs(r.diff)} currency={currency} /> {t(r.diff < 0 ? 'finance.pace.less' : 'finance.pace.more', { month: old })}
          </>
        )}
      </h2>
      {!whole && <p className="-mt-2 text-sm text-muted">{t('finance.pace.sameDay', { day: r.day })}</p>}
      <div className="relative h-36" aria-hidden>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full overflow-visible">
          <line x1="0" x2="100" y1="96" y2="96" className="stroke-line" vectorEffect="non-scaling-stroke" />
          <path d={path(r.before)} fill="none" className="stroke-subtle" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          <path d={path(r.now)} fill="none" stroke={COLOR} strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
        <span className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface" style={{ left: `${x(r.day)}%`, top: `${y(r.now.at(-1)!)}%`, backgroundColor: COLOR }} />
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-fg">
        <span className="flex items-center gap-2">
          <span className="h-1 w-5 rounded-full" style={{ backgroundColor: COLOR }} aria-hidden />
          {name(month)}: <Money value={r.now.at(-1)!} currency={currency} className="font-bold" />
        </span>
        <span className="flex items-center gap-2">
          <span className="h-0.5 w-5 rounded-full bg-subtle" aria-hidden />
          {t('finance.pace.whole', { month: old })}: <Money value={r.before.at(-1)!} currency={currency} className="font-bold" />
        </span>
      </div>
    </section>
  );
}
