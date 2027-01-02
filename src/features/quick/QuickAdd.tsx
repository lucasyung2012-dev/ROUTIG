import { cn } from '@/ui/cn';
import { TitleBox } from './TitleBox';
import { freeTime } from '@/domain/looseTalk';
import { longTime } from '@/domain/route';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarPlus, Camera, ChevronRight, FileUp, FolderKanban, GraduationCap, Inbox, ListTodo, Mic, NotebookPen, Play, Repeat, Sparkles, Square, Target, Timer, Trash2, Undo2, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { captureFile, captureText, InboxRuleError, softDeleteItem } from '@/data/inboxRepo';
import { GoalRuleError } from '@/data/goalsRepo';
import { HabitRuleError } from '@/data/habitsRepo';
import { createNote, emptyNoteInput } from '@/data/notesRepo';
import { inRoute, loadKnown, openGoals, planGoal, saveFact, saveOrder, savePlan, usualSleep } from '@/data/dayTalkRepo';
import { addDays, capitalizeFirst, formatDateKey, todayKey, type DateKey } from '@/domain/dates';
import { fromMinutes, toMinutes } from '@/domain/events';
import { fillSleep, parseAll, type DayFact } from '@/domain/dayTalk';
import { type QuickItem, type QuickKind } from '@/domain/quickParse';
import { spokenFix } from '@/domain/quickTitle';
import { learnedKey, learnKinds, loadLearned, vacationEnd, type Learned } from '@/data/quickKindsRepo';
import { KindPick, PICKS } from './KindPick';
import { AskDay, AskTime, Clash } from './Ask';
import { hoursText } from '@/domain/journal';
import { clashOf, taskMinutes, twinOf, type Busy } from '@/domain/clash';
import { iconFor } from '@/domain/routeIcons';
import { sameThing } from '@/domain/habitLink';
import { guessParent, shareDays } from '@/domain/goalFamily';
import { GoalBits, goalDays } from './GoalBits';
import { AskStart, LinkLine } from './Links';
import { loadPace } from '@/data/paceRepo';
import { isSleep } from '@/domain/night';
import { listOf } from '@/domain/pace';
import { linksOf, usualMinutes } from '@/domain/shelf';
import { routeOf, shortName } from '@/domain/route';
import { ICON_KIND } from '@/domain/focusFacts';
import { loadRouteDay } from '@/data/routeRepo';
import { writeActive } from '@/features/focus/activeStop';
import { useFocus } from '@/features/focus/FocusProvider';
import { isExamTitle, studyDays } from '@/domain/study';
import { useEventEditor } from '@/features/calendar/EventEditor';
import { GoalDialog } from '@/features/goals/goalsUi';
import { HabitDialog } from '@/features/habits/HabitForm';
import { Dictate } from './Dictate';
import { useAudioRecorder } from '@/features/inbox/useAudioRecorder';
import { ImportDialog } from '@/features/library/libraryUi';
import { bookTitleOf } from '@/data/libraryRepo';
import { useTaskEditor } from '@/features/tasks/TaskEditor';
import { Confetti } from '@/features/today/Celebrate';
import { takeActs, type Act } from '@/domain/talkAct';
import { ActCards, ActIcon, pickOf, runAct, savable, useActs, useActText, waits, withEver } from './ActCards';
import { DayFacts, FactIcon, factKey, factText, TimeBox, editedFact, type CardEdit } from './DayFacts';
import { lookFor, paint } from '@/features/today/routeLook';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { useToast } from '@/ui/toast';

interface QuickApi {
  /** Abre o "+". Com `goal`, o que for escrito sem data vira objetivo. */
  open: (mode?: 'goal') => void;
  /** Abre o "+" já num dia: o que não disser a data vai para ele. */
  openOn: (date: DateKey) => void;
}
const Ctx = createContext<QuickApi | null>(null);
export function useQuickAdd(): QuickApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useQuickAdd fora do QuickAddProvider');
  return v;
}

type FormDialog = 'goal' | 'habit' | 'material';

/** O "+" do app: uma frase escrita ou ditada vira compromisso, período, tarefa ou objetivo. */
export function QuickAddProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<'any' | 'goal' | null>(null);
  const [form, setForm] = useState<FormDialog | null>(null);
  const navigate = useNavigate();
  const [day, setDay] = useState<DateKey | null>(null);
  const open = useCallback((m?: 'goal') => (setDay(null), setMode(m ?? 'any')), []);
  const openOn = useCallback((d: DateKey) => (setDay(d), setMode('any')), []);
  const api = useMemo(() => ({ open, openOn }), [open, openOn]);
  return (
    <Ctx.Provider value={api}>
      {children}
      {mode && <QuickSheet asGoal={mode === 'goal'} day={day} onClose={() => setMode(null)} onForm={setForm} />}
      {form === 'goal' && <GoalDialog onClose={() => setForm(null)} onSaved={(g) => navigate(`/goals/${g.id}`)} />}
      {form === 'habit' && <HabitDialog categories={[]} onClose={() => setForm(null)} onSaved={(h) => navigate(`/habits/${h.id}`)} />}
      {form === 'material' && <ImportDialog collections={[]} folders={[]} onClose={() => setForm(null)} />}
    </Ctx.Provider>
  );
}

function withKind(i: QuickItem, kind: QuickKind): QuickItem {
  if (kind === i.kind) return i;
  // Saindo de um hábito para um objetivo (ou o contrário), o ritmo dito continua valendo.
  const perWeek = i.kind === 'habit' && kind === 'goal' && !i.perWeek && !i.repeat.length ? 7 : i.perWeek;
  // O prazo de um objetivo vira o dia da tarefa.
  const by = i.deadline && kind === 'task' ? { date: i.deadline, endDate: i.deadline, hasDate: true, due: true, deadline: undefined } : i.due && kind === 'goal' ? { deadline: i.date, due: undefined } : {};
  const guess = kind === 'event' && !i.time ? { guess: '15:00', approx: true } : {};
  return { ...i, ...by, ...guess, kind, perWeek, time: kind === 'event' ? (i.time ?? '15:00') : kind === 'goal' ? null : i.time, durationMin: kind === 'goal' ? Math.min(i.durationMin, 60) : i.durationMin };
}

