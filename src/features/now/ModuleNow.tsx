import { HereNext, HereToday, hasToday } from './HereToday';
import { OnToday } from './OnToday';
import { useCurrentAdd } from './moduleAdd';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowUp, Check, ClipboardPaste, PenLine, Play, Plus } from 'lucide-react';
import { MODULE_COLORS } from '@/app/moduleColors';
import { MODULES, type NavModuleId } from '@/app/modules';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { saveMoney, softDeleteBudgetEntry } from '@/data/financePlanRepo';
import { readTo } from '@/data/bookRepo';
import { createLanguage, createVocab, softDeleteVocab } from '@/data/languagesRepo';
import { focusMinutes } from '@/data/focusRepo';
import { loadFocusPicks } from '@/data/focusPicksRepo';
import { Coffee, Infinity as InfinityIcon } from 'lucide-react';
import { ICON_KIND } from '@/domain/focusFacts';
import { addLifts, ensureGym, gymActs, loadLive, loadPlans, startWorkout } from '@/data/gymRepo';
import { exerciseLine, isGym, nextPlan, parseLift } from '@/domain/gym';
import { loadHistory } from '@/data/historyRepo';
import { createItem, softDeleteItem } from '@/data/libraryRepo';
import { createInstrument, createSong, savePractice, softDeletePractice, softDeleteSong } from '@/data/musicRepo';
import { createNote, emptyNoteInput, softDeleteNote } from '@/data/notesRepo';
import { createProject, markStep, projectInputOf, softDeleteProject, updateProject } from '@/data/projectsRepo';
import { completeStop, createQuick } from '@/data/routeRepo';
import { createSport, saveActivity, softDeleteActivity } from '@/data/sportsRepo';
import { loadTasksConfig, toggleDone } from '@/data/tasksRepo';
import { addDays, formatDateKey, startOfWeek, todayKey } from '@/domain/dates';
import type { EntityRef } from '@/domain/entity';
import type { FocusKind, FocusMode } from '@/domain/focus';
import { minutesSaid } from '@/domain/focusTalk';
import { isOpenGoal } from '@/domain/goals';

import { LANGUAGE_PRESETS, quickWord } from '@/domain/languages';
import { emptyPracticeInput, emptySongInput, GUITAR_PRESET } from '@/domain/music';
import { parseSong } from '@/domain/songs';
import { newBlock } from '@/domain/notes';
import { nextColor, emptyProjectInput, isClosedProject, nextStepOf } from '@/domain/projects';
import { fold } from '@/domain/academyImport';
import { loadHideValues } from '@/data/financeRepo';
import { useQuickPrivacy } from '@/features/security/QuickPrivacy';
import { parseMonies } from '@/domain/quickMoney';
import { parseQuick } from '@/domain/quickParse';
import { saveAct } from '@/data/talkActRepo';
import { parseHabit } from '@/domain/quickHabit';
import { parseSport } from '@/domain/quickSport';
import { saidDay } from '@/domain/saidDay';
import { cleanTitle, extractTags, parseDate, stripDateTime } from '@/domain/inbox';
import { currentBook, routeOf, shortName } from '@/domain/route';
import { emptyActivityInput } from '@/domain/sports';
import { isClosedKind, statusKind } from '@/domain/tasks';
import { ReportCardDialog } from '@/features/academy/ReportCardDialog';
import { useFinanceLocked } from '@/features/finance/FinanceLock';
import { useFocus } from '@/features/focus/FocusProvider';
import { loadSetup } from '@/features/focus/setup';
import { refKeyOf } from '@/features/focus/focusUi';
import { ROUTE_LOOK } from '@/features/today/routeLook';
import { useQuickAdd } from '@/features/quick/QuickAdd';
import { playSfx } from '@/services/sfx';
import { failKey } from '@/ui/failKey';
import { useToast } from '@/ui/toast';
import { chapterName, unitWords } from '@/features/library/units';
import { cn } from '@/ui/cn';

/** Cada módulo abre no que dá para fazer agora: uma ação principal e uma linha para escrever. */
const CARDS: Partial<Record<NavModuleId, () => JSX.Element | null>> = {
  academy: AcademyNow,
  languages: LanguagesNow,
  tasks: TasksNow,
  projects: ProjectsNow,
  music: MusicNow,
  sports: SportsNow,
  focus: FocusNow,
  habits: HabitsNow,
  goals: GoalsNow,
  finance: FinanceNow,
  notes: NotesNow,
  library: LibraryNow,
  insights: InsightsNow,
};

