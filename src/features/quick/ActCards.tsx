import { fromMinutes, toMinutes } from '@/domain/events';
import { exerciseLine } from '@/domain/gym';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, BellRing, BookOpen, GraduationCap, Languages, ListOrdered, Music, Trophy, CalendarSearch, Dumbbell, Hand, HelpCircle, Hourglass, Moon, NotebookText, Dices, Lightbulb, Plus, ListChecks, NotebookPen, Play, Quote, Repeat, SearchX, Shuffle, Smartphone, Sun, Trash2, Wallet, X, type LucideIcon } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { booksLeft, linesOf, loadThings, movedTo, canRepeat, moveThing, nightsBefore, screenSince, remindThing, removeThing, renameThing, saveAct, sleptSince, spentBetween, timeOn, vacationEnd, type Thing } from '@/data/talkActRepo';
import { loadExams, loadRouteDay } from '@/data/routeRepo';
import { addDays, capitalizeFirst, diffDays, formatDateKey, type DateKey } from '@/domain/dates';
import { formatMoney } from '@/domain/finance';
import { currentBook, routeOf, shortName } from '@/domain/route';
import { goalFor } from '@/domain/habitLink';
import { openGoals } from '@/data/dayTalkRepo';
import { hoursText } from '@/domain/journal';
import { plain } from '@/domain/routeIcons';
import { findThings, type Act } from '@/domain/talkAct';
import type { AreaSaid } from '@/domain/areaTalk';
import { saveArea } from '@/data/areaRepo';
import type { Translate } from '@/i18n';
import { useFocus } from '@/features/focus/FocusProvider';
import { clashOf, type Busy } from '@/domain/clash';
import { Chip, Clash } from './Ask';
import { TimerCard } from './TimerCard';
import { DayCard, ShiftCard } from './ShiftCard';
import { short } from '@/features/today/LengthPills';
import { lookFor, paint } from '@/features/today/routeLook';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';

const LOOK: Partial<Record<Act['type'], [LucideIcon, string]>> = {
  habit: [Repeat, 'bg-[#0B7C74]'],
  note: [NotebookPen, 'bg-[#AC5E0A]'],
  phrase: [Quote, 'bg-[#A8327A]'],
  lift: [Dumbbell, 'bg-[#8A2F5C]'],
  list: [ListChecks, 'bg-[#2456B0]'],
  remind: [BellRing, 'bg-[#D0450E]'],
  remove: [Trash2, 'bg-[#B3264A]'],
};
const AREA_LOOK: Record<Extract<Act, { type: 'area' }>['area']['k'], [LucideIcon, string]> = { lesson: [GraduationCap, 'bg-[#6A35D4]'], song: [Music, 'bg-[#A32A60]'], tip: [Music, 'bg-[#A32A60]'], gym: [Dumbbell, 'bg-[#0D6B4B]'], match: [Trophy, 'bg-[#0D6B4B]'], book: [BookOpen, 'bg-[#2F4FC4]'], word: [Languages, 'bg-[#0B7168]'], routine: [ListOrdered, 'bg-[#0A6672]'] };
export function ActIcon({ act }: { act: Act }) {
  const [Icon, bg] = (act.type === 'area' ? AREA_LOOK[act.area.k] : LOOK[act.type]) ?? [ArrowRight, 'bg-[#5B34D6]'];
  return (
    <span className={cn('flex h-12 w-12 shrink-0 animate-pop items-center justify-center rounded-2xl text-white', bg)}>
      <Icon className="h-6 w-6" aria-hidden />
    </span>
  );
}

/** "Apaga minhas tarefas de hoje" é só das tarefas; "meus compromissos", só deles. */
const onlyKind = (raw: string): Thing['kind'] | null => {
  const p = plain(raw);
  const [task, event] = [/\btarefas?\b/.test(p), /\bcompromissos?\b/.test(p)];
  return task === event ? null : task ? 'task' : 'event';
};
/** "Adia o dentista", sem dizer para quando. Quem perguntou ou falou da hora só quer ver quando é. */
const noDayYet = (raw: string) => {
  const p = plain(raw);
  return /\b(?:mud[ae]|adi[ae]|adiad[oa]|remar(?:ca|que)|adiant[ae]|antecip[ae]|empurr[ae]|atras[ae])\b/.test(p) && !/^(?:quando|que)\b|\b(?:hora|horario|mais tarde|mais cedo)\b/.test(p);
};
type Change = Extract<Act, { type: 'move' | 'remove' | 'remind' | 'rename' }>;
const changes = (a: Act): a is Change => a.type === 'move' || a.type === 'remove' || a.type === 'remind' || a.type === 'rename';
/** O que a ordem vai mudar. Com duas parecidas, só depois que a pessoa escolhe; a mesma coisa que se repete fica na próxima vez. */
export function pickOf(a: Act, found: Map<string, Thing[]>, chosen: Record<string, string>): Thing | undefined {
  const list = found.get(a.raw) ?? [];
  const same = list.every((x) => x.series && plain(x.title) === plain(list[0]!.title)) && new Set(list.map((x) => x.date)).size === list.length;
  return list.find((x) => x.key === chosen[a.raw]) ?? (list.length === 1 || same ? list[0] : undefined);
}
/** Falta a pessoa dizer qual é, ou para que dia vai. */
export const waits = (a: Act, found: Map<string, Thing[]>, chosen: Record<string, string>) =>
  changes(a) && !!found.get(a.raw)?.length && (!pickOf(a, found, chosen) || (a.type === 'move' && !a.date && !a.time && !a.minutes && !a.shift));

