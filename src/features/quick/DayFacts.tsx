import type { ReactNode } from 'react';
import { Banknote, Minus, Moon, Plus, Smartphone, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import type { DayFact } from '@/domain/dayTalk';
import { addDays, formatDateKey, type DateKey } from '@/domain/dates';
import { fromMinutes } from '@/domain/events';
import type { Goal } from '@/domain/goals';
import { matchGoal } from '@/domain/habitLink';
import { clock, hoursText } from '@/domain/journal';
import { Face } from '@/features/journal/ink';
import { lookFor, paint } from '@/features/today/routeLook';

export const factKey = (f: DayFact) => JSON.stringify(f);
type T = ReturnType<typeof useSettings>['t'];

/** O nome e a linha de baixo de cada coisa contada. */
export function factText(f: DayFact, sleep: [number, number], o: { t: T; locale: string; today: DateKey; goals: readonly Goal[] }): { title: string; sub: string } {
  const { t, locale, today } = o;
  const day = f.date === today ? '' : f.date === addDays(today, -1) ? t('dayTalk.yesterday') : formatDateKey(f.date, locale, { weekday: 'long', day: 'numeric', month: 'short' });
  const join = (...x: Array<string | false | null | undefined>) => x.filter(Boolean).join(' · ');
  if (f.type === 'sleep') return { title: t('journal.slept', { time: hoursText(((sleep[1] - sleep[0] + 1440) % 1440) / 60) }), sub: join(`${clock(sleep[0])} – ${clock(sleep[1])}`, day) };
  if (f.type === 'screen') return { title: t('journal.screenDone', { time: hoursText(f.hours) }), sub: join(t('dayTalk.screen'), day) };
  if (f.type === 'mood') return { title: f.text, sub: join(f.moods.map((m) => t(`journal.moods.${m}`)).join(' + '), day) };
  if (f.type === 'money') return { title: `${f.money.kind === 'income' ? '+' : '−'}${new Intl.NumberFormat(locale, { style: 'currency', currency: 'BRL' }).format(f.money.amount)}`, sub: join(f.money.title, t('modules.finance'), day) };
  const goal = f.icon === 'food' ? undefined : matchGoal(o.goals, f.title, f.icon, true);
  return { title: f.title, sub: join(f.at !== null && `${f.approx ? '≈ ' : ''}${fromMinutes(f.at)}${f.minutes > 0 ? ` – ${fromMinutes((f.at + f.minutes) % 1440)}` : ''}`, f.minutes > 0 && hoursText(f.minutes / 60), day, goal && t('dayTalk.marks', { name: goal.name })) || t('dayTalk.noTime') };
}

export function FactIcon({ fact }: { fact: DayFact }) {
  const box = 'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white';
  if (fact.type === 'mood') return <Face moods={fact.moods} className="h-12 w-12 shrink-0" />;
  if (fact.type === 'did') {
    const look = lookFor(fact.title, fact.icon);
    const Icon = look.icon;
    return (
      <span style={paint(look)} className={box}>
        <Icon className="h-6 w-6" aria-hidden />
      </span>
    );
  }
  const [Icon, a, b] = fact.type === 'sleep' ? [Moon, '#4B3FD1', '#7C5CFF'] : fact.type === 'screen' ? [Smartphone, '#C2316B', '#E8609A'] : [Banknote, '#13805B', '#2FB787'];
  return (
    <span style={{ backgroundImage: `linear-gradient(145deg, ${b}, ${a})` }} className={box}>
      <Icon className="h-6 w-6" aria-hidden />
    </span>
  );
}

/** O que já aconteceu: vai para o caderno. O sono dá para acertar aqui mesmo. */
export function DayFacts({ facts, goals, today, sleepOf, onSleep, onRemove }: { facts: DayFact[]; goals: readonly Goal[]; today: DateKey; sleepOf: (f: DayFact) => [number, number]; onSleep: (f: DayFact, v: [number, number]) => void; onRemove: (f: DayFact) => void }) {
  const { t, settings } = useSettings();
  return (
    <ul aria-label={t('dayTalk.done')} className="flex flex-col divide-y divide-line/60 overflow-hidden rounded-3xl bg-surface-2">
      {facts.map((f) => {
        const { title, sub } = factText(f, sleepOf(f), { t, locale: settings.locale, today, goals });
        return (
          <li key={factKey(f)} className="flex flex-wrap items-center gap-3 py-2 pl-3 pr-1">
            <FactIcon fact={f} />
            <div className="min-w-0 flex-1">
              <p className="line-clamp-3 font-semibold leading-tight text-fg">{title}</p>
              <p className="text-sm text-muted">{sub}</p>
            </div>
            <button type="button" onClick={() => onRemove(f)} aria-label={t('quickAdd.remove', { title })} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted active:scale-90">
              <X className="h-5 w-5" aria-hidden />
            </button>
            {f.type === 'sleep' && <SleepSteps value={sleepOf(f)} onChange={(v) => onSleep(f, v)} />}
          </li>
        );
      })}
    </ul>
  );
}

function SleepSteps({ value: [bed, wake], onChange }: { value: [number, number]; onChange: (v: [number, number]) => void }) {
  const { t } = useSettings();
  const turn = (v: number, by: number) => (v + by * 30 + 1440) % 1440;
  const step = (label: string, v: number, set: (v: number) => void) => (
    <div role="group" aria-label={label} className="min-w-[8.5rem] flex-1 rounded-2xl bg-surface p-1 text-center">
      <span className="text-xs font-medium text-muted">{label}</span>
      <div className="flex items-center justify-between">
        <StepButton label={t('journal.earlier', { what: label })} onClick={() => set(turn(v, -1))}>
          <Minus className="h-5 w-5" aria-hidden />
        </StepButton>
        <span className="text-lg font-bold tabular text-fg" aria-live="polite">
          {clock(v)}
        </span>
        <StepButton label={t('journal.later', { what: label })} onClick={() => set(turn(v, 1))}>
          <Plus className="h-5 w-5" aria-hidden />
        </StepButton>
      </div>
    </div>
  );
  return (
    <div className="flex w-full flex-wrap gap-2">
      {step(t('journal.bedAt'), bed, (v) => v !== wake && onChange([v, wake]))}
      {step(t('journal.wakeAt'), wake, (v) => v !== bed && onChange([bed, v]))}
    </div>
  );
}
const StepButton = ({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) => (
  <button type="button" aria-label={label} onClick={onClick} className="flex h-11 w-11 items-center justify-center rounded-full bg-accent/10 text-accent transition active:scale-90">
    {children}
  </button>
);