/** "Criar hábito correr" vira um cartão como os outros, com o tipo já escolhido. */
const habitItem = (a: Extract<Act, { type: 'habit' }>, today: DateKey): QuickItem => ({ kind: 'habit', title: a.title, icon: a.icon, date: today, endDate: today, time: a.time, durationMin: 30, approx: false, repeat: a.weekdays, hasDate: false, perWeek: a.times, chapters: null, steps: false });
/** O que foi corrigido antes vale de novo, a não ser que agora a frase tenha dia ou hora marcados. */
const learnedKind = (i: QuickItem, l: Learned): QuickKind => {
  const k = l[learnedKey(i.title)];
  // Todo dia e sem hora marcada é hábito, e não sete tarefas.
  if (!k && i.kind === 'task' && i.repeat.length === 7 && !i.time) return 'habit';
  return !k || i.kind === 'span' || ((k === 'goal' || k === 'habit') && !i.repeat.length && (i.time || i.hasDate)) ? i.kind : k;
};

const keyOf = (i: QuickItem) => `${i.title}:${i.date}:${i.time ?? ''}`;
function edited(i: QuickItem, e: CardEdit | undefined): QuickItem {
  if (!e) return i;
  // "Dentista" sem dia vira compromisso quando o dia é respondido.
  if (e.date) i = { ...i, date: e.date, endDate: e.date, hasDate: true, noDay: false, ...(i.noDay && i.guess ? { kind: 'event' as const, time: i.guess!, approx: true } : {}) };
  const time = e.time ?? i.time;
  const title = e.title?.trim() || i.title;
  // Mudar só o começo leva o fim junto; fim escolhido pela pessoa deixa de ser palpite.
  const durationMin = e.end && time ? (toMinutes(e.end) - toMinutes(time) + 1440) % 1440 || i.durationMin : i.durationMin;
  const goal = i.kind === 'goal' ? { ...(e.perWeek ? { perWeek: e.perWeek } : {}), ...(e.parentId !== undefined ? { parentId: e.parentId } : {}), ...(e.habitIds ? { habitIds: e.habitIds } : {}), ...(e.noHabits ? { noHabits: e.noHabits } : {}) } : {};
  return { ...i, ...goal, title, time, durationMin: (i.kind === 'goal' && e.minutes) || durationMin, ...(e.end ? { ends: true, usual: undefined } : {}), ...(e.title?.trim() ? { icon: iconFor(title, i.icon) } : {}), approx: i.approx && !e.time, ...(e.time ? { guess: undefined } : {}) };
}

interface Saved {
  items: Array<{ item: QuickItem | null; fact?: DayFact; act?: Act; title?: string; sub?: string; undo: () => Promise<unknown> }>;
  /** Só coisas que já aconteceram: ficou no caderno. */
  day?: DateKey;
  kept?: boolean;
  study?: { name: string; count: number };
}

const KEPT_IN: Record<QuickKind, 'goals' | 'tasks' | 'calendar' | 'habits'> = { goal: 'goals', task: 'tasks', event: 'calendar', span: 'calendar', habit: 'habits' };