export function ModuleNow({ pathname }: { pathname: string }) {
  const path = pathname.replace(/\/+$/, '');
  const id = (Object.keys(CARDS) as NavModuleId[]).find((m) => MODULES[m].path === path);
  const Card = id && CARDS[id];
  if (!Card) return null;
  return (
    <>
      {hasToday(id) && <HereToday key={`${id}-today`} id={id} />}
      <Card key={id} />
      {hasToday(id) && <HereNext key={`${id}-next`} id={id} />}
    </>
  );
}

/* ---------- Peças ---------- */

/** Onde já dá para escrever ali mesmo, o formulário é o jeito com mais campos. */
const FORM: readonly NavModuleId[] = ['tasks', 'goals', 'habits', 'projects'];

function NowCard({ id, title, sub, children }: { id: NavModuleId; title: string; sub?: string; children?: ReactNode }) {
  const Icon = MODULES[id].icon;
  const [, color] = MODULE_COLORS[id];
  const { t } = useSettings();
  const add = useCurrentAdd();
  return (
    <section aria-label={title} className="relative mb-6 overflow-hidden [overflow:clip] on-grid rounded-3xl p-5 text-white" style={{ backgroundColor: color }}>
      <Icon className="absolute right-4 top-4 h-9 w-9 rotate-6" strokeWidth={2} aria-hidden />
      <div className="relative">
        <h2 className="line-clamp-2 max-w-[80%] text-2xl font-bold leading-tight tracking-tight">{title}</h2>
        {sub && <p className="mt-1 max-w-[80%] text-white/90">{sub}</p>}
        {children && <div className="mt-4 flex flex-wrap gap-2">{children}</div>}
        {add && (
          <button type="button" onClick={add.run} aria-label={add.label} className="-mb-2 mt-1 flex min-h-11 w-fit items-center gap-2 font-semibold transition active:scale-95">
            <PenLine className="h-4 w-4" aria-hidden />
            {FORM.includes(id) ? t('onToday.form', { what: add.label }) : add.label}
          </button>
        )}
      </div>
    </section>
  );
}

function Act({ children, icon, onClick, soft = false }: { children: ReactNode; icon?: ReactNode; onClick: () => void; soft?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={cn('flex h-12 max-w-full items-center gap-2 rounded-xl px-5 font-bold transition active:scale-95', soft ? 'bg-black/25 text-white' : 'bg-white text-[#211D2A]')}>
      {icon}
      <span className="truncate">{children}</span>
    </button>
  );
}

/** Uma linha: escreve e pronto. `run` devolve falso quando não entendeu. */
function QuickLine({ label, placeholder, run }: { label: string; placeholder: string; run: (text: string) => Promise<boolean> }) {
  const { t } = useSettings();
  const toast = useToast();
  const [text, setText] = useState('');
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    try {
      const ok = await run(text.trim());
      setBad(!ok);
      if (ok) setText('');
    } catch (e) {
      toast.show(t(failKey(e)), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={(e) => void submit(e)} className="w-full">
      <div className="flex items-center gap-2 rounded-2xl bg-white p-1.5 pl-4 focus-within:ring-4 focus-within:ring-white/40">
        <input data-quick-line aria-label={label} aria-invalid={bad} value={text} maxLength={200} onChange={(e) => (setBad(false), setText(e.target.value))} placeholder={placeholder} enterKeyHint="done" className="h-10 min-w-0 flex-1 bg-transparent text-base text-[#1B1840] outline-none placeholder:text-[#6B6788]" />
        <button type="submit" aria-label={t('now.send')} disabled={!text.trim()} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2B2350] text-white transition active:scale-90 disabled:opacity-35">
          <ArrowUp className="h-5 w-5" aria-hidden />
        </button>
      </div>
      {bad && (
        <p role="alert" className="mt-1.5 text-sm font-medium">
          {t('now.example', { text: placeholder })}
        </p>
      )}
    </form>
  );
}

function useSaved() {
  const { t } = useSettings();
  const toast = useToast();
  return (title: string, undo: () => Promise<unknown>, sfx: 'done' | 'added' = 'added') => {
    playSfx(sfx);
    navigator.vibrate?.(20);
    toast.show(t('now.saved', { title }), 'success', { label: t('today.undo'), run: () => void undo() });
  };
}

function useStart() {
  const focus = useFocus();
  const navigate = useNavigate();
  return async (kind: FocusKind, minutes: number, ref: EntityRef | null = null) => {
    playSfx('start');
    if (focus.timer) await focus.finish('');
    focus.start({ mode: 'custom', kind, taskId: null, ref, environment: 'nature', sound: 'none', customMin: minutes });
    navigate('/focus');
  };
}

/* ---------- Módulos ---------- */

