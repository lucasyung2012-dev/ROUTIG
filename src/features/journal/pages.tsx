import type { ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { loadMotto, saveMotto, type JournalMonth } from '@/data/journalRepo';
import { capitalizeFirst, formatDateKey, type DateKey } from '@/domain/dates';
import { findings, type Finding, type JournalSheet } from '@/domain/journal';
import { dayMoods } from '@/domain/moods';
import { habitColor } from '@/features/today/routeLook';
import { cn } from '@/ui/cn';
import { Charts, HabitTotals } from './Charts';
import { Phrase } from './DayPage';
import { Face } from './ink';
import { Label } from './Label';
import { MoodBars } from './MoodTotals';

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
export { Label };

interface Props {
  data: JournalMonth;
  today: DateKey;
  onDay: (date: DateKey) => void;
  onPrev?: () => void;
  onNext?: () => void;
}
const num = (n: number, locale: string) => n.toLocaleString(locale, { maximumFractionDigits: 1 });

/** O que combina com os dias bons, tirado do que foi marcado. */
export function Found({ days }: { days: JournalSheet[] }) {
  const { t, settings } = useSettings();
  const found = findings(days).slice(0, 2);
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
  return <ul className="flex flex-col gap-2 px-4 pt-1 text-lg leading-snug">{found.length ? found.map((f) => <li key={f.kind}>{say(f)}</li>) : <li>{t('journal.noFound')}</li>}</ul>;
}

/** O mês numa olhada: uma carinha por dia, uma fita por hábito e o que combina com os dias bons. */
export function MonthPage({ data, today, onDay, onPrev, onNext }: Props) {
  const { t, settings } = useSettings();
  const motto = useLiveQuery(() => loadMotto(data.month), [data.month]);
  return (
    <div className="jn-grid">
      <PageHead title={capitalizeFirst(formatDateKey(`${data.month}-01`, settings.locale, { month: 'long' }))} prev={t('journal.prevMonth')} next={t('journal.nextMonth')} onPrev={onPrev} onNext={onNext} />
      {motto !== undefined && <Phrase key={data.month} motto initial={motto} onSave={(v) => void saveMotto(data.month, v)} />}
      <Charts data={data} today={today} />
      <Tracker data={data} today={today} onDay={onDay} />
      <MoodBars data={data} />
      <Charts only="screen" data={data} today={today} />
      <HabitTotals data={data} today={today} />

      <Label>{t('journal.foundTitle')}</Label>
      <Found days={data.days} />
    </div>
  );
}

/** Com poucos hábitos a frase curta cabe ao lado; senão ela desce uma linha e usa a folha toda. */
const BESIDE = 3;

/** O mês como no caderno de papel: uma linha por dia, com os quadradinhos, a carinha e a frase. */
function Tracker({ data, today, onDay }: { data: JournalMonth; today: DateKey; onDay: (d: DateKey) => void }) {
  const { t, settings } = useSettings();
  const n = data.habits.length;
  const size = n <= 8 ? 22 : Math.max(13, Math.floor(200 / n));
  const cols = { gridTemplateColumns: `1.6rem 1.9rem repeat(${n}, ${size}px)`, columnGap: n <= 8 ? 5 : 3 };
  const colors = data.habits.map((h) => habitColor(h));
  return (
    <div className="mt-3 px-2">
      {n > 0 && (
        <div className="grid h-[5.6rem] items-end pb-1" style={cols} aria-hidden>
          <span />
          <span />
          {data.habits.map((h, i) => (
            <span key={h.id} className="relative h-full">
              <span className="absolute bottom-0 left-1/2 w-[6.2rem] origin-bottom-left -rotate-[58deg] truncate text-[0.95rem] leading-none" style={{ color: `color-mix(in srgb, ${colors[i]} 62%, var(--jink))` }}>
                {h.name}
              </span>
            </span>
          ))}
        </div>
      )}
      <ul>
        {data.days
          .filter((d) => d.date <= today)
          .reverse()
          .map((d) => {
            const moods = dayMoods(d.entry);
            const phrase = d.entry?.phrase ?? '';
            const below = n > BESIDE || phrase.length > 32;
            const names = data.habits.filter((h) => d.habits.includes(h.id)).map((h) => h.name);
            return (
              <li key={d.date}>
                <button
                  type="button"
                  onClick={() => onDay(d.date)}
                  aria-label={[formatDateKey(d.date, settings.locale, { weekday: 'long', day: 'numeric' }), moods.map((m) => t(`journal.moods.${m}`)).join(' + '), names.join(', '), phrase].filter(Boolean).join('. ')}
                  className="flex min-h-11 w-full flex-wrap items-center gap-x-2.5 rounded-xl py-1.5 text-left transition active:scale-[0.98]"
                  style={d.date === today ? { background: 'color-mix(in srgb, var(--mark) 28%, transparent)' } : undefined}
                >
                  <span className="grid shrink-0 items-center" style={cols}>
                    <span className="text-center text-lg leading-none">{+d.date.slice(8)}</span>
                    {moods.length ? <Face moods={moods} className="h-7 w-7" /> : <span className="flex h-7 items-center justify-center">{d.count > 0 && <i className="h-2 w-2 rounded-full bg-[var(--jpen)]" />}</span>}
                    {data.habits.map((h, i) => {
                      const on = d.habits.includes(h.id);
                      return <i key={h.id} className="rounded-[4px] border-[1.6px]" style={{ width: size, height: size, borderColor: on ? colors[i] : 'color-mix(in srgb, var(--jsoft) 45%, transparent)', background: on ? colors[i] : 'var(--paper)' }} />;
                    })}
                  </span>
                  {phrase && <span className={cn('min-w-0 whitespace-pre-line break-words text-[1.05rem] leading-tight', below ? 'basis-full pl-[2.2rem] pr-2 pt-1' : 'flex-1')}>{phrase}</span>}
                </button>
              </li>
            );
          })}
      </ul>
    </div>
  );
}
