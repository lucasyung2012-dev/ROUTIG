import { useState } from 'react';
import { BookOpen, Flag, Plus, Repeat, TrendingUp, X } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { useSettings } from '@/app/SettingsProvider';
import { addCheckin, createGoal, GoalRuleError, updateGoal, setGoalParent } from '@/data/goalsRepo';
import { getDb } from '@/data/db';
import { todayKey } from '@/domain/dates';
import { goalsOf } from '@/domain/habitLink';
import type { EntityRef } from '@/domain/entity';
import {
  emptyGoalInput,
  goalInputOf,
  goalProgress,
  type Goal,
  type GoalCheckin,
  type GoalInput,
  type GoalStatus,
  isOpenGoal,
} from '@/domain/goals';
import { areaFor, bookTitle, GOAL_WAYS, guessWay, kindFor, readTarget, typeFor, wayOf, type GoalWay } from '@/domain/goalWay';
import { currentBook, routeOf, type RouteBook } from '@/domain/route';
import { setGoalRoute } from '@/data/routeRepo';
import { childrenOf, shareDays } from '@/domain/goalFamily';
import { PartOf } from './PartOf';
import { newId } from '@/domain/ids';
import { Badge, type BadgeTone } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Field, Input, Select, Textarea } from '@/ui/Field';
import { IconButton } from '@/ui/IconButton';
import { Stepper } from '@/ui/Stepper';
import { Surface } from '@/ui/Surface';
import { useToast } from '@/ui/toast';
import { cn } from '@/ui/cn';
import { useGoals } from './useGoals';

export const STATUS_TONE: Record<GoalStatus, BadgeTone> = { idea: 'neutral', planned: 'info', active: 'accent', paused: 'warning', done: 'success', cancelled: 'neutral', archived: 'neutral' };

export function StatusBadge({ status }: { status: GoalStatus }) {
  const { t } = useSettings();
  return <Badge tone={STATUS_TONE[status]}>{t(`goals.statuses.${status}`)}</Badge>;
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toLocaleString(undefined, { maximumFractionDigits: 2 }));

function Bar({ percent, className }: { percent: number; className?: string }) {
  return (
    <span className={cn('block h-2 overflow-hidden rounded-full bg-surface-3', className)} aria-hidden>
      <span className="block h-full rounded-full bg-brand" style={{ width: `${percent}%` }} />
    </span>
  );
}

/** O progresso de verdade de cada tipo. Qualitativo não ganha porcentagem (Parte 15.3). */
export function GoalProgressView({ goal, checkins, compact = false }: { goal: Goal; checkins: GoalCheckin[]; compact?: boolean }) {
  const { t } = useSettings();
  const p = goalProgress(goal, checkins);
  if (p.kind === 'none') return compact ? <span className="text-xs text-muted">{t('goals.progress.qualitative')}</span> : <p className="text-sm text-muted">{t('goals.progress.qualitativeHint')}</p>;
  if (p.kind === 'stages')
    return p.total === 0 ? (
      <span className="text-xs text-muted">{t('goals.progress.noStages')}</span>
    ) : (
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted">{t('goals.progress.stages', { done: p.done, total: p.total })}</span>
          <span className="font-medium tabular text-fg">{p.percent}%</span>
        </div>
        <Bar percent={p.percent ?? 0} />
      </div>
    );
  if (p.kind === 'level')
    return (
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-1" role="img" aria-label={t('goals.progress.levelAria', { current: p.current ?? '—', target: p.target ?? '—', max: p.max })}>
          {Array.from({ length: p.max }, (_, i) => i + 1).map((n) => (
            <span key={n} className={cn('h-2 flex-1 rounded-full', p.current !== null && n <= p.current ? 'bg-brand' : 'bg-surface-3', p.target === n && 'ring-2 ring-accent ring-offset-1 ring-offset-surface')} />
          ))}
        </div>
        <span className="text-xs text-muted">{p.current === null ? t('goals.progress.noLevel') : t('goals.progress.level', { current: p.current, max: p.max })}{p.target !== null && ` · ${t('goals.progress.levelTarget', { target: p.target })}`}</span>
      </div>
    );
  return (
    <div className="flex flex-col gap-2">
      {compact ? (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-xs">
            <span className="truncate text-muted">{p.parts.length === 1 ? `${fmt(p.parts[0]!.current)} / ${fmt(p.parts[0]!.indicator.target)} ${p.parts[0]!.indicator.unit}` : t('goals.progress.indicators', { count: p.parts.length })}</span>
            <span className="font-medium tabular text-fg">{p.percent}%</span>
          </div>
          <Bar percent={p.percent} />
        </div>
      ) : (
        p.parts.map(({ indicator, current, percent }) => (
          <div key={indicator.id} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="font-medium text-fg">{indicator.name}</span>
              <span className="tabular text-muted">
                {t('goals.progress.indicator', { start: fmt(indicator.start), current: fmt(current), target: fmt(indicator.target), unit: indicator.unit })} · <span className="font-medium text-fg">{percent}%</span>
              </span>
            </div>
            <Bar percent={percent} />
          </div>
        ))
      )}
    </div>
  );
}

