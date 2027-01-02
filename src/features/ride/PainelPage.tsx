import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Armchair, Check, Flame, MapPin, Moon } from 'lucide-react';
import { MODULE_COLORS } from '@/app/moduleColors';
import type { NavModuleId } from '@/app/modules';
import { BottomNav } from '@/app/layout/BottomNav';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { startWorkout } from '@/data/gymRepo';
import { habitStop, loadJournalDay } from '@/data/journalRepo';
import { kindOfDay } from '@/data/knownDayRepo';
import { saveWake } from '@/data/nightRepo';
import { loadWhere } from '@/data/rideRepo';
import { completeStop, loadRouteDay, loadStreak, removeStop, skipStop, uncheckStop, type DayHabit } from '@/data/routeRepo';
import { setStopMinutes, setStopTimes } from '@/data/stopTimeRepo';
import { busLine, type BusStop } from '@/domain/busLine';
import { capitalizeFirst, formatDateKey, todayKey } from '@/domain/dates';
import { fromMinutes } from '@/domain/events';
import { ICON_KIND } from '@/domain/focusFacts';
import { isGymStop } from '@/domain/gym';
import { isWake } from '@/domain/night';
import { longTime, readMark, shortName, type Stop } from '@/domain/route';
import { iconFor, type RouteIcon } from '@/domain/routeIcons';
import { laterThan } from '@/domain/shift';
import type { StudyStep } from '@/domain/study';
import { useEventEditor } from '@/features/calendar/EventEditor';
import { useActiveStop, writeActive } from '@/features/focus/activeStop';
import { useFocus } from '@/features/focus/FocusProvider';
import { chapterName } from '@/features/library/units';
import { kindName } from '@/features/plan/KnownAsk';
import { useQuickAdd } from '@/features/quick/QuickAdd';
import { useTaskEditor } from '@/features/tasks/TaskEditor';
import { short } from '@/features/today/LengthPills';
import { lookFor } from '@/features/today/routeLook';
import { HOME_OF, StopSheet } from '@/features/today/StopSheet';
import { StreakSheet } from '@/features/today/StreakSheet';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';
import { Dialog } from '@/ui/Dialog';
import { LoadingState } from '@/ui/States';
import { useToast } from '@/ui/toast';
import { once, useGoing } from '@/ui/inFlight';
import { CineView, useCalm } from './cine/CineView';
import { Trip } from './Trip';
import './painel.css';

type T = ReturnType<typeof useSettings>['t'];