/** O que entrou aparece como um pedaço da rota. Cada parada diz onde ficou e tem a sua lixeira. */
function SavedRoute({ saved, describe, onRemove, onAnother, onClose, onDismiss }: { saved: Saved; describe: (i: QuickItem) => string; onRemove: (n: number) => void; onAnother: () => void; onClose: () => void; onDismiss: () => void }) {
  const { t } = useSettings();
  return (
    <Dialog open onClose={onDismiss} closeLabel={t('common.close')} title={t(saved.day ? 'dayTalk.saved' : saved.items.some((x) => x.fact || x.act) ? 'dayTalk.both' : 'quickAdd.saved')} size="sm" brand>
      <div className="flex flex-col gap-5 pb-4">
        <span className="absolute left-1/2 top-16" aria-hidden>
          <Confetti count={30} reach={190} />
        </span>
        <ol role="status" className="relative flex flex-col gap-3">
          {saved.items.length > 1 && <span className="absolute bottom-8 left-[26px] top-8 w-1.5 rounded-full bg-surface-3" aria-hidden />}
          {saved.items.map(({ item: i, fact, act, title, sub }, n) => {
            const look = lookFor(i?.title ?? '', i?.icon ?? 'task');
            const Icon = i ? look.icon : Inbox;
            const name = title ?? i?.title ?? t('quickAdd.keptTitle');
            return (
              <li key={`${n}-${name}`} className={cn('relative flex animate-fade-up items-center gap-3', fact?.type === 'did' && fact.inner && n > 0 && 'pl-8')} style={{ animationDelay: `${n * 90}ms` }}>
                {act ? (
                  <ActIcon act={act} />
                ) : fact ? (
                  <FactIcon fact={fact} />
                ) : (
                  <span style={paint(look)} className="flex h-14 w-14 shrink-0 animate-pop items-center justify-center rounded-full border-4 border-surface text-white">
                    <Icon className="h-6 w-6" aria-hidden />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-bold leading-tight text-fg">{name}</span>
                  <span className="block text-sm leading-snug text-muted">{sub !== undefined ? sub : i ? `${t(`modules.${KEPT_IN[i.kind]}`)} · ${describe(i)}` : t('quickAdd.keptBody')}</span>
                </span>
                <button type="button" onClick={() => onRemove(n)} aria-label={t(act ? 'acts.undo' : 'quickAdd.remove', { title: name })} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-danger/10 hover:text-danger active:scale-90">
                  {act ? <Undo2 className="h-5 w-5" aria-hidden /> : <Trash2 className="h-5 w-5" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ol>
        {saved.study && (
          <p className="flex items-center gap-3 rounded-2xl bg-accent/10 px-4 py-3 text-sm font-semibold text-fg">
            <GraduationCap className="h-6 w-6 shrink-0 text-accent" aria-hidden />
            {t('quickAdd.study', saved.study)}
          </p>
        )}
        <div className="flex flex-col gap-1">
          <Button variant="primary" size="lg" onClick={onClose}>
            {t('quickAdd.ok')}
          </Button>
          <Button variant="ghost" onClick={onAnother}>
            {t('quickAdd.another')}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

const withNight = <F extends { bed: number | null; wake: number | null; hours: number | null }>(f: F, d: { bed: number | null; wake: number | null } | undefined): F => (d && f.hours === null ? { ...f, bed: f.bed ?? d.bed, wake: f.wake ?? d.wake } : f);

/** "Hmm", "ah": a pessoa ainda está pensando. */
const THINKING = /^(?:h+u*m+|u+h+|a+h+|ã+h*|e+h+)[\s.,!?…]*$/i;

/** O que foi escrito e ainda não entrou, enquanto o app está aberto. */
const unsaved = new Map<string, string>();
/** Junta com o que já esperava: fechar duas vezes seguidas não apaga o primeiro texto. */
const stow = (key: string, s: string) => {
  const old = (unsaved.get(key) ?? '').split('\n').filter(Boolean);
  unsaved.set(key, [...old, ...s.split('\n').filter((x) => x.trim() && !old.includes(x))].join('\n'));
};

function QuickSheet({ asGoal, day, onClose, onForm }: { asGoal: boolean; day: DateKey | null; onClose: () => void; onForm: (f: FormDialog) => void }) {
  const { t, settings } = useSettings();
  const focus = useFocus();
  const toast = useToast();
  const navigate = useNavigate();
  const tasks = useTaskEditor();
  const events = useEventEditor();
  // Fechou sem guardar: o que foi ditado volta quando o "+" abrir de novo no mesmo lugar.
  const draftKey = `${asGoal}:${day ?? ''}`;
  const [text, setText] = useState(() => unsaved.get(draftKey) ?? '');
  useEffect(() => void unsaved.delete(draftKey), [draftKey]);
  const closed = useRef(false);
  useEffect(() => {
    closed.current = false;
    return () => void (closed.current = true);
  }, []);
  /** Fechou no meio de guardar: volta só o que não entrou. */
  const leftover = (s: string) => void (closed.current && s.trim() && stow(draftKey, s));
  const dismiss = () => {
    if (text.trim() && !saving) stow(draftKey, text);
    onClose();
  };
  const [chapters, setChapters] = useState<Record<string, number>>({});
  const [gone, setGone] = useState<string[]>([]);
  const [sleeps, setSleeps] = useState<Record<string, [number, number]>>({});
  const [kinds, setKinds] = useState<Record<string, QuickKind>>({});
  /** O que a pessoa corrigiu nos cartões. */
  const [edits, setEdits] = useState<Record<string, CardEdit>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const today = todayKey();

  useEffect(() => {
    if (!saved) area.current?.focus();
  }, [saved]);
  // A caixa cresce com o texto ditado (o Safari antigo não conhece field-sizing).
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  const over = !!day && day < today;
  // Num dia que já passou, tudo é lembrança: não há o que mandar fazer.
  const fix = useMemo(() => spokenFix(text), [text]);
  const spare = over || asGoal ? null : freeTime(text);
  const said = useMemo(() => {
    if (spare || THINKING.test(fix.text.trim())) return { rest: '', acts: [], habits: [] };
    const all = over || asGoal ? { acts: [], rest: fix.text } : takeActs(fix.text, today);
    return { rest: all.rest, acts: all.acts.filter((a) => a.type !== 'habit'), habits: all.acts.flatMap((a) => (a.type === 'habit' ? [habitItem(a, today)] : [])) };
  }, [fix, today, over, asGoal, spare]);
  const learned = useLiveQuery(loadLearned, []) ?? {};
  const holidays = useLiveQuery(vacationEnd, []) ?? null;
  const [picking, setPicking] = useState('');
  const [nudge, setNudge] = useState(0);
  const [other, setOther] = useState<string[]>([]);
  const [days, setDays] = useState<Record<string, DateKey>>({});
  const { list: orders, back, found, asks, things } = useActs(said.acts, today, other, days);
  const acts = orders.filter((a) => !gone.includes(a.raw));
  const [chosen, setChosen] = useState<Record<string, string>>({});
  // A frase saiu do campo: a escolha dela sai junto, para não voltar marcada.
  useEffect(() => {
    const still = <T,>(x: Record<string, T>) => Object.fromEntries(Object.entries(x).filter(([k]) => text.includes(k.split('|')[0]!)));
    setChosen(still);
    setDays(still);
    setOther((x) => x.filter((raw) => text.includes(raw)));
  }, [text]);
  const actText = useActText(today);
  const thingOf = (a: Act) => pickOf(a, found, chosen);
  const toRun = acts.filter((a) => savable(a, found, chosen));
  /** Falta dizer qual das parecidas, ou para que dia. */
  const waiting = acts.some((a) => waits(a, found, chosen));
  const rest = back.length ? [said.rest, ...back].filter(Boolean).join('\n') : said.rest;
  const known = useLiveQuery(() => loadKnown(over ? [day!] : [today, addDays(today, -1)], today), [today, over, day]);
  const pace = useLiveQuery(() => loadPace(today), [today]);
  const all = useMemo(() => parseAll(rest, today, over ? day! : today, undefined, known ?? [], pace), [rest, today, over, day, known, pace]);
  const parsed = useMemo(() => [...said.habits, ...all.plans].filter((i) => !gone.includes(keyOf(i))).map((i) => (asGoal && i.kind === 'task' && !i.hasDate ? withKind(i, 'goal') : day && !over && !i.hasDate && i.kind !== 'goal' ? { ...i, date: day, endDate: day, hasDate: true } : i)), [said, all, asGoal, day, over, gone]);
  const guess = (i: QuickItem, n: number): QuickKind => (fix.kind && n === parsed.length - 1 && i.kind !== 'span' ? fix.kind : asGoal ? i.kind : learnedKind(i, learned));
  const goals = useLiveQuery(openGoals, []) ?? [];
  const habits = useLiveQuery(() => getDb().habits.filter((h) => !h.deletedAt && !h.archived).toArray(), []) ?? [];
  const library = useLiveQuery(() => getDb().libraryItems.filter((i) => !i.deletedAt).toArray(), []) ?? [];
  /** Objetivo novo que parece uma peça de outro já entra dentro dele, com uma parte dos dias. */
  const placed = (i: QuickItem): QuickItem => {
    const up = i.kind === 'goal' && i.parentId === undefined ? guessParent(i.title, i.icon, goals) : goals.find((g) => g.id === i.parentId);
    return up && i.kind === 'goal' ? { ...i, parentId: up.id, perWeek: i.perWeek ?? (i.repeat.length || i.chapters ? i.perWeek : shareDays(routeOf(up).perWeek)) } : i;
  };
  const items = parsed.map((i, n) => edited({ ...withKind(i, kinds[keyOf(i)] ?? guess(i, n)), ...(kinds[keyOf(i)] === 'task' ? { own: true, noDay: false } : {}) }, edits[keyOf(i)])).map((i) => (i.kind === 'goal' && !i.chapters && chapters[i.title] ? { ...i, chapters: chapters[i.title]! } : i)).map(placed).map((i) => {
    // O objetivo já tem o tempo dele.
    const goal = i.ends || i.usual ? undefined : planGoal(i, goals, today);
    return goal ? { ...i, durationMin: routeOf(goal).minutes, usual: true } : i;
  });
  /** Coisas de hoje, ditas sem hora: dá para pôr uma depois da outra. */
  const loose = items.flatMap((i, n) => (i.kind === 'task' && i.date === today && !i.time && !i.due && !i.noDay && !i.repeat.length && !inRoute(i, known ?? [], today) ? [{ i, key: keyOf(parsed[n]!) }] : []));
  /** Quanto cada coisa ocupa quando entram em sequência. */
  const lasts = (i: QuickItem): number => {
    const goal = planGoal({ ...i, time: null }, goals, today);
    return Math.ceil((i.ends || i.usual ? i.durationMin : goal ? routeOf(goal).minutes : usualMinutes(i.title, i.durationMin)) / 5) * 5;
  };
  const startAt = (time: string) => {
    let m = toMinutes(time);
    const next: Record<string, CardEdit> = {};
    for (const { i, key } of loose) {
      if (m >= 1440) break;
      next[key] = { ...edits[key], time: fromMinutes(m) };
      m += lasts(i);
    }
    setEdits((x) => ({ ...x, ...next }));
  };
  const usual = useLiveQuery(usualSleep, []) ?? ([23 * 60, 7 * 60] as [number, number]);
  const busyOf = (n: number): Busy[] => [
    ...things.flatMap((x) => (x.kind === 'event' && x.time && x.date ? [{ title: x.title, date: x.date, time: x.time, minutes: x.minutes }] : [])),
    ...items.flatMap((x, k) => (k < n && x.kind === 'event' && x.time ? [{ title: x.title, date: x.date, time: x.time, minutes: x.durationMin }] : [])),
  ];
  const timedTask = (i: QuickItem): i is QuickItem & { time: string } => i.kind === 'task' && !!i.time && !i.repeat.length && !i.due;
  const taskBusy = (i: QuickItem & { time: string }): Busy => ({ title: i.title, date: i.date, time: i.time, minutes: taskMinutes(i.title, i.durationMin, i.ends) });
  /** Hora que veio da sequência, e não da boca da pessoa. */
  const inLine = (n: number) => timedTask(items[n]!) && (!!parsed[n]!.approx || !parsed[n]!.time);
  const after = (n: number) => items.flatMap((x, k) => (k > n && inLine(k) && x.date === items[n]!.date && x.time! >= items[n]!.time! ? [k] : []));
  /** Põe esta depois do compromisso e leva junto o que vinha em seguida. */
  const pushFrom = (n: number, time: string) => {
    const next: Record<string, CardEdit> = {};
    let m = toMinutes(time);
    for (const k of [n, ...after(n)]) {
      const i = items[k]!;
      const at = clashOf({ ...taskBusy({ ...i, time: fromMinutes(m) }) }, busyOf(k));
      if (at) {
        if (!at.free) break;
        m = toMinutes(at.free);
      }
      if (m >= 1440) break;
      const key = keyOf(parsed[k]!);
      next[key] = { ...edits[key], time: fromMinutes(m) };
      m += lasts(i);
    }
    setEdits((x) => ({ ...x, ...next }));
  };
  const clock = new Date().getHours() * 60 + new Date().getMinutes();
  const soon = Math.ceil(clock / 5) * 5;
  const starts = [soon, ...[1, 2, 3].map((k) => (Math.floor(soon / 30) + k) * 30)].filter((m) => m < 1440).map(fromMinutes);
  const heard = all.facts.filter((f) => !gone.includes(factKey(f)));
  // O que já está no caderno completa a noite: "dormi às 2" não apaga a hora de acordar.
  const slept = heard.flatMap((f) => (f.type === 'sleep' ? [f.date] : [])).join();
  const nights = useLiveQuery(async () => new Map(slept ? (await getDb().journalDays.where('date').anyOf(slept.split(',')).filter((d) => !d.deletedAt).toArray()).map((d) => [d.date, d] as const) : []), [slept]);
  const fixedFact = (f: DayFact) => editedFact(f, edits[factKey(f)]);
  const sleepOf = (f: DayFact): [number, number] => sleeps[factKey(f)] ?? (f.type === 'sleep' ? fillSleep(withNight(f, nights?.get(f.date)), usual) : usual);

  const dayName = (d: DateKey) => (d === today ? t('quickAdd.today') : d === addDays(today, 1) ? t('quickAdd.tomorrow') : formatDateKey(d, settings.locale, { weekday: 'long', day: 'numeric', month: 'short' }));
  const describe = (i: QuickItem): string => {
    const short = (d: DateKey) => formatDateKey(d, settings.locale, { day: 'numeric', month: 'short' });
    if (i.monthly) return [`${dayName(i.date)}${i.time ? `, ${i.time}` : ''}`, t('acts.monthly')].join(' · ');
    if (i.yearly) return [`${dayName(i.date)}${i.time ? `, ${i.time}` : ''}`, t('acts.yearly')].join(' · ');
    if (i.kind === 'span') return i.endDate > i.date ? t('quickAdd.until', { from: short(i.date), to: short(i.endDate) }) : dayName(i.date);
    if (i.kind === 'goal') return [t('quickAdd.perWeek', { count: goalDays(i) }), t('quickAdd.minutes', { count: i.durationMin }), i.chapters ? t('quickAdd.chapters', { count: i.chapters }) : i.steps ? t('quickAdd.steps') : ''].filter(Boolean).join(' · ');
    const names = i.repeat.map((d) => new Intl.DateTimeFormat(settings.locale, { weekday: 'short' }).format(new Date(2026, 0, 4 + d, 12)));
    const each = i.every ? ` · ${t('acts.biweekly')}` : '';
    if (i.classes && holidays) return `${t('quickAdd.every', { days: names.join(', ') })}, ${i.time}${i.kind === 'event' && i.ends ? ` – ${fromMinutes(toMinutes(i.time!) + i.durationMin)}` : ''} · ${t('quickAdd.afterBreak')}`;
    const when = i.repeat.length === 7 ? t('quickAdd.daily') : names.length ? `${t('quickAdd.every', { days: names.join(', ') })}${each}` : i.kind === 'habit' ? (i.perWeek && i.perWeek < 7 ? t('quickAdd.perWeek', { count: i.perWeek }) : t('quickAdd.daily')) : i.due ? t('quickAdd.byDay', { day: dayName(i.date) }) : dayName(i.date);
    if (i.last) return `${[when, i.time].filter(Boolean).join(', ')} · ${t('quickAdd.byDay', { day: dayName(i.last) })}`;
    if (!i.time) return when;
    const end = i.kind === 'event' ? ` – ${fromMinutes(toMinutes(i.time) + i.durationMin)}` : '';
    return `${when}, ${i.approx ? '≈ ' : ''}${i.time}${end}`;
  };

  /** O prazo do objetivo, na linha de baixo do nome. */
  const until = (i: QuickItem): string => {
    if (i.kind !== 'goal') return '';
    const end = i.deadline ?? (i.untilSeason ? holidays : null);
    if (!end) return i.untilSeason ? capitalizeFirst(t('quickAdd.untilSeason')) : '';
    const d = dayName(end);
    return capitalizeFirst(t('quickAdd.byDay', { day: end === holidays ? t('quickAdd.seasonEnd', { day: d }) : d }));
  };

  /** Compromisso sem dia, ou numa hora de hoje que já passou. */
  const isPast = (i: QuickItem) => i.kind === 'event' && !!i.time && !i.hasDate && !i.repeat.length && i.date === today && toMinutes(i.time) + i.durationMin <= clock;
  const needsDay = (i: QuickItem) => !!i.noDay || isPast(i);

  /** "Tô estudando alemão": dá para pôr na rota e já começar o cronômetro. */
  const live = focus.timer || over ? undefined : items.find((i) => i.live && i.kind === 'task' && !!ICON_KIND[i.icon]);
  const liveGoal = live && linksOf({ title: live.title, icon: live.icon, source: 'task' }, { goals, habits, items: [] }).goal;
  const liveMin = live?.ends ? live.durationMin : liveGoal ? routeOf(liveGoal).minutes : 25;
  const startLive = async (i: QuickItem) => {
    const { stops } = await loadRouteDay(today, today, settings.weekStartsOn);
    const stop = stops.find((s) => !s.done && s.source === 'task' && s.title === i.title) ?? stops.find((s) => !s.done && (s.title === i.title || (!!liveGoal && s.source === 'goal' && s.refId === liveGoal.id)));
    if (!stop) return;
    const goalId = stop.source === 'goal' ? stop.refId : stop.goal?.id;
    playSfx('start');
    focus.start({ mode: 'custom', kind: ICON_KIND[i.icon] ?? 'free', taskId: stop.source === 'task' ? stop.refId : null, ref: goalId ? { type: 'goal', id: goalId } : null, environment: 'nature', sound: 'none', customMin: liveMin });
    writeActive({ stop: { ...stop, minutes: liveMin }, date: today });
    onClose();
    navigate('/focus');
  };

  const save = async (run?: QuickItem) => {
    if (!(items.length + heard.length + toRun.length || waiting) || saving) return false;
    // Falta o dia, ou qual das parecidas: em vez de adivinhar, mostra a pergunta.
    if (waiting || items.some(needsDay)) {
      setNudge((n) => n + 1);
      return false;
    }
    setSaving(true);
    try {
      return await saveAll(run);
    } finally {
      setSaving(false);
    }
  };
  /** O botão diz o que vai acontecer: guardar, mudar, apagar, ou mais de um. */
  const saveLabel = () => {
    const drops = toRun.some((a) => a.type === 'remove');
    const moves = toRun.some((a) => a.type === 'move' || a.type === 'rename');
    const adds = items.length + heard.length > 0 || toRun.some((a) => a.type !== 'remove' && a.type !== 'move' && a.type !== 'rename');
    if (drops || moves) return adds ? (drops && moves ? 'acts.doAll' : drops ? 'acts.doSaveRemove' : 'acts.doSaveMove') : drops && moves ? 'acts.doMoveRemove' : drops ? 'acts.doRemove' : 'acts.doMove';
    return items.length ? 'quickAdd.save' : heard.length ? 'dayTalk.save' : 'acts.do';
  };
  const saveAll = async (run?: QuickItem) => {
    const done: Saved['items'] = [];
    const left: string[] = [];
    let study: { name: string; count: number } | undefined;
    for (const a of toRun) {
      const thing = thingOf(a);
      const about = actText.text(a, thing);
      try {
        const undo = await runAct(withEver(a, chosen), thing, today, t);
        if (undo) done.push({ item: null, act: a, title: about.title, sub: a.type === 'remove' ? t('acts.removed') : about.sub, undo });
      } catch (e) {
        left.push(a.raw);
        toast.show(t(e instanceof HabitRuleError && e.code === 'duplicate' ? 'habits.errors.duplicate' : 'quickAdd.failed', { title: about.title }), 'error');
      }
    }
    let outer: string | undefined;
    for (const h of all.facts) {
      const inner = h.type === 'did' && !!h.inner;
      if (!inner) outer = undefined;
      if (!heard.includes(h)) continue;
      const f = fixedFact(h);
      const about = factText(f, sleepOf(h), { t, locale: settings.locale, today, goals });
      try {
        const undo = await saveFact(f, { sleep: sleepOf(h), today, category: f.type === 'money' ? t(`now.finance.cats.${f.money.category}`) : '', gradeName: (name) => t('dayTalk.gradeName', { name }), ...(inner ? { parent: outer } : { onLine: (id: string) => (outer = id) }) });
        done.push({ item: null, fact: f, title: about.title, sub: about.sub, undo });
      } catch {
        left.push(about.title);
        toast.show(t('quickAdd.failed', { title: about.title }), 'error');
      }
    }
    const order: string[] = [];
    const taught: Learned = {};
    for (const i of items) {
      try {
        const goal = planGoal(i, goals, today);
        const there = goal ? undefined : inRoute(i, known ?? [], today);
        const r = there ? { key: there.key, undo: async () => undefined } : await savePlan(i, today);
        if (i.after && r.key && !order.includes(i.after.key)) order.push(i.after.key);
        if (r.key && (i.queue || i.after)) order.push(r.key);
        done.push({ item: i, ...(there ? { sub: t('dayTalk.inRoute') } : goal ? { sub: t('dayTalk.fromGoal', { name: goal.name }) } : until(i) ? { sub: `${t('modules.goals')} · ${until(i)}` } : {}), undo: r.undo });
        const from = parsed[items.indexOf(i)]!;
        if (kinds[keyOf(from)] || fix.kind) taught[learnedKey(i.title)] = i.kind;
        const parts = i.kind !== 'goal' && i.kind !== 'habit' && i.kind !== 'span' && !i.repeat.length && isExamTitle(i.title) ? studyDays({ date: i.date, since: today }).length : 0;
        if (parts) study = { name: i.title, count: parts };
      } catch (e) {
        left.push(i.title);
        toast.show(t(e instanceof HabitRuleError && e.code === 'duplicate' ? 'habits.errors.duplicate' : e instanceof GoalRuleError && e.code === 'duplicate' ? 'quickAdd.duplicate' : 'quickAdd.failed', { title: i.title }), 'error');
      }
    }
    // O que foi dito já entrou: se só o aprendizado ou a ordem falhar, não pede para guardar tudo outra vez.
    await learnKinds(taught).catch(() => undefined);
    if (order.length > 1) await saveOrder(today, order).catch(() => undefined);
    // O que não entrou continua escrito, para corrigir.
    // O que foi escrito enquanto guardava também fica.
    setText((now) => [...left, ...(now === text ? [] : [now.startsWith(text) ? now.slice(text.length).trim() : now])].filter(Boolean).join('\n'));
    leftover(left.join('\n'));
    if (run && !left.length) await startLive(run);
    else
    if (done.length && !left.length) {
      navigator.vibrate?.(30);
      playSfx('added');
      // A mesma frase, dita de novo, pergunta de novo.
      setChosen({});
      setDays({});
      setOther([]);
      setSaved({ items: done, study, ...(items.length || !heard.length ? {} : { day: heard[0]!.date }) });
    }
    return !left.length;
  };

  /* ---------- Guardar para depois (a Inbox) ---------- */
  const kept = useLiveQuery(() => getDb().inbox.filter((i) => !i.deletedAt && i.status === 'open' && (!i.snoozedUntil || i.snoozedUntil <= today)).count(), [today]) ?? 0;
  const fileInput = useRef<HTMLInputElement>(null);
  const keep = async (run: () => Promise<string>) => {
    setSaving(true);
    try {
      const id = await run();
      // O que foi guardado sai do campo; o que a pessoa escreveu enquanto guardava fica.
      setText((now) => (now === text ? '' : now.startsWith(text) ? now.slice(text.length).trim() : now));
      playSfx('added');
      setSaved({ items: [{ item: null, undo: () => softDeleteItem(id) }], kept: true });
    } catch (e) {
      leftover(text);
      const code = e instanceof InboxRuleError ? e.code : '';
      toast.show(t(code === 'too_large' ? 'inbox.fileTooLarge' : code === 'quota' ? 'inbox.quota' : 'errors.saveFailed'), 'error');
    } finally {
      setSaving(false);
    }
  };
  const keepFile = (blob: Blob, name: string) => keep(async () => (await captureFile(blob, name, text)).item.id);
  const recorder = useAudioRecorder(keepFile);

  const go = (run: () => void) => () => {
    onClose();
    run();
  };
  const more = [
    { label: t('quick.event'), icon: CalendarPlus, run: () => events.newEvent(day ? { start: day, endDate: day } : undefined) },
    { label: t('quick.task'), icon: ListTodo, run: () => tasks.newTask() },
    { label: t('quick.goal'), icon: Target, run: () => onForm('goal') },
    { label: t('quick.habit'), icon: Repeat, run: () => onForm('habit') },
    { label: t('quick.note'), icon: NotebookPen, run: () => void createNote(emptyNoteInput()).then((n) => navigate(`/notes/${n.id}`)) },
    { label: t('quick.project'), icon: FolderKanban, run: () => navigate('/projects', { state: { create: true } }) },
    { label: t('quick.material'), icon: FileUp, run: () => onForm('material') },
    { label: t('quick.focus'), icon: Timer, run: () => navigate('/focus') },
  ];

  if (saved)
    return (
      <SavedRoute
        saved={saved}
        describe={describe}
        onRemove={(n) => {
          void saved.items[n]!.undo();
          const items = saved.items.filter((_, k) => k !== n);
          setSaved(items.length ? { ...saved, items } : null);
          toast.show(t(saved.items[n]!.act ? 'acts.undone' : 'quickAdd.removed'));
        }}
        onAnother={() => setSaved(null)}
        onClose={go(() => saved.kept || (saved.day ? navigate(`/journal?d=${saved.day}`) : navigate('/', { state: { day: true } })))}
        onDismiss={onClose}
      />
    );

  return (
    <Dialog open brand onClose={dismiss} closeLabel={t('common.close')} title={t(day && day <= today ? 'quickAdd.titleDid' : 'quickAdd.title')} description={day ? capitalizeFirst(formatDateKey(day, settings.locale, { weekday: 'long', day: 'numeric', month: 'long' })) : t('quickAdd.hint')}>
      <div className="flex flex-col gap-4 pb-4">
        <textarea
          ref={area}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void save();
          }}
          rows={3}
          style={{ fieldSizing: 'content', maxHeight: '38dvh' } as CSSProperties}
          aria-label={t('quickAdd.title')}
          placeholder={t(over ? 'dayTalk.phPast' : asGoal ? 'quickAdd.placeholder' : 'dayTalk.ph')}
          className="w-full resize-none rounded-2xl bg-surface-2 px-4 py-3 text-lg leading-snug text-fg outline-none ring-2 ring-inset ring-line transition placeholder:text-muted focus:ring-accent"
        />
        <Dictate onText={(said) => setText((x) => (x.trim() ? `${x.trim()}\n${said}` : said))} />
        {spare && (
          <Button variant="primary" size="lg" onClick={() => (onClose(), navigate(`/?free=${spare}`))}>
            {t('plan.freeGo', { time: longTime(spare) })}
          </Button>
        )}
        <ActCards acts={acts} found={found} chosen={chosen} asks={asks} nudge={nudge} onDay={(raw, d) => setDays((x) => ({ ...x, [raw]: d }))} onOther={(raw) => setOther((x) => [...x, raw])} onChoose={(raw, key) => setChosen((x) => ({ ...x, [raw]: key }))} onRemove={(raw) => setGone((x) => [...x, raw])} onAdd={(raw, fresh) => setText((x) => (x.includes(raw) ? x.replace(raw, fresh) : fresh))} onClose={onClose} before={async () => !(items.length + heard.length + toRun.length || waiting) || !!(await save())} today={today} busy={busyOf(0)} />
        {items.length + heard.length + toRun.length > 0 ? (
          <>
            {heard.length > 0 && (
              <>
                <p className="-mb-2 text-sm font-semibold text-muted">{t('dayTalk.done')}</p>
                <DayFacts facts={heard} fixed={fixedFact} onEdit={(f, e) => setEdits((x) => ({ ...x, [factKey(f)]: { ...x[factKey(f)], ...e } }))} goals={goals} today={today} sleepOf={sleepOf} onSleep={(f, v) => setSleeps((x) => ({ ...x, [factKey(f)]: v }))} onRemove={(f) => setGone((x) => [...x, factKey(f)])} />
                {items.length > 0 && <p className="-mb-2 text-sm font-semibold text-muted">{t('dayTalk.next')}</p>}
              </>
            )}
            <ul aria-label={t('quickAdd.understood')} className="flex flex-col divide-y divide-line/60 overflow-hidden rounded-3xl bg-surface-2 empty:hidden">
              {items.map((i, n) => {
                const look = lookFor(i.title, i.icon);
                const Icon = look.icon;
                const goal = planGoal(i, goals, today);
                const there = goal ? undefined : inRoute(i, known ?? [], today);
                const links = i.kind === 'event' || i.kind === 'task' ? linksOf({ title: i.title, icon: i.icon, source: goal ? 'goal' : i.kind, goal }, { goals, habits, items: library }) : null;
                const key = keyOf(parsed[n]!);
                const edit = (e: CardEdit) => setEdits((x) => ({ ...x, [key]: { ...x[key], ...e } }));
                const busy = i.kind === 'event' && i.time ? { title: i.title, date: i.date, time: i.time, minutes: i.durationMin } : null;
                // Uma pergunta por vez: primeiro o dia, depois a hora, e só então o aviso de horário.
                const past = isPast(i);
                const later = past && toMinutes(i.time!) < 720 && toMinutes(i.time!) + 720 > clock ? fromMinutes(toMinutes(i.time!) + 720) : null;
                const ask = i.noDay || past ? 'day' : i.guess && i.kind === 'event' && !i.repeat.length ? 'time' : null;
                const twin = busy && !ask ? twinOf(busy, busyOf(n)) : undefined;
                const hit = !ask && !twin && !there ? (busy ? clashOf(busy, busyOf(n)) : timedTask(i) ? clashOf(taskBusy(i), busyOf(n)) : null) : null;
                // Na sequência basta avisar na primeira: o botão dela leva as outras.
                const told = hit && inLine(n) && items.some((x, k) => k < n && timedTask(x) && x.date === i.date && clashOf(taskBusy(x), busyOf(k))?.with.title === hit.with.title);
                const clash = told ? null : hit;
                const bits = i.kind === 'goal' && !goal && ((items.length <= 2 && !ask) || picking === key);
                const auto = new Set(bits ? habits.filter((h) => sameThing(h.name, shortName(i.title), i.icon)).map((h) => h.id) : []);
                const book = i.kind === 'goal' && !parsed[n]!.chapters ? bookTitleOf(i.title) : '';
                return (
                  <li key={keyOf(parsed[n]!)} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2 pl-3 pr-1">
                    <span key={look.icon.displayName} style={paint(look)} className="flex h-12 w-12 shrink-0 animate-pop items-center justify-center rounded-2xl text-white">
                      <Icon className="h-6 w-6" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <TitleBox label={t('dayTalk.nameOf', { title: parsed[n]!.title })} title={i.title} onDone={(title) => setEdits((x) => ({ ...x, [keyOf(parsed[n]!)]: { ...x[keyOf(parsed[n]!)], title } }))} />
                      {i.kind === 'event' && i.time && !i.repeat.length ? (
                        <>
                        <p className="flex flex-wrap items-center gap-1 text-sm text-muted">
                          {i.date !== today && <span className="truncate">{dayName(i.date)},</span>}
                          {i.approx && '≈'}
                          <TimeBox label={t('dayTalk.startOf', { title: i.title })} value={i.time} onChange={(time) => setEdits((x) => ({ ...x, [keyOf(parsed[n]!)]: { ...x[keyOf(parsed[n]!)], time } }))} />–
                          <TimeBox label={t('dayTalk.endOf', { title: i.title })} value={fromMinutes((toMinutes(i.time) + i.durationMin) % 1440)} onChange={(end) => setEdits((x) => ({ ...x, [keyOf(parsed[n]!)]: { ...x[keyOf(parsed[n]!)], end } }))} />
                        </p>
                        </>
                      ) : (
                        <>
                        {until(i) && <p className="text-sm font-semibold text-accent">{until(i)}</p>}
                        {!(bits && !i.chapters && !i.steps) && <p className="text-sm text-muted">{there ? (
                            t('dayTalk.inRoute')
                          ) : i.kind === 'task' && i.time && !i.repeat.length ? (
                            <span className="flex flex-wrap items-center gap-1">
                              {dayName(i.date)}, {i.approx && '≈'}
                              <TimeBox label={t('dayTalk.startOf', { title: i.title })} value={i.time} onChange={(time) => edit({ time })} />
                              {(i.ends || i.usual) && !isSleep(i.title) && (
                                <>
                                  –{i.usual && ' ≈'}
                                  <TimeBox label={t('dayTalk.endOf', { title: i.title })} value={fromMinutes((toMinutes(i.time) + i.durationMin) % 1440)} onChange={(end) => edit({ end })} />
                                </>
                              )}
                            </span>
                          ) : (
                            [describe(i), i.ends && i.kind === 'task' && hoursText(i.durationMin / 60)].filter(Boolean).join(' · ')
                          )}</p>}
                        {i.after && <p className="text-sm font-medium text-accent">{t('dayTalk.afterThat', { name: i.after.title })}</p>}
                        {i.kind === 'goal' && i.untilSeason && !holidays && <p className="mt-0.5 text-sm text-muted">{t('quickAdd.noSeason')}</p>}
                        </>
                      )}
                      {i.inside && <p className="text-sm font-medium text-fg">{t('quickAdd.inside', { list: listOf(i.inside, settings.locale) })}</p>}
                      {links && !there && <LinkLine {...links} />}
                      {i.note && <p className="mt-0.5 line-clamp-2 text-sm italic text-muted">{i.note}</p>}
                    </div>
                    <button type="button" onClick={() => setGone((x) => [...x, keyOf(parsed[n]!)])} aria-label={t('quickAdd.remove', { title: i.title })} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted active:scale-90">
                      <X className="h-5 w-5" aria-hidden />
                    </button>
                    {book && (
                      <label className="flex w-full items-center justify-between gap-3 text-sm text-fg">
                        {t('dayTalk.chapters')}
                        <input type="number" inputMode="numeric" min={1} max={300} value={chapters[i.title] ?? ''} onChange={(e) => setChapters((x) => ({ ...x, [i.title]: Math.min(300, Math.max(0, Math.round(Number(e.target.value)))) }))} className="h-11 w-20 rounded-xl bg-surface text-center text-lg font-bold text-fg" />
                      </label>
                    )}
                    {bits && <GoalBits item={i} parent={guessParent(i.title, i.icon, goals)} habits={habits.filter((h) => auto.has(h.id) || iconFor(h.name, 'habit') === i.icon)} auto={auto} onEdit={edit} />}
                    {ask === 'day' && <AskDay title={i.title} today={today} past={past ? i.time : null} later={later} nudge={nudge} onPick={(date, time) => edit({ date, ...(time ? { time } : {}) })} />}
                    {ask === 'time' && <AskTime title={i.title} guess={i.guess!} onPick={(time) => edit({ time })} />}
                    {twin && <Clash twin={twin} onDrop={() => setGone((x) => [...x, key])} />}
                    {clash && <Clash busy={clash.with} free={i.repeat.length ? null : clash.free} more={timedTask(i) && after(n).length > 0} onFree={(time) => (timedTask(i) ? pushFrom(n, time) : edit({ time, end: undefined }))} />}
                    {there ? (
                      <div className="w-full pl-[3.75rem]">
                        <button type="button" onClick={() => setKinds((x) => ({ ...x, [key]: 'task' }))} className="min-h-11 font-semibold text-accent">
                          {t('dayTalk.oneMore')}
                        </button>
                      </div>
                    ) : i.kind !== 'span' &&
                      ((items.length <= 2 && !ask && !twin && !clash) || picking === keyOf(parsed[n]!) ? (
                        <KindPick
                          title={i.title}
                          value={goal ? 'goal' : i.kind}
                          onPick={(k) => {
                            const key = keyOf(parsed[n]!);
                            setPicking('');
                            // Voltar para "objetivo" quando ele já existe é voltar para o objetivo dele.
                            setKinds((x) => (k === 'goal' && planGoal(parsed[n]!, goals, today) ? Object.fromEntries(Object.entries(x).filter(([y]) => y !== key)) : { ...x, [key]: k }));
                          }}
                        />
                      ) : (
                        <div className="w-full pl-[3.75rem]">
                          <KindTag kind={goal ? 'goal' : i.kind} title={i.title} onClick={() => setPicking(keyOf(parsed[n]!))} />
                        </div>
                      ))}
                  </li>
                );
              })}
            </ul>
            {loose.length > 1 && !over && <AskStart first={loose[0]!.i.title} options={starts} onPick={startAt} />}
            <Button variant="primary" size="lg" loading={saving} icon={<Sparkles className="h-5 w-5" />} onClick={() => void save()} className="h-14 text-lg">
              {t(saveLabel())}
            </Button>
            {live && !waiting && !toRun.some((a) => a.type === 'remove' || a.type === 'move' || a.type === 'rename') && (
              <Button variant="secondary" size="lg" disabled={saving} icon={<Play className="h-5 w-5 fill-current" />} onClick={() => void save(live)} className="h-14 text-lg">
                {t('links.focusNow', { n: liveMin })}
              </Button>
            )}
          </>
        ) : acts.length ? null : (
          <div>
            {text.trim() && !spare && !gone.length && <p role="status" className="mb-3 text-lg font-semibold text-fg">{t('acts.talk')}</p>}
            {!over && <p className="text-sm font-medium text-muted">{t('quickAdd.examples')}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              {(over ? [] : asGoal ? (['e5', 'e4'] as const) : (['e0', 'e1', 'e6', 'e7', 'e8', 'e9'] as const)).map((e) => (
                <button key={e} type="button" onClick={() => setText(t(`quickAdd.ex.${e}`))} className="min-h-11 rounded-2xl bg-accent/10 px-4 py-2 text-left text-sm font-medium text-accent transition active:scale-95">
                  {t(`quickAdd.ex.${e}`)}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="flex gap-2">
          <input
            ref={fileInput}
            type="file"
            className="hidden"
            aria-label={t('quickAdd.keepFile')}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void keepFile(f, f.name);
            }}
          />
          <KeepButton icon={<Camera className="h-5 w-5" aria-hidden />} label={t('quickAdd.keepFile')} disabled={saving} onClick={() => fileInput.current?.click()} />
          {recorder.supported && (
            <KeepButton
              icon={recorder.recording ? <Square className="h-5 w-5 animate-pulse fill-current text-danger" aria-hidden /> : <Mic className="h-5 w-5" aria-hidden />}
              label={recorder.recording ? t('quickAdd.stopAudio', { seconds: recorder.seconds }) : t('quickAdd.keepAudio')}
              disabled={saving}
              onClick={() => (recorder.recording ? recorder.stop() : void recorder.start().catch(() => toast.show(t('inbox.micDenied'), 'error')))}
            />
          )}
          <KeepButton icon={<Inbox className="h-5 w-5" aria-hidden />} label={t('quickAdd.keepText')} disabled={saving || !text.trim()} onClick={() => void keep(async () => (await captureText(text)).id)} />
        </div>
        {kept > 0 && (
          <button type="button" onClick={go(() => navigate('/inbox'))} className="flex min-h-12 items-center gap-3 rounded-2xl bg-accent/10 px-4 text-left font-semibold text-accent transition active:scale-[0.98]">
            <Inbox className="h-5 w-5" aria-hidden />
            <span className="flex-1">{t('quickAdd.kept', { count: kept })}</span>
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        )}
        {/* Prefere preencher? Os formulários, só enquanto nada foi escrito. */}
        {!text.trim() && !over && (
        <div>
          <p className="text-sm font-medium text-muted">{t('quickAdd.more')}</p>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {more.map(({ label, icon: Icon, run }) => (
              <button key={label} type="button" onClick={go(run)} className="flex min-h-[4.5rem] flex-col items-center justify-center gap-1.5 rounded-2xl bg-surface-2 p-1 text-center text-xs font-medium text-fg transition active:scale-95">
                <Icon className="h-5 w-5 text-accent" aria-hidden />
                {label}
              </button>
            ))}
          </div>
        </div>
        )}
      </div>
    </Dialog>
  );
}

/** Com muitas coisas de uma vez, o tipo fica numa etiqueta; tocar nela pergunta. */
function KindTag({ kind, title, onClick }: { kind: QuickKind; title: string; onClick: () => void }) {
  const { t } = useSettings();
  const Icon = PICKS.find(([k]) => k === kind)?.[1] ?? ListTodo;
  return (
    <button type="button" onClick={onClick} aria-label={t('quickAdd.whichKind', { kind: t(`quickAdd.kinds.${kind}`), title })} className="flex min-h-9 items-center gap-1.5 rounded-full bg-surface px-3 text-sm font-semibold text-fg transition active:scale-95">
      <Icon className="h-4 w-4 text-accent" aria-hidden />
      {t(`quickAdd.kinds.${kind}`)}
    </button>
  );
}

function KeepButton({ icon, label, disabled, onClick }: { icon: ReactNode; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="flex min-h-[4rem] flex-1 flex-col items-center justify-center gap-1 rounded-2xl bg-surface-2 px-1 text-center text-xs font-semibold leading-tight text-fg transition active:scale-95 disabled:opacity-45">
      {icon}
      {label}
    </button>
  );
}
