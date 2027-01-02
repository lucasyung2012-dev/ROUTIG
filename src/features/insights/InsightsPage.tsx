import { useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { ChartLine, ChevronLeft, ChevronRight, Clapperboard, PartyPopper, FileText, Settings2 } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSettings } from '@/app/SettingsProvider';
import { MODULE_COLORS } from '@/app/moduleColors';
import { MODULES as DEFS } from '@/app/modules';
import { hasFinancePin } from '@/data/financePlanRepo';
import { loadHistory } from '@/data/historyRepo';
import { loadSheets } from '@/data/journalRepo';
import { loadPrivacy } from '@/data/privacyRepo';
import { addDays, capitalizeFirst, diffDays, formatDateKey, todayKey, type DateKey, startOfWeek } from '@/domain/dates';
import { discoveries, idleGoal, timeBy } from '@/domain/discoveries';
import { FOCUS_KINDS } from '@/domain/focus';
import { glyphOf } from '@/domain/glyphs';
import { parentOf } from '@/domain/goalFamily';
import { isOpenGoal, type Goal } from '@/domain/goals';
import { matchGoal } from '@/domain/habitLink';
import type { Done } from '@/domain/history';
import { insightLines, type InsightLine } from '@/domain/insightLines';
import {
  academyInsights,
  financeInsights,
  focusInsights,
  goalsInsights,
  habitsInsights,
  languagesInsights,
  musicInsights,
  previousRange,
  projectsInsights,
  rangeFor,
  series,
  sportsInsights,
  tasksInsights,
  type PeriodKind,
  type Range,
} from '@/domain/insights';
import type { JournalSheet, JournalThing } from '@/domain/journal';
import { routeOf, shortName } from '@/domain/route';
import { isFinanceUnlocked } from '@/features/finance/FinanceLock';
import { HideButton, useHideToggle } from '@/features/finance/FinancePage';
import { Money } from '@/features/finance/financeUi';
import { HideContext } from '@/features/finance/useFinance';
import { countLogs, useGoalLogs } from '@/features/goals/GoalPace';
import { OnToday } from '@/features/now/OnToday';
import { lookFor, type Look } from '@/features/today/routeLook';
import { BackLink } from '@/ui/BackLink';
import { Button } from '@/ui/Button';
import { Columns } from '@/ui/Columns';
import { Dialog } from '@/ui/Dialog';
import { Input } from '@/ui/Field';
import { IconButton } from '@/ui/IconButton';
import { PageHeader } from '@/ui/PageHeader';
import { Segmented } from '@/ui/Segmented';
import { EmptyState, LoadingState } from '@/ui/States';
import { Surface } from '@/ui/Surface';
import { Switch } from '@/ui/Switch';
import { cn } from '@/ui/cn';
import { Discoveries, GoalRoads, HabitGrid, Section, Self, TimeBars, useDayLabel } from './parts';
import { Episodes } from './Episodes';
import { useInsightsData, type InsightsRaw } from './useInsightsData';

const MODULES = ['focus', 'habits', 'tasks', 'academy', 'languages', 'music', 'sports', 'projects', 'goals', 'finance'] as const;
type Mod = (typeof MODULES)[number];
const PREFS_KEY = 'routig.insights';

/** Tudo de um período, calculado só com o que foi registrado. */
function compute(raw: InsightsRaw, r: Range, today: DateKey, weekStartsOn: 0 | 1) {
  return {
    focus: focusInsights(raw.focus, r),
    habits: habitsInsights(raw.habits, raw.habitLogs, r, today, weekStartsOn),
    tasks: tasksInsights(raw.tasks, r),
    academy: academyInsights(raw.subjects, raw.years, raw.assessments, raw.contents, raw.studySessions, r),
    languages: languagesInsights(raw.languages, raw.languageSessions, raw.vocab, raw.grammar, raw.cardReviews, r),
    music: musicInsights(raw.instruments, raw.practice, raw.songs, raw.songChanges, r),
    sports: sportsInsights(raw.sports, raw.sportActivities, r),
    projects: projectsInsights(raw.projects, r),
    goals: goalsInsights(raw.goals, raw.goalCheckins, r),
    finance: financeInsights(raw.finAssets, raw.finTransactions, raw.finQuotes, r, raw.budgetEntries, raw.budgetCategories),
  };
}
type Computed = ReturnType<typeof compute>;

