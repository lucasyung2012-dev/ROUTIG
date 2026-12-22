import type { ReactNode } from 'react';
import { useSettings } from '@/app/SettingsProvider';
import type { JournalHabit, JournalMonth } from '@/data/journalRepo';
import { capitalizeFirst, formatDateKey, type DateKey } from '@/domain/dates';
import { findings, hoursText, sleepHours, type Finding } from '@/domain/journal';
import { ROUTE_LOOK } from '@/features/today/routeLook';
import { Face, Scribble } from './ink';

/** Cabem até 7 hábitos na folha do mês; na folha do dia aparecem todos. */
const MAX_COLS = 7;
export const habitColor = (h: JournalHabit) => (h.goalIcon ? ROUTE_LOOK[h.goalIcon].from : h.color);

interface Props {
  data: JournalMonth;
  today: DateKey;
  onDay: (date: DateKey) => void;
}

export function MonthPage({ data, today, onDay }: Props) {
  const { t, settings } = useSettings();
  const cols = data.habits.slice(0, MAX_COLS);
  // Dia, humor, hábitos, sono (2) e o que sobra para o gráfico.
  const left = 4 + cols.length;
  const room = 16 - left;
  const max = Math.max(4, ...data.days.map((d) => d.count));
  const x = (n: number) => left + 0.6 + (n / max) * (room - 1.2);
  let line = '';
  let on = false;
  data.days.forEach((d, i) => {
    if (d.date > today) return;
    line += `${on ? 'L' : 'M'}${x(d.count)} ${i + 0.5}`;
    on = true;
  });
  return (
    <div className="jn-grid">
      <h2 className="pl-[.4em] text-[calc(var(--c)*1.9)] leading-[calc(var(--c)*2)]">{capitalizeFirst(formatDateKey(`${data.month}-01`, settings.locale, { month: 'long' }))}</h2>
      <div className="jn-head" aria-hidden>
        {[t('journal.mood'), ...cols.map((h) => h.name), t('journal.sleep')].map((n, i) => (
          <span key={i} className="t" style={{ left: `calc(var(--c) * ${i + 1.9})` }}>
            {n}
          </span>
        ))}
        <span className="text-right" style={{ right: 'calc(var(--c) * .4)', maxWidth: `calc(var(--c) * ${room - 0.6})`, whiteSpace: 'normal' }}>
          {t('journal.perDay')}
        </span>
      </div>
      <div className="relative">
        <svg className="pointer-events-none absolute left-0 top-0 w-full" viewBox={`0 0 16 ${data.days.length}`} aria-hidden>
          <path className="jn-ink" d={line} stroke="var(--jpen)" strokeWidth=".09" />
          {data.days.map((d, i) => d.date <= today && <circle key={d.date} cx={x(d.count)} cy={i + 0.5} r=".17" fill="var(--jpen)" />)}
        </svg>
        {data.days.map((d, i) => {
          const h = sleepHours(d.entry);
          return (
            <button key={d.date} type="button" className="jn-row" data-today={d.date === today || undefined} disabled={d.date > today} onClick={() => onDay(d.date)} aria-label={`${formatDateKey(d.date, settings.locale, { weekday: 'long', day: 'numeric' })}: ${t('journal.count', { count: d.count })}`}>
              <span>{i + 1}</span>
              <span>{d.entry?.mood != null && <Face mood={d.entry.mood} />}</span>
              {cols.map((c, j) => (
                <span key={c.id}>{d.habits.includes(c.id) && <Scribble color={habitColor(c)} seed={i + j * 2} />}</span>
              ))}
              <span className="col-span-2 text-[var(--jsoft)]">{h !== null && hoursText(Math.round(h * 2) / 2).replace('h30', '½')}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const num = (n: number, locale: string) => n.toLocaleString(locale, { maximumFractionDigits: 1 });

export function PhrasesPage({ data, today, onDay }: Props) {
  const { t, settings } = useSettings();
  const found = findings(data.days).slice(0, 3);
  const say = (f: Finding): ReactNode => {
    const p: Record<string, string> = f.kind === 'mood' ? { thing: f.thing } : f.kind === 'pair' ? { thing: f.thing, other: f.other } : { more: num(f.more, settings.locale), less: num(f.less, settings.locale) };
    const [a, b = '', c = ''] = t(`journal.found.${f.kind}`, p).split('*');
    return (
      <>
        {a}
        <mark className="jn-hl text-inherit">{b}</mark>
        {c}
      </>
    );
  };
  return (
    <div className="jn-grid">
      <h2 className="pl-[.4em] text-[calc(var(--c)*1.5)] leading-[calc(var(--c)*3)]">{t('journal.foundTitle')}</h2>
      <ul className="px-[calc(var(--c)*.5)] pb-[var(--c)] text-[calc(var(--c)*.95)] leading-[calc(var(--c)*1.25)]">
        {found.length ? found.map((f) => <li key={f.kind} className="pt-1">{say(f)}</li>) : <li>{t('journal.noFound')}</li>}
      </ul>
      {data.days.map((d) => (
        <button key={d.date} type="button" disabled={d.date > today} onClick={() => onDay(d.date)} className="flex h-[var(--c)] w-full overflow-hidden whitespace-nowrap text-left" aria-label={`${formatDateKey(d.date, settings.locale, { weekday: 'long', day: 'numeric' })}${d.entry?.phrase ? `: ${d.entry.phrase}` : ''}`}>
          <span className="w-[calc(var(--c)*2)] shrink-0 text-center text-[var(--jsoft)]">
            {+d.date.slice(8)} {formatDateKey(d.date, settings.locale, { weekday: 'narrow' })}
          </span>
          <span className="truncate text-[var(--jpen)]">{d.entry?.phrase}</span>
        </button>
      ))}
    </div>
  );
}