function AcademyNow() {
  const { t, settings } = useSettings();
  const start = useStart();
  const [open, setOpen] = useState(false);
  const today = todayKey();
  const d = useLiveQuery(async () => {
    const db = getDb();
    const years = await db.academicYears.filter((y) => !y.deletedAt).toArray();
    const year = years.find((y) => y.current) ?? years[0] ?? null;
    const subjects = year ? await db.subjects.where('yearId').equals(year.id).filter((s) => !s.deletedAt).toArray() : [];
    const byId = new Map(subjects.map((s) => [s.id, s.name]));
    const next = (await db.assessments.filter((a) => !a.deletedAt && !!a.date && a.date >= today && a.score === null && byId.has(a.subjectId)).toArray()).sort((a, b) => a.date!.localeCompare(b.date!))[0];
    return { year, count: subjects.length, next: next ? { name: `${next.name} · ${byId.get(next.subjectId)}`, date: next.date! } : null };
  }, [today]);
  if (!d) return null;
  const paste = (
    <Act soft={d.count > 0} icon={<ClipboardPaste className="h-5 w-5" aria-hidden />} onClick={() => setOpen(true)}>
      {t('now.academy.paste')}
    </Act>
  );
  return (
    <>
      <NowCard id="academy" title={d.next ? d.next.name : t(d.count ? 'now.academy.free' : 'now.academy.empty')} sub={d.next ? formatDateKey(d.next.date, settings.locale, { weekday: 'long', day: 'numeric', month: 'long' }) : t(d.count ? 'now.academy.freeSub' : 'now.academy.emptySub')}>
        {d.count > 0 && (
          <Act icon={<Play className="h-5 w-5 fill-current" aria-hidden />} onClick={() => void start('study', 25)}>
            {t('now.academy.study')}
          </Act>
        )}
        {paste}
      </NowCard>
      {open && <ReportCardDialog yearId={d.year?.id ?? null} onClose={() => setOpen(false)} />}
    </>
  );
}

function LanguagesNow() {
  const { t } = useSettings();
  const navigate = useNavigate();
  const saved = useSaved();
  const [pick, setPick] = useState<string | null>(null);
  const today = todayKey();
  const d = useLiveQuery(async () => {
    const db = getDb();
    const langs = (await db.languages.filter((l) => !l.deletedAt && !l.native).toArray()).sort((a, b) => a.order - b.order);
    const vocab = await db.vocab.filter((v) => !v.deletedAt).toArray();
    return langs.map((l) => ({ l, due: vocab.filter((v) => v.languageId === l.id && (v.srs.due === null || v.srs.due <= today)).length }));
  }, [today]);
  if (!d) return null;
  if (!d.length)
    return (
      <NowCard id="languages" title={t('now.languages.empty')}>
        {LANGUAGE_PRESETS.filter((p) => !p.native).map((p) => (
          <Act key={p.code} soft={p.code !== 'de' && p.code !== 'zh'} onClick={() => void createLanguage(p).then(() => playSfx('added'))}>
            {p.name}
          </Act>
        ))}
      </NowCard>
    );
  const top = [...d].sort((a, b) => b.due - a.due)[0]!;
  const cur = d.find((x) => x.l.id === pick) ?? top;
  return (
    <NowCard id="languages" title={cur.due ? t('now.languages.due', { count: cur.due, lang: cur.l.name }) : t('now.languages.clear')} sub={t('now.languages.sub')}>
      {cur.due > 0 && (
        <Act icon={<Play className="h-5 w-5 fill-current" aria-hidden />} onClick={() => navigate(`/languages/${cur.l.id}?tab=reviews&go=1`)}>
          {t('now.languages.review')}
        </Act>
      )}
      {d.length > 1 && (
        <div role="radiogroup" aria-label={t('now.languages.which')} className="flex w-full flex-wrap gap-2">
          {d.map(({ l }) => (
            <button key={l.id} type="button" role="radio" aria-checked={cur.l.id === l.id} onClick={() => setPick(l.id)} className={cn('h-10 rounded-full px-4 text-sm font-semibold transition active:scale-95', cur.l.id === l.id ? 'bg-white text-[#2B2350]' : 'bg-black/25')}>
              {l.name}
            </button>
          ))}
        </div>
      )}
      <QuickLine
        label={t('now.languages.word', { lang: cur.l.name })}
        placeholder={cur.l.profile === 'mandarin' ? '猫 = gato' : cur.l.profile === 'german' ? 'Hund = cachorro' : 'word = palavra'}
        run={async (text) => {
          const [term, ...rest] = text.split(/\s*[=:→]\s*|\s+-\s+/);
          const translation = rest.join(' ').trim();
          if (!term?.trim() || !translation) return false;
          const v = await createVocab(quickWord(cur.l.id, cur.l.profile, term, translation));
          saved(term.trim(), () => softDeleteVocab(v.id));
          return true;
        }}
      />
    </NowCard>
  );
}