/** Mudar e apagar precisam achar alguma coisa. Um pedido para apagar que não acha nada ("cancelar a Netflix") é uma tarefa. */
export function useActs(acts: Act[], today: DateKey, /** "É outra": vira coisa nova. */ other: string[], /** O dia escolhido em "Pra quando?". */ days: Record<string, DateKey>) {
  const things = useLiveQuery(() => loadThings(today), [today]);
  return useMemo(() => {
    const found = new Map<string, Thing[]>();
    const back: string[] = [];
    const asks = new Set<string>();
    const ofKind = (a: Act, list: Thing[]) => {
      const kind = a.type === 'remove' && a.all ? onlyKind(a.raw) : null;
      return kind ? list.filter((x) => x.kind === kind) : list;
    };
    // "Apaga tudo de amanhã": um cartão para cada coisa, e dá para salvar alguma no X.
    const wide = acts.flatMap((a): Act[] => {
      if (a.type !== 'remove' || !a.all || !things) return [a];
      const day = findThings(ofKind(a, things), '', a.date);
      return day.length ? day.map((x) => ({ ...a, raw: `${a.raw}#${x.key}`, key: x.key })) : [a];
    });
    const list = wide.flatMap((a): Act[] => {
      if (a.type === 'remove' && a.key) {
        found.set(a.raw, (things ?? []).filter((x) => x.key === a.key));
        return [a];
      }
      if (a.type !== 'move' && a.type !== 'remove' && a.type !== 'when' && a.type !== 'remind' && a.type !== 'rename' && a.type !== 'until') return [a];
      // Uma série aparece uma vez só: a próxima.
      const pool = ofKind(a, things ?? []).filter((x) => a.type !== 'remind' || (x.kind === 'event' && x.time));
      const all = a.type === 'until' && a.date ? [] : findThings(pool, a.q, a.type === 'move' ? a.from : a.type === 'remove' ? a.date : a.type === 'when' ? (a.date ?? null) : null);
      // "O treino das 7": com dois treinos, é o daquela hora.
      const was = a.type === 'move' && a.was ? toMinutes(a.was) % 720 : null;
      const same = was === null ? [] : all.filter((x) => x.time && toMinutes(x.time) % 720 === was);
      const seen = new Set<string>();
      const f = (same.length ? same : all).filter((x) => (seen.has(x.id) ? false : !!seen.add(x.id))).slice(0, 8);
      if (things && ((a.type === 'move' && a.soft && other.includes(a.raw)) || (!f.length && ((a.type === 'remove' && a.soft) || (a.type === 'move' && a.soft))))) {
        back.push((a.type === 'move' && a.alt) || a.raw);
        return [];
      }
      found.set(a.raw, f);
      if (a.type !== 'when' || !f.length || !noDayYet(a.raw)) return [a];
      asks.add(a.raw);
      return [{ raw: a.raw, type: 'move', q: a.q, from: null, date: days[a.raw] ?? null, time: null, minutes: null }];
    });
    return { list, back, found, asks, things: things ?? [] };
  }, [acts, things, other, days]);
}

/** "Só hoje" ou "Sempre", tocado no cartão. */
const EVER = '|sempre';
export const withEver = (a: Act, chosen: Record<string, string>): Act => (a.type === 'move' && chosen[a.raw + EVER] ? { ...a, always: chosen[a.raw + EVER] === '1' ? true : undefined } : a);

export const savable = (a: Act, found: Map<string, Thing[]>, chosen: Record<string, string>) => a.type === 'area' || a.type === 'habit' || a.type === 'note' || a.type === 'list' || a.type === 'phrase' || a.type === 'lift' || (changes(a) && !!found.get(a.raw)?.length && !waits(a, found, chosen));

