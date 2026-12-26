import { ClockStep } from '@/ui/ClockStep';
import { cn } from '@/ui/cn';
import { linksOf, shelfBook } from '@/domain/shelf';
import { LinkLine } from './Links';
import { useLiveQuery } from 'dexie-react-hooks';
import { getDb } from '@/data/db';
import { openTasks } from '@/data/dayTalkRepo';
import { gradeTarget } from '@/data/gradeRepo';
import { spokenGrade } from '@/domain/spokenGrade';
import { Banknote, Moon, Smartphone, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import type { DayFact } from '@/domain/dayTalk';
import { addDays, formatDateKey, type DateKey } from '@/domain/dates';
import { fromMinutes, toMinutes } from '@/domain/events';
import { iconFor } from '@/domain/routeIcons';
import { routeOf } from '@/domain/route';
import type { Goal } from '@/domain/goals';
import { matchGoal, matchTask, sameThing } from '@/domain/habitLink';
import { TitleBox } from './TitleBox';
import { clock, hoursText } from '@/domain/journal';
import { Face } from '@/features/journal/ink';
import { lookFor, paint } from '@/features/today/routeLook';

/** Uma hora que se corrige no próprio cartão, com o relógio do aparelho. */
export function TimeBox({ label, value, empty, big, onChange }: { label: string; value: string; empty?: string; /** Numa lista só de horas. */ big?: boolean; onChange: (v: string) => void }) {
  return (
    <label className={cn('relative inline-flex shrink-0 items-center tabular text-fg focus-within:ring-2 focus-within:ring-accent', big ? 'h-11 w-[4.5rem] justify-center rounded-xl bg-surface-2 text-base font-bold' : 'h-9 rounded-lg bg-surface px-2.5 text-sm font-semibold')}>
      <span aria-hidden>{value || empty}</span>
      {/* O relógio do aparelho por cima, invisível: assim a hora aparece sempre em 24 horas e nunca cortada. */}
      <input
        type="time"
        aria-label={label}
        value={value}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker?.();
          } catch {
            /* o toque já abre o relógio */
          }
        }}
        className="absolute inset-x-0 -inset-y-1.5 h-12 w-full min-w-0 cursor-pointer opacity-0"
      />
    </label>
  );
}

export interface CardEdit {
  title?: string;
  time?: string;
  end?: string;
  /** Já está no caderno, mas foi outra vez. */
  again?: boolean;
  /** O dia respondido no "+". */
  date?: DateKey;
  /** Objetivo novo: ritmo e ligações. */
  perWeek?: number;
  minutes?: number;
  parentId?: string | null;
  habitIds?: string[];
  noHabits?: string[];
}
/** O que já aconteceu, com o nome e a hora que a pessoa acertou. Mudar só o começo leva o fim junto. */
export function editedFact(f: DayFact, e: CardEdit | undefined): DayFact {
  if (!e || f.type !== 'did') return f;
  if (e.again) f = { ...f, known: undefined, moved: undefined };
  const title = e.title?.trim() || f.title;
  const at = e.time ? toMinutes(e.time) : f.at;
  const minutes = e.end && at !== null ? (toMinutes(e.end) - at + 1440) % 1440 || f.minutes : f.minutes || (at !== null && f.until && f.until > at ? f.until - at : 0);
  return { ...f, title, at, minutes, approx: f.approx && !e.time, ...(title !== f.title ? { icon: iconFor(title, f.icon) } : {}) };
}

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
  if (f.known && !f.moved) return { title: f.title, sub: t('dayTalk.already') };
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
  const [Icon, a] = fact.type === 'sleep' ? [Moon, '#4B3FD1'] : fact.type === 'screen' ? [Smartphone, '#C2316B'] : [Banknote, '#13805B'];
  return (
    <span style={{ backgroundColor: a }} className={box}>
      <Icon className="h-6 w-6" aria-hidden />
    </span>
  );
}

