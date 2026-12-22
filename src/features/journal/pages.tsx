import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import type { JournalHabit, JournalMonth } from '@/data/journalRepo';
import { capitalizeFirst, formatDateKey, weekday, type DateKey } from '@/domain/dates';
import { findings, type Finding } from '@/domain/journal';
import { ROUTE_LOOK } from '@/features/today/routeLook';
import { Face } from './ink';

export const habitColor = (h: JournalHabit) => (h.goalIcon ? ROUTE_LOOK[h.goalIcon].from : h.color);

/** O nome da folha com as setas que a viram. Sem para onde ir, a seta some e o espaço fica. */
export function PageHead({ title, prev, next, onPrev, onNext }: { title: string; prev: string; next: string; onPrev?: () => void; onNext?: () => void }) {
  const side = (label: string, run: (() => void) | undefined, Icon: typeof ChevronLeft) =>
    run ? (
      <button type="button" onClick={run} aria-label={label} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--jbtn)] text-[var(--jpen)] transition active:scale-90">
        <Icon className="h-7 w-7" aria-hidden />
      </button>
    ) : (
      <span className="w-12 shrink-0" />
    );
  return (
    <div className="flex items-center gap-1 px-2 pb-1 pt-4">
      {side(prev, onPrev, ChevronLeft)}
      <h2 className="min-w-0 flex-1 truncate text-center text-[1.9rem] leading-tight">{title}</h2>
      {side(next, onNext, ChevronRight)}
    </div>
  );
}
export const Label = ({ children }: { children: ReactNode }) => <h3 className="mt-5 px-4 text-lg leading-snug text-[var(--jpen)]">{children}</h3>;

interface Props {
  data: JournalMonth;
  today: DateKey;
  onDay: (date: DateKey) => void;
  onPrev?: () => void;
  onNext?: () => void;
}
const num = (n: number, locale: string) => n.toLocaleString(locale, { maximumFractionDigits: 1 });

/** O mês numa olhada: uma carinha por dia, uma fita por hábito e o que combina com os dias bons. */
export function MonthPage({ data, today, onDay, onPrev, onNext }: Props) {
  const { t, settings } = useSettings();
  const lead = (weekday(data.days[0]!.date) - settings.weekStartsOn + 7) % 7;
  const found = findings(data.days).slice(0, 2);
  const phrases = data.days.filter((d) => d.entry?.phrase).reverse();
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
      <PageHead title={capitalizeFirst(formatDateKey(`${data.month}-01`, settings.locale, { month: 'long' }))} prev={t('journal.prevMonth')} next={t('journal.nextMonth')} onPrev={onPrev} onNext={onNext} />
      <div className="mt-2 grid grid-cols-7 gap-y-1 px-2 text-center">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className="text-sm text-[var(--jsoft)]" aria-hidden>
            {formatDateKey(data.days[(i - lead + 7) % 7]!.date, settings.locale, { weekday: 'narrow' })}
          </span>
        ))}
        {lead > 0 && <span style={{ gridColumn: `span ${lead}` }} />}
        {data.days.map((d, i) => (
          <button key={d.date} type="button" disabled={d.date > today} onClick={() => onDay(d.date)} aria-label={`${formatDateKey(d.date, settings.locale, { weekday: 'long', day: 'numeric' })}: ${t('journal.count', { count: d.count })}`} className="flex h-[3.4rem] flex-col items-center justify-center gap-0.5 rounded-xl transition active:scale-90 disabled:text-[var(--jsoft)]" style={d.date === today ? { boxShadow: 'inset 0 0 0 2.5px #e0355f' } : undefined}>
            <span className="text-sm leading-none">{i + 1}</span>
            {d.entry?.mood != null ? <Face mood={d.entry.mood} className="h-7" /> : <span className="flex h-7 items-center">{d.count > 0 && <span className="h-2.5 w-2.5 rounded-full bg-[var(--jpen)]" />}</span>}
          </button>
        ))}
      </div>

      {data.habits.length > 0 && (
        <>
          <Label>{t('habitRow.title')}</Label>
          <ul className="flex flex-col gap-3 px-4 pt-1">
            {data.habits.map((h) => (
              <li key={h.id}>
                <span className="flex justify-between gap-3 text-lg leading-snug">
                  <span className="truncate">{h.name}</span>
                  <span className="shrink-0 text-[var(--jsoft)]">{t('journal.daysDone', { count: data.days.filter((d) => d.habits.includes(h.id)).length })}</span>
                </span>
                <span className="mt-1 flex gap-[2px]" aria-hidden>
                  {data.days.map((d) => (
                    <i key={d.date} className="h-3.5 min-w-0 flex-1 rounded-[3px]" style={{ background: d.habits.includes(h.id) ? habitColor(h) : 'var(--grid)', opacity: d.date > today ? 0.45 : 1 }} />
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <Label>{t('journal.foundTitle')}</Label>
      <ul className="flex flex-col gap-2 px-4 pt-1 text-lg leading-snug">{found.length ? found.map((f) => <li key={f.kind}>{say(f)}</li>) : <li>{t('journal.noFound')}</li>}</ul>

      {phrases.length > 0 && (
        <>
          <Label>{t('journal.phrases')}</Label>
          <ul className="px-4">
            {phrases.map((d) => (
              <li key={d.date}>
                <button type="button" onClick={() => onDay(d.date)} className="flex min-h-11 w-full items-center gap-3 text-left text-lg leading-snug">
                  <span className="w-6 shrink-0 text-right text-[var(--jsoft)]">{+d.date.slice(8)}</span>
                  <span>{d.entry!.phrase}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