export async function runAct(a: Act, thing: Thing | undefined, today: DateKey, t: Translate): Promise<(() => Promise<unknown>) | null> {
  if (a.type === 'area')
    return saveArea(a.area, today, {
      stuckLine: (name) => t('area.played', { name }),
      learnedLine: (topic, subject) => t('area.learned', { topic, subject }),
      gymLine: t('area.gymLine'),
      teacher: t('songNotes.teacher'),
      matchLine: (sport) => t('area.matchLine', { sport }),
      hardTitle: t('area.hardTitle'),
    });
  if (a.type === 'habit' || a.type === 'note' || a.type === 'list' || a.type === 'phrase' || a.type === 'lift') return saveAct(a, today);
  if (a.type === 'move' && thing) return moveThing(thing, a);
  if (a.type === 'rename' && thing) return renameThing(thing, a.title);
  if (a.type === 'remind' && thing) return remindThing(thing, a.before);
  if (a.type === 'remove' && thing) return removeThing(thing);
  return null;
}

export function useActText(today: DateKey) {
  const { t, settings } = useSettings();
  const dayName = (d: DateKey) => (d === today ? t('quickAdd.today') : d === addDays(today, 1) ? t('quickAdd.tomorrow') : formatDateKey(d, settings.locale, { weekday: 'long', day: 'numeric', month: 'short' }));
  const when = (d: DateKey | null, time: string | null) => [d && dayName(d), time].filter(Boolean).join(', ');
  const areaText = (a: AreaSaid): { title: string; sub: string } => {
    const day = 'date' in a && a.date !== today ? dayName(a.date) : '';
    const sub = (...x: string[]) => [...x, day].filter(Boolean).join(' · ');
    if (a.k === 'lesson') return { title: a.topic || t('area.hardTitle'), sub: sub(a.subject, t(a.hard ? 'area.hard' : 'area.lesson')) };
    if (a.k === 'song') return { title: a.name || a.part, sub: sub(a.is === 'stuck' ? t('area.song.stuck', { part: a.part || t('area.there') }) : t(`area.song.${a.is}`)) };
    if (a.k === 'tip') return { title: a.text, sub: sub(t('area.tip')) };
    if (a.k === 'gym') return { title: a.moves.map((m) => (m.minutes ? `${m.name} ${short(m.minutes)}` : m.name)).join(', '), sub: sub(t('area.gym')) };
    if (a.k === 'match') return { title: [a.sport, a.score].filter(Boolean).join(' '), sub: sub(a.outcome ? t(`area.match.${a.outcome}`) : '') };
    if (a.k === 'book') return { title: a.title, sub: sub(t(`area.book.${a.status}`)) };
    if (a.k === 'word') return { title: `${a.word} = ${a.meaning}`, sub: t('area.word', { lang: a.lang }) };
    return { title: a.title, sub: a.steps.map((s, i) => `${i + 1}. ${s}`).join('  ') };
  };
  const text = (a: Act, thing?: Thing): { title: string; sub: string } => {
    switch (a.type) {
      case 'habit': {
        const names = a.weekdays.map((d) => new Intl.DateTimeFormat(settings.locale, { weekday: 'short' }).format(new Date(2026, 0, 4 + d, 12)));
        return { title: a.title, sub: [t('acts.habit'), a.times ? t('quickAdd.perWeek', { count: a.times }) : names.length ? t('quickAdd.every', { days: names.join(', ') }) : t('quickAdd.daily'), a.time].filter(Boolean).join(' · ') };
      }
      case 'note':
        return { title: a.title, sub: t('acts.note') };
      case 'phrase':
        return { title: a.text, sub: t('acts.phrase') };
      case 'lift':
        return { title: a.list.map((e) => exerciseLine(e, settings.locale)).join(', '), sub: [t('gym.lift'), a.date !== today ? dayName(a.date) : ''].filter(Boolean).join(' · ') };
      case 'list':
        return { title: a.title, sub: [a.items.join(', '), a.date ? dayName(a.date) : ''].filter(Boolean).join(' · ') };
      case 'area':
        return areaText(a.area);
      case 'move':
        return { title: thing ? shortName(thing.title) : capitalizeFirst(a.q), sub: thing && a.minutes && !a.time && !a.date && !a.shift ? t('acts.lasts', { time: short(a.minutes) }) : thing && !a.date && !a.time && !a.shift ? capitalizeFirst(when(thing.date, thing.time) || t('acts.noDay')) : thing ? t('acts.move', { from: when(thing.date, thing.time) || t('acts.noDay'), to: when(movedTo(thing, a)[0], movedTo(thing, a)[1] ?? thing.time) }) : t('acts.lost') };
      case 'rename':
        return { title: thing ? a.title : capitalizeFirst(a.q), sub: thing ? t('acts.rename', { from: shortName(thing.title) }) : t('acts.lost') };
      case 'remind':
        return { title: thing ? shortName(thing.title) : capitalizeFirst(a.q), sub: thing ? [t(a.before >= 1440 ? 'acts.remindDays' : 'acts.remind', { time: a.before >= 1440 ? a.before / 1440 : hoursText(a.before / 60) }), when(thing.date, thing.time)].join(' · ') : t('acts.lost') };
      case 'remove':
        return { title: thing ? shortName(thing.title) : a.not ? capitalizeFirst(a.raw) : capitalizeFirst(a.q || when(a.date, null)), sub: thing ? [t('acts.remove'), when(thing.date, thing.time)].filter(Boolean).join(' · ') : t(a.not ? 'acts.not' : a.q ? 'acts.lost' : onlyKind(a.raw) ? `acts.none.${onlyKind(a.raw)!}` : 'acts.empty') };
      default:
        return { title: '', sub: '' };
    }
  };
  return { text, when, dayName };
}