/** O que já aconteceu: vai para o caderno. O sono dá para acertar aqui mesmo. */
export function DayFacts({ facts, fixed, onEdit, goals, today, sleepOf, onSleep, onRemove }: { facts: DayFact[]; fixed: (f: DayFact) => DayFact; onEdit: (f: DayFact, e: CardEdit) => void; goals: readonly Goal[]; today: DateKey; sleepOf: (f: DayFact) => [number, number]; onSleep: (f: DayFact, v: [number, number]) => void; onRemove: (f: DayFact) => void }) {
  const { t, settings } = useSettings();
  const tasks = useLiveQuery(() => openTasks(), []) ?? [];
  const library = useLiveQuery(() => getDb().libraryItems.filter((i) => !i.deletedAt).toArray(), []) ?? [];
  const habits = useLiveQuery(() => getDb().habits.filter((h) => !h.deletedAt && !h.archived).toArray(), []) ?? [];
  return (
    <ul aria-label={t('dayTalk.done')} className="flex flex-col divide-y divide-line/60 overflow-hidden rounded-3xl bg-surface-2">
      {facts.map((f, n) => {
        const { title, sub } = factText(fixed(f), sleepOf(f), { t, locale: settings.locale, today, goals });
        const did = fixed(f);
        const known = did.type === 'did' && !!did.known;
        const grade = !known && did.type === 'did' && !!spokenGrade(did.title);
        const task = !known && !grade && did.type === 'did' && f.date === today ? matchTask(tasks, did.title) : undefined;
        const own = !known && !grade && !task && did.type === 'did' && did.icon !== 'food' ? matchGoal(goals, did.title, did.icon, true) : undefined;
        const talk = !known && !grade && !task && did.type === 'did' ? did : null;
        const fed = !talk ? [] : own ? linksOf({ title: own.name, icon: routeOf(own).icon, source: 'goal', goal: own }, { goals, habits, items: [] }).habits : habits.filter((h) => sameThing(h.name, talk.title, talk.icon));
        const book = talk?.icon === 'book' ? shelfBook(library, talk.title, 'book', own?.id) : undefined;
        const day = f.date === today ? '' : f.date === addDays(today, -1) ? t('dayTalk.yesterday') : formatDateKey(f.date, settings.locale, { day: 'numeric', month: 'short' });
        return (
          <li key={factKey(f)} className={cn('flex flex-wrap items-center gap-3 py-2 pr-1', f.type === 'did' && f.inner && facts.slice(0, n).some((x) => x.type === 'did' && !x.inner) ? 'pl-9' : 'pl-3')}>
            <FactIcon fact={did} />
            <div className="min-w-0 flex-1">
              {did.type === 'did' ? (
                <>
                  <TitleBox label={t('dayTalk.nameOf', { title: (f as typeof did).title })} title={did.title} onDone={(title) => onEdit(f, { title })} />
                  <p className="flex items-center gap-1 text-sm text-muted">
                    {day && <span>{day},</span>}
                    {did.approx && did.at !== null && '≈'}
                    <TimeBox label={t('dayTalk.startOf', { title: did.title })} value={did.at === null ? '' : fromMinutes(did.at)} empty={t('dayTalk.addTime')} onChange={(time) => onEdit(f, { time })} />
                    {did.at === null && (did.until || did.minutes > 0) && <span className="pl-1">{did.until ? t('dayTalk.until', { time: fromMinutes(did.until) }) : hoursText(did.minutes / 60)}</span>}
                    {did.at !== null && did.minutes > 0 && (
                      <>
                        –<TimeBox label={t('dayTalk.endOf', { title: did.title })} value={fromMinutes((did.at + did.minutes) % 1440)} onChange={(end) => onEdit(f, { end })} />
                      </>
                    )}
                  </p>
                  {known && (
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm font-medium text-muted">
                      {t(did.moved ? 'dayTalk.moves' : 'dayTalk.already')}
                      <button type="button" onClick={() => onEdit(f, { again: true })} className="-my-2 min-h-11 px-1 font-semibold text-accent">
                        {t('dayTalk.again')}
                      </button>
                    </p>
                  )}
                  {!known && did.moved && <p className="mt-1 text-sm font-medium text-accent">{t('dayTalk.moves')}</p>}
                  {grade && did.type === 'did' && <GradeLine title={did.title} date={did.date} />}
                  {task && <p className="mt-1 text-sm font-medium text-accent">{t('dayTalk.closes', { name: task.title })}</p>}
                  <LinkLine goal={own} habits={fed} book={book} />
                </>
              ) : (
                <>
                  <p className="line-clamp-3 font-semibold leading-tight text-fg">{title}</p>
                  <p className="text-sm text-muted">{sub}</p>
                </>
              )}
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

/** Em que matéria a nota entra, ou por que ela só fica no caderno. */
function GradeLine({ title, date }: { title: string; date: DateKey }) {
  const { t, settings } = useSettings();
  const g = useLiveQuery(() => gradeTarget(title, date, (name) => t('dayTalk.gradeName', { name })), [title, date]);
  if (g === undefined) return null;
  const n = (v: number) => v.toLocaleString(settings.locale);
  return (
    <p className={g ? 'mt-1 text-sm font-medium text-accent' : 'mt-1 text-sm text-muted'}>
      {g ? t(g.cur ? 'dayTalk.gradeFills' : 'dayTalk.gradeGoes', { subject: g.subject.name, name: g.input.name, score: n(g.score), max: n(g.max) }) : t('dayTalk.gradeNone')}
    </p>
  );
}

function SleepSteps({ value: [bed, wake], onChange }: { value: [number, number]; onChange: (v: [number, number]) => void }) {
  const { t } = useSettings();
  return (
    <div className="flex w-full flex-wrap gap-2">
      <ClockStep stacked label={t('journal.bedAt')} value={bed} onChange={(v) => v !== wake && onChange([v, wake])} />
      <ClockStep stacked label={t('journal.wakeAt')} value={wake} onChange={(v) => v !== bed && onChange([bed, v])} />
    </div>
  );
}
