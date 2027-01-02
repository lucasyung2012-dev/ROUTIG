import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Shuffle, Sunrise, BellRing, CalendarHeart, Check, Clapperboard, FileText, Flag, Gift, Moon, MoreHorizontal, Play, Plus, SlidersHorizontal, Sparkles, Sprout, Sun, X, LoaderCircle } from 'lucide-react';
import { enoughYear, yearOffer } from '@/data/yearRepo';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { setGoalStatus } from '@/data/goalsRepo';
import { loadHistory, loadWeekPlan } from '@/data/historyRepo';
import { habitStop } from '@/data/journalRepo';
import { loadTown, type Town } from '@/data/townRepo';
import { startWorkout } from '@/data/gymRepo';
import { isGymStop } from '@/domain/gym';
import { setStopMinutes, setStopTimes } from '@/data/stopTimeRepo';
import { blockHeight, flowMarks, flowOrder, type FlowPart } from '@/domain/dayFlow';
import { laterThan, passed, pastFirst, startable } from '@/domain/shift';
import { completeStop, loadRouteDay, loadStreak, removeStop, renameStop, setDayMode, setExtraStop, skipStop, uncheckStop, type DayHabit } from '@/data/routeRepo';
import { createTask, softDeleteTask } from '@/data/tasksRepo';
import { addDays, capitalizeFirst, diffDays, formatDateKey, todayKey, weekday, type DateKey } from '@/domain/dates';
import { fromMinutes } from '@/domain/events';
import type { FocusKind } from '@/domain/focus';
import { grown } from '@/domain/myPark';
import { nearest } from '@/domain/town';
import { BuildingArt } from '@/features/mypark/Buildings';
import type { Idea } from '@/domain/ideas';
import { feastOf, isRouteOver, nextStep, routeOf, longTime, shortName, type Stop, type Streak } from '@/domain/route';
import { plain } from '@/domain/routeIcons';
import { isSeason } from '@/domain/seasons';
import { emptyTaskInput } from '@/domain/tasks';
import type { StudyStep } from '@/domain/study';
import { reportWeek } from '@/domain/weeklyReport';
import { dayReportPath, dayReportSeen, lastClosedDay } from '@/data/dayReportSeen';
import type { RouteIcon } from '@/domain/routeIcons';
import { useActiveStop, writeActive } from '@/features/focus/activeStop';
import { useFocus } from '@/features/focus/FocusProvider';
import { usePeriod } from '@/features/home/period';
import { useNotifications } from '@/features/notifications/NotificationsProvider';
import { useQuickAdd } from '@/features/quick/QuickAdd';
import { playSfx } from '@/services/sfx';
import { YearStrip } from '@/features/year/YearStrip';
import { Button } from '@/ui/Button';
import { chapterName, unitWords } from '@/features/library/units';
import { readMark } from '@/domain/route';
import { cn } from '@/ui/cn';
import { useKept } from '@/ui/useKept';
import { Dialog } from '@/ui/Dialog';
import { LoadingState } from '@/ui/States';
import { useToast } from '@/ui/toast';
import { once, useGoing } from '@/ui/inFlight';
import { Confetti, StreakCelebration } from './Celebrate';
import { FlameArt } from './FlameArt';
import { StreakSheet } from './StreakSheet';
import { AlreadyRead } from './AlreadyRead';
import { Steps, STEP_H } from './Steps';
import { listOf } from '@/domain/pace';
import { AddStop } from './AddStop';
import { DrawButton, DrawIdea } from './DrawIdea';
import { FocusJourney } from './FocusJourney';
import { Missions } from './Missions';
import { ModeSheet } from './ModeSheet';
import type { Mission } from '@/domain/missions';
import { clock as clockText, hoursText, sleepHours } from '@/domain/journal';
import { isBedtime, isSleep, isWake, nightOf } from '@/domain/night';
import { loadJournalDay } from '@/data/journalRepo';
import { saveBed, saveWake } from '@/data/nightRepo';
import { GoodNight } from './Night';
import { NightReview } from './NightReview';
import { SchoolWeek } from './SchoolWeek';
import { PlanBack, PlanCards } from './PlanCards';
import { PlanSheet } from './PlanSheet';
import { ReviewCard, WeekTryCard } from '@/features/week/WeekTryCard';
import { isGuitar } from '@/domain/guitarPath';
import { TrainDone } from '@/features/music/Practice';
import { loadPlan } from '@/data/planStore';
import { closingDay, leftovers, loadClosePrefs } from '@/data/closeDayRepo';
import { GrowPop, type Grew } from './GrowPop';
import { HabitRow } from './HabitRow';
import { short } from './LengthPills';
import { startGap, StartShift } from './StartShift';
import { HOME_OF, StopSheet, useHold } from './StopSheet';
import { useEventEditor } from '@/features/calendar/EventEditor';
import { useTaskEditor } from '@/features/tasks/TaskEditor';
import { JournalCard } from '@/features/journal/JournalCard';
import { lookFor, paint } from './routeLook';
import { Scenery } from './Scenery';
import { canRide, rideStage, RideSlot } from '@/features/ride/Ride';
import { RideMap } from '@/features/ride/RideMap';
import { BusSign } from '@/features/ride/Sign';
import { loadRideDays } from '@/data/rideRepo';
import { placeAt, ridePlace } from '@/domain/ride';
import { Garland } from '@/features/festive/art';
import { StudyCard } from '@/features/study/StudyCard';
import { BackupReminder } from '@/features/backup/BackupReminder';
import { useFestive } from '@/features/festive/useFestive';

const NOTIFY_KEY = 'routig.route.notifyLater';
const PARTY_KEY = 'routig.route.party';
const FOCUS_KIND: Partial<Record<RouteIcon, FocusKind>> = { book: 'reading', music: 'music', language: 'languages', study: 'study', game: 'project', code: 'project', task: 'work' };

/** O começo do dia: não é tarefa nem objetivo, a hora mora no caderno. */
const WAKE = 'wake';

/** Já comemorou a sequência hoje? Guarda que sim. */
function partied(today: DateKey): boolean {
  try {
    if (localStorage.getItem(PARTY_KEY) === today) return true;
    localStorage.setItem(PARTY_KEY, today);
  } catch {
    /* sem armazenamento: comemora de novo */
  }
  return false;
}