function usePrefs() {
  const [prefs, setPrefs] = useState<{ hidden: Mod[]; compare: boolean }>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as { hidden?: Mod[]; compare?: boolean };
      return { hidden: (v.hidden ?? []).filter((m) => (MODULES as readonly string[]).includes(m)), compare: v.compare ?? true };
    } catch {
      return { hidden: [], compare: true };
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* preferência só desta sessão */
    }
  }, [prefs]);
  return [prefs, setPrefs] as const;
}

/** Dias olhados para achar descobertas: uma semana só é pouco para comparar. */
const LOOK_BACK = 60;

/** Com que comparar. Período ainda no meio: o mesmo pedaço do anterior, sem passar do fim dele (30 de março contra fevereiro). */
export function pieceBefore(range: Range, today: DateKey): Range {
  const whole = previousRange(range);
  if (range.to <= today || range.from > today) return whole;
  return { from: whole.from, to: [addDays(whole.from, diffDays(today, range.from)), whole.to].sort()[0]! };
}

/** Insights: uma página só. O período em cima, o que aconteceu, por que, e o que fazer agora. `?view=focus` abre um módulo. */
export function InsightsPage() {
  const { t, settings } = useSettings();
  const raw = useInsightsData();
  const history = useLiveQuery(() => loadHistory(), []);
  const today = todayKey();
  const [params] = useSearchParams();
  const view = params.get('view');
  const [kind, setKind] = useState<PeriodKind>('week');
  const [anchor, setAnchor] = useState(today);
  const [custom, setCustom] = useState<Range>({ from: addDays(today, -29), to: today });
  const [customizing, setCustomizing] = useState(false);
  const [prefs, setPrefs] = usePrefs();
  const { hide, toggle } = useHideToggle();
  const privacy = useLiveQuery(() => loadPrivacy(), []);
  const financePin = useLiveQuery(() => hasFinancePin(), []);
  const range = kind === 'custom' ? custom : rangeFor(kind, anchor, settings.weekStartsOn);
  const prev = pieceBefore(range, today);
  const end = range.to < today ? range.to : today;
  const start = [range.from, addDays(end, 1 - LOOK_BACK)].sort()[0]!;
  const sheets = useLiveQuery(async () => (await loadSheets(Array.from({ length: Math.max(0, diffDays(end, start) + 1) }, (_, i) => addDays(start, i)), today)).days, [start, end, today]);
  const now = useMemo(() => raw && compute(raw, range, today, settings.weekStartsOn), [raw, range.from, range.to, today, settings.weekStartsOn]);
  const old = useMemo(() => raw && compute(raw, prev, today, settings.weekStartsOn), [raw, prev.from, prev.to, today, settings.weekStartsOn]);
  // Endereço antigo do Painel.
  if (params.get('tab') === 'panel') return <Navigate to="/insights" replace />;
  if (!raw || !now || !old || !history || !sheets || !privacy || financePin === undefined) return <LoadingState label={t('common.loading')} lines={6} />;

  // Sem registro desde o começo do período anterior, não há com o que comparar.
  const first = history.reduce<DateKey | null>((m, d) => (!m || d.date < m ? d.date : m), null);
  const before = prefs.compare && first !== null && first <= prev.from ? old : null;

  const shift = (n: number) => {
    if (kind === 'week') setAnchor(addDays(anchor, 7 * n));
    else if (kind === 'month') setAnchor(rangeFor('month', n > 0 ? addDays(range.to, 1) : addDays(range.from, -1), 0).from);
    else if (kind === 'year') setAnchor(`${Number(anchor.slice(0, 4)) + n}-06-15`);
  };
  const label = kind === 'week' ? `${formatDateKey(range.from, settings.locale)} – ${formatDateKey(range.to, settings.locale)}` : kind === 'month' ? capitalizeFirst(new Intl.DateTimeFormat(settings.locale, { month: 'long', year: 'numeric' }).format(new Date(`${range.from}T12:00`))) : range.from.slice(0, 4);
  // Módulos tirados do Insights pela privacidade não aparecem em lugar nenhum daqui (Parte 26.1).
  // Com PIN de Finanças e Finanças trancado nesta sessão, os números de Finanças também ficam de fora.
  const financeLocked = financePin && !isFinanceUnlocked();
  const locked = MODULES.filter((m) => privacy.insightsHidden.includes(m) || (m === 'finance' && financeLocked));
  const visible = MODULES.filter((m) => !locked.includes(m) && !prefs.hidden.includes(m));
  const open = MODULES.find((m) => m === view && !locked.includes(m));

  const period = (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <Segmented<PeriodKind> fill label={t('insights.period')} value={kind} onChange={setKind} options={(['week', 'month', 'year', 'custom'] as const).map((k) => ({ value: k, label: t(`insights.periods.${k}`) }))} />
      {kind !== 'custom' ? (
        <div className="flex items-center gap-1 max-sm:justify-between">
          <IconButton label={t('habits.prev')} icon={<ChevronLeft className="h-5 w-5" />} onClick={() => shift(-1)} />
          <span className="min-w-40 text-center font-semibold text-fg">{label}</span>
          <IconButton label={t('habits.next')} icon={<ChevronRight className="h-5 w-5" />} onClick={() => shift(1)} disabled={range.to >= today} />
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <Input aria-label={t('insights.from')} type="date" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} className="h-11 min-w-0 flex-1" />
          <span className="text-muted">–</span>
          <Input aria-label={t('insights.to')} type="date" value={custom.to} min={custom.from} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} className="h-11 min-w-0 flex-1" />
        </div>
      )}
    </div>
  );

  return (
    <HideContext.Provider value={hide}>
      <div className="flex flex-col gap-5">
        {open ? (
          <>
            <BackLink to="/insights">{t('modules.insights')}</BackLink>
            <PageHeader title={t(`modules.${open}`)} actions={open === 'finance' ? <HideButton hide={hide} toggle={toggle} /> : undefined} />
          </>
        ) : (
          <PageHeader title={t('modules.insights')} description={t('moduleSummary.insights')} icon={<ChartLine className="h-7 w-7" aria-hidden />} />
        )}
        {period}
        <div data-private="insights">{open ? <ModuleView mod={open} now={now} before={before} range={range} /> : <Overview onWeek={setAnchor} raw={raw} history={history} sheets={sheets} now={now} before={before} modules={visible} range={range} prev={prev} kind={kind} />}</div>
        {financeLocked && <p className="text-sm text-muted">{t('insights.financeLocked')}</p>}
        <p className="text-sm text-muted">{t('insights.integrity')}</p>
        {!open && (
          <Button variant="secondary" className="w-fit" icon={<Settings2 className="h-4 w-4" />} onClick={() => setCustomizing(true)}>
            {t('insights.customize')}
          </Button>
        )}
        {customizing && <CustomizeDialog compare={prefs.compare} onCompare={(compare) => setPrefs({ ...prefs, compare })} hidden={prefs.hidden} locked={locked} onChange={(hidden) => setPrefs({ ...prefs, hidden })} onClose={() => setCustomizing(false)} />}
      </div>
    </HideContext.Provider>
  );
}