/* ---------- Criar e editar ---------- */

const WAY_ICON = { week: Repeat, end: Flag, book: BookOpen, number: TrendingUp } as const;

/** Uma pergunta só: como você avança? O tipo, a área e a rota o app resolve. */
export function GoalDialog({ goal, preset, refs, parentId, onClose, onSaved }: { goal?: Goal; parentId?: string; preset?: Partial<GoalInput>; refs?: EntityRef[]; onClose: () => void; onSaved?: (g: Goal) => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const [input, setInput] = useState<GoalInput>(() => (goal ? goalInputOf(goal) : emptyGoalInput({ status: 'active', ...preset })));
  const set = (p: Partial<GoalInput>) => setInput((i) => ({ ...i, ...p }));
  const [chosen, setChosen] = useState<GoalWay | null>(() => (goal ? wayOf(goal) : preset?.type === 'measurable' ? 'number' : null));
  const way = chosen ?? guessWay(input.name);
  const first = goal && routeOf(goal);
  const { goals: all } = useGoals();
  const [upId, setUpId] = useState<string | null>(goal?.parentId ?? parentId ?? null);
  // Quem já tem objetivos dentro não entra em outro.
  const uppers = goal && childrenOf(goal.id, all).length ? [] : all.filter((g) => g.id !== goal?.id && !g.parentId && (isOpenGoal(g) || g.id === upId));
  const up = uppers.find((g) => g.id === upId);
  const [days, setPerWeek] = useState<number | null>(first?.perWeek ?? null);
  const perWeek = days ?? (up ? shareDays(routeOf(up).perWeek) : 3);
  const [minutes, setMinutes] = useState(first?.minutes ?? 25);
  const [book, setBook] = useState<RouteBook>(() => (first && currentBook(first)) ?? first?.books[0] ?? { title: '', chapters: 20, read: 0 });
  const [msTitle, setMsTitle] = useState('');
  // Os números saem do nome ("ler 12 livros") até a pessoa mexer neles.
  const read = readTarget(input.name);
  const indicators = input.indicators.length || way !== 'number' ? input.indicators : [{ id: 'novo', name: input.name.trim(), unit: read?.unit ?? '', start: 0, target: read?.target ?? 10 }];
  const setInd = (id: string, p: Partial<GoalInput['indicators'][number]>) => set({ indicators: indicators.map((i) => (i.id === id ? { ...i, ...p } : i)) });

  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const milestones = msTitle.trim() && way === 'end' ? [...input.milestones, milestone(msTitle)] : input.milestones;
      const data: GoalInput = {
        ...input,
        milestones,
        type: typeFor(way, input.type),
        area: goal || preset?.area ? input.area : areaFor(input.name),
        indicators: indicators.map((i) => ({ ...i, id: i.id === 'novo' ? newId('ind') : i.id, name: i.name.trim() || input.name.trim().slice(0, 120) })),
      };
      const g = goal ? await updateGoal(goal.id, data) : await createGoal(data, refs ?? []);
      const base = routeOf(g);
      const books = way !== 'book' ? base.books : base.books.length ? base.books.map((b) => (b === (currentBook(base) ?? base.books[0]) ? { ...book, read: Math.min(book.read, book.chapters) } : b)) : [{ ...book, title: book.title || bookTitle(g.name), read: Math.min(book.read, book.chapters) }];
      await setGoalParent(g.id, up?.id ?? null);
      await setGoalRoute(g.id, { ...base, kind: kindFor(way), perWeek, minutes, books });
      toast.show(goal ? t('goals.saved') : t('goals.created'));
      onSaved?.(g);
      onClose();
    } catch (e) {
      toast.show(e instanceof GoalRuleError && e.code === 'duplicate' ? t('goals.errors.duplicate') : t('goals.errors.invalid'), 'error');
    } finally {
      setSaving(false);
    }
  };
  const milestone = (title: string) => ({ id: newId('ms'), title: title.trim(), date: null, done: false, doneAt: null });
  const addMs = () => {
    if (!msTitle.trim()) return;
    set({ milestones: [...input.milestones, milestone(msTitle)] });
    setMsTitle('');
  };

  return (
    <Dialog
      open
      form
      module="goals"
      onClose={onClose}
      closeLabel={t('common.close')}
      title={goal ? t('goals.edit') : t('goals.new')}
      footer={
        <Button variant="primary" loading={saving} disabled={!input.name.trim()} onClick={() => void save()} className="w-full">
          {t('common.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-6">
        <div className="title-field">
          <Field label={t('goals.fields.name')}>{(id) => <Input id={id} autoFocus={!goal} value={input.name} maxLength={160} placeholder={t('goals.namePlaceholder')} onChange={(e) => set({ name: e.target.value })} />}</Field>
        </div>

        <section className="flex flex-col gap-3">
          <h3 className="font-semibold text-fg">{t('goals.wayTitle')}</h3>
          <div role="radiogroup" aria-label={t('goals.wayTitle')} className="grid grid-cols-2 gap-2">
            {GOAL_WAYS.map((w) => {
              const Icon = WAY_ICON[w];
              return (
                <button
                  key={w}
                  type="button"
                  role="radio"
                  aria-checked={way === w}
                  aria-label={t(`goals.ways.${w}`)}
                  onClick={() => setChosen(w)}
                  className={cn('flex flex-col items-start gap-1 rounded-3xl p-4 text-left ring-1 ring-inset transition active:scale-95', way === w ? 'bg-accent text-white ring-transparent' : 'bg-surface-2 text-fg ring-line')}
                >
                  <Icon className="h-6 w-6" aria-hidden />
                  <span className="font-semibold leading-tight">{t(`goals.ways.${w}`)}</span>
                  <span className={cn('text-sm leading-snug', way === w ? 'text-white/90' : 'text-muted')}>{t(`goals.wayHints.${w}`)}</span>
                </button>
              );
            })}
          </div>
        </section>

        {way === 'end' && (
          <section className="flex flex-col gap-2">
            <h3 className="font-semibold text-fg">{t('goals.fields.stages')}</h3>
            {input.milestones.map((m) => (
              <div key={m.id} className="flex items-center gap-2">
                <Input aria-label={t('goals.fields.milestoneTitle')} value={m.title} maxLength={200} onChange={(e) => set({ milestones: input.milestones.map((x) => (x.id === m.id ? { ...x, title: e.target.value } : x)) })} />
                <IconButton label={t('goals.removeStage', { name: m.title })} icon={<X className="h-4 w-4" />} onClick={() => set({ milestones: input.milestones.filter((x) => x.id !== m.id) })} />
              </div>
            ))}
            <div className="flex items-center gap-2">
              <Input aria-label={t('goals.newStage')} value={msTitle} maxLength={200} placeholder={t('goals.milestonePlaceholder')} onChange={(e) => setMsTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addMs())} />
              <IconButton label={t('goals.addMilestone')} icon={<Plus className="h-5 w-5" />} disabled={!msTitle.trim()} onClick={addMs} />
            </div>
          </section>
        )}
        {way === 'book' && (
          <section className="flex flex-col gap-3">
            <Field label={t('today.goal.bookName')}>{(id) => <Input id={id} value={book.title} maxLength={160} placeholder={input.name ? bookTitle(input.name) : ''} onChange={(e) => setBook({ ...book, title: e.target.value })} />}</Field>
            <Stepper label={t(`bookUnits.${book.unit ?? 'chapters'}.name`)} value={book.chapters} min={1} max={300} onChange={(chapters) => setBook({ ...book, chapters })} />
            <Stepper label={t('today.goal.read')} value={Math.min(book.read, book.chapters)} min={0} max={book.chapters} onChange={(v) => setBook({ ...book, read: v })} />
          </section>
        )}
        {way === 'number' &&
          indicators.map((ind) => (
            <section key={ind.id} className="grid grid-cols-2 gap-3">
              {indicators.length > 1 && <Field label={t('goals.fields.indicator')}>{(id) => <Input id={id} value={ind.name} maxLength={120} onChange={(e) => setInd(ind.id, { name: e.target.value })} />}</Field>}
              <Field label={t('goals.fields.start')}>{(id) => <Input id={id} type="number" inputMode="decimal" step="any" value={ind.start} onChange={(e) => setInd(ind.id, { start: Number(e.target.value) })} />}</Field>
              <Field label={t('goals.fields.target')}>{(id) => <Input id={id} type="number" inputMode="decimal" step="any" value={ind.target} onChange={(e) => setInd(ind.id, { target: Number(e.target.value) })} />}</Field>
              <Field label={t('goals.fields.unit')} optionalLabel={t('common.optional')}>{(id) => <Input id={id} value={ind.unit} maxLength={30} placeholder={t('goals.unitPlaceholder')} onChange={(e) => setInd(ind.id, { unit: e.target.value })} />}</Field>
            </section>
          ))}

        <Stepper label={t('today.goal.perWeek')} value={perWeek} min={1} max={7} onChange={setPerWeek} />
        <Stepper label={t('today.goal.minutes')} value={minutes} min={5} max={180} step={5} onChange={setMinutes} />
        {uppers.length > 0 && <PartOf goals={uppers} value={up?.id ?? null} onPick={setUpId} />}
        <Field label={t('goals.fields.deadline')} optionalLabel={t('common.optional')}>
          {(id) => <Input id={id} type="date" value={input.deadline ?? ''} onChange={(e) => set({ deadline: e.target.value || null })} />}
        </Field>
        <Field label={t('goals.fields.description')} optionalLabel={t('common.optional')}>
          {(id) => <Textarea id={id} rows={2} maxLength={4000} value={input.description} placeholder={t('goals.descriptionPlaceholder')} onChange={(e) => set({ description: e.target.value })} />}
        </Field>
        {goal?.notes && <Field label={t('goals.fields.notes')}>{(id) => <Textarea id={id} rows={3} maxLength={20000} value={input.notes} onChange={(e) => set({ notes: e.target.value })} />}</Field>}
      </div>
    </Dialog>
  );
}

/* ---------- Acompanhamento ---------- */

export function CheckinDialog({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const today = todayKey();
  const [date, setDate] = useState(today);
  const [indicatorId, setIndicatorId] = useState<string | null>(goal.type === 'measurable' ? (goal.indicators[0]?.id ?? null) : null);
  const [value, setValue] = useState('');
  const [level, setLevel] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const v = indicatorId && value.trim() ? Number(value) : null;
      await addCheckin(goal.id, { date, indicatorId: v === null ? null : indicatorId, value: v, level, note });
      toast.show(t('goals.checkinSaved'));
      onClose();
    } catch (e) {
      toast.show(e instanceof GoalRuleError && e.code === 'future' ? t('goals.errors.future') : t('goals.errors.checkin'), 'error');
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t('goals.checkinTitle')}
      description={goal.name}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" loading={saving} onClick={() => void save()}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t('goals.fields.date')}>{(id) => <Input id={id} type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />}</Field>
        {goal.type === 'measurable' && goal.indicators.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {goal.indicators.length > 1 && (
              <Field label={t('goals.fields.indicator')}>
                {(id) => (
                  <Select id={id} value={indicatorId ?? ''} onChange={(e) => setIndicatorId(e.target.value)}>
                    {goal.indicators.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
            <Field label={t('goals.fields.currentValue', { unit: goal.indicators.find((i) => i.id === indicatorId)?.unit ?? '' })}>
              {(id, d) => <Input id={id} aria-describedby={d} type="number" inputMode="decimal" step="any" value={value} onChange={(e) => setValue(e.target.value)} />}
            </Field>
          </div>
        )}
        {goal.type === 'skill' && (
          <Field label={t('goals.fields.level')}>
            {() => (
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: goal.levelMax }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={level === n}
                    className={cn('h-11 min-w-11 rounded-xl px-3 font-semibold ring-1 ring-inset transition', level === n ? 'bg-brand text-white ring-transparent' : 'bg-surface-2 text-fg ring-line hover:bg-surface-3')}
                    onClick={() => setLevel(level === n ? null : n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            )}
          </Field>
        )}
        <Field label={goal.type === 'qualitative' || goal.type === 'stages' ? t('goals.fields.reflection') : t('goals.fields.note')} optionalLabel={goal.type === 'qualitative' || goal.type === 'stages' ? undefined : t('common.optional')}>
          {(id) => <Textarea id={id} rows={4} maxLength={4000} value={note} placeholder={t('goals.reflectionPlaceholder')} onChange={(e) => setNote(e.target.value)} />}
        </Field>
      </div>
    </Dialog>
  );
}

/* ---------- Objetivos ligados (do outro lado da ligação) ---------- */

/** Mostra os objetivos que ligam este registro e cria um já ligado. A ligação mora só no objetivo. */
/** `notes`: objetivos escritos só como texto, que podem virar um objetivo de verdade. */
export function LinkedGoals({ refType, refId, preset, notes = [], onNoteGone }: { refType: string; refId: string; preset?: Partial<GoalInput>; notes?: string[]; onNoteGone?: (note: string) => Promise<unknown> }) {
  const { t } = useSettings();
  const data = useGoals();
  const [creating, setCreating] = useState(false);
  const [from, setFrom] = useState<string | null>(null);
  const byName = useLiveQuery(async () => (refType === 'habit' ? await getDb().habits.get(refId) : undefined), [refType, refId]);
  const linked = data.goalsLinkedTo(refType, refId);
  const goals = byName ? [...linked, ...goalsOf(byName, data.goals).map((g) => data.byId.get(g.id)!).filter((g) => g && !linked.includes(g))] : linked;
  return (
    <Surface className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-fg">{t('goals.linkedTitle')}</h2>
        <Button size="sm" variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>
          {t('goals.newLinked')}
        </Button>
      </div>
      {notes.length > 0 && (
        <ul className="flex flex-col">
          {notes.map((n) => (
            <li key={n} className="flex min-h-12 items-center gap-2">
              <span className="min-w-0 flex-1 text-fg">{n}</span>
              <Button size="sm" variant="secondary" onClick={() => setFrom(n)}>
                {t('goals.promote')}
              </Button>
              <IconButton label={t('languages.removeGoal')} icon={<X className="h-4 w-4" />} onClick={() => void onNoteGone?.(n)} />
            </li>
          ))}
        </ul>
      )}
      {goals.length === 0 ? (
        notes.length === 0 && <p className="text-sm text-muted">{t('goals.noLinkedGoals')}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {goals.map((g) => (
            <li key={g.id}>
              <Link to={`/goals/${g.id}`} className="flex flex-col gap-1.5 rounded-2xl px-2 py-1.5 transition hover:bg-surface-2/70">
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{g.name}</span>
                  <StatusBadge status={g.status} />
                </span>
                <GoalProgressView goal={g} checkins={data.checkinsOf(g.id)} compact />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {creating && <GoalDialog preset={preset} refs={[{ type: refType, id: refId }]} onClose={() => setCreating(false)} />}
      {from !== null && <GoalDialog preset={{ ...preset, name: from }} refs={[{ type: refType, id: refId }]} onSaved={() => void onNoteGone?.(from)} onClose={() => setFrom(null)} />}
    </Surface>
  );
}