const minutesNow = () => new Date().getHours() * 60 + new Date().getMinutes();
/** O relógio da página, em minutos do dia. */
function useMinutes(): number {
  const [now, setNow] = useState(minutesNow);
  useEffect(() => {
    const tick = () => setNow(minutesNow());
    const id = window.setInterval(tick, 15_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return now;
}

/** O nome como o Hoje escreve: sem o prazo, com o capítulo ou a parte do estudo. */
function titleOf(t: T, s: Stop): string {
  const title = shortName(s.title);
  if (!s.done && s.source === 'study') return t('today.study', { title: title.split(' · ')[0]!, step: t(`today.studySteps.${s.from.slice(6) as StudyStep}`) });
  const chapter = !s.done && s.source === 'goal' && !s.short ? readMark(s.from) : null;
  return chapter ? chapterName(t, title, chapter.n, chapter.unit) : title;
}

const KIND = { ...ICON_KIND, game: 'project', task: 'work' } as const;
const SUBJECT: Partial<Record<RouteIcon, NavModuleId>> = { study: 'academy', language: 'languages', music: 'music', sport: 'sports', book: 'library', code: 'projects' };
/** A cor do módulo: pelo assunto e, sem assunto, por onde a parada está guardada. */
const colorOf = (s: Stop) => MODULE_COLORS[SUBJECT[s.icon] ?? HOME_OF(s)][0];
const hourOf = (at: number) => fromMinutes(((at % 1440) + 1440) % 1440);

/** Onde o ônibus está esperando. Só na memória: vale enquanto o app está aberto. */
let parkedAt: string | null = null;

/** Painel: o dia de hoje como a linha do ônibus. É um teste ao lado do Hoje, com os mesmos dados e as mesmas ações. */
export function PainelPage() {
  const { t, settings } = useSettings();
  const toast = useToast();
  const navigate = useNavigate();
  const focus = useFocus();
  const going = useGoing();
  const quick = useQuickAdd();
  const taskEditor = useTaskEditor();
  const eventEditor = useEventEditor();
  const active = useActiveStop();
  const calm = useCalm();
  const now = useMinutes();
  const today = todayKey();
  const week = settings.weekStartsOn;
  const hour = Math.floor(now / 60);
  const data = useLiveQuery(async () => {
    const day = await loadRouteDay(today, today, week);
    return { day, where: await loadWhere(day.stops) };
  }, [today, week, hour]);
  const streak = useLiveQuery(() => loadStreak(today, week), [today, week]);
  const [parked, setParkedState] = useState(parkedAt);
  const setParked = (key: string | null) => setParkedState((parkedAt = key));
  const [trip, setTripState] = useState<BusStop | null>(null);
  const page = useRef<HTMLElement>(null);
  /** Ao voltar da viagem, a página mostra a próxima parada, lá em cima. */
  const setTrip = (b: BusStop | null) => {
    setTripState(b);
    if (!b) page.current?.scrollTo?.({ top: 0 });
  };
  const [picked, setPicked] = useState<BusStop | null>(null);
  const [sheet, setSheet] = useState<Stop | null>(null);
  const [streakOpen, setStreakOpen] = useState(false);
  const running = !!focus.timer && !!active;
  const current = running ? active!.stop.key : parked;
  const line = useMemo(() => (data ? busLine(data.day.stops, now, { current, where: data.where }) : null), [data, now, current]);

  if (!data || !line || !streak)
    return (
      <div className="painel theme-dark flex h-full items-center justify-center p-6">
        <LoadingState label={t('common.loading')} lines={4} />
      </div>
    );
  const { day } = data;
  const next = line.next;
  const waiting = !running && !!next && next.stop.key === parked;

  const failed = () => toast.show(t('today.failed'), 'error');
  /** O mesmo caminho do Hoje: conclui no módulo de onde veio e devolve como desfazer. */
  const complete = async (stop: Stop, minutes?: number): Promise<() => Promise<unknown>> => {
    const unstop = await completeStop({ ...stop, title: titleOf(t, stop) }, today, minutes);
    if (stop.key === parkedAt) setParked(null);
    // "Acordar" também guarda a hora no caderno, como no Hoje.
    const clock = minutesNow();
    const up = isWake(stop.title) && clock >= 4 * 60 && clock < 15 * 60 && (await loadJournalDay(today))?.wake == null ? (await saveWake(today, clock)).undo : null;
    return async () => {
      await unstop();
      await up?.();
    };
  };
  const told = (title: string, undo: () => Promise<unknown>) => toast.show(t('today.done', { title }), 'success', { label: t('today.undo'), run: () => void undo().catch(failed) });
  const check = (stop: Stop, minutes?: number) =>
    void once(stop.key, () => {
      navigator.vibrate?.(30);
      playSfx('done');
      return complete(stop, minutes);
    }).then((undo) => undo && told(titleOf(t, stop), undo), failed);
  const tick = (h: DayHabit) => {
    const stop = habitStop(h, h.done);
    if (h.done) void once(stop.key, () => uncheckStop(stop, today)).catch(failed);
    else check(stop, 0);
  };

  const depart = async (b: BusStop) => {
    setPicked(null);
    playSfx('start');
    const { stop } = b;
    // Academia com ficha montada abre o treino, como no Hoje.
    if (isGymStop(stop.title) && (await startWorkout(undefined, stop.source === 'event' || stop.source === 'task' ? { stop, date: today } : undefined))) return navigate('/sports/gym');
    if (b.kind === 'aboard') {
      if (focus.timer) await focus.finish('');
      focus.start({ mode: 'custom', kind: (KIND as typeof ICON_KIND)[stop.icon] ?? 'free', taskId: stop.source === 'task' ? stop.refId : null, ref: stop.source === 'goal' ? { type: 'goal', id: stop.refId } : stop.goal ? { type: 'goal', id: stop.goal.id } : null, environment: 'nature', sound: 'none', customMin: stop.minutes });
      writeActive({ stop: { ...stop, title: titleOf(t, stop) }, date: today });
    }
    setTrip(b);
  };
  const resume = () => active && setTrip({ ...(line.stops.find((x) => x.stop.key === active.stop.key) ?? busLine([active.stop], now).stops[0]!), stop: active.stop, kind: 'aboard' });

  const change = (message: string, run: () => Promise<(() => Promise<unknown>) | void>) => {
    setSheet(null);
    return run().then((undo) => toast.show(message, 'success', undo ? { label: t('today.undo'), run: () => void undo().catch(failed) } : undefined), failed);
  };
  const dropActive = async (s: Stop) => {
    if (s.key === parkedAt) setParked(null);
    if (active?.stop.key !== s.key) return;
    writeActive(null);
    if (focus.timer) await focus.finish('');
  };
  const edit = (s: Stop) => {
    setSheet(null);
    const [kind, id] = s.source === 'study' ? (s.refId.split(':') as [string, string]) : [s.source, s.refId.split(':')[0]!];
    if (kind === 'task') taskEditor.openTask(id);
    else if (kind === 'event') {
      if (s.source === 'event') eventEditor.openEvent(id, s.refId.slice(id.length + 1));
      else void getDb().events.get(id).then((e) => e && eventEditor.openEvent(id, e.start));
    } else navigate(kind === 'goal' ? `/goals/${id}` : kind === 'habit' ? `/habits/${id}` : `/academy/assessments/${id}`);
  };

  const lasts = (s: Stop) => (s.guess ? `≈ ${longTime(s.minutes)}` : longTime(s.minutes));
  const placeName = (b: BusStop) => data.where[b.stop.key] || (b.place && b.place !== 'other' ? t(`painel.places.${b.place}`) : '');
  /** "16:00 · 30 min · a bordo" */
  const facts = (b: BusStop, full = true) =>
    (b.sleep
      ? [full && b.at !== null && hourOf(b.at), t('painel.bed')]
      : [full && (b.at !== null ? hourOf(b.at) : t('painel.whenever')), lasts(b.stop), b.kind === 'aboard' ? t('painel.aboard') : (!full && placeName(b)) || t('painel.place'), full && placeName(b)]
    ).filter(Boolean).join(' · ');

  const total = day.stops.length;
  const doneCount = day.stops.filter((s) => s.done).length;
  const hero = running
    ? { top: t('painel.going'), title: active!.stop.title, sub: '', action: t('painel.resume'), run: resume }
    : waiting
      ? { top: t('painel.at'), title: titleOf(t, next.stop), sub: t('painel.waits'), action: t('painel.returned'), run: () => check(next.stop) }
      : next?.sleep
        ? { top: t('painel.last'), title: titleOf(t, next.stop), sub: facts(next), action: t('painel.closeDay'), run: () => navigate('/') }
        : next
          ? { top: t('painel.next'), title: titleOf(t, next.stop), sub: facts(next), action: t(next.kind === 'aboard' ? 'painel.start' : 'painel.go'), run: () => void depart(next).catch(failed) }
          : { top: '', title: t(total ? 'painel.clear' : 'painel.empty'), sub: t(total ? 'painel.clearHint' : 'painel.emptyHint'), action: t('painel.add'), run: () => quick.open() };
  const habits = day.habits.filter((h) => !h.routine);

  return (
    <div className="painel theme-dark flex h-full flex-col">
      <main ref={page} className="painel-duo min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:none]">
        <section className="painel-cena relative overflow-hidden">
          <CineView scene={{ terra: next?.land ?? 'serra', hora: now / 60, diretor: false, velocidade: waiting ? 0 : 13 }} className="absolute inset-0" />
          <div className="veu absolute inset-0" aria-hidden />
          <div className="relative flex h-full flex-col px-[1.375rem] pb-3.5 pt-[max(2rem,calc(env(safe-area-inset-top,0px)+0.75rem))] sm:px-10">
            <p className="painel-sombra">{`${capitalizeFirst(kindName(kindOfDay(day), t))} · ${formatDateKey(today, settings.locale, { weekday: 'long', day: 'numeric', month: 'long' })}`}</p>
            <h1 className="painel-sombra my-1 max-w-[32rem] text-balance font-display text-[2.25rem] font-extrabold leading-[1.04] tracking-tight sm:text-[3.25rem]">
              {hero.top && <span className="block">{hero.top}</span>}
              <span className="line-clamp-3">{hero.title}</span>
            </h1>
            <p className="painel-sombra max-w-[32rem] text-[1.03rem]">{hero.sub}</p>
            <button type="button" disabled={!!next && !running && going.has(next.stop.key)} aria-busy={(!!next && !running && going.has(next.stop.key)) || undefined} onClick={hero.run} className="painel-btn mt-auto disabled:opacity-50">
              {hero.action}
            </button>
          </div>
        </section>

        <div className="painel-corpo mx-auto w-full max-w-2xl px-[1.375rem] pb-10 pt-3 sm:px-10">
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => setStreakOpen(true)} className="flex min-h-11 items-center gap-2 whitespace-nowrap font-semibold">
              <Flame className="h-5 w-5 text-[#ffd447]" aria-hidden />
              {t('painel.streak', { count: streak.days })}
            </button>
            {total > 0 && (
              <div className="flex flex-1 flex-col items-end gap-1.5 text-sm tabular text-muted">
                <span>{t('painel.progress', { done: doneCount, total })}</span>
                <span className="h-[5px] w-full overflow-hidden rounded-full bg-line" aria-hidden>
                  <span className="block h-full rounded-full bg-[#ffd447] transition-[width] duration-700" style={{ width: `${(doneCount / total) * 100}%` }} />
                </span>
              </div>
            )}
          </div>

          {habits.length + line.ticks.length > 0 && (
            <ul aria-label={t('painel.ticks')} className="-mx-[1.375rem] mt-3 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
              {habits.map((h) => (
                <Tick key={h.id} name={h.name} done={h.done} part={h.part} few={habits.length + line.ticks.length < 6} onClick={() => tick(h)} />
              ))}
              {line.ticks.map((s) => (
                <Tick key={s.key} name={titleOf(t, s)} done={s.done} few={habits.length + line.ticks.length < 6} onClick={() => (s.done ? void once(s.key, () => uncheckStop(s, today)).catch(failed) : check(s))} />
              ))}
            </ul>
          )}

          {line.stops.length > 0 && (
            <section aria-labelledby="painel-linha" className="mt-6">
              <h2 id="painel-linha" className="font-display text-[1.45rem] font-bold leading-tight">
                {t('painel.line')}
              </h2>
              <ol className="relative mt-1">
                {line.stops.map((b, i) => (
                  <Row key={b.stop.key} b={b} first={i === 0} last={i === line.stops.length - 1} passed={i < line.bus} title={titleOf(t, b.stop)} facts={b.state === 'done' ? (b.stop.minutes ? longTime(b.stop.minutes) : '') : facts(b, false)} bus={i === line.bus ? (waiting ? t('painel.there') : t('painel.here', { time: fromMinutes(now) })) : null} onClick={() => (b.stop.done || b.sleep ? setSheet(b.stop) : b.stop.key === active?.stop.key && running ? resume() : setPicked(b))} />
                ))}
              </ol>
            </section>
          )}
        </div>
      </main>
      <BottomNav />

      {picked && (
        <Dialog open onClose={() => setPicked(null)} closeLabel={t('common.close')} title={titleOf(t, picked.stop)} description={t(picked.kind === 'aboard' ? 'painel.aboardTitle' : 'painel.placeTitle')} size="sm" plain>
          <div className="flex flex-col gap-2.5 pb-4">
            <p className="mb-3 text-lg text-fg">{facts(picked)}</p>
            <button type="button" className="painel-btn" onClick={() => void depart(picked).catch(failed)}>
              {t(picked.kind === 'aboard' ? 'painel.start' : 'painel.go')}
            </button>
            <button type="button" className="min-h-14 rounded-2xl bg-surface-2 text-lg font-bold text-fg transition active:scale-[0.98]" onClick={() => (setPicked(null), check(picked.stop))}>
              {t('painel.doneNoTrip')}
            </button>
            <button type="button" className="min-h-12 font-semibold text-muted" onClick={() => (setPicked(null), setSheet(picked.stop))}>
              {t('painel.more')}
            </button>
          </div>
        </Dialog>
      )}
      {sheet && (
        <StopSheet
          stop={sheet}
          title={titleOf(t, sheet)}
          busy={day.stops.flatMap((s) => (s.source === 'event' && !s.done && s.key !== sheet.key && s.at !== null && s.at >= 0 && s.at < 1440 ? [{ title: s.title, date: today, time: fromMinutes(s.at), minutes: s.minutes }] : []))}
          onTime={active?.stop.key === sheet.key ? undefined : (time, always, also = []) => change(also.length ? t('stop.movedNext', { title: titleOf(t, sheet), time, count: also.length }) : t(always ? 'stop.movedAll' : 'stop.moved', { title: titleOf(t, sheet), time }), () => setStopTimes([{ stop: sheet, time }, ...also], today, always))}
          later={laterThan(sheet, day.stops).filter((s) => active?.stop.key !== s.key).map((s) => ({ stop: s, title: titleOf(t, s) }))}
          onLength={(n) => change(t('stop.lengthDone', { title: titleOf(t, sheet), time: short(n) }), () => setStopMinutes(sheet, n))}
          onClose={() => setSheet(null)}
          onSkip={() => void once(sheet.key, () => change(t('stop.skipped', { title: titleOf(t, sheet) }), async () => (await dropActive(sheet), skipStop(sheet, today))))}
          onEdit={() => edit(sheet)}
          onRemove={() => change(t('stop.removed', { title: sheet.title, name: t(`modules.${HOME_OF(sheet)}`) }), async () => (await dropActive(sheet), removeStop(sheet)))}
          onUncheck={() => change(t('stop.unchecked', { title: sheet.title }), () => uncheckStop(sheet, today))}
        />
      )}
      {streakOpen && <StreakSheet streak={streak} today={today} onClose={() => setStreakOpen(false)} />}
      {trip && (
        <Trip
          b={trip}
          title={titleOf(t, trip.stop)}
          time={trip.at !== null ? hourOf(trip.at) : ''}
          where={placeName(trip)}
          now={now}
          calm={calm}
          onStamp={async (minutes, note) => {
            const aboard = trip.kind === 'aboard';
            if (aboard) {
              writeActive(null);
              if (focus.timer) await focus.finish(note);
            }
            return complete(trip.stop, aboard ? minutes : undefined);
          }}
          onClose={(saved) => {
            setTrip(null);
            saved?.then((undo) => told(titleOf(t, trip.stop), undo), failed);
          }}
          onPark={() => {
            setParked(trip.stop.key);
            setTrip(null);
          }}
          onLeave={() => {
            const { timer } = focus;
            const was = active;
            setTrip(null);
            writeActive(null);
            focus.discard();
            if (timer && was)
              toast.show(t('today.focus.left'), 'success', {
                label: t('today.undo'),
                run: () => {
                  // Já começou outro: o de antes não toma o lugar dele.
                  if (!focus.restore(timer)) return toast.show(t('today.focus.busy'), 'info');
                  writeActive(was);
                  setTrip(trip);
                },
              });
          }}
        />
      )}
    </div>
  );
}

/** Um hábito do dia: um toque marca, e o "Desfazer" aparece embaixo. */
function Tick({ name, done, part = 0, few, onClick }: { name: string; done: boolean; part?: number; few: boolean; onClick: () => void }) {
  const { t } = useSettings();
  const Icon = done ? Check : lookFor(name, iconFor(name, 'habit')).icon;
  const teal = MODULE_COLORS.habits[0];
  return (
    <li className={cn('min-w-[4.5rem]', few ? 'flex-1' : 'shrink-0 basis-[4.75rem]')}>
      <button type="button" aria-pressed={done} onClick={onClick} className="flex min-h-[4.75rem] w-full flex-col items-center gap-1.5 text-center text-xs font-semibold leading-tight transition active:scale-95">
        <span className="grid h-[2.9rem] w-[2.9rem] place-items-center rounded-full p-[3px]" style={{ background: `conic-gradient(#35c3cb ${(done ? 1 : part) * 100}%, rgb(var(--line)) 0)` }}>
          <span className="grid h-full w-full place-items-center rounded-full bg-surface" style={done ? { backgroundColor: teal } : undefined}>
            <Icon className="h-[1.35rem] w-[1.35rem]" strokeWidth={done ? 2.8 : 1.9} aria-hidden />
          </span>
        </span>
        <span className="line-clamp-2">{name}</span>
        <span className="-mt-1 font-medium text-muted">{done ? t('painel.tickDone') : part ? `${Math.round(part * 100)}%` : t('painel.tickOpen')}</span>
      </button>
    </li>
  );
}

/** Uma parada na linha, com o trilho atrás. O trilho amarelo é o que o ônibus já andou. */
function Row({ b, title, facts, first, last, passed, bus, onClick }: { b: BusStop; title: string; facts: string; first: boolean; last: boolean; passed: boolean; /** O ônibus está logo antes desta parada. */ bus: string | null; onClick: () => void }) {
  const { t } = useSettings();
  const now = b.state === 'now';
  const done = b.state === 'done';
  const Kind = b.sleep ? Moon : b.kind === 'aboard' ? Armchair : MapPin;
  const rail = (on: boolean, more = '') => <span aria-hidden className={cn('absolute left-[3.3rem] w-1', on ? 'bg-[#ffd447]' : 'bg-line', more || 'inset-y-0')} />;
  return (
    <>
      {b.part && (
        <li className="relative pb-1.5 pl-[4.7rem] pt-5 text-sm font-semibold text-muted">
          {!first && rail(passed || (bus !== null && !first))}
          {t(`painel.parts.${b.part}`)}
        </li>
      )}
      {bus !== null && (
        <li className="relative flex h-[3.1rem] items-center pl-[5.4rem] text-sm font-semibold text-[#ffd447]">
          {!first && rail(true, 'top-0 h-1/2')}
          {rail(false, 'bottom-0 h-1/2')}
          <MiniBus className="absolute left-[2.1rem] h-7 w-[2.65rem]" />
          {bus}
        </li>
      )}
      <li className={cn('relative', now && 'py-1')}>
        {rail(passed, cn(first && bus === null ? 'top-1/2' : 'top-0', last ? 'bottom-1/2' : 'bottom-0'))}
        <button type="button" onClick={onClick} className={cn('relative grid w-full grid-cols-[2.65rem_1.6rem_1fr_auto] items-center py-1.5 text-left transition active:scale-[0.99]', done ? 'min-h-[2.9rem]' : 'min-h-[3.75rem]', now && 'before:absolute before:-inset-x-3 before:inset-y-0 before:-z-0 before:rounded-2xl before:bg-surface')}>
          {now && rail(false, last ? 'top-0 bottom-1/2' : 'inset-y-0')}
          <time className={cn('relative text-sm font-semibold tabular', now ? 'text-white' : 'text-muted')}>{b.at !== null ? hourOf(b.at) : ''}</time>
          <span className="relative grid place-items-center" aria-hidden>
            {done ? (
              <span className="grid h-5 w-5 place-items-center rounded-full bg-[#ffd447] text-[#1b1430] ring-[3px] ring-bg">
                <Check className="h-3.5 w-3.5" strokeWidth={3.6} />
              </span>
            ) : (
              <span className={cn('grid place-items-center rounded-full ring-[3px]', now ? 'ring-surface' : 'ring-bg', b.kind === 'place' ? 'h-[1.15rem] w-[1.15rem] bg-white' : 'h-3 w-3')} style={b.kind === 'place' ? undefined : { backgroundColor: colorOf(b.stop) }}>
                {b.kind === 'place' && <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: colorOf(b.stop) }} />}
              </span>
            )}
          </span>
          <span className={cn('relative min-w-0 pl-2', done && 'flex items-baseline gap-2')}>
            <span className={cn('leading-tight', done ? 'truncate font-medium text-[#bdb6d6]' : now ? 'line-clamp-2 text-lg font-bold' : 'line-clamp-2 text-[1.06rem] font-semibold')}>{title}</span>
            <span className={cn('text-muted', done ? 'shrink-0 text-[0.8rem]' : 'block text-sm')}>
              {b.state === 'late' && <span className="mr-1.5 text-[#e9c98a]">{t('painel.late')}</span>}
              {facts}
            </span>
          </span>
          <Kind className={cn('relative ml-2 h-5 w-5', now ? 'text-white' : 'text-subtle')} strokeWidth={1.8} aria-hidden />
        </button>
      </li>
    </>
  );
}

const BUS: Array<[number, number, number, number, string]> = [
  [2, 0, 6, 2, '#8a5236'], [10, 1, 6, 1, '#3f7a5e'], [0, 2, 21, 10, '#f8ebcb'], [0, 6, 21, 1, '#e3701c'], [0, 9, 21, 3, '#e3701c'],
  ...[0, 1, 2, 3].map((i): [number, number, number, number, string] => [1 + i * 4, 3, 3, 3, '#3a3157']), [17, 3, 4, 3, '#7ba0b5'],
  ...[0, 1, 2, 3].map((i): [number, number, number, number, string] => [2 + i * 4, 7, 3, 2, '#3a3157']), [20, 10, 1, 1, '#fff3b0'],
  ...[3, 14].flatMap((x): Array<[number, number, number, number, string]> => [[x, 11, 4, 3, '#1b1a24'], [x + 1, 12, 2, 1, '#a5aeb8']]),
];
/** O ônibus pequeno que marca onde a pessoa está na linha. */
function MiniBus({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 21 14" shapeRendering="crispEdges" className={className} aria-hidden>
      {BUS.map(([x, y, w, h, c], i) => (
        <rect key={i} x={x} y={y} width={w} height={h} fill={c} />
      ))}
    </svg>
  );
}