/* ---------- A página ---------- */

/** Quanto mudou desde o período anterior, em palavras. Do zero não há comparação. */
function useDelta() {
  const { t, settings } = useSettings();
  return (now: number, before: number | null | undefined, unit = '') => {
    if (!before || now === before) return '';
    const d = Math.round((now - before) * 100) / 100;
    return t('insights.delta', { sign: d > 0 ? '+' : '−', n: Math.abs(d).toLocaleString(settings.locale), unit }).replace(/\s+/g, ' ').trim();
  };
}

/** De que módulo veio cada coisa feita: o que está escondido no Insights não entra na conta. */
const SOURCE_MOD: Partial<Record<string, Mod>> = { habit: 'habits', task: 'tasks', practice: 'music', sport: 'sports', language: 'languages', study: 'academy', studySession: 'academy', goal: 'goals' };
const sourceOf = (x: JournalThing) => SOURCE_MOD[(x.line ? (x.line.ref ?? '') : x.key).split(':')[0]!];

/** Um módulo numa linha: o número, o que mudou e as colunas pequenas na cor dele. Tocar abre os detalhes. */
function ModuleLine({ mod, value, unit, sub, points, range, hideBars }: { mod: Mod; value: ReactNode; unit: string; sub: string; points: Array<{ date: DateKey; value: number }>; range: Range; hideBars: boolean }) {
  const { t, settings } = useSettings();
  const Icon = DEFS[mod].icon;
  const s = series(points, range, settings.weekStartsOn);
  const top = Math.max(1, ...s.map((x) => x.value));
  return (
    <Link to={`/insights?view=${mod}`} className="flex min-h-16 items-center gap-3 py-2.5 transition active:scale-[0.99]">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: MODULE_COLORS[mod][1] }}>
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-fg">{t(`modules.${mod}`)}</span>
        <span className="block text-sm text-muted">
          <b className="font-bold tabular text-fg">{value}</b> {unit}
          {sub && `, ${sub}`}
        </span>
      </span>
      {!hideBars && (
        <span className="flex h-9 w-20 shrink-0 items-end gap-px" aria-hidden>
          {s.map((x) => (
            <span key={x.start} className={cn('min-w-0 flex-1 rounded-t-sm', !x.value && 'bg-surface-3')} style={x.value ? { height: `${Math.max(12, (x.value / top) * 100)}%`, backgroundColor: MODULE_COLORS[mod][0] } : { height: 2 }} />
          ))}
        </span>
      )}
      <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
    </Link>
  );
}