/** Hoje: a primeira tela do ROUTIG. O dia é uma rota; só a próxima parada tem botão. */
export function TodayPage() {
  const { t, settings } = useSettings();
  const toast = useToast();
  const focus = useFocus();
  const quick = useQuickAdd();
  const period = usePeriod();
  const today = todayKey();
  const festive = useFestive(today);
  const week = settings.weekStartsOn;
  const day = useLiveQuery(() => loadRouteDay(today, today, week), [today, week, period]);
  const next = useLiveQuery(() => loadRouteDay(addDays(today, 1), today, week), [today, week]);
  const streak = useLiveQuery(() => loadStreak(today, week), [today, week]);
  const park = useLiveQuery(() => loadTown(today, week), [today, week]);
  const [grew, setGrew] = useState<Grew | null>(null);
  const slept = useLiveQuery(async () => (await loadJournalDay(nightOf(today, new Date().getHours() * 60 + new Date().getMinutes())))?.bed != null, [today]);
  const [night, setNight] = useState<{ bed: number; undo: () => void } | null>(null);
  const [review, setReview] = useState(false);
  const closeAt = useLiveQuery(loadClosePrefs, [])?.hour ?? 0;
  const navigate = useNavigate();
  const taskEditor = useTaskEditor();
  const eventEditor = useEventEditor();
  const [picked, setPicked] = useState<Stop | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [ended, setEnded] = useState<{ id: string; name: string } | null>(null);
  const active = useActiveStop();
  const [journey, setJourney] = useState(false);
  const rideDays = useLiveQuery(() => loadRideDays(today), [today]) ?? 0;
  const [map, setMap] = useState<DOMRect | null>(null);
  const [cheer, setCheer] = useState<{ n: number; text: string } | null>(null);
  const ridden = canRide();
  /** Qual dia está sendo montado. */
  const [train, setTrain] = useState<{ title: string; date: string } | null>(null);
  const [planning, setPlanning] = useState<string | null>(null);
  const plan = useLiveQuery(() => loadPlan(today), [today]);
  /** Começou antes ou depois da hora: pergunta se as próximas vão junto. */
  const [gap, setGap] = useState<{ stop: Stop; by: number } | null>(null);
  const [sheet, setSheet] = useState<'mode' | 'streak' | 'add' | null>(null);
  /** O dia e a semana são duas vistas: cada uma cabe sem rolar tanto. */
  const [view, setView] = useKept<'day' | 'week'>(`today.view.${today}`, '/', () => 'day');
  /** A tarefa parada que já está no cartão não se repete na rota. */
  const [stuckKey, setStuckKey] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [burst, setBurst] = useState<string | null>(null);
  const [party, setParty] = useState<Streak | null>(null);
  // A hora da rota anda sozinha, sem depender do relógio do foco.
  const [, beat] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => beat((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);
  // Veio de um aviso: a parada dele já aparece aberta, com o Começar.
  const [query, setQuery] = useSearchParams();
  const go = query.get('go');
  // Chegou com uma parada para mostrar (notificação, "+", busca): abre o dia, e não a semana.
  const arrived = useLocation();
  const how = useNavigationType();
  useEffect(() => {
    if (arrived.search || (how !== 'POP' && (arrived.state as { day?: boolean } | null)?.day)) setView('day');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrived.key]);
  const draw = query.get('draw');
  // Veio do parque: começa agora o objetivo daquela construção.
  const startGoal = useRef<(id: string, minutes: number, ran: number) => void>(() => undefined);
  const beginId = query.get('begin');
  const beginMin = Math.min(240, Math.max(0, Math.round(Number(query.get('min') ?? 0)) || 0));
  const beginRan = Math.min(360, Math.max(0, Math.round(Number(query.get('ran') ?? 0)) || 0));
  const ready = !!day && !!streak;
  useEffect(() => {
    if (!beginId || !ready) return;
    setQuery({}, { replace: true });
    startGoal.current(beginId, beginMin, beginRan);
  }, [beginId, beginMin, beginRan, ready, setQuery]);
  useEffect(() => {
    if (!draw) return;
    setDrawing(true);
    setQuery({}, { replace: true });
  }, [draw, setQuery]);
  useEffect(() => {
    if (!go || !day) return;
    const s = day.stops.find((x) => !x.done && `${x.source}:${x.refId}` === go);
    if (s) {
      setChosen(s.key);
      window.setTimeout(() => document.querySelector(`[data-stop="${CSS.escape(s.key)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 350);
    }
    setQuery({}, { replace: true });
  }, [go, day, setQuery]);

  if (!day || !streak) return <LoadingState label={t('common.loading')} lines={5} />;

  const titleOf = (s: Stop) => {
    s = { ...s, title: shortName(s.title) };
    if (!s.done && s.source === 'study') return t('today.study', { title: s.title.split(' · ')[0]!, step: t(`today.studySteps.${s.from.slice(6) as StudyStep}`) });
    if (s.done || s.source !== 'goal') return s.title;
    // A versão curta já aparece nos minutos.
    if (s.short) return s.title;
    const chapter = readMark(s.from);
    return chapter ? chapterName(t, s.title, chapter.n, chapter.unit) : s.title;
  };
  const running = !!focus.timer && !!active;
  const complete = (stop: Stop, minutes?: number, date = today) => once(stop.key, async () => {
    const first = !streak.todayCounts;
    try {
      const clockNow = new Date().getHours() * 60 + new Date().getMinutes();
      const sleep = stop.source !== 'habit' && isSleep(stop.title) && date === today && isBedtime(clockNow);
      // Depois da meia-noite, dormir fecha o dia que passou: o "Dormir" de hoje continua esperando a noite que vem.
      const late = sleep && clockNow < 5 * 60 && stop.source === 'task' && (await getDb().tasks.get(stop.refId))?.dueDate === today;
      const unstop = late ? async () => undefined : await completeStop({ ...stop, title: titleOf(stop) }, date, isSleep(stop.title) ? 0 : minutes);
      // O "Acordar" que a própria pessoa criou também guarda a hora.
      const up = isWake(stop.title) && date === today && clockNow >= 4 * 60 && clockNow < 15 * 60 && (await loadJournalDay(today))?.wake == null;
      const unbed = sleep ? await saveBed(today, clockNow) : up ? (await saveWake(today, clockNow)).undo : null;
      const undo = async () => {
        await unstop();
        await unbed?.();
      };
      if (!sleep) {
        setBurst(stop.key);
        // O trem de prata passa ao lado e o letreiro comemora.
        rideStage()?.passTrain();
        const open = day.stops.filter((s) => !s.done && s.key !== stop.key).length;
        setCheer((c) => ({ n: (c?.n ?? 0) + 1, text: open ? 'LEGENDARY!' : 'LEGEN... DARY!' }));
      }
      window.setTimeout(() => setBurst(null), 1500);
      navigator.vibrate?.(30);
      playSfx('done');
      // O hábito já mostra na própria bolinha, e segurar de novo desmarca: sem aviso por cima da tela.
      const back = () => void undo().catch(() => toast.show(t('today.failed'), 'error'));
      const said = t('today.done', { title: titleOf(stop) });
      const gid = stop.source === 'goal' ? stop.refId : stop.goal?.id;
      const now = gid ? (await loadTown(today, week)).town.find((b) => b.id === gid) : undefined;
      const was = park?.town.find((b) => b.id === gid);
      if (sleep) setNight({ bed: clockNow, undo: back });
      else if (now && was && now.n > was.n) setGrew({ title: said, b: now, from: was.parts, undo: back });
      else if (stop.source !== 'habit' || stop.inside) toast.show(said, 'success', { label: t('today.undo'), run: back });
      const own = stop.source === 'goal' ? (stop.short ? undefined : stop.refId) : stop.goal?.id;
      if (own) {
        const g = await getDb().goals.get(own);
        // Último capítulo ou último passo: o objetivo chegou ao fim.
        if (g && (routeOf(g).kind === 'steps' ? g.milestones.length > 0 && g.milestones.every((m) => m.done) : isRouteOver(g))) setEnded({ id: g.id, name: g.name });
      }
      // Uma festa por dia: desfazer e refazer não repete. E o boa noite termina em silêncio.
      if (first && !sleep && !partied(today)) {
        const s = await loadStreak(today, week);
        window.setTimeout(() => {
          playSfx('streak');
          setParty(s);
        }, 650);
      }
    } catch {
      toast.show(t('today.failed'), 'error');
    }
  });

  startGoal.current = (id, min, ran) =>
    void (async () => {
      const s = day.stops.find((x) => !x.done && ((x.source === 'goal' && x.refId === id) || x.goal?.id === id));
      if (s) return begin(min ? { ...s, minutes: min } : s, ran);
      const g = await getDb().goals.get(id);
      if (!g || g.deletedAt) return;
      const { text, from } = nextStep(g);
      await begin({ key: `goal:${id}`, source: 'goal', refId: id, title: text, from, done: false, short: false, at: null, approx: false, icon: routeOf(g).icon, minutes: min || routeOf(g).minutes }, ran);
    })().catch(() => toast.show(t('today.failed'), 'error'));

  const toggleHabit = (h: DayHabit) => {
    const stop = habitStop(h, h.done);
    if (h.done) void once(stop.key, () => uncheckStop(stop, today)).catch(() => toast.show(t('today.failed'), 'error'));
    else void complete(stop, 0);
  };

  const begin = async (stop: Stop, ran = 0) => {
    playSfx('start');
    // Academia com ficha montada abre o treino, e não um cronômetro.
    if (isGymStop(stop.title) && (await startWorkout(undefined, stop.source === 'event' || stop.source === 'task' ? { stop, date: today } : undefined))) return navigate('/sports/gym');
    // Já havia um foco aberto em outra coisa: guarda o tempo dele antes de começar este.
    if (focus.timer) await focus.finish('');
    focus.start({ mode: 'custom', kind: FOCUS_KIND[stop.icon] ?? 'free', taskId: stop.source === 'task' ? stop.refId : null, ref: stop.source === 'goal' ? { type: 'goal', id: stop.refId } : stop.goal ? { type: 'goal', id: stop.goal.id } : null, environment: 'nature', sound: 'none', customMin: stop.minutes, ranMin: Math.min(ran, Math.max(0, stop.minutes - 1)) });
    writeActive({ stop: { ...stop, title: titleOf(stop) }, date: today });
    setJourney(true);
    const d = new Date();
    const by = stop.done ? 0 : startGap(stop, day.stops, d.getHours() * 60 + d.getMinutes() - ran);
    if (by) setGap({ stop, by });
  };
  const finish = async (minutes: number) => {
    if (!active) return;
    const { stop, date } = active;
    setJourney(false);
    writeActive(null);
    if (focus.timer) await focus.finish('');
    await complete(stop, minutes, date);
    if (minutes >= 5 && isGuitar(stop.title)) setTrain({ title: stop.title, date });
  };

  /** A ideia sorteada vira uma parada de verdade: do objetivo dela, ou uma tarefa de hoje. */
  const stopOf = async (i: Idea, title: string): Promise<Stop> => {
    const base = { from: '', icon: i.icon, minutes: i.minutes, at: null, approx: false, done: false, short: false };
    if (i.goalId) {
      const s = day.stops.find((x) => !x.done && x.refId === i.goalId);
      if (s) return { ...s, minutes: i.minutes };
      const g = i.kind === 'chapter' ? await getDb().goals.get(i.goalId) : undefined;
      const step = g ? nextStep(g) : null;
      // "Um pouco de" não conclui o passo inteiro.
      return { ...base, key: `goal:${i.goalId}`, source: 'goal', refId: i.goalId, title: step?.text ?? i.name, from: step?.from ?? '', short: !step };
    }
    const task = await createTask(emptyTaskInput({ title, dueDate: today }));
    return { ...base, key: `task:${task.id}`, source: 'task', refId: task.id, title };
  };
  /** A hora e o próximo compromisso, para o sorteio caber no tempo livre. */
  const drawNow = () => {
    const d = new Date();
    const now = d.getHours() * 60 + d.getMinutes();
    const next = day.stops.filter((s) => !s.done && s.at !== null && s.at > now).sort((a, b) => a.at! - b.at!)[0];
    return { now, until: next ? { at: next.at!, title: shortName(next.title) } : null };
  };
  const startIdea = (i: Idea, title: string) => {
    setDrawing(false);
    void stopOf(i, title).then(begin).catch(() => toast.show(t('today.failed'), 'error'));
  };
  const keepIdea = (i: Idea, title: string) => {
    setDrawing(false);
    const id = i.goalId;
    if (id) {
      const there = day.stops.some((s) => !s.done && s.refId === id);
      if (there) return toast.show(t('draw.kept'), 'success');
      return void setExtraStop(id, today, true)
        .then(() => toast.show(t('draw.kept'), 'success', { label: t('today.undo'), run: () => void setExtraStop(id, today, false) }))
        .catch(() => toast.show(t('today.failed'), 'error'));
    }
    void createTask(emptyTaskInput({ title, dueDate: today }))
      .then((task) => toast.show(t('draw.kept'), 'success', { label: t('today.undo'), run: () => void softDeleteTask(task.id) }))
      .catch(() => toast.show(t('today.failed'), 'error'));
  };

  /** A missão abre a parada dela: a de hoje, se já está na rota, ou uma nova do mesmo objetivo. */
  const startMission = async (m: Mission) => {
    if (m.kind === 'tasks') return navigate('/tasks');
    const id = m.id.slice(m.id.indexOf(':') + 1);
    const s = day.stops.find((x) => !x.done && x.refId === id);
    if (s) return begin(s);
    const g = m.id.startsWith('goal:') ? await getDb().goals.get(id) : undefined;
    if (g) {
      const { text, from } = nextStep(g);
      return begin({ key: `goal:${id}`, source: 'goal', refId: id, title: text, from, done: false, short: false, at: null, approx: false, icon: m.icon, minutes: routeOf(g).minutes });
    }
    navigate(id.startsWith('assess:') ? `/academy/assessments/${id.slice(7)}` : '/calendar');
  };

  const change = (message: string, run: () => Promise<(() => Promise<unknown>) | void>) => {
    setPicked(null);
    return run()
      .then((undo) => toast.show(message, 'success', undo ? { label: t('today.undo'), run: () => void undo().catch(() => toast.show(t('today.failed'), 'error')) } : undefined))
      .catch(() => toast.show(t('today.failed'), 'error'));
  };
  const dropActive = async (s: Stop) => {
    if (!active || active.stop.key !== s.key) return;
    setJourney(false);
    writeActive(null);
    if (focus.timer) await focus.finish('');
  };
  const edit = (s: Stop) => {
    setPicked(null);
    const [kind, id] = s.source === 'study' ? (s.refId.split(':') as [string, string]) : [s.source, s.refId.split(':')[0]!];
    if (kind === 'task') taskEditor.openTask(id);
    else if (kind === 'event') {
      if (s.source === 'event') eventEditor.openEvent(id, s.refId.slice(id.length + 1));
      else void getDb().events.get(id).then((e) => e && eventEditor.openEvent(id, e.start));
    } else navigate(kind === 'goal' ? `/goals/${id}` : kind === 'habit' ? `/habits/${id}` : `/academy/assessments/${id}`);
  };

  const doneCount = day.stops.filter((s) => s.done).length;
  const total = day.stops.length;
  const woke = day.wake;
  const rideP = ridePlace(rideDays, doneCount, total);
  const place = placeAt(rideP);
  const clock = new Date().getHours() * 60 + new Date().getMinutes();
  // A semana fecha no domingo, então só nesse dia ela entra no dia.
  const sunday = new Date(`${today}T12:00:00`).getDay() === 0;
  const hideStuck = !!stuckKey && stuckKey !== chosen && stuckKey !== active?.stop.key && day.stops.some((s) => !s.done && s.key !== stuckKey);
  const route = pastFirst(hideStuck ? day.stops.filter((s) => s.key !== stuckKey) : day.stops, clock);
  const plainList: Stop[] = woke === undefined ? route : [{ key: WAKE, source: 'task', refId: '', title: t('night.wake'), from: '', icon: 'habit', minutes: 0, at: woke, approx: false, done: woke !== null, short: false }, ...route];
  const rested = day.bed !== null && woke != null ? t('night.hours', { time: hoursText(sleepHours({ bed: day.bed, wake: woke })!) }) : day.bed !== null ? t('night.sleptAt', { bed: clockText(day.bed) }) : '';
  const wakeUp = (then?: () => void) =>
    void saveWake(today, new Date().getHours() * 60 + new Date().getMinutes())
      .then(({ bed, undo }) => {
        playSfx('done');
        if (then) return then();
        const min = new Date().getHours() * 60 + new Date().getMinutes();
        toast.show(bed === null ? t('night.morning') : t('night.slept', { time: hoursText(sleepHours({ bed, wake: min })!) }), 'success', { label: t('today.undo'), run: () => void undo() });
      })
      .catch(() => toast.show(t('today.failed'), 'error'));
  // A pessoa pode puxar qualquer parada para agora; sem isso, vale a sugestão da hora.
  const at = plainList.findIndex((s) => !s.done && s.key === (running ? active!.stop.key : chosen));
  // O compromisso que já passou só pergunta se aconteceu: quem tem a vez é o que ainda dá para fazer.
  const ahead = plainList.findIndex((s) => !s.done && !passed(s, clock));
  const nextKey = plainList[at >= 0 ? at : ahead >= 0 ? ahead : plainList.findIndex((s) => !s.done)]?.key;
  const list = flowOrder(plainList, nextKey, clock);
  const firstOpen = list.findIndex((s) => !s.done);
  const nextIndex = list.findIndex((s) => s.key === nextKey);
  // A próxima parada também parte do banco da frente; a que só pede "foi" fica na rota.
  const lead = list[nextIndex];
  const seat = lead && lead.key !== WAKE && !isSleep(lead.title) && (lead.source !== 'event' || startable(lead.title)) ? lead : null;
  // Um compromisso que já passou não conta mais no tempo que falta.
  const leftMin = day.stops.reduce((n, s) => n + (s.done || isSleep(s.title) || passed(s, clock) ? 0 : s.minutes), 0);
  // Das 20h em diante dá para fechar o dia, mesmo sem "Dormir" na rota.
  const canSleep = (clock >= 20 * 60 || clock < 4 * 60) && slept === false;
  const offerClose = closeAt > 0 && (clock >= closeAt * 60 || clock < 4 * 60) && slept === false;
  const sleepStop = day.stops.find((s) => !s.done && s.source !== 'habit' && isSleep(s.title));
  const goSleep = () => void saveBed(today, clock).then((undo) => setNight({ bed: clock, undo: () => void undo().catch(() => toast.show(t('today.failed'), 'error')) }), () => toast.show(t('today.failed'), 'error'));
  const feast = feastOf(today);
  const tomorrow = next?.stops[0];
  const oldToday = day.stops.find((s) => !s.done && s.old);
  const old = oldToday ?? next?.stops.find((s) => s.old);
  const oldDay = oldToday ? today : addDays(today, 1);

  return (
    <div className="mx-auto w-full max-w-2xl min-[1080px]:max-w-none">
      <section className="relative -mx-4 -mt-6 text-white sm:mx-0 sm:mt-0">
        <Scenery period={period} park={park} festive={festive} className="absolute inset-0 h-full w-full [mask-image:linear-gradient(#000_68%,transparent)] sm:rounded-t-3xl" />
        {ridden && (
          <button type="button" aria-label={t('ride.open', { place: t(`ride.places.${place.id}.name`) })} onClick={(e) => {
              playSfx('tap');
              setMap(e.currentTarget.getBoundingClientRect());
            }} className="absolute inset-0 block overflow-hidden sm:rounded-t-3xl">
            <RideSlot p={rideP} view={total > 0 && doneCount === total ? 'out' : 'seat'} mapP={rideP} driving={running} className="absolute inset-0" />
          </button>
        )}
        {festive && <Garland kind={festive} />}
        <div className={cn('relative flex flex-col p-5 pb-16 min-[1080px]:min-h-[21rem]', ridden ? 'pointer-events-none min-h-[21.5rem] [&_a]:pointer-events-auto [&_button]:pointer-events-auto' : 'min-h-[17rem]')}>
          <div className="flex items-start justify-between gap-3">
            {ridden ? (
              <BusSign title={capitalizeFirst(formatDateKey(today, settings.locale, { weekday: 'long' }))} sub={formatDateKey(today, settings.locale, { day: 'numeric', month: 'long' })} cheer={cheer} />
            ) : (
              <div className="min-w-0">
                <h1 className="animate-fade-up text-[2.5rem] font-bold leading-none tracking-tight">{capitalizeFirst(formatDateKey(today, settings.locale, { weekday: 'long' }))}</h1>
                <p className="mt-1.5 text-base font-medium text-white">{formatDateKey(today, settings.locale, { day: 'numeric', month: 'long' })}</p>
              </div>
            )}
            <button
              key={streak.days}
              type="button"
              onClick={() => setSheet('streak')}
              aria-label={t('today.streakLabel', { count: streak.days })}
              className="flex h-12 shrink-0 animate-pop items-center gap-1.5 rounded-full bg-[#0F101F]/45 pl-3 pr-4 text-xl font-bold ring-1 ring-white/20 backdrop-blur-md tabular transition active:scale-90"
            >
              <FlameArt days={streak.days} awake={streak.todayCounts} className="-my-1 h-9 w-8" />
              {streak.days}
            </button>
          </div>
          {ridden && seat && (
            <button type="button" onClick={() => (running ? setJourney(true) : void begin(seat))} aria-label={`${t(running ? 'today.resume' : 'today.start')}: ${titleOf(seat)}`} className="mb-2.5 mt-auto flex w-full max-w-sm items-center gap-3 rounded-2xl border-2 border-[#e0ac48] bg-[#2b1d52]/95 py-1.5 pl-3.5 pr-1.5 text-left transition active:scale-[0.98]">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-[#ffd98a]">{t(running ? 'ride.going' : 'ride.next')}</span>
                <span className="block truncate text-lg font-bold leading-tight">{titleOf(seat)}</span>
              </span>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e03a2f]" aria-hidden>
                <Play className="h-5 w-5 fill-current" />
              </span>
            </button>
          )}
          <div className={cn('flex flex-wrap gap-2', !ridden ? 'mb-4 mt-3' : !seat && 'mt-auto')}>
            <button type="button" onClick={() => setSheet('mode')} aria-label={`${t(`today.modes.${day.mode}`)}. ${t('today.modeChange')}`} className="flex h-10 items-center gap-2 rounded-full bg-[#0F101F]/45 ring-1 ring-white/20 backdrop-blur-md pl-4 pr-3 text-sm font-semibold transition active:scale-95">
              {t(`today.modes.${day.mode}`)}
              <SlidersHorizontal className="h-4 w-4" aria-hidden />
            </button>
            {day.tags.map((g) => (
              <Link key={g.id} to="/calendar" className="flex h-10 items-center rounded-full bg-[#0F101F]/45 px-4 text-sm font-semibold ring-1 ring-white/20 backdrop-blur-md transition active:scale-95">
                {g.end > g.start ? t('today.season', { name: g.title, n: diffDays(today, g.start) + 1, total: diffDays(g.end, g.start) + 1 }) : g.title}
              </Link>
            ))}
            {feast && !day.tags.some((g) => g.categoryId === 'holiday') && <span className="flex h-10 items-center rounded-full bg-[#0F101F]/45 px-4 text-sm font-semibold ring-1 ring-white/20 backdrop-blur-md">{t(`today.feasts.${feast}`)}</span>}
          </div>
        </div>
      </section>

      <div role="tablist" aria-label={t('today.title')} className="relative z-10 -mt-12 grid grid-cols-2 gap-1 rounded-full bg-surface/90 p-1.5 shadow-lift backdrop-blur-xl min-[1080px]:hidden">
        {(['day', 'week'] as const).map((v) => (
          <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)} className={cn('min-h-11 rounded-full font-display text-base font-bold transition active:scale-95', view === v ? 'bg-brand text-white' : 'text-muted')}>
            {t(`today.views.${v}`)}
          </button>
        ))}
      </div>

      {/* No iPad deitado, a rota fica à esquerda e o resto do dia à direita. A folha da caneta mora no Caderno. */}
      <div className="min-[1080px]:grid min-[1080px]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] min-[1080px]:relative min-[1080px]:-mt-12 min-[1080px]:items-start min-[1080px]:gap-6">
      <div className={cn('min-w-0', view === 'week' && 'max-[1079px]:hidden')}>
      <HabitRow habits={day.habits.filter((h) => !h.routine)} onToggle={toggleHabit} />

      {total === 0 && woke !== null ? (
        <div className="flex animate-fade-up flex-col items-center px-4 py-12 text-center">
          <span className="flex h-24 w-24 animate-float items-center justify-center rounded-full bg-brand text-white">
            <Sparkles className="h-11 w-11" aria-hidden />
          </span>
          <h2 className="mt-6 text-2xl font-bold tracking-tight text-fg">{t(day.hasGoals ? 'today.restTitle' : 'today.emptyTitle')}</h2>
          <p className="mt-2 max-w-sm text-base leading-relaxed text-muted">{t(day.hasGoals ? 'today.restBody' : 'today.emptyBody')}</p>
          <Button variant="primary" size="lg" className="mt-6 h-14 px-8 text-lg" onClick={() => (day.hasGoals ? setSheet('add') : quick.open('goal'))}>
            {t(day.hasGoals ? 'today.addStop' : 'today.emptyAction')}
          </Button>
          <div className="w-full text-left">
            <PlanBack today={today} plan={plan ?? null} onPlan={setPlanning} />
          </div>
        </div>
      ) : (
        <>
        <section aria-label={t('today.routeTitle')} className="mt-4 rounded-3xl bg-surface p-5 pb-2 shadow-soft">
        <div className="flex items-center gap-3">
          {total > 0 && <DayRing done={doneCount} total={total} label={t('today.progress', { done: doneCount, total })} />}
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold tracking-tight text-fg">{t('today.routeTitle')}</h2>
            {leftMin > 0 && <p className="text-sm text-muted">{t('today.anyOrder', { time: longTime(leftMin) })}</p>}
          </div>
          <button type="button" onClick={() => setSheet('add')} className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-accent/10 pl-3 pr-4 text-sm font-bold text-accent transition active:scale-95">
            <Plus className="h-5 w-5" aria-hidden />
            {t('today.addStop')}
          </button>
        </div>
        <PlanCards today={today} stops={day.stops} spare={day.spare} plan={plan ?? null} running={running} free={Math.min(180, Math.max(0, Math.round(Number(query.get('free') ?? 0)) || 0))} titleOf={titleOf} onStuck={setStuckKey} onPlan={setPlanning} onStart={(s) => void begin(s)} onEdit={edit} />
        {!running && <PlanBack today={today} plan={plan ?? null} onPlan={setPlanning} />}
        <Route clock={clock} onMissed={(s) => void once(s.key, () => change(t('today.missed', { title: titleOf(s) }), () => skipStop(s, today)))} onPick={(s) => setChosen(s.key)} lit={firstOpen} stops={list} wakeMeta={rested} onWake={wakeUp} nextIndex={nextIndex} burst={burst} titleOf={titleOf} onMore={(s) => (s.key === WAKE ? navigate('/journal') : setPicked(s))} activeKey={running ? active!.stop.key : null} onComplete={(s) => (running && active!.stop.key === s.key ? setJourney(true) : isSleep(s.title) && canSleep && leftovers(day.stops).length ? setReview(true) : void complete(s))} onStart={(s) => (running && active!.stop.key === s.key ? setJourney(true) : void begin(s))} tomorrow={tomorrow ? titleOf(tomorrow) : ''} />
        </section>
        </>
      )}
      {old && (
        <AlreadyRead
          stop={old}
          when={t(oldToday ? 'already.today' : 'already.tomorrow')}
          onSwap={(title) => change(t('already.swapped', { title }), () => renameStop(old, title))}
          onSkip={() => void once(old.key, () => change(t('already.skipped', { title: old.title }), () => skipStop(old, oldDay)))}
        />
      )}

      {offerClose && (
        <button type="button" onClick={() => setReview(true)} className="mt-6 flex w-full animate-fade-up items-center gap-4 rounded-3xl on-grid bg-[#4A2C86] p-4 text-left text-white transition active:scale-[0.98]">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15">
            <Moon className="h-7 w-7 fill-current" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-bold leading-tight">{t('close.title')}</span>
            <span className="block text-sm">{t('close.tap')}</span>
          </span>
        </button>
      )}
      <YearStrip today={today} />
      <DayReportCard today={today} />
      {sunday && <WeekCard today={today} />}
      <JournalCard today={today} evening={period === 'night'} habits={day.habits} />
      <NotifyCard />
      </div>
      <div className={cn('min-w-0', view === 'day' && 'max-[1079px]:hidden')}>
      {!sunday && <WeekCard today={today} />}
      <StudyCard />
      <Missions today={today} onStart={(m) => void startMission(m)} />
      <SchoolWeek today={today} stops={day.stops} onStart={(s) => void begin(s)} />
      <WeekTryCard today={today} />
      <ReviewCard today={today} />
      <div className="mt-4 grid grid-cols-2 gap-3">
        <DrawButton onClick={() => setDrawing(true)} />
        {park && <ParkCard park={park} />}
      </div>
      <FilmCard today={today} />
      <BackupReminder />
      </div>
      </div>

      {sheet === 'mode' && (
        <ModeSheet
          today={today}
          mode={day.mode}
          chosen={day.chosen}
          titleOf={titleOf}
          onClose={() => setSheet(null)}
          onPick={(m) => {
            setSheet(null);
            playSfx('added');
            void setDayMode(today, m).catch(() => toast.show(t('today.failed'), 'error'));
          }}
        />
      )}

      {sheet === 'add' && (
        <AddStop
          goals={day.spare}
          onClose={() => setSheet(null)}
          onWrite={() => {
            setSheet(null);
            quick.open();
          }}
          onGoal={(g) => {
            setSheet(null);
            playSfx('added');
            change(t('today.added', { title: shortName(g.name) }), async () => {
              await setExtraStop(g.id, today, true);
              return () => setExtraStop(g.id, today, false);
            });
          }}
        />
      )}
      {sheet === 'streak' && <StreakSheet streak={streak} today={today} onClose={() => setSheet(null)} />}

      {picked && (
        <StopSheet
          stop={picked}
          title={titleOf(picked)}
          busy={day.stops.flatMap((s) => (s.source === 'event' && !s.done && s.key !== picked.key && s.at !== null && s.at >= 0 && s.at < 1440 ? [{ title: s.title, date: today, time: fromMinutes(s.at), minutes: s.minutes }] : []))}
          onTime={active?.stop.key === picked.key ? undefined : (time, always, also = []) => change(also.length ? t('stop.movedNext', { title: titleOf(picked), time, count: also.length }) : t(always ? 'stop.movedAll' : 'stop.moved', { title: titleOf(picked), time }), () => setStopTimes([{ stop: picked, time }, ...also], today, always))}
          later={laterThan(picked, day.stops).filter((s) => active?.stop.key !== s.key).map((s) => ({ stop: s, title: titleOf(s) }))}
          onLength={(n) => change(t('stop.lengthDone', { title: titleOf(picked), time: short(n) }), () => setStopMinutes(picked, n))}
          onClose={() => setPicked(null)}
          onSkip={() => void once(picked.key, () => change(t('stop.skipped', { title: titleOf(picked) }), async () => (await dropActive(picked), skipStop(picked, today))))}
          onEdit={() => edit(picked)}
          onRemove={() => change(t('stop.removed', { title: picked.title, name: t(`modules.${HOME_OF(picked)}`) }), async () => (await dropActive(picked), removeStop(picked)))}
          onUncheck={() => change(t('stop.unchecked', { title: picked.title }), () => uncheckStop(picked, today))}
        />
      )}
      {map && <RideMap p={rideP} from={map} onClose={() => setMap(null)} />}
      {journey && running && (
        <FocusJourney
          p={rideP}
          stop={{ ...active!.stop, title: active!.stop.title }}
          onFinish={(m) => void finish(m)}
          onLength={(n) => {
            writeActive({ ...active!, stop: { ...active!.stop, minutes: n } });
            void setStopMinutes(active!.stop, n).catch(() => toast.show(t('today.failed'), 'error'));
          }}
          onMinimize={() => setJourney(false)}
          onLeave={() => {
            const { timer } = focus;
            const was = active;
            setJourney(false);
            writeActive(null);
            focus.discard();
            if (timer && was)
              toast.show(t('today.focus.left'), 'success', {
                label: t('today.undo'),
                run: () => {
                  // Já começou outro: o de antes não toma o lugar dele.
                  if (!focus.restore(timer)) return toast.show(t('today.focus.busy'), 'info');
                  writeActive(was);
                  setJourney(true);
                },
              });
          }}
        />
      )}
      {gap && (
        <StartShift
          title={titleOf(gap.stop)}
          by={gap.by}
          later={laterThan(gap.stop, day.stops).filter((s) => s.at! > gap.stop.at! + Math.max(gap.by, 0)).map((s) => ({ stop: s, title: titleOf(s) }))}
          onTake={(also) => {
            setGap(null);
            change(t('shift.done', { count: also.length }), () => setStopTimes(also, today, false, false));
          }}
          onClose={() => setGap(null)}
        />
      )}
      {train && !party && !grew && !ended && <TrainDone date={train.date} onClose={() => setTrain(null)} />}
      {planning && <PlanSheet date={planning} today={today} onClose={() => setPlanning(null)} titleOf={titleOf} />}
      {drawing && <DrawIdea today={today} {...drawNow()} onClose={() => setDrawing(false)} onStart={startIdea} onLater={keepIdea} />}
      {ended && !party && (
        <Dialog open onClose={() => setEnded(null)} closeLabel={t('common.close')} title={t('film.goalTitle')} size="sm">
          <div className="flex flex-col items-center gap-4 pb-6 text-center">
            <span className="relative flex h-24 w-24 animate-pop items-center justify-center rounded-full bg-[#CA3F68] text-white">
              <Confetti count={36} reach={200} />
              <Clapperboard className="h-12 w-12" aria-hidden />
            </span>
            <p className="text-balance text-2xl font-bold tracking-tight text-fg">{ended.name}</p>
            <p className="text-muted">{t('film.goalBody')}</p>
            <Button variant="primary" size="lg" className="w-full" onClick={() => void setGoalStatus(ended.id, 'done').then(() => navigate(`/film/goal/${ended.id}`))}>
              {t('film.goalYes')}
            </Button>
            <Button variant="ghost" onClick={() => setEnded(null)}>
              {t('film.goalNo')}
            </Button>
          </div>
        </Dialog>
      )}
      {review && (
        <NightReview
          date={closingDay(today, new Date().getHours())}
          today={today}
          streak={streak}
          titleOf={titleOf}
          onClose={() => setReview(false)}
          onSleep={() => {
            setReview(false);
            if (sleepStop) void complete(sleepStop);
            else goSleep();
          }}
        />
      )}
      {night && !party && (
        <GoodNight
          bed={night.bed}
          tomorrow={tomorrow ? titleOf(tomorrow) : ''}
          onClose={() => setNight(null)}
          onReport={() => navigate(dayReportPath(closingDay(today, new Date().getHours())))}
          onWeek={weekday(closingDay(today, new Date().getHours())) === 0 ? () => navigate('/week') : undefined}
          onUndo={() => {
            setNight(null);
            night.undo();
          }}
        />
      )}
      {grew && !party && !ended && <GrowPop key={`${grew.b.id}${grew.b.n}`} grew={grew} onClose={() => setGrew(null)} />}
      {party && <StreakCelebration streak={party} away={park?.away ?? 0} onClose={() => setParty(null)} />}
    </div>
  );
}

const mainBtn = 'flex h-12 shrink-0 items-center gap-2 rounded-2xl bg-brand px-5 text-base max-[379px]:px-4 font-bold text-white transition hover:brightness-110 active:scale-95 disabled:opacity-50';
/** O que já foi feito encolhe. */
const DONE_ROW = 52;
const NEXT_ROW = 148;
const END_ROW = 84;
/** O compromisso que passou, com os dois botões. */
const ASK_ROW = 130;
const PART_ROW = 40;
const freeRow = (min: number) => 44 + Math.min(Math.round(min / 10), 28);
const PART_ICON: Record<FlowPart, typeof Sun> = { any: Shuffle, morning: Sunrise, afternoon: Sun, evening: Moon };

/** Quanto do dia já foi, num anel que enche a cada parada. */
function DayRing({ done, total, label }: { done: number; total: number; label: string }) {
  return (
    <span role="img" aria-label={label} className="relative flex h-14 w-14 shrink-0 items-center justify-center">
      <svg viewBox="0 0 56 56" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="28" cy="28" r="24" fill="none" stroke="rgb(var(--surface-3))" strokeWidth="6" />
        {done > 0 && <circle cx="28" cy="28" r="24" fill="none" stroke="#6542E0" strokeWidth="6" strokeLinecap="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - done / total} className="transition-[stroke-dashoffset] duration-700 ease-out" />}
      </svg>
      <span className="font-display text-base font-bold tabular text-fg" aria-hidden>
        {done}/{total}
      </span>
    </span>
  );
}

/** A rota desenhada: o caminho aceso avança até a próxima parada. */
function Route({ clock, onMissed, wakeMeta, onWake, onPick, lit: litTo, stops, nextIndex, burst, titleOf, activeKey, onComplete, onStart, onMore, tomorrow }: { /** Agora, em minutos. */ clock: number; onMissed: (s: Stop) => void; /** Quanto dormiu, ou a que horas foi dormir. */ wakeMeta: string; onWake: (then?: () => void) => void; onPick: (s: Stop) => void; lit: number; onMore: (s: Stop) => void; stops: Stop[]; nextIndex: number; burst: string | null; titleOf: (s: Stop) => string; activeKey: string | null; onComplete: (s: Stop) => void; onStart: (s: Stop) => void; tomorrow: string }) {
  const { t, settings } = useSettings();
  const going = useGoing();
  const navigate = useNavigate();
  const arrived = nextIndex < 0;
  const hold = useHold((key) => {
    const s = stops.find((x) => x.key === key);
    if (s) onMore(s);
  });
  const { rows, line, lit } = useMemo(() => {
    const marks = flowMarks(stops, stops[nextIndex]?.key, clock);
    let y = 0;
    const rows = stops.map((s, i) => {
      const next = i === nextIndex;
      const m = marks[i]!;
      const before = (m.part ? PART_ROW : 0) + (m.free ? freeRow(m.free) : 0);
      // `block`: o tamanho do desenho, que cresce com o tempo. `head`: a altura da linha sem os passos.
      const block = s.done ? 32 : next ? Math.max(56, blockHeight(s)) : passed(s, clock) ? 44 : blockHeight(s);
      const head = s.done ? DONE_ROW : next ? Math.max(NEXT_ROW, block + 40) : passed(s, clock) ? 76 : block + 28;
      const row = (!next && passed(s, clock) ? ASK_ROW : head) + (!s.done && s.inside?.length ? s.inside.length * STEP_H + 12 : 0);
      const top = next ? 20 : (head - block) / 2;
      const mid = y + before + top + block / 2;
      y += before + row;
      return { ...m, block, head, row, top, mid };
    });
    const mids = [...rows.map((r) => r.mid), y + END_ROW / 2];
    const upTo = litTo < 0 ? mids.length - 1 : litTo;
    return { rows, line: { top: mids[0]!, height: mids.at(-1)! - mids[0]! }, lit: mids[upTo]! - mids[0]! };
  }, [stops, nextIndex, litTo, clock]);
  return (
    <div className="relative mt-4">
      {/* A rota é a estrada: o que já foi fica aceso. */}
      <span className="absolute left-[23px] w-2.5 rounded-full bg-[#4C495C] bg-[linear-gradient(#DBA238_55%,transparent_55%)] bg-[length:2px_14px] bg-[position:center_top] bg-repeat-y" style={line} aria-hidden />
      <span className="absolute left-[23px] w-2.5 rounded-full bg-brand transition-[height] duration-1000 ease-out" style={{ top: line.top, height: lit }} aria-hidden />
      <ol>
        {stops.map((s, i) => {
          const isNext = i === nextIndex;
          const over = passed(s, clock);
          const did = t(/^(?!ir\b|sair\b)\S+(?:ar|er|ir)\b/i.test(s.title) || s.goal ? 'today.already' : 'today.went');
          const look = lookFor(s.title, s.icon);
          const Icon = look.icon;
          const { block, head, row, top, part, free } = rows[i]!;
          const width = isNext ? 56 : s.done ? 32 : 44;
          const PartIcon = part && PART_ICON[part];
          // O capítulo vai na linha de baixo: um nome comprido não esconde qual é.
          const chapter = s.short ? null : readMark(s.from);
          const wait = going.has(s.key);
          const own = !s.done && s.goal && plain(s.goal.name) !== plain(s.title) ? shortName(s.goal.name) : '';
          // "Ler" às 21h: mostra logo qual livro é.
          const title = own && chapter ? own : titleOf(s);
          // Feita, a parada diz o que tinha dentro ou qual capítulo foi.
          const had = s.done && s.inside?.length ? listOf(s.inside.map((x) => x.text), settings.locale) : '';
          // "16:00 até 17:30": só quando a duração foi dita, e não chutada.
          const span = !s.done && s.at !== null && s.at >= 0 && !s.approx && !s.guess && s.minutes > 0 && !isSleep(s.title);
          const meta = s.key === WAKE ? [s.done ? t('today.at', { time: clockText(s.at!) }) : '', wakeMeta].filter(Boolean).join(' · ') : [chapter && !own ? t('today.chapterOnly', { ...unitWords(t, chapter.unit), n: chapter.n }) : '', s.done ? [whenText(s, t), had].filter(Boolean).join(' · ') : s.at !== null ? span ? t('today.span', { from: fromMinutes(s.at), to: fromMinutes((s.at + s.minutes) % 1440) }) : `${s.approx ? '≈ ' : ''}${t('today.at', { time: fromMinutes(s.at) })}` : '', s.inside && !s.done ? t('quickAdd.insideCount', { done: s.inside.filter((c) => c.done).length, all: s.inside.length }) : '', !s.done && !isSleep(s.title) ? (own && (chapter ? t('today.chapterOnly', { ...unitWords(t, chapter.unit), n: chapter.n }) : own)) || (span ? '' : t('today.minutes', { count: s.minutes })) : '', s.from && !/^(chapter|study):/.test(s.from) ? s.from : '', over ? t('today.over') : ''].filter(Boolean).join(' · ');
          return (
            <Fragment key={s.key}>
            {free !== undefined && (
              <li className="relative flex items-center pl-[72px] text-sm text-muted" style={{ height: freeRow(free) }}>
                <span className="absolute inset-y-1.5 left-[23px] w-2.5 bg-[radial-gradient(circle,rgb(var(--muted)/.45)_1.5px,transparent_2px)] bg-surface bg-[length:4px_9px]" aria-hidden />
                {t('today.freeFor', { time: longTime(free) })}
              </li>
            )}
            {part && PartIcon && (
              <li className="relative flex items-center" style={{ height: PART_ROW }}>
                <h3 className="flex items-center gap-2 rounded-full bg-surface py-1.5 pl-[18px] pr-3 text-sm font-bold text-muted">
                  <PartIcon className="h-5 w-5" aria-hidden />
                  <span className="pl-[26px]">{t(part === 'any' ? 'today.whenever' : `today.parts.${part}`)}</span>
                </h3>
              </li>
            )}
            <li data-stop={s.key} {...hold(s.key)} className="relative animate-fade-up pl-[72px] pr-11 [-webkit-touch-callout:none] [touch-action:pan-y] select-none" style={{ height: row, animationDelay: `${Math.min(i, 7) * 55}ms` }}>
              <button
                type="button"
                disabled={s.done}
                aria-busy={wait || undefined}
                onClick={() => (isNext ? onMore(s) : onPick(s))}
                aria-label={s.done ? `${t('today.doneLabel')}: ${title}` : isNext ? t('stop.more', { title }) : t('today.pick', { title })}
                aria-hidden={isNext || undefined}
                tabIndex={isNext ? -1 : undefined}
                style={{ width, height: block, left: 28 - width / 2, top, ...paint(look) }}
                className={cn(
                  'absolute flex items-center justify-center text-white outline outline-[5px] outline-surface transition-transform active:scale-90',
                  s.done ? 'animate-pop rounded-full' : 'rounded-[1.25rem]',
                  isNext && 'animate-halo',
                )}
              >
                {wait ? <LoaderCircle className={cn('animate-spin', isNext ? 'h-7 w-7' : 'h-5 w-5')} aria-hidden /> : s.done ? <Check className="h-4 w-4" strokeWidth={3.5} aria-hidden /> : <Icon className={isNext ? 'h-7 w-7' : 'h-5 w-5'} aria-hidden />}
              </button>
              <div onClick={s.done || isNext ? undefined : () => onPick(s)} style={{ height: head }} className={cn('flex min-w-0 flex-col', isNext ? 'pt-5' : 'justify-center')}>
                <p className={cn('leading-snug', s.done ? 'truncate text-[0.9375rem]' : 'line-clamp-2', isNext ? 'text-xl font-bold text-fg' : s.done ? 'font-medium text-muted' : 'font-semibold text-fg')}>{chapter && !own ? shortName(s.title) : title}</p>
                <p className="truncate text-sm text-muted">{meta}</p>
                {isNext && (
                  <div className="-mr-11 mt-2.5 flex animate-fade-up items-center gap-2">
                    {s.key === WAKE ? (
                      <>
                        <button type="button" onClick={() => onWake()} className={mainBtn}>
                          <Sun className="h-5 w-5" aria-hidden />
                          {t('night.now')}
                        </button>
                        <button type="button" onClick={() => onWake(() => navigate('/journal'))} className="flex h-12 min-w-0 items-center rounded-2xl bg-surface-2 px-4 max-[379px]:px-2.5 font-semibold text-fg transition active:scale-95">
                          <span className="truncate">{t('night.earlier')}</span>
                        </button>
                      </>
                    ) : isSleep(s.title) ? (
                      <button type="button" disabled={wait} onClick={() => onComplete(s)} className={mainBtn}>
                        <Moon className="h-5 w-5 fill-current" aria-hidden />
                        {t('night.title')}
                      </button>
                    ) : s.source === 'event' && !startable(s.title) ? (
                      <>
                      <button type="button" disabled={wait} onClick={() => onComplete(s)} className={mainBtn}>
                        <Check className="h-5 w-5" strokeWidth={3} aria-hidden />
                        {did}
                      </button>
                      {over && (
                        <button type="button" disabled={wait} onClick={() => onMissed(s)} className="h-12 shrink-0 rounded-2xl bg-surface-2 px-4 font-semibold text-fg transition active:scale-95">
                          {t('today.missedIt')}
                        </button>
                      )}
                      </>
                    ) : (
                      <>
                        <button type="button" disabled={wait} onClick={() => onStart(s)} className={mainBtn}>
                          <Play className="h-5 w-5 fill-current" aria-hidden />
                          {activeKey === s.key ? t('today.resume') : t('today.start')}
                        </button>
                        {activeKey !== s.key && (
                          <button type="button" disabled={wait} onClick={() => onComplete(s)} aria-label={t('today.complete', { title })} className="flex h-12 shrink-0 items-center gap-1.5 rounded-2xl bg-surface-2 px-4 font-semibold text-fg transition active:scale-95 disabled:opacity-50">
                            <Check className="h-5 w-5 text-success" strokeWidth={3} aria-hidden />
                            <span className="max-[379px]:hidden">{t('today.already')}</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
              {over && !isNext && (
                <div className="-mr-11 -mt-1 flex gap-2">
                  <button type="button" disabled={wait} onClick={() => onComplete(s)} aria-label={`${did}: ${title}`} className="flex h-11 items-center gap-1.5 rounded-2xl bg-surface-2 px-4 font-semibold text-fg transition active:scale-95 disabled:opacity-50">
                    <Check className="h-5 w-5 text-success" strokeWidth={3} aria-hidden />
                    {did}
                  </button>
                  <button type="button" disabled={wait} onClick={() => onMissed(s)} aria-label={`${t('today.missedIt')}: ${title}`} className="h-11 rounded-2xl px-4 font-semibold text-muted transition active:scale-95">
                    {t('today.missedIt')}
                  </button>
                </div>
              )}
              {!s.done && !!s.inside?.length && <Steps of={s} items={s.inside} onAll={() => onComplete(s)} />}
              <button type="button" onClick={() => onMore(s)} aria-label={t('stop.more', { title })} className="absolute right-0 flex h-11 w-11 items-center justify-center rounded-full text-muted transition hover:bg-surface-2 active:scale-90" style={{ top: isNext ? 18 : head / 2 - 22 }}>
                <MoreHorizontal className="h-5 w-5" aria-hidden />
              </button>
            </li>
            </Fragment>
          );
        })}
      </ol>
      {burst && nextIndex !== 0 && (
        <span className="absolute h-0 w-0" style={{ left: 28, top: rows[Math.max(0, (arrived ? stops.length : nextIndex) - 1)]!.mid }}>
          <Confetti key={burst} />
        </span>
      )}
      <div className="relative flex items-center pl-[72px]" style={{ height: END_ROW }}>
        <span className={cn('absolute flex h-11 w-11 items-center justify-center rounded-2xl outline outline-[5px] outline-surface', arrived ? 'animate-hop bg-[#CA3F68] text-white' : 'bg-surface-3 text-muted')} style={{ left: 6, top: END_ROW / 2 - 22 }} aria-hidden>
          <Flag className={cn('h-6 w-6', arrived && 'fill-current')} />
        </span>
        <div className="min-w-0">
          <p className={cn(arrived ? 'text-xl font-bold text-fg' : 'font-semibold text-muted')}>{t(arrived ? 'today.arrived' : 'today.arrive')}</p>
          <p className="text-sm text-muted">{arrived ? (tomorrow ? t('today.tomorrow', { title: tomorrow }) : t('today.arrivedBody')) : t('today.arriveHint')}</p>
        </div>
      </div>
    </div>
  );
}

/** Os lugares do parque: o que já existe e quanto falta para o próximo tamanho. */
const cardClass = 'mt-4 flex w-full animate-fade-up items-center gap-4 rounded-3xl p-4 text-left text-white transition active:scale-[0.98]';

const tileClass = 'flex min-h-[10.5rem] animate-fade-up flex-col items-start rounded-3xl p-4 text-left text-white transition active:scale-[0.97]';

/** A porta do parque: mostra o lugar mais perto de crescer e as mudas esperando. */
function ParkCard({ park }: { park: Town }) {
  const { t } = useSettings();
  const news = grown(park.town, park.plan)[0];
  const b = news ?? nearest(park.town);
  const seeds = park.seeds;
  return (
    <Link to="/my-park" className={cn(tileClass, 'on-grid bg-[#0E7F6B]')}>
      <span className="flex w-full items-start justify-between">
        {b ? <BuildingArt b={b} className="-ml-2 -mt-3 h-20 w-20" /> : <Sprout className="h-12 w-12" aria-hidden />}
        {park.gifts.length > 0 ? (
          <span className="flex h-9 w-9 animate-hop items-center justify-center rounded-full bg-[#FFC24B] text-[#3B1500]" aria-label={t('park2d.giftHint')}>
            <Gift className="h-5 w-5" aria-hidden />
          </span>
        ) : (
          seeds > 0 && (
            <span className="flex h-7 items-center gap-1 rounded-full bg-white px-2.5 text-sm font-bold text-[#0B5E50]" aria-label={t('park2d.seeds', { count: seeds })}>
              <Sprout className="h-4 w-4" aria-hidden />
              {seeds}
            </span>
          )
        )}
      </span>
      <span className="mt-auto pt-2">
        <span className="block text-lg font-bold leading-tight">{t('park2d.title')}</span>
        <span className="mt-0.5 line-clamp-2 text-sm leading-snug">{park.gifts.length ? t('park2d.giftHint') : !b ? t(park.town.length ? 'park2d.full' : 'park2d.noneTitle') : news ? t(b.doneAt ? 'park2d.golden' : 'park2d.grew', { name: b.name }) : `${b.name}: ${b.parts ? t(`park2d.next.${b.unit}`, { count: b.next! }) : t('park2d.first')}`}</span>
      </span>
    </Link>
  );
}

/** O dia acabou e o relatório ainda não foi visto: o de hoje à noite, ou o de ontem no dia seguinte. */
/** O relatório do dia que fechou por último: o de hoje só depois do boa noite. */
function DayReportCard({ today }: { today: DateKey }) {
  const { t, settings } = useSettings();
  const date = useLiveQuery(() => lastClosedDay(today), [today]);
  const some = useLiveQuery(async () => !!date && (await loadRouteDay(date, date, settings.weekStartsOn)).stops.some((s) => s.done), [date, settings.weekStartsOn]);
  // De madrugada, sem boa noite, o de anteontem não interessa mais.
  if (!date || !some || date < addDays(today, -1) || dayReportSeen(date)) return null;
  return (
    <Link to={dayReportPath(date)} className={cn(cardClass, 'on-grid bg-[#8E2453]')}>
      <FileText className="h-9 w-9 shrink-0" aria-hidden />
      <span>
        <span className="block text-lg font-bold leading-tight">{t(date === today ? 'weeklyReport.day.readyToday' : 'weeklyReport.day.readyLast')}</span>
        <span className="block text-sm">{t('weeklyReport.day.readySub')}</span>
      </span>
    </Link>
  );
}

/** Do boa noite de domingo até terça, enquanto a revisão da semana não for feita. */
function WeekCard({ today }: { today: DateKey }) {
  const { t } = useSettings();
  const plan = useLiveQuery(() => loadWeekPlan(), []);
  const any = useLiveQuery(async () => (await loadHistory()).length > 0, []);
  const closed = useLiveQuery(() => lastClosedDay(today), [today]);
  const end = reportWeek(today).to;
  if (!plan || !any || !closed || closed < end || diffDays(today, end) > 2 || plan.closed === end) return null;
  return (
    <Link to="/week" className={cn(cardClass, 'on-grid bg-[#2F6FCC]')}>
      <CalendarHeart className="h-9 w-9 shrink-0 animate-float" aria-hidden />
      <span>
        <span className="block text-lg font-bold leading-tight">{t('week.card')}</span>
        <span className="block text-sm">{t('week.cardSub')}</span>
      </span>
    </Link>
  );
}

const SEEN_KEY = 'routig.film.seen';
const readSeen = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
};
/** Quando uma temporada (férias, viagem) acaba, o filme dela aparece por duas semanas. */
function FilmCard({ today }: { today: DateKey }) {
  const { t } = useSettings();
  const [seen, setSeen] = useState(readSeen);
  const season = useLiveQuery(async () => {
    const list = (await getDb().events.toArray()).filter((e) => isSeason(e) && e.endDate < today && diffDays(today, e.endDate) <= 14 && !seen.includes(e.id));
    const done = list.length ? await loadHistory() : [];
    return list.sort((a, b) => b.endDate.localeCompare(a.endDate)).find((e) => done.some((d) => d.date >= e.start && d.date <= e.endDate)) ?? null;
  }, [today, seen]);
  const year = yearOffer(today);
  const yearKey = year ? `year:${year}` : '';
  const showYear = useLiveQuery(async () => !!year && !seen.includes(yearKey) && enoughYear(await loadHistory(), year), [year, yearKey, seen]);
  const card = season ? { key: season.id, to: `/film/season/${season.id}`, title: t('film.card', { name: season.title }), sub: t('film.cardSub') } : showYear && year ? { key: yearKey, to: `/film/year/${year}`, title: t('film.year.card', { year }), sub: t('film.year.cardSub') } : null;
  if (!card) return null;
  const hide = () => {
    const next = [card.key, ...seen].slice(0, 30);
    setSeen(next);
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(next));
    } catch {
      /* sem armazenamento: aparece de novo */
    }
  };
  return (
    <div className="relative">
      <Link to={card.to} onClick={hide} className={cn(cardClass, 'on-grid bg-[#C93D6E] pr-14')}>
        <Clapperboard className="h-9 w-9 shrink-0 animate-float" aria-hidden />
        <span>
          <span className="block text-lg font-bold leading-tight">{card.title}</span>
          <span className="block text-sm">{card.sub}</span>
        </span>
      </Link>
      <button type="button" onClick={hide} aria-label={t('film.dismiss')} className="absolute right-2 top-6 flex h-11 w-11 items-center justify-center rounded-full text-white">
        <X className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );
}

/** Oferece os avisos uma vez, quando o aparelho permite e eles ainda estão desligados. */
function NotifyCard() {
  const { t } = useSettings();
  const toast = useToast();
  const n = useNotifications();
  const [hidden, setHidden] = useState(() => {
    try {
      return !!localStorage.getItem(NOTIFY_KEY);
    } catch {
      return false;
    }
  });
  if (hidden || n.config.system || n.support === 'unsupported' || n.support === 'denied') return null;
  const later = () => {
    setHidden(true);
    try {
      localStorage.setItem(NOTIFY_KEY, '1');
    } catch {
      /* sem armazenamento: pergunta de novo na próxima vez */
    }
  };
  const on = async () => {
    const s = await n.requestPermission();
    if (s === 'granted') {
      await n.setConfig({ ...n.config, system: true });
      toast.show(t('today.notifyOk'));
    } else toast.show(t('today.notifyNo'), 'info');
    later();
  };
  return (
    <aside className="mt-4 flex animate-fade-up flex-wrap items-center gap-3 rounded-3xl bg-accent/10 p-4">
      <BellRing className="h-7 w-7 shrink-0 animate-float text-accent" aria-hidden />
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-semibold text-fg">{t('today.notifyTitle')}</p>
        <p className="text-sm text-muted">{t('today.notifyBody')}</p>
      </div>
      <Button variant="primary" onClick={() => void on()}>
        {t('today.notifyOn')}
      </Button>
      <Button variant="ghost" onClick={later}>
        {t('today.notifyLater')}
      </Button>
    </aside>
  );
}

/** "12:30 até 14:50": a hora do que já foi feito. Sem saber, só "Feito". */
function whenText({ when: w }: Stop, t: ReturnType<typeof useSettings>['t']): string {
  if (!w) return t('today.doneLabel');
  const from = fromMinutes(w.at % 1440);
  return `${w.approx ? '≈ ' : ''}${w.minutes > 0 ? t('today.span', { from, to: fromMinutes((w.at + w.minutes) % 1440) }) : t('today.at', { time: from })}`;
}