/** O que o "+" entendeu como ordem ou pergunta. As respostas aparecem na hora. */
export function ActCards({ acts, found, chosen, asks, nudge, onChoose, onDay, onOther, onRemove, onAdd, onClose, before, today, busy }: { /** Os que ainda não têm dia. */ asks: Set<string>; /** Tentou guardar sem responder. */ nudge: number; onDay: (raw: string, date: DateKey) => void; /** Não é a que já existe. */ onOther: (raw: string) => void; /** Guarda o resto do que foi dito antes de sair. */ before: () => Promise<boolean>; /** Não existe: vira coisa nova. */ onAdd: (raw: string, text: string) => void; busy: Busy[]; acts: Act[]; found: Map<string, Thing[]>; chosen: Record<string, string>; onChoose: (raw: string, key: string) => void; onRemove: (raw: string) => void; onClose: () => void; today: DateKey }) {
  const { t } = useSettings();
  const { text, when } = useActText(today);
  const navigate = useNavigate();
  if (!acts.length) return null;
  const picked = (a: Act) => pickOf(a, found, chosen);
  /** Ainda sem saber qual: mostra o que foi pedido. */
  const unsure = (a: Act) => ({ title: capitalizeFirst('q' in a ? a.q : ''), sub: a.type === 'remove' ? t('acts.remove') : a.type === 'move' ? capitalizeFirst(when(a.date, a.time)) : a.type === 'rename' ? a.title : a.type === 'remind' ? text(a, found.get(a.raw)![0]).sub.split(' · ')[0]! : '' });
  // O que muda ou sai na mesma frase já conta no lugar novo.
  const after = (me: Act): Busy[] => {
    let out = busy;
    for (const o of acts) {
      const th = o.type === 'move' || o.type === 'remove' ? picked(o) : undefined;
      if (!th) continue;
      out = out.filter((b) => !(b.title === th.title && b.date === th.date && b.time === th.time));
      const [d, tm] = o.type === 'move' ? movedTo(th, o) : [null, null];
      if (o !== me && d && (tm ?? th.time)) out = [...out, { title: th.title, date: d, time: (tm ?? th.time)!, minutes: th.minutes }];
    }
    return out;
  };
  const x = (a: Act, name: string) => (
    <button type="button" onClick={() => onRemove(a.raw)} aria-label={t('quickAdd.remove', { title: name })} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted active:scale-90">
      <X className="h-5 w-5" aria-hidden />
    </button>
  );
  return (
    <ul aria-label={t('acts.label')} className="flex flex-col gap-2">
      {acts.map((a) => {
        const list = found.get(a.raw) ?? [];
        if (a.type === 'day') return <DayAnswer key={a.raw} date={a.date} today={today} />;
        if (a.type === 'spent') return <SpentAnswer key={a.raw} act={a} />;
        if (a.type === 'did' || a.type === 'next' || a.type === 'until' || a.type === 'time' || a.type === 'chapters' || a.type === 'say' || a.type === 'hello' || a.type === 'exam' || a.type === 'night' || a.type === 'screen' || a.type === 'dunno') return <MoreAnswer key={a.raw} act={a} thing={list[0]} today={today} />;
        if (a.type === 'when')
          return (
            <Answer key={a.raw} icon={list.length ? CalendarSearch : SearchX} title={list.length ? capitalizeFirst(when(list[0]!.date, list[0]!.time) || t('acts.noDay')) : t('acts.lostTitle', { name: a.q })}>
              {list.length ? list.map((l) => <Row key={l.key} left={shortName(l.title)} right={when(l.date, l.time) || t('acts.noDay')} />) : <p className="text-sm text-white">{t('acts.lost')}</p>}
            </Answer>
          );
        if (a.type === 'go')
          return (
            <Answer key={a.raw} icon={ArrowRight} title={a.name}>
              <Button size="lg" className="w-full" icon={<ArrowRight className="h-5 w-5" aria-hidden />} onClick={() => (onClose(), navigate(a.to))}>
                {t('acts.open')}
              </Button>
            </Answer>
          );
        if (a.type === 'idea')
          return (
            <Answer key={a.raw} icon={Lightbulb} title={t('acts.idea')}>
              <Button size="lg" className="w-full" icon={<Dices className="h-5 w-5" aria-hidden />} onClick={() => (onClose(), navigate('/?draw=1'))}>
                {t('draw.title')}
              </Button>
            </Answer>
          );
        if (a.type === 'not')
          return (
            <li key={a.raw} className="flex items-center gap-3 rounded-3xl bg-surface-2 p-3">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-fg">{a.title}</span>
                <span className="block text-sm text-muted">{t('acts.not')}</span>
              </span>
              {x(a, a.title)}
            </li>
          );
        if (a.type === 'focus') {
          return <FocusCard key={a.raw} act={a} before={before} onClose={onClose} />;
        }
        if (a.type === 'timer') return <TimerCard key={a.raw} act={a} before={before} onClose={onClose} />;
        if (a.type === 'shift' && a.to) return <DayCard key={a.raw} act={a} to={a.to} today={today} before={before} onClose={onClose} />;
        if (a.type === 'shift') return <ShiftCard key={a.raw} act={a} today={today} before={before} onClose={onClose} />;
        const thing = picked(a);
        const lost = a.type === 'move' && !list.length && (a.time || a.date) ? a : null;
        const about = !thing && list.length ? unsure(a) : text(a, thing);
        const [toDay, toTime] = a.type === 'move' && thing ? movedTo(thing, a) : [null, null];
        const time = toTime ?? thing?.time;
        const hit = toDay && time && thing?.kind === 'event' ? clashOf({ title: '', date: toDay, time, minutes: (a.type === 'move' && a.minutes) || thing.minutes }, after(a)) : null;
        return (
          <li key={a.raw} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-3xl bg-surface-2 py-2 pl-3 pr-1">
            <ActIcon act={a} />
            <span className="min-w-0 flex-1">
              <span className={cn('line-clamp-2 font-semibold leading-tight text-fg', a.type === 'remove' && thing && 'line-through decoration-danger decoration-2')}>{about.title}</span>
              <span className="block text-sm leading-snug text-muted">{about.sub}</span>
            </span>
            {x(a, about.title)}
            {lost && (
              <Button className="mb-1 mr-2 w-full" icon={<Plus className="h-5 w-5" aria-hidden />} onClick={() => onAdd(a.raw, [lost.q, lost.date ? `dia ${Number(lost.date.slice(8))}/${Number(lost.date.slice(5, 7))}` : '', lost.time ? `às ${lost.half ? lost.time.replace(/^0/, '') : lost.time}` : ''].filter(Boolean).join(' '))}>
                {t('acts.addNew', { name: capitalizeFirst(lost.q) })}
              </Button>
            )}
            {hit && <Clash busy={hit.with} />}
            {a.type === 'move' && thing && canRepeat(thing, a) && (
              <div role="radiogroup" aria-label={t('acts.repeat')} className="mb-1 grid w-full grid-cols-2 gap-2 pr-2">
                {[false, true].map((all) => {
                  const on = !!(withEver(a, chosen) as typeof a).always === all;
                  return (
                    <button key={String(all)} type="button" role="radio" aria-checked={on} onClick={() => onChoose(a.raw + EVER, all ? '1' : '0')} className={cn('min-h-11 rounded-2xl px-3 text-sm font-semibold transition active:scale-95', on ? 'bg-accent text-white' : 'bg-surface text-fg')}>
                      {all ? t('stop.always') : t('acts.only', { day: when(thing.date, null) })}
                    </button>
                  );
                })}
              </div>
            )}
            {list.length > 1 && (
              <Question key={`q${nudge}`} nudge={thing ? 0 : nudge} title={t('acts.which')}>
                <div className="flex flex-wrap gap-2">
                  {list.map((l) => (
                    <button key={l.key} type="button" aria-pressed={l === thing} onClick={() => onChoose(a.raw, l.key)} className={cn('min-h-11 rounded-2xl px-3 py-1.5 text-left text-sm font-medium transition active:scale-95', l === thing ? 'bg-accent text-white' : 'bg-surface text-fg')}>
                      {shortName(l.title)}
                      <span className="block text-xs">{when(l.date, l.time) || t('acts.noDay')}</span>
                    </button>
                  ))}
                </div>
              </Question>
            )}
            {asks.has(a.raw) && a.type === 'move' && thing && <PickDay key={`d${nudge}`} nudge={a.date ? 0 : nudge} thing={thing} value={a.date} earlier={/\b(?:adiant|antecip)/.test(plain(a.raw))} today={today} onPick={(d) => onDay(a.raw, d)} />}
            {a.type === 'move' && a.soft && list.length > 0 && (
              <Button className="mb-1 mr-2 w-full" icon={<Plus className="h-5 w-5" aria-hidden />} onClick={() => onOther(a.raw)}>
                {t('acts.other')}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Uma pergunta do cartão. Quem tenta guardar sem responder é levado até ela. */
function Question({ nudge, title, children }: { nudge: number; title: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (nudge) box.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [nudge]);
  return (
    <div ref={box} role="group" aria-label={title} className={cn('mb-1 mr-2 w-full rounded-2xl', nudge > 0 && 'animate-shake bg-accent/15 p-3')}>
      <p className="mb-1.5 font-semibold text-fg">{title}</p>
      {children}
    </div>
  );
}

/** "Adia o dentista": para quando? Os dois dias seguintes ao que está marcado (ou os de antes, para adiantar), ou qualquer outro. */
function PickDay({ nudge, thing, value, earlier, today, onPick }: { nudge: number; thing: Thing; value: DateKey | null; earlier: boolean; today: DateKey; onPick: (d: DateKey) => void }) {
  const { t, settings } = useSettings();
  const { dayName } = useActText(today);
  const from = thing.date && thing.date > today ? thing.date : today;
  const days = (earlier ? [-2, -1] : [1, 2]).map((n) => addDays(from, n)).filter((d) => d >= today);
  const short = (d: DateKey) => (d <= addDays(today, 1) ? dayName(d) : d === addDays(today, 2) ? t('acts.dayAfter') : formatDateKey(d, settings.locale, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, ''));
  const free = value && !days.includes(value) ? value : null;
  return (
    <Question nudge={nudge} title={t('acts.toWhen')}>
      <div className="flex flex-wrap gap-2">
        {days.map((d) => (
          <Chip key={d} on={value === d} onClick={() => onPick(d)}>
            {capitalizeFirst(short(d))}
          </Chip>
        ))}
        <label className={cn('relative flex min-h-11 items-center rounded-xl px-3 text-sm font-bold focus-within:ring-2 focus-within:ring-accent', free ? 'bg-accent text-white' : 'bg-surface text-fg')}>
          <span aria-hidden>{free ? capitalizeFirst(short(free)) : t('acts.otherDay')}</span>
          {/* O calendário do aparelho por cima, invisível, como nas horas. */}
          <input
            type="date"
            aria-label={t('acts.otherDay')}
            min={today}
            value={free ?? ''}
            onChange={(e) => e.target.value >= today && onPick(e.target.value)}
            onClick={(e) => {
              try {
                e.currentTarget.showPicker?.();
              } catch {
                /* o toque já abre o calendário */
              }
            }}
            className="absolute inset-0 h-full w-full min-w-0 cursor-pointer opacity-0"
          />
        </label>
      </div>
    </Question>
  );
}

const MINUTES = [15, 25, 45, 60];
/** O foco pedido por frase: diz quanto tempo, para qual objetivo, e deixa trocar os minutos antes de começar. */
function FocusCard({ act: a, before, onClose }: { act: Extract<Act, { type: 'focus' }>; before: () => Promise<boolean>; onClose: () => void }) {
  const { t } = useSettings();
  const focus = useFocus();
  const navigate = useNavigate();
  const goals = useLiveQuery(openGoals, []);
  const goal = a.about && goals ? goalFor(goals, a.about, a.icon) : undefined;
  const [picked, setPicked] = useState<number | null>(null);
  const d = new Date();
  const now = d.getHours() * 60 + d.getMinutes();
  // Até a hora dita; passada a hora, é a de amanhã, mas nunca mais que 4 horas.
  // "Até as 11 e meia" dito à noite é 23:30.
  const wait = (x: number) => (x - now + 1440) % 1440;
  const end = a.until !== undefined && a.until < 720 && wait(a.until) > 240 && wait(a.until + 720) <= 240 ? a.until + 720 : a.until;
  // "Começou às 4", dito às 16:17, é 16:00: a última vez que essa hora passou.
  const back = (x: number) => (now - x + 1440) % 1440;
  const gone = a.since === undefined ? 0 : a.since < 720 ? Math.min(back(a.since), back(a.since + 720)) : back(a.since);
  const ran = gone < 360 ? gone : 0;
  const left = end === undefined ? null : wait(end);
  const late = left !== null && (left === 0 || left > 240);
  const minutes = picked ?? (late || left === null ? null : left + ran) ?? a.minutes ?? Math.max(goal ? routeOf(goal).minutes : 25, ran ? ran + 5 : 0);
  const look = lookFor(a.about, a.icon);
  const Icon = a.about ? look.icon : Play;
  const book = goal && routeOf(goal).kind === 'book' ? currentBook(routeOf(goal)) : undefined;
  return (
    <li style={paint(look)} className="flex flex-col gap-3 rounded-3xl p-4 text-white">
      <span className="flex items-center gap-3">
        <Icon className="h-9 w-9 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-bold leading-tight">{goal ? shortName(goal.name) : a.about || t('acts.focusFree')}</span>
          <span className="block text-sm font-medium">{[t('acts.focus', { count: minutes }), t('acts.focusEnds', { time: fromMinutes((now + Math.max(0, minutes - ran)) % 1440) }), ran ? t('acts.focusRan', { count: ran }) : '', book ? t('today.chapterOnly', { n: book.read + 1 }) : ''].filter(Boolean).join(' · ')}</span>
        </span>
      </span>
      {late && <p className="text-sm font-medium">{t('acts.focusLate', { time: fromMinutes(end!) })}</p>}
      <span role="radiogroup" aria-label={t('acts.focusHow')} className="grid grid-cols-4 gap-2">
        {[...new Set([...MINUTES.filter((x) => x !== minutes).slice(0, 3), minutes])].sort((x, y) => x - y).map((x) => (
          <button key={x} type="button" role="radio" aria-checked={x === minutes} onClick={() => setPicked(x)} className={cn('min-h-11 rounded-xl text-sm font-bold transition active:scale-95', x === minutes ? 'bg-white text-[#23233a]' : 'bg-black/25 text-white')}>
            {t('quickAdd.minutes', { count: x })}
          </button>
        ))}
      </span>
      <Button
        size="lg"
        icon={<Play className="h-5 w-5 fill-current" aria-hidden />}
        onClick={async () => {
          if (!(await before())) return;
          onClose();
          // Com objetivo, o foco é a parada dele: no fim, já fica feita.
          if (goal) return navigate(`/?begin=${goal.id}&min=${minutes}${ran ? `&ran=${ran}` : ''}`);
          focus.start({ mode: 'custom', kind: a.icon === 'book' ? 'reading' : a.icon === 'music' ? 'music' : a.icon === 'language' ? 'languages' : a.icon === 'study' ? 'study' : 'free', taskId: null, ref: null, environment: 'nature', sound: 'none', customMin: minutes, ranMin: Math.min(ran, minutes - 1) });
          navigate('/focus');
        }}
      >
        {t('acts.start')}
      </Button>
    </li>
  );
}

function Answer({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <li className="animate-fade-up rounded-3xl on-grid bg-[#B13A97] p-4 text-white" role="status">
      <p className="flex items-center gap-3 text-xl font-bold leading-tight">
        <Icon className="h-8 w-8 shrink-0" aria-hidden />
        {title}
      </p>
      <div className="mt-3 flex flex-col gap-1.5">{children}</div>
    </li>
  );
}
const Row = ({ left, right }: { left: string; right: string }) => (
  <p className="flex items-baseline justify-between gap-3 rounded-xl bg-black/25 px-3 py-2 text-sm">
    <span className="min-w-0 truncate font-semibold">{left}</span>
    <span className="shrink-0 tabular">{right}</span>
  </p>
);

function DayAnswer({ date, today }: { date: DateKey; today: DateKey }) {
  const { t, settings } = useSettings();
  const { dayName } = useActText(today);
  const day = useLiveQuery(() => loadRouteDay(date, today, settings.weekStartsOn), [date, today]);
  if (!day) return null;
  const open = day.stops.filter((s) => !s.done);
  return (
    <Answer icon={open.length ? Sun : Shuffle} title={t(open.length ? 'acts.day' : 'acts.dayFree', { day: capitalizeFirst(dayName(date)), count: open.length })}>
      {open.slice(0, 8).map((s) => (
        <Row key={s.key} left={shortName(s.title)} right={s.at !== null ? fromMinutes(s.at) : t('quickAdd.minutes', { count: s.minutes })} />
      ))}
    </Answer>
  );
}

function SpentAnswer({ act }: { act: Extract<Act, { type: 'spent' }> }) {
  const { t, settings } = useSettings();
  const r = useLiveQuery(() => spentBetween(act.from, act.to, act.q), [act.from, act.to, act.q]);
  if (!r) return null;
  const money = (v: number) => formatMoney(v, 'BRL', settings.locale);
  return (
    <Answer icon={Wallet} title={money(r.total)}>
      <p className="text-sm">{[t(`acts.spent.${act.span}`), act.q].filter(Boolean).join(' · ')}</p>
      {r.top.map((c) => (
        <Row key={c.name} left={c.name} right={money(c.amount)} />
      ))}
    </Answer>
  );
}

type More = Extract<Act, { type: 'did' | 'next' | 'until' | 'time' | 'chapters' | 'say' | 'hello' | 'exam' | 'night' | 'screen' | 'dunno' }>;
/** As outras respostas. Tudo sai do que já está no app. */
function MoreAnswer({ act, thing, today }: { act: More; thing?: Thing; today: DateKey }) {
  const { t, settings } = useSettings();
  const { when, dayName } = useActText(today);
  const r = useLiveQuery(async (): Promise<{ icon: LucideIcon; title: string; rows?: Array<[string, string]>; note?: string }> => {
    switch (act.type) {
      case 'did': {
        const l = await linesOf(act.date);
        return { icon: NotebookText, title: l.length ? t('acts.didTitle', { count: l.length }) : t('acts.didNone'), rows: l.slice(0, 10).map((x) => [x, '']) };
      }
      case 'next': {
        const now = new Date().getHours() * 60 + new Date().getMinutes();
        const s = (await loadRouteDay(today, today, settings.weekStartsOn)).stops.filter((x) => !x.done && (x.at === null || x.at + x.minutes >= now))[0];
        if (s) return { icon: Sun, title: shortName(s.title), note: s.at !== null ? when(today, fromMinutes(s.at)) : t('quickAdd.minutes', { count: s.minutes }) };
        const later = (await loadThings(today)).filter((x) => x.date && x.date > today).sort((a, b) => a.date!.localeCompare(b.date!))[0];
        return later ? { icon: Sun, title: shortName(later.title), note: capitalizeFirst(when(later.date, later.time)) } : { icon: Sun, title: t('acts.nothing') };
      }
      case 'until': {
        const date = act.date ?? (/f[eé]rias|vacation/i.test(act.q) ? await vacationEnd(today) : (thing?.date ?? null));
        if (!date) return { icon: SearchX, title: t('acts.lostTitle', { name: act.q }), note: t('acts.lost') };
        const n = diffDays(date, today);
        return { icon: Hourglass, title: n < 1 ? t('acts.isToday') : t('acts.days', { count: n }), note: `${act.q} · ${dayName(date)}` };
      }
      case 'time': {
        if (act.sleep) {
          const l = await sleptSince(act.from, today);
          if (!l.length) return { icon: Moon, title: t('acts.noSleep') };
          return { icon: Moon, title: t('acts.sleep', { time: hoursText(l.reduce((n, d) => n + d.minutes, 0) / l.length / 60) }), rows: l.map((d) => [capitalizeFirst(dayName(d.date)), hoursText(d.minutes / 60)]) };
        }
        const s = await timeOn(act.q, act.from, today);
        return s.count ? { icon: Hourglass, title: s.minutes ? hoursText(s.minutes / 60) : t('acts.times', { count: s.count }), note: t('acts.timeNote', { count: s.days, times: t('acts.times', { count: s.count }) }) } : { icon: SearchX, title: t('acts.noTime') };
      }
      case 'chapters': {
        const l = await booksLeft(act.q);
        return l.length ? { icon: BookOpen, title: t('acts.chapters', { count: l[0]!.left }), rows: l.map((b) => [b.title, t('park2d.of', { n: b.chapters - b.left, total: b.chapters })]) } : { icon: SearchX, title: t('acts.noBook') };
      }
      case 'exam': {
        const l = await loadExams(today);
        return l.length ? { icon: CalendarSearch, title: capitalizeFirst(dayName(l[0]!.date)), rows: l.slice(0, 5).map((e) => [e.title, capitalizeFirst(dayName(e.date))]) } : { icon: SearchX, title: t('acts.noExam') };
      }
      case 'night': {
        const l = await nightsBefore(today);
        const at = (n: number) => fromMinutes(((n % 1440) + 1440) % 1440);
        return l.length ? { icon: Moon, title: t('acts.nightTitle', { bed: at(l[0]!.bed), wake: at(l[0]!.wake) }), rows: l.map((d) => [capitalizeFirst(dayName(d.date)), `${at(d.bed)} – ${at(d.wake)}`]) } : { icon: Moon, title: t('acts.noSleep') };
      }
      case 'screen': {
        const l = await screenSince(act.from, today);
        return l.length ? { icon: Smartphone, title: t('acts.screen', { time: hoursText(l.reduce((n, d) => n + d.hours, 0) / l.length) }), rows: l.map((d) => [capitalizeFirst(dayName(d.date)), hoursText(d.hours)]) } : { icon: SearchX, title: t('acts.noScreen') };
      }
      case 'say':
        return { icon: Lightbulb, title: act.text };
      case 'hello':
        return { icon: Hand, title: t('acts.hello'), note: t('acts.can') };
      default:
        return { icon: HelpCircle, title: t('acts.dunno'), note: t('acts.can') };
    }
  }, [act, thing, today]);
  if (!r) return null;
  return (
    <Answer icon={r.icon} title={r.title}>
      {r.note && <p className="text-[0.9375rem] leading-snug">{r.note}</p>}
      {r.rows?.map(([a, b], i) => <Row key={`${i}${a}`} left={a} right={b} />)}
    </Answer>
  );
}