function TasksNow() {
  const { t } = useSettings();
  const saved = useSaved();
  const today = todayKey();
  const d = useLiveQuery(async () => {
    const cfg = await loadTasksConfig();
    const open = (await getDb().tasks.filter((x) => !x.deletedAt && !!x.dueDate && x.dueDate <= today).toArray()).filter((x) => !isClosedKind(statusKind(cfg, x.statusId)));
    return open.sort((a, b) => a.dueDate!.localeCompare(b.dueDate!) || (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99'));
  }, [today]);
  if (!d) return null;
  const next = d[0];
  const late = d.filter((x) => x.dueDate! < today).length;
  const sub = [late > 0 && t('now.tasks.late', { count: late }), d.length > late && t('now.tasks.count', { count: d.length - late })].filter(Boolean).join(t('now.tasks.and'));
  return (
    <NowCard id="tasks" title={next ? next.title : t('now.tasks.clear')} sub={next ? sub : t('now.tasks.clearSub')}>
      {next && (
        <Act icon={<Check className="h-5 w-5" strokeWidth={3} aria-hidden />} onClick={() => void toggleDone(next.id).then(() => saved(next.title, () => (next.recurrence ? Promise.resolve() : toggleDone(next.id)), 'done'))}>
          {t('now.finish')}
        </Act>
      )}
      <QuickLine
        label={t('now.tasks.add')}
        placeholder={t('now.tasks.ph')}
        run={async (text) => {
          // "Comprar leite ontem" já nasce atrasada, e não com "ontem" no nome.
          const old = /(?<![\p{L}])(?:ante)?ontem(?![\p{L}])/iu.test(text) ? saidDay(text, today) : null;
          const q = parseQuick(old?.text ?? text, today);
          if (!q) return false;
          const r = await createQuick({ ...q, kind: 'task', ...(old ? { date: old.date, endDate: old.date, hasDate: true } : {}) });
          saved(q.title, r.undo);
          return true;
        }}
      />
    </NowCard>
  );
}

function ProjectsNow() {
  const { t } = useSettings();
  const saved = useSaved();
  const focus = useFocus();
  const navigate = useNavigate();
  const today = todayKey();
  const d = useLiveQuery(async () => (await getDb().projects.filter((p) => !p.deletedAt && !isClosedProject(p.status) && p.status !== 'paused').toArray()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), []);
  if (!d) return null;
  const p = d.find((x) => x.milestones.some((m) => !m.done)) ?? d[0];
  const step = p && nextStepOf(p.milestones);
  if (!p)
    return (
      <NowCard id="projects" title={t('now.projects.empty')} sub={t('now.projects.emptySub')}>
        <QuickLine
          label={t('now.projects.add')}
          placeholder={t('now.projects.ph')}
          run={async (text) => {
            const n = await createProject(emptyProjectInput({ name: text, status: 'active', color: nextColor((await getDb().projects.filter((x) => !x.deletedAt).toArray()).map((x) => x.color)) }));
            saved(text, () => softDeleteProject(n.id));
            return true;
          }}
        />
      </NowCard>
    );
  return (
    <NowCard id="projects" title={step ? step.title : t('now.projects.next', { name: p.name })} sub={step ? p.name : t('now.projects.nextSub')}>
      {step && (
        <Act icon={<Check className="h-5 w-5" strokeWidth={3} aria-hidden />} onClick={() => void markStep(p.id, step.id, true).then(() => saved(step.title, () => markStep(p.id, step.id, false), 'done'))}>
          {t('now.finish')}
        </Act>
      )}
      {step && !focus.timer && (
        <Act
          soft
          icon={<Play className="h-5 w-5 fill-current" aria-hidden />}
          onClick={() => {
            playSfx('start');
            focus.start({ mode: 'custom', kind: 'project', taskId: null, ref: { type: 'project', id: p.id }, environment: 'nature', sound: 'none', customMin: 25 });
            navigate('/focus');
          }}
        >
          {t('focusMore.start', { n: 25 })}
        </Act>
      )}
      <QuickLine
        label={t('now.projects.step', { name: p.name })}
        placeholder={t('now.projects.stepPh')}
        run={async (said) => {
          const id = crypto.randomUUID();
          // "Testar no iPad amanhã": o dia vira o prazo do passo.
          const on = parseDate(said, today);
          const text = (on && stripDateTime(said)) || said;
          await updateProject(p.id, { ...projectInputOf(p), milestones: [...p.milestones, { id, title: text, date: on, done: false, doneAt: null }] });
          saved(text, async () => {
            const cur = await getDb().projects.get(p.id);
            if (cur) await updateProject(p.id, { ...projectInputOf(cur), milestones: cur.milestones.filter((m) => m.id !== id) });
          });
          return true;
        }}
      />
    </NowCard>
  );
}

function MusicNow() {
  const { t } = useSettings();
  const start = useStart();
  const saved = useSaved();
  const today = todayKey();
  const [song, setSong] = useState<string | null>(null);
  const d = useLiveQuery(async () => {
    const db = getDb();
    const inst = (await db.instruments.filter((i) => !i.deletedAt).toArray()).sort((a, b) => a.order - b.order)[0] ?? null;
    const min = (await db.practiceSessions.filter((s) => !s.deletedAt && s.date > addDays(today, -7)).toArray()).reduce((n, s) => n + s.durationMin, 0);
    const songs = inst ? (await db.songs.where('instrumentId').equals(inst.id).filter((x) => !x.deletedAt && (x.status === 'learning' || x.status === 'reviewing')).toArray()).sort((x, y) => y.updatedAt.localeCompare(x.updatedAt)).slice(0, 4) : [];
    return { inst, songs, min: min + (await focusMinutes('instrument', null, addDays(today, -6))) };
  }, [today]);
  if (!d) return null;
  const log = async (durationMin: number) => {
    // Sem instrumento cadastrado: o primeiro registro já cria o violão.
    const inst = d.inst ?? (await createInstrument({ ...GUITAR_PRESET, startedOn: null, notes: '' }));
    const p = await savePractice(null, { ...emptyPracticeInput(inst.id, today), durationMin, songIds: song ? [song] : [] });
    saved(`${d.songs.find((x) => x.id === song)?.name ?? inst.name}, ${durationMin} min`, () => softDeletePractice(p.id), 'done');
  };
  return (
    <NowCard id="music" title={t('now.music.title')} sub={d.min ? t('now.music.week', { count: d.min }) : t('now.music.sub')}>
      <Act icon={<Play className="h-5 w-5 fill-current" aria-hidden />} onClick={() => void start('music', 25, d.inst ? { type: 'instrument', id: d.inst.id } : null)}>
        {t('now.music.play')}
      </Act>
      <p className="w-full pt-1 text-sm font-semibold">{t('now.music.already')}</p>
      {d.songs.length > 0 && (
        <div role="group" aria-label={t('songPage.which')} className="flex w-full flex-wrap gap-2">
          {d.songs.map((x) => (
            <button key={x.id} type="button" aria-pressed={song === x.id} onClick={() => setSong(song === x.id ? null : x.id)} className={cn('inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-xl border-2 border-white/70 px-3 font-semibold transition active:scale-95', song === x.id && 'bg-white text-[#211D2A]')}>
              {song === x.id && <Check className="h-4 w-4 shrink-0" strokeWidth={3} aria-hidden />}
              <span className="truncate">{x.name}</span>
            </button>
          ))}
        </div>
      )}
      {[15, 30, 60].map((m) => (
        <Act key={m} soft onClick={() => void log(m)}>
          {t('today.minutes', { count: m })}
        </Act>
      ))}
      <QuickLine
        label={t('songPage.addSong')}
        placeholder={t('songPage.addPh')}
        run={async (text) => {
          const q = parseSong(text);
          if (!q) return false;
          const inst = d.inst ?? (await createInstrument({ ...GUITAR_PRESET, startedOn: null, notes: '' }));
          const s = await createSong({ ...emptySongInput(inst.id), ...q, status: 'learning' });
          saved(s.name, () => softDeleteSong(s.id));
          return true;
        }}
      />
    </NowCard>
  );
}

const SPORT_COLORS = ['#30A46C', '#16B8A6', '#438BEA', '#F76B15', '#8E4EC6'];
function SportsNow() {
  const { t } = useSettings();
  const navigate = useNavigate();
  const saved = useSaved();
  const today = todayKey();
  const d = useLiveQuery(async () => {
    const db = getDb();
    const sports = (await db.sports.filter((s) => !s.deletedAt).toArray()).sort((a, b) => a.order - b.order);
    const acts = await db.sportActivities.filter((a) => !a.deletedAt && a.type === 'training').toArray();
    const plans = await loadPlans();
    return { sports, acts, plans, plan: nextPlan(plans, await gymActs()), live: await loadLive() };
  }, []);
  if (!d) return null;
  const last = (id: string) => d.acts.filter((a) => a.sportId === id && a.durationMin).sort((a, b) => b.date.localeCompare(a.date))[0]?.durationMin ?? 60;
  const log = async (sportId: string, name: string, durationMin: number) => {
    const a = await saveActivity(null, { ...emptyActivityInput(sportId, 'training', today), durationMin }, today);
    saved(`${name}, ${durationMin} min`, () => softDeleteActivity(a.id), 'done');
  };
  const week = d.acts.filter((a) => a.date > addDays(today, -7)).length;
  return (
    <NowCard id="sports" title={t('now.sports.title')} sub={week ? t('now.sports.week', { count: week }) : t('now.sports.sub')}>
      {d.plan || d.live ? (
        <Act icon={<Play className="h-5 w-5 fill-current" aria-hidden />} onClick={() => (playSfx('start'), void startWorkout().then((w) => w && navigate('/sports/gym')))}>
          {d.live ? t('gym.going') : d.plan!.name}
        </Act>
      ) : (
        <Act onClick={() => void ensureGym().then((g) => navigate(`/sports/${g.id}`))}>{t('gym.build')}</Act>
      )}
      {d.sports.filter((s) => !d.plan || !isGym(s)).slice(0, 4).map((s) => (
        <Act key={s.id} soft icon={<Check className="h-5 w-5" strokeWidth={3} aria-hidden />} onClick={() => void log(s.id, s.name, last(s.id))}>
          {`${s.name}, ${last(s.id)} min`}
        </Act>
      ))}
      <QuickLine
        label={t('now.sports.add')}
        placeholder={t('now.sports.ph')}
        run={async (text) => {
          const day = saidDay(text, today);
          const lift = parseLift(day.text);
          if (lift) {
            const r = await addLifts(lift, day.date, today);
            saved(lift.map((e) => exerciseLine(e)).join(', '), r.undo, 'done');
            return true;
          }
          const q = parseSport(text, today);
          if (!q) return false;
          const s = d.sports.find((x) => fold(x.name) === fold(q.name)) ?? (await createSport({ name: q.name.slice(0, 80), kind: 'other', color: SPORT_COLORS[d.sports.length % SPORT_COLORS.length]!, notes: '' }));
          const match = !!q.score || !!q.outcome;
          const a = await saveActivity(null, { ...emptyActivityInput(s.id, match ? 'match' : 'training', q.date), durationMin: q.minutes, title: q.distance || q.title, score: q.score, outcome: q.outcome }, today);
          saved([s.name, q.score, q.distance, q.minutes ? `${q.minutes} min` : ''].filter(Boolean).join(', '), () => softDeleteActivity(a.id), 'done');
          return true;
        }}
      />
    </NowCard>
  );
}

function FocusNow() {
  const { t } = useSettings();
  const focus = useFocus();
  const navigate = useNavigate();
  const picks = useLiveQuery(() => loadFocusPicks(), []);
  const [on, setOn] = useState<string | null>(null);
  const pick = picks?.find((p) => refKeyOf(p.ref) === on);
  // Vale o que foi escolhido por último em Personalizar; o "Em quê?" daqui manda mais.
  const start = (minutes: number, mode: FocusMode = 'custom') => {
    playSfx('start');
    focus.start({ ...loadSetup(), ...(pick ? { ref: pick.ref, taskId: null, kind: ICON_KIND[pick.icon] ?? 'free' } : {}), mode, customMin: minutes });
    navigate('/focus');
  };
  if (focus.timer) return null;
  return (
    <NowCard id="focus" title={t('now.focus.title')} sub={t('now.focus.sub')}>
      {!!picks?.length && (
        <div role="group" aria-label={t('focusMore.what')} className="mb-2 flex w-full flex-wrap gap-2">
          <p className="w-full font-semibold">{t('focusMore.what')}</p>
          {picks.map((p) => {
            const Icon = ROUTE_LOOK[p.icon].icon;
            const k = refKeyOf(p.ref);
            return (
              <button key={k} type="button" aria-pressed={on === k} onClick={() => setOn(on === k ? null : k)} className={cn('inline-flex min-h-11 max-w-full items-center gap-2 rounded-xl border-2 border-white/70 px-3 font-semibold transition active:scale-95', on === k && 'bg-white text-[#211D2A]')}>
                {on === k ? <Check className="h-4 w-4 shrink-0" strokeWidth={3} aria-hidden /> : <Icon className="h-4 w-4 shrink-0" aria-hidden />}
                <span className="truncate">{p.name}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="grid w-full max-w-md grid-cols-3 gap-2 [&>button]:justify-center [&>button]:px-2">
        {[15, 25, 50].map((m) => (
          <Act key={m} soft={m !== 25} icon={<Play className="h-5 w-5 fill-current" aria-hidden />} onClick={() => start(m)}>
            {t('today.minutes', { count: m })}
          </Act>
        ))}
      </div>
      <div className="grid w-full max-w-md grid-cols-2 gap-2 [&>button]:justify-center [&>button]:px-2">
        <Act soft icon={<Coffee className="h-5 w-5" aria-hidden />} onClick={() => start(focus.config.focusMin, 'pomodoro')}>
          {t('focusMore.breaks')}
        </Act>
        <Act soft icon={<InfinityIcon className="h-5 w-5" aria-hidden />} onClick={() => start(25, 'continuous')}>
          {t('focus.modes.continuous')}
        </Act>
      </div>
      <QuickLine
        label={t('focusMore.other')}
        placeholder={t('focusMore.otherPh')}
        run={async (text) => {
          const n = minutesSaid(text) || Number(/^\s*(\d{1,3})\s*$/.exec(text)?.[1] ?? 0);
          if (n < 1 || n > 480) return false;
          start(n);
          return true;
        }}
      />
    </NowCard>
  );
}

function HabitsNow() {
  const { t } = useSettings();
  const saved = useSaved();
  const today = todayKey();
  return (
    <NowCard id="habits" title={t('now.habits.title')} sub={t('now.habits.sub')}>
      <QuickLine
        label={t('now.habits.title')}
        placeholder={t('now.habits.ph')}
        run={async (text) => {
          const q = parseHabit(text, today);
          if (!q) return false;
          const undo = await saveAct({ ...q, type: 'habit', raw: text, title: q.title.slice(0, 80), icon: 'habit' }, today);
          saved(q.title, undo);
          return true;
        }}
      />
    </NowCard>
  );
}

function GoalsNow() {
  const { t } = useSettings();
  const quick = useQuickAdd();
  return (
    <NowCard id="goals" title={t('now.goals.title')} sub={t('now.goals.sub')}>
      <Act icon={<Plus className="h-5 w-5" aria-hidden />} onClick={() => quick.open('goal')}>
        {t('now.goals.add')}
      </Act>
    </NowCard>
  );
}

function FinanceNow() {
  const { t, settings } = useSettings();
  const saved = useSaved();
  const locked = useFinanceLocked();
  const privacy = useQuickPrivacy();
  const today = todayKey();
  if (locked !== false) return null;
  return (
    <NowCard id="finance" title={t('now.finance.title')} sub={t('now.finance.sub')}>
      <QuickLine
        label={t('now.finance.title')}
        placeholder={t('now.finance.ph')}
        run={async (text) => {
          const said = saidDay(text, today);
          const hidden = privacy.hides('finance') || (await loadHideValues());
          const list = parseMonies(said.text);
          if (!list.length) return false;
          const ids: string[] = [];
          const lines: string[] = [];
          for (const m of list) {
            const name = t(`now.finance.cats.${m.category}`);
            ids.push((await saveMoney(m, name, said.date, today)).id);
            // Com os valores escondidos, o aviso também não mostra.
            const money = hidden ? '•••' : new Intl.NumberFormat(settings.locale, { style: 'currency', currency: 'BRL' }).format(m.amount);
            lines.push(`${m.kind === 'income' ? '+' : '−'}${money} · ${m.title || name}`);
          }
          saved(lines.join('; '), () => Promise.all(ids.map((id) => softDeleteBudgetEntry(id))), 'done');
          return true;
        }}
      />
    </NowCard>
  );
}

function NotesNow() {
  const { t } = useSettings();
  const saved = useSaved();
  const navigate = useNavigate();
  return (
    <NowCard id="notes" title={t('now.notes.title')} sub={t('now.notes.sub')}>
      <QuickLine
        label={t('now.notes.title')}
        placeholder={t('now.notes.ph')}
        run={async (text) => {
          // "#jogo" vira etiqueta, e não parte do título.
          const tags = extractTags(text);
          const name = cleanTitle(text) || text;
          const n = await createNote(emptyNoteInput({ title: name.slice(0, 80), tags, ...(text.length > 80 ? { blocks: [{ ...newBlock('paragraph'), text } as ReturnType<typeof newBlock>] } : {}) }));
          saved(n.title, () => softDeleteNote(n.id));
          return true;
        }}
      />
      <Act soft onClick={() => void createNote(emptyNoteInput({ mode: 'blocks', blocks: [newBlock('drawing')] })).then((n) => navigate(`/notes/${n.id}`))}>
        {t('now.notes.draw')}
      </Act>
    </NowCard>
  );
}

function LibraryNow() {
  const { t } = useSettings();
  const saved = useSaved();
  const today = todayKey();
  const d = useLiveQuery(async () => {
    const db = getDb();
    const goal = (await db.goals.filter((g) => !g.deletedAt && isOpenGoal(g) && g.route?.kind === 'book').toArray()).find((g) => currentBook(routeOf(g)));
    const item = (await db.libraryItems.filter((i) => !i.deletedAt && i.readStatus === 'reading').toArray()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    return { goal, item };
  }, []);
  if (!d) return null;
  const r = d.goal && routeOf(d.goal);
  // Sem objetivo de leitura, o livro da estante também anda por capítulo.
  const unit = d.item?.unit;
  const alone = !d.goal && d.item?.chapters && unit !== 'pages' && unit !== 'none' && (d.item.read ?? 0) < d.item.chapters ? { title: d.item.title, chapters: d.item.chapters, read: d.item.read ?? 0, unit } : undefined;
  const book = (r && currentBook(r)) ?? alone;
  return (
    <NowCard id="library" title={book ? chapterName(t, book.title, book.read + 1, book.unit) : d.item ? d.item.title : t('now.library.empty')} sub={book ? t('now.library.progress', { ...unitWords(t, book.unit), n: book.read, total: book.chapters }) : d.item ? t('now.library.reading') : t('now.library.emptySub')}>
      {book && (
        <Act
          icon={<Check className="h-5 w-5" strokeWidth={3} aria-hidden />}
          onClick={() => {
            const title = chapterName(t, book.title, book.read + 1, book.unit);
            if (!r) return void readTo(d.item!.id, book.read + 1, (x, n) => chapterName(t, x, n, book.unit)).then((undo) => saved(title, undo, 'done'));
            void completeStop({ key: `goal:${d.goal!.id}`, source: 'goal', refId: d.goal!.id, title, from: '', icon: 'book', minutes: r.minutes, at: null, approx: false, done: false, short: false }, today).then((undo) => saved(title, undo, 'done'));
          }}
        >
          {t('now.library.read', { ...unitWords(t, book.unit), n: book.read + 1 })}
        </Act>
      )}
      {(d.goal || d.item) && <OnToday tone="white" thing={d.goal ? { goalId: d.goal.id, title: book?.title ?? d.goal.name } : { title: t('onToday.book', { name: d.item!.title }), module: 'library' }} />}
      <QuickLine
        label={t('now.library.add')}
        placeholder={t('now.library.ph')}
        run={async (text) => {
          // Com o número de capítulos, vira objetivo e entra na rota; sem ele, fica só na estante.
          const q = parseQuick(text, today);
          if (q?.chapters) {
            const c = await createQuick({ ...q, kind: 'goal', icon: 'book' });
            saved(q.title, c.undo);
            return true;
          }
          const i = await createItem({ kind: 'book', title: text, author: '', url: '', folder: '', category: '', tags: [], collectionIds: [], favorite: false, readStatus: 'reading', notes: '' });
          saved(text, () => softDeleteItem(i.id));
          return true;
        }}
      />
    </NowCard>
  );
}

function InsightsNow() {
  const { t, settings } = useSettings();
  const navigate = useNavigate();
  const today = todayKey();
  const from = startOfWeek(today, settings.weekStartsOn);
  const d = useLiveQuery(async () => {
    const db = getDb();
    const [logs, focus, goals] = await Promise.all([db.routeLogs.where('date').between(from, today, true, true).filter((l) => l.kind === 'done' && !l.deletedAt).toArray(), db.focusSessions.where('date').between(from, today, true, true).filter((s) => !s.deletedAt).toArray(), db.goals.filter((g) => !g.deletedAt && isOpenGoal(g) && !g.route?.off).toArray()]);
    // "Retomar" só vale para o que já começou.
    const past = await db.routeLogs.filter((l) => l.kind === 'done' && l.source === 'goal' && !l.deletedAt).toArray();
    const touched = new Set(logs.filter((l) => l.source === 'goal').map((l) => l.refId));
    const things = (await loadHistory()).filter((h) => h.date >= from && h.date <= today).length;
    return { stops: things, min: focus.reduce((n, s) => n + s.actualMin, 0), idle: goals.map((g) => ({ g, last: past.filter((l) => l.refId === g.id).map((l) => l.date).sort().at(-1) })).filter((x) => !touched.has(x.g.id) && x.last).sort((a, b) => a.last!.localeCompare(b.last!)).map((x) => shortName(x.g.name))[0] ?? null };
  }, [from, today]);
  if (!d) return null;
  return (
    <NowCard id="insights" title={d.stops ? t('now.insights.stops', { count: d.stops }) : t('now.insights.empty')} sub={[d.min ? t('now.insights.focus', { count: d.min }) : '', d.idle ? t('now.insights.idle', { name: d.idle }) : ''].filter(Boolean).join(' ') || undefined}>
      <Act onClick={() => navigate('/')}>{t('now.insights.go')}</Act>
    </NowCard>
  );
}