interface OverviewProps {
  onWeek: (d: DateKey) => void;
  raw: InsightsRaw;
  history: Done[];
  sheets: JournalSheet[];
  kind: PeriodKind;
  prev: Range;
  now: Computed;
  before: Computed | null;
  modules: Mod[];
  range: Range;
}
function Overview({ onWeek, raw, history, sheets, now, before, modules, range, prev, kind }: OverviewProps) {
  const { t, settings } = useSettings();
  const min = t('insights.unitMin');
  const hide = useContext(HideContext);
  const goalLogs = useGoalLogs();
  const delta = useDelta();
  const today = todayKey();
  const year = today.slice(5) <= '01-15' ? Number(today.slice(0, 4)) - 1 : Number(today.slice(0, 4));
  const label = useDayLabel(range);
  const goals = useMemo(() => raw.goals.filter((g) => !g.deletedAt), [raw.goals]);
  /** O assunto de uma coisa feita: o objetivo dela ou, sem objetivo, o tipo (leitura, jogo, celular). Comer e dormir não contam. */
  const subject = useMemo(() => {
    const seen = new Map<string, { key: string; name: string; look: Look } | null>();
    const find = (x: JournalThing) => {
      const goal = matchGoal(goals, x.title, x.icon, true);
      if (goal && modules.includes('goals')) return { key: goal.id, name: shortName(goal.name), look: lookFor(goal.name, routeOf(goal).icon) };
      const g = glyphOf(x.title, x.icon);
      const group = x.icon === 'book' ? 'book' : g?.name === 'smartphone' || g?.name === 'tablet' ? 'phone' : g?.name === 'tv' ? 'tv' : g?.group;
      if (!group || group === 'food' || group === 'sleep') return null;
      return { key: group, name: t(`insights.subjects.${group as 'book'}`), look: lookFor(x.title, x.icon) };
    };
    return (x: JournalThing) => {
      const k = `${x.icon}:${x.title}`;
      if (!seen.has(k)) seen.set(k, find(x));
      return seen.get(k)!;
    };
  }, [goals, modules, t]);
  const allowed = useMemo(() => {
    const ok = (x: JournalThing) => !sourceOf(x) || modules.includes(sourceOf(x)!);
    return sheets.map((d) => ({ ...d, things: d.things.filter(ok) }));
  }, [sheets, modules]);
  // Hoje ainda não acabou: não entra na comparação entre dias.
  const found = useMemo(() => discoveries(allowed.filter((d) => d.date < today), (x) => subject(x)?.name ?? null), [allowed, subject, today]);
  if (!modules.length)
    return (
      <Surface tone="flat">
        <EmptyState title={t('insights.allHidden')} />
      </Surface>
    );

  // A mesma conta da Semana e dos filmes.
  const inside = (r: Range) => history.filter((d) => d.date >= r.from && d.date <= r.to && (!SOURCE_MOD[d.source] || modules.includes(SOURCE_MOD[d.source]!)));
  const list = inside(range);
  // Antes do primeiro registro não há dia vazio.
  const first = history.reduce<DateKey | null>((m, d) => (!m || d.date < m ? d.date : m), null);
  const than = t(`insightLines.${range.to > today ? 'soFar' : 'than'}.${kind === 'week' || kind === 'month' ? kind : 'other'}`);
  const say = (l: InsightLine) => {
    if (l.k === 'top' || l.k === 'left') return t(`insightLines.${l.k}`, { title: l.title, count: l.count, than });
    if (l.k === 'more' || l.k === 'less') return t(`insightLines.${l.k}`, { count: l.count, diff: l.diff, than });
    if (l.k === 'days') return t('insightLines.days', { count: l.count, of: l.of });
    return t(`insightLines.${l.k}`, { count: l.count, than });
  };
  const lines = insightLines(list, before ? inside(prev) : null, { from: first && first > range.from ? first : range.from, to: range.to }, today);

  const mine = allowed.filter((d) => d.date >= range.from && d.date <= range.to);
  const names = new Map(mine.flatMap((d) => d.things.flatMap((x) => (x.done && subject(x) ? [[subject(x)!.key, subject(x)!] as const] : []))));
  const time = timeBy(mine, (x) => (x.done ? (subject(x)?.key ?? null) : null), 10).map((r) => ({ ...r, name: names.get(r.key)?.name ?? t('insights.others'), look: names.get(r.key)?.look ?? null }));

  const logsOf = (g: Goal) => countLogs(g, goals, goalLogs ?? []);
  const active = goals.filter((g) => isOpenGoal(g) && g.status !== 'paused' && !routeOf(g).off && !parentOf(g, goals));
  const idle = range.to >= today && modules.includes('goals') && goalLogs ? idleGoal(active, (g) => logsOf(g).map((l) => l.date).sort().at(-1), today) : null;

  const sum = (p: Array<{ value: number }>) => Math.round(p.reduce((n, x) => n + x.value, 0));
  const c = (k: 'sessions' | 'words' | 'days' | 'graded' | 'created', count: number) => (count ? t(`insights.sub.${k}`, { count }) : '');
  // Hábitos e objetivos já têm o desenho deles em cima.
  const rest = modules.filter((m) => m !== 'habits' && m !== 'goals');
  const used = (m: Mod) => (m === 'goals' ? list.some((d) => d.source === 'goal') : sum(now[m].points) > 0 || (m === 'academy' && now.academy.assessments > 0) || (m === 'finance' && now.finance.earned > 0));
  const line = (m: Exclude<Mod, 'goals'>) => {
    const points = now[m].points;
    const common = { mod: m, range, points };
    const total = sum(points);
    if (m === 'finance') return <ModuleLine {...common} hideBars={hide || !total} value={<Money value={now.finance.spent} currency="BRL" />} unit={t('insights.spent').toLowerCase()} sub="" />;
    if (m === 'academy' && !total) return <ModuleLine {...common} hideBars value={now.academy.assessments} unit={c('graded', now.academy.assessments).replace(/^\d+ /, '')} sub="" />;
    const inMinutes = m === 'focus' || m === 'academy' || m === 'languages' || m === 'music';
    const was = before ? sum(before[m].points) : null;
    return <ModuleLine {...common} hideBars={false} value={total.toLocaleString(settings.locale)} unit={inMinutes ? min : t(`insights.did.${m as 'tasks'}`)} sub={delta(total, was, inMinutes ? min : '')} />;
  };
  const shown = rest.filter(used);
  const empty = modules.filter((m) => !used(m) && !(m === 'habits' && now.habits.rows.some((r) => r.consistency.total)) && !(m === 'goals' && active.length));
  const habitRows = modules.includes('habits') ? now.habits.rows.filter((r) => !r.habit.archived && (r.consistency.total > 0 || r.logs > 0)) : [];

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-x-12">
      {kind === 'week' && <Episodes history={history.filter((d) => !SOURCE_MOD[d.source] || modules.includes(SOURCE_MOD[d.source]!))} week={startOfWeek(range.from, 1)} onWeek={onWeek} />}
      <section className="on-grid rounded-3xl p-5 text-white lg:col-span-2" style={{ backgroundColor: MODULE_COLORS.insights[1] }}>
        {lines.length ? (
          <>
            {lines.map((l, i) => (i ? <p key={l.k} className="mt-2 text-pretty text-lg leading-snug">{say(l)}</p> : <h2 key={l.k} className="text-balance font-display text-2xl font-bold leading-tight">{say(l)}</h2>))}
            <Columns white className="mt-4 h-36" color="#fff" format={(v) => v.toLocaleString(settings.locale)} items={series(list.map((d) => ({ date: d.date, value: 1 })), range, settings.weekStartsOn).map((x, i) => ({ key: x.start, value: x.value, label: label(x.start, i), full: formatDateKey(x.start, settings.locale), now: x.start === today }))} />
          </>
        ) : (
          <h2 className="font-display text-2xl font-bold leading-tight">{t(kind === 'week' && range.to >= today ? 'insights.weekStarts' : 'insights.noneInPeriod')}</h2>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <Link to="/insights/weekly?dia=hoje" className="inline-flex h-12 items-center gap-2 rounded-xl bg-white px-5 font-bold text-[#23233a]">
            <FileText className="h-5 w-5" aria-hidden />
            {t('weeklyReport.reports')}
          </Link>
          <Link to={`/film/year/${year}`} className="inline-flex h-12 items-center gap-2 rounded-xl bg-black/25 px-5 font-bold">
            <PartyPopper className="h-5 w-5" aria-hidden />
            {t('film.year.title', { year })}
          </Link>
          {lines.length > 0 && (
            <Link to={`/film/range/${range.from}_${range.to}`} className="inline-flex h-12 items-center gap-2 rounded-xl bg-black/25 px-5 font-bold">
              <Clapperboard className="h-5 w-5" aria-hidden />
              {t('film.watch')}
            </Link>
          )}
        </div>
      </section>

      <Discoveries list={found} days={allowed.filter((d) => first && d.date >= first && d.date < today).length} />
      <TimeBars rows={time} />
      {modules.includes('goals') && goalLogs && <GoalRoads goals={active} logsOf={logsOf} checkins={raw.goalCheckins.filter((x) => !x.deletedAt)} lookOf={(g) => lookFor(g.name, routeOf(g).icon)} range={range} />}
      <HabitGrid rows={habitRows} logs={raw.habitLogs} range={range} />
      <div className="empty:hidden lg:col-span-2">
        <Self days={sheets.filter((d) => d.date >= range.from && d.date <= range.to)} range={range} />
      </div>
      {shown.length > 0 && (
        <Section title={t('insights.byModule')}>
          <ul className="flex flex-col divide-y divide-line/60">
            {shown.map((m) => (
              <li key={m}>{line(m as Exclude<Mod, 'goals'>)}</li>
            ))}
          </ul>
        </Section>
      )}
      {idle && (
        <Section title={t('insights.nextTitle')}>
          <p className="text-pretty text-lg leading-snug text-fg">{t('insights.idle', { name: shortName(idle.goal.name), count: idle.days })}</p>
          <OnToday thing={{ goalId: idle.goal.id, title: shortName(idle.goal.name) }} />
        </Section>
      )}
      {empty.length > 0 && (
        <section className="lg:col-span-2">
          <h2 className="font-semibold text-fg">{t(list.length ? 'insights.quiet' : 'insights.startHere')}</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {empty.map((m) => {
              const Icon = DEFS[m].icon;
              return (
                <li key={m}>
                  <Link to={DEFS[m].path} className="flex h-12 items-center gap-2 rounded-2xl bg-surface-2 pl-2 pr-4 font-medium text-fg transition active:scale-95">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl text-white" style={{ background: MODULE_COLORS[m][1] }}>
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
                    {t(`modules.${m}`)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

/* ---------- Análise por módulo ---------- */

function Bars({ points, range, color = MODULE_COLORS.focus[0], className }: { points: Array<{ date: DateKey; value: number }>; range: Range; color?: string; className?: string }) {
  const { settings, t } = useSettings();
  const s = series(points, range, settings.weekStartsOn);
  const today = todayKey();
  const label = useDayLabel(range);
  if (s.every((x) => x.value === 0)) return <p className="text-sm text-muted">{t('insights.noneInPeriod')}</p>;
  return <Columns className={className ?? 'h-44'} color={color} format={(v) => Math.round(v).toLocaleString(settings.locale)} items={s.map((x, i) => ({ key: x.start, value: x.value, label: label(x.start, i), full: formatDateKey(x.start, settings.locale), now: x.start === today }))} />;
}

function Row({ label, value, sub }: { label: ReactNode; value: ReactNode; sub?: ReactNode }) {
  return (
    <li className="flex items-baseline gap-3 py-1.5 text-sm">
      <span className="min-w-0 flex-1 truncate text-fg">{label}</span>
      {sub && <span className="text-xs text-muted">{sub}</span>}
      <span className="tabular font-medium text-fg">{value}</span>
    </li>
  );
}

function ModuleView({ mod, now, before: old, range }: { mod: Mod; now: Computed; before: Computed | null; range: Range }) {
  const { t, settings } = useSettings();
  const has = now[mod].has;
  // Nada no período anterior: sem "antes: 0".
  const before = old && mod !== 'goals' && old[mod].points.some((p) => p.value > 0) ? old : null;
  const chartPoints: Partial<Record<Mod, Array<{ date: DateKey; value: number }>>> = {
    focus: now.focus.points,
    habits: now.habits.points,
    tasks: now.tasks.points,
    academy: now.academy.points,
    languages: now.languages.points,
    music: now.music.points,
    sports: now.sports.points,
    projects: now.projects.points,
  };
  return (
    <div className="flex flex-col gap-4">
      {!has ? (
        <Surface tone="flat">
          <EmptyState title={t('insights.noData')} />
        </Surface>
      ) : (
        <>
          {chartPoints[mod] && (
            <Surface className="flex flex-col gap-2">
              <h3 className="font-semibold text-fg">{t(`insights.chartTitle.${mod as 'focus'}`)}</h3>
              <Bars points={chartPoints[mod]!} range={range} color={MODULE_COLORS[mod][0]} />
            </Surface>
          )}
          <Surface className="flex flex-col gap-1">
            <h3 className="font-semibold text-fg">{t('insights.details')}</h3>
            <ul className="flex flex-col divide-y divide-line/60">
              {mod === 'focus' &&
                FOCUS_KINDS.filter((k) => now.focus.byKind[k] > 0).map((k) => <Row key={k} label={t(`focus.kinds.${k}`)} value={t('focus.min', { min: now.focus.byKind[k] })} sub={before ? t('insights.before', { v: t('focus.min', { min: before.focus.byKind[k] }) }) : undefined} />)}
              {mod === 'habits' && now.habits.rows.map((r) => <Row key={r.habit.id} label={r.habit.name} value={r.consistency.total ? t('habits.ratio', { met: r.consistency.met, total: r.consistency.total }) : '—'} sub={r.habit.method === 'check' || r.habit.method === 'scale' || !r.total ? undefined : t('insights.logsAndTotal', { logs: r.logs, total: r.total })} />)}
              {mod === 'tasks' && (
                <>
                  <Row label={t('insights.tasksDone')} value={now.tasks.completed} sub={before ? t('insights.before', { v: before.tasks.completed }) : undefined} />
                  <Row label={t('insights.tasksCreated')} value={now.tasks.created} sub={before ? t('insights.before', { v: before.tasks.created }) : undefined} />
                </>
              )}
              {mod === 'academy' && (
                <>
                  {now.academy.bySubject.map((s) => (
                    <Row key={s.subject.id} label={s.subject.name} value={s.average === null ? '—' : t('insights.avgOf', { avg: s.average.toLocaleString(settings.locale), scale: s.scale })} sub={t('insights.subjectSub', { n: s.grades.length, mastery: s.withMastery ? `${s.withMastery}/${s.contents}` : '—' })} />
                  ))}
                  <Row label={t('insights.studyMinutes')} value={now.academy.studyMinutes} sub={t('insights.sessionsN', { count: now.academy.studySessions })} />
                  <li className="pt-2 text-xs text-muted">{t('insights.academyNote')}</li>
                </>
              )}
              {mod === 'languages' && now.languages.rows.map((r) => <Row key={r.language.id} label={r.language.name} value={t('focus.min', { min: r.minutes })} sub={t('insights.langSub', { sessions: r.sessions, words: r.words, newWords: r.newWords })} />)}
              {mod === 'music' && (
                <>
                  <Row label={t('insights.practiceMinutes')} value={now.music.minutes} sub={t('insights.sessionsN', { count: now.music.sessions })} />
                  <Row label={t('insights.repertoire')} value={now.music.repertoire.total} sub={t('insights.repertoireSub', { mastered: now.music.repertoire.mastered, learning: now.music.repertoire.learning })} />
                  <Row label={t('insights.songsMastered')} value={now.music.masteredInPeriod} />
                </>
              )}
              {mod === 'sports' && (
                <>
                  <Row label={t('insights.trainings')} value={now.sports.trainings} />
                  <Row label={t('insights.games')} value={now.sports.games} sub={t('insights.record', { ...now.sports.record })} />
                  <Row label={t('insights.activeDays')} value={now.sports.activeDays} />
                  <Row label={t('insights.minutesLogged')} value={now.sports.minutes} />
                </>
              )}
              {mod === 'projects' && (now.projects.milestones.length ? now.projects.milestones.map((m, i) => <Row key={i} label={m.title} value={formatDateKey(m.date, settings.locale)} sub={m.project.name} />) : <li className="py-2 text-sm text-muted">{t('insights.noneInPeriod')}</li>)}
              {mod === 'goals' && (
                <>
                  {now.goals.done.map((g) => <Row key={g.id} label={g.name} value={t('goals.statuses.done')} />)}
                  {now.goals.checkins > 0 && <Row label={t('insights.checkins')} value={now.goals.checkins} />}
                  {now.goals.milestones > 0 && <Row label={t('insights.goalMilestones')} value={now.goals.milestones} />}
                </>
              )}
              {mod === 'finance' &&
                now.finance.byCurrency.map((c) => (
                  <li key={c.currency} className="flex flex-col gap-1 py-2 text-sm">
                    <span className="font-semibold text-fg">{c.currency}</span>
                    <span className="text-fg">
                      {t('finance.invested')}: <Money value={c.invested} currency={c.currency} />
                    </span>
                    <span className="text-fg">
                      {t('finance.currentValue')}: <Money value={c.quoted ? c.value : null} currency={c.currency} /> <span className="text-xs text-muted">{t('finance.partialValue', { n: c.quoted, total: c.held })}</span>
                    </span>
                    <span className="text-fg">
                      {t('insights.incomeIn')} <Money value={c.income} currency={c.currency} />
                    </span>
                  </li>
                ))}
            </ul>
          </Surface>
        </>
      )}
      <Link to={DEFS[mod].path} className="inline-flex min-h-11 w-fit items-center gap-1 font-semibold text-accent">
        {t('insights.openModule')}
        <ChevronRight className="h-4 w-4" aria-hidden />
      </Link>
    </div>
  );
}

/* ---------- Cartões personalizáveis (Parte 19.4) ---------- */

function CustomizeDialog({ compare, onCompare, hidden, locked, onChange, onClose }: { compare: boolean; onCompare: (v: boolean) => void; hidden: Mod[]; locked: Mod[]; onChange: (h: Mod[]) => void; onClose: () => void }) {
  const { t } = useSettings();
  return (
    <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t('insights.customize')} description={t('insights.customizeHint')} footer={<Button onClick={onClose}>{t('common.done')}</Button>}>
      <div className="mb-3 border-b border-line pb-3">
        <Switch label={t('insights.compare')} checked={compare} onChange={onCompare} />
      </div>
      <ul className="flex flex-col gap-2">
        {MODULES.map((m) => (
          <li key={m}>
            <Switch label={t(`modules.${m}`)} hint={locked.includes(m) ? t('insights.privateNote') : undefined} checked={!hidden.includes(m) && !locked.includes(m)} disabled={locked.includes(m)} onChange={(on) => onChange(on ? hidden.filter((x) => x !== m) : [...hidden, m])} />
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
