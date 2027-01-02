import { goalProgress, isOpenGoal } from '@/domain/goals';
import { iconFor } from '@/domain/routeIcons';
import { lookFor, paint, visible } from '@/features/today/routeLook';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Eye, Plus, ShieldCheck, Target, Trash2 } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { financeHistory, loadPlanPrefs, restoreBudgetCategory, restoreBudgetEntry, saveBudgetCategory, saveBudgetEntry, savePlanPrefs, softDeleteBudgetCategory, softDeleteBudgetEntry, type PlanPrefs } from '@/data/financePlanRepo';
import { FinanceRuleError } from '@/data/financeRepo';
import { capitalizeFirst, formatDateKey, toDateKey, todayKey } from '@/domain/dates';
import { budgetMonth, formatMoney, reserveTarget, typedNumber, typedText, type BudgetCategory, type BudgetEntry, type Currency } from '@/domain/finance';
import { GoalDialog, GoalProgressView, StatusBadge } from '@/features/goals/goalsUi';
import { useGoals } from '@/features/goals/useGoals';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Field, Input, Select } from '@/ui/Field';
import { IconButton } from '@/ui/IconButton';
import { SquareTabs } from '@/ui/SquareTabs';
import { Surface } from '@/ui/Surface';
import { useToast } from '@/ui/toast';
import { cn } from '@/ui/cn';
import { useLock } from '@/ui/inFlight';
import { Money } from './financeUi';
import { useHidden } from './useFinance';
import { DayBudgetCard, MonthRaceCard } from './MonthPace';


/** Planejamento (Parte 16.6): metas financeiras e reserva de emergência. */
export function PlanningArea() {
  const { t } = useSettings();
  const [prefs, setPrefs] = useState<PlanPrefs | null>(null);
  useEffect(() => {
    void loadPlanPrefs().then(setPrefs);
  }, []);
  if (!prefs) return null;
  const update = (p: PlanPrefs) => {
    setPrefs(p);
    void savePlanPrefs(p);
  };
  return (
    <SquareTabs
      label={t('finance.areas.planning')}
      tabs={[
        { id: 'goals', label: t('finance.plan.tabGoals'), icon: Target, body: <FinancialGoals /> },
        { id: 'reserve', label: t('finance.plan.tabReserve'), icon: ShieldCheck, filled: prefs.reserve.saved > 0, body: <Reserve prefs={prefs} onChange={update} /> },
      ]}
    />
  );
}

/* ---------- Metas financeiras: são objetivos do Goals (sem duplicar) ---------- */

/** O que está juntando, em blocos de ouro: cada bloco vale o mesmo tanto. */
function GoldGoals({ currency }: { currency: Currency }) {
  const { t } = useSettings();
  const data = useGoals();
  const list = data.goals.filter((g) => g.area === 'financial' && isOpenGoal(g) && g.type === 'measurable' && (g.indicators[0]?.target ?? 0) > 0).slice(0, 2);
  if (!list.length) return null;
  return (
    <>
      {list.map((g) => {
        const p = goalProgress(g, data.checkinsOf(g.id));
        const part = p.kind === 'percent' ? p.parts[0]! : null;
        if (!part) return null;
        const { target } = part.indicator;
        const each = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].find((n) => target / n <= 30) ?? target / 30;
        const total = Math.ceil(target / each);
        const have = Math.min(total, Math.floor(part.current / each));
        return (
          <Link key={g.id} to={`/goals/${g.id}`} className="block rounded-3xl bg-[#3A2A08] p-5 text-[#FFEFC2] transition active:scale-[0.99]">
            <h3 className="font-display text-xl font-bold leading-tight">{g.name}</h3>
            <p className="mt-0.5 font-medium">
              <Money value={part.current} currency={currency} /> {t('finance.gold.of')} <Money value={target} currency={currency} />
            </p>
            <span className="mt-4 grid grid-cols-10 gap-1" role="img" aria-label={`${p.kind === 'percent' ? p.percent : 0}%`}>
              {Array.from({ length: total }, (_, i) => (
                <span key={i} className={cn('aspect-square rounded-[4px]', i < have ? 'border-b-4 border-r-4 border-b-[#A8741A] border-r-[#C8922B] bg-[#FFD45C]' : 'bg-white/10')} />
              ))}
            </span>
            <p className="mt-3 text-sm">
              {t('finance.gold.each')} <Money value={each} currency={currency} />
            </p>
          </Link>
        );
      })}
    </>
  );
}

function FinancialGoals() {
  const { t } = useSettings();
  const data = useGoals();
  const [creating, setCreating] = useState(false);
  const goals = data.goals.filter((g) => g.area === 'financial');
  return (
    <Surface className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="flex min-w-0 flex-1 items-center gap-2 font-semibold text-fg">
          <Target className="h-4 w-4 text-accent" aria-hidden />
          {t('finance.plan.goals')}
        </h3>
        <Button size="sm" variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>
          {t('finance.plan.newGoal')}
        </Button>
      </div>
      {goals.length === 0 ? (
        <p className="py-4 text-center text-muted">{t('finance.plan.noGoals')}</p>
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
      {creating && <GoalDialog preset={{ area: 'financial', type: 'measurable' }} onClose={() => setCreating(false)} />}
    </Surface>
  );
}

/* ---------- Reserva de emergência (educação) ---------- */

function Reserve({ prefs, onChange }: { prefs: PlanPrefs; onChange: (p: PlanPrefs) => void }) {
  const { t, settings } = useSettings();
  const hidden = useHidden();
  const r = prefs.reserve;
  const [cost, setCost] = useState(r.monthlyCost ? typedText(r.monthlyCost, settings.locale) : '');
  const [saved, setSaved] = useState(r.saved ? typedText(r.saved, settings.locale) : '');
  // Texto que não é número não apaga o que estava guardado.
  const num = (v: string, old: number) => {
    const n = typedNumber(v, settings.locale);
    return n >= 0 ? n : old;
  };
  const wrong = (v: string, old: number) => (typedNumber(v, settings.locale) >= 0 ? undefined : old ? t('finance.plan.keptValue', { value: formatMoney(old, prefs.currency, settings.locale) }) : t('finance.plan.badValue'));
  const calc = reserveTarget(num(cost, r.monthlyCost), r.months, num(saved, r.saved));
  const covered = num(cost, r.monthlyCost) > 0 ? num(saved, r.saved) / num(cost, r.monthlyCost) : 0;
  const commit = (p: Partial<PlanPrefs['reserve']>) => onChange({ ...prefs, reserve: { ...r, monthlyCost: num(cost, r.monthlyCost), saved: num(saved, r.saved), ...p } });
  return (
    <Surface className="flex flex-col gap-3">
      <div className="on-grid -mx-1 rounded-3xl p-5 text-white" style={{ backgroundColor: '#0E8F83' }}>
        {calc.target > 0 && !hidden ? (
          <>
            <p className="font-medium">{t('finance.plan.covers')}</p>
            <p className="font-display text-4xl font-bold tracking-tight">{t('finance.plan.coversOf', { n: (Math.floor(covered * 10) / 10).toLocaleString(settings.locale), total: r.months })}</p>
            {/* Cada quadro é um mês de contas pagas. */}
            <div className="mt-4 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.min(r.months, 6)}, 1fr)` }} aria-hidden>
              {Array.from({ length: r.months }, (_, i) => (
                <span key={i} className="h-9 overflow-hidden rounded-lg bg-black/20">
                  <span className="block h-full bg-white transition-[width] duration-700" style={{ width: `${Math.min(1, Math.max(0, covered - i)) * 100}%` }} />
                </span>
              ))}
            </div>
          </>
        ) : (
          <p className="font-display text-2xl font-bold tracking-tight">{t('finance.plan.reserve')}</p>
        )}
        <p className="mt-4 font-medium leading-snug">{t('finance.plan.reserveWhat')}</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label={t('finance.plan.monthlyCost', { currency: prefs.currency })} error={wrong(cost, r.monthlyCost)}>
          {(id, describedBy) => <Input id={id} aria-describedby={describedBy} inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} onBlur={() => commit({})} />}
        </Field>
        <Field label={t('finance.plan.months')}>
          {(id) => (
            <Select id={id} value={r.months} onChange={(e) => commit({ months: Number(e.target.value) })}>
              {[3, 4, 6, 9, 12].map((m) => (
                <option key={m} value={m}>
                  {t('finance.plan.monthsOption', { n: m })}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t('finance.plan.saved', { currency: prefs.currency })} error={wrong(saved, r.saved)}>{(id, describedBy) => <Input id={id} aria-describedby={describedBy} inputMode="decimal" value={saved} onChange={(e) => setSaved(e.target.value)} onBlur={() => commit({})} />}</Field>
      </div>
      {calc.target > 0 ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span className="text-fg">
              {t('finance.plan.target')}: <Money value={calc.target} currency={prefs.currency} className="font-semibold" />
            </span>
            <span className="text-muted">
              {t('finance.plan.missing')}: <Money value={calc.missing} currency={prefs.currency} />
            </span>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted">{t('finance.plan.reserveFill')}</p>
      )}
      <p className="text-sm text-muted">{t('finance.plan.reserveHow')}</p>
      <p className="text-sm text-muted">{t('finance.plan.reserveWhere')}</p>
    </Surface>
  );
}

/* ---------- Orçamento (se desejado) ---------- */

/** O mês: quanto entrou, saiu e sobrou, em que foi e cada lançamento. */
export function MonthArea({ hide, onToggleHide }: { hide: boolean; onToggleHide: () => void }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const [prefs, setPrefs] = useState<PlanPrefs | null>(null);
  const [month, setMonth] = useState(() => todayKey().slice(0, 7));
  const [catDialog, setCatDialog] = useState<{ cat?: BudgetCategory } | null>(null);
  const [entryDialog, setEntryDialog] = useState<BudgetEntry | 'new' | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    void loadPlanPrefs().then(setPrefs);
  }, []);
  const cats = (useLiveQuery(() => getDb().budgetCategories.toArray(), []) ?? []).filter((c) => !c.deletedAt);
  const entries = (useLiveQuery(() => getDb().budgetEntries.toArray(), []) ?? []).filter((e) => !e.deletedAt);
  if (!prefs) return null;
  const m = budgetMonth(cats, entries, month);
  const cur = prefs.currency;
  const shift = (n: number) => {
    const [y, mo] = month.split('-').map(Number);
    const d = new Date(y!, mo! - 1 + n, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };
  const list = entries.filter((e) => e.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const spent = m.rows.filter((r) => r.category.kind === 'expense' && (r.actual > 0 || r.planned > 0)).sort((a, b) => b.actual - a.actual);
  const total = Math.max(1, m.expense.actual);
  const left = m.income.actual - m.expense.actual;
  const today = todayKey();
  return (
    <div className="duo flex flex-col gap-5">
      {month === today.slice(0, 7) && !hide && (
        <DayBudgetCard
          cats={cats}
          entries={entries}
          today={today}
          limit={prefs.monthLimit ?? 0}
          currency={cur}
          onLimit={(monthLimit) => {
            const next = { ...prefs, monthLimit };
            setPrefs(next);
            void savePlanPrefs(next);
          }}
        />
      )}
      {month === today.slice(0, 7) && !hide && <GoldGoals currency={cur} />}
      <Surface className="flex flex-col gap-5">
        <div className="flex items-center gap-1">
          <IconButton label={t('habits.prev')} icon={<ChevronLeft className="h-5 w-5" />} onClick={() => shift(-1)} />
          <span className="flex-1 text-center font-semibold text-fg">{capitalizeFirst(new Intl.DateTimeFormat(settings.locale, { month: 'long', year: 'numeric' }).format(new Date(`${month}-15T12:00`)))}</span>
          <IconButton label={t('habits.next')} icon={<ChevronRight className="h-5 w-5" />} onClick={() => shift(1)} />
        </div>
        <div className="text-center">
          <p className="text-sm font-medium text-muted">{t(left < 0 ? 'finance.month.short' : 'finance.month.left')}</p>
          <p className={cn('mt-1 text-4xl font-bold tracking-tight', left < 0 ? 'text-danger' : 'text-fg')}>
            <Money value={Math.abs(left)} currency={cur} />
          </p>
          {hide && (
            <button type="button" onClick={onToggleHide} className="mt-2 inline-flex h-11 items-center gap-2 rounded-full bg-accent/10 px-4 text-sm font-semibold text-accent">
              <Eye className="h-4 w-4" aria-hidden />
              {t('finance.showValues')}
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {(['income', 'expense'] as const).map((k) => {
            const Icon = k === 'income' ? ArrowDownLeft : ArrowUpRight;
            return (
              <div key={k} className="rounded-2xl bg-surface-2 p-3">
                <span className="flex items-center gap-2">
                <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white', k === 'income' ? 'bg-[#0E8F83]' : 'bg-[#D2600F]')}>
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                  <span className="text-sm text-muted">{t(`finance.month.${k}`)}</span>
                </span>
                <Money value={m[k].actual} currency={cur} className="mt-1.5 block whitespace-nowrap text-lg font-bold tracking-tight text-fg" />
              </div>
            );
          })}
        </div>
        {spent.length > 0 && !hide && (
          <ul className="flex flex-col gap-3" aria-label={t('finance.month.where')}>
            {spent.map(({ category, planned, actual }) => {
              const over = planned > 0 && actual > planned;
              return (
                <li key={category.id}>
                  <button type="button" className="block w-full text-left" onClick={() => setCatDialog({ cat: category })}>
                    <span className="flex items-center gap-2.5 text-sm">
                      <SpendIcon name={category.name} income={false} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base font-semibold text-fg">{category.name}</span>
                        {planned > 0 && <span className={cn('block text-xs', over ? 'font-semibold text-danger' : 'text-muted')}>{t(over ? 'finance.month.over' : 'finance.month.limit')}: <Money value={planned} currency={cur} /></span>}
                      </span>
                      <Money value={actual} currency={cur} className="text-base font-semibold text-fg" />
                    </span>
                    <span className="mt-1.5 block h-2.5 overflow-hidden rounded-r bg-surface-3">
                      <span className={cn('block h-full rounded-r transition-[width] duration-700', over && 'bg-danger')} style={{ width: `${Math.min(100, (actual / (planned || total)) * 100)}%`, ...(over ? {} : { backgroundColor: visible(lookFor(category.name, iconFor(category.name, 'task')).to) }) }} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Surface>

      <MonthRaceCard cats={cats} entries={entries} month={month} today={today} currency={cur} hide={hide} />

      {list.length > 0 && (
        <Surface>
          <div className="flex items-center gap-2">
            <h2 className="min-w-0 flex-1 font-semibold text-fg">{t('finance.month.entries')}</h2>
            <IconButton label={t('finance.plan.newEntry')} icon={<Plus className="h-5 w-5" />} onClick={() => setEntryDialog('new')} />
          </div>
          <ul className="mt-2 flex flex-col divide-y divide-line/60">
            {(all ? list : list.slice(0, 5)).map((e) => {
              const cat = cats.find((c) => c.id === e.categoryId);
              const income = cat?.kind === 'income';
              return (
                <li key={e.id} className="flex items-center gap-3 py-2">
                  <button type="button" aria-label={t('finance.plan.editEntry', { name: e.description || cat?.name || '' })} onClick={() => setEntryDialog(e)} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left">
                  <SpendIcon name={e.description || cat?.name || ''} income={income} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-fg">{e.description || cat?.name}</span>
                    <span className="block text-xs text-muted">{[formatDateKey(e.date, settings.locale), e.description && cat?.name].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className={cn('font-semibold', income ? 'text-success' : 'text-fg')}>
                    {!hide && (income ? '+' : '−')}
                    <Money value={e.amount} currency={cur} />
                  </span>
                  </button>
                  <IconButton label={t('finance.remove')} icon={<Trash2 className="h-4 w-4" />} onClick={() => void softDeleteBudgetEntry(e.id).then(() => toast.show(t('finance.plan.entryRemoved'), 'success', { label: t('notes.undo'), run: () => void restoreBudgetEntry(e.id) }))} />
                </li>
              );
            })}
          </ul>
          {list.length > 5 && (
            <Button size="sm" variant="ghost" className="mt-2" onClick={() => setAll((v) => !v)}>
              {t(all ? 'finance.month.less' : 'finance.month.all', { count: list.length })}
            </Button>
          )}
        </Surface>
      )}
      {catDialog && <CategoryDialog cat={catDialog.cat} onClose={() => setCatDialog(null)} />}
      {entryDialog && <EntryDialog cats={cats} entry={entryDialog === 'new' ? null : entryDialog} onClose={() => setEntryDialog(null)} />}
    </div>
  );
}

/** Categorias, limites, moeda e o que mudou: o que se ajusta de vez em quando, fora da tela do mês. */
export function SetupArea() {
  const { t } = useSettings();
  const [prefs, setPrefs] = useState<PlanPrefs | null>(null);
  const [catDialog, setCatDialog] = useState<{ cat?: BudgetCategory } | null>(null);
  useEffect(() => {
    void loadPlanPrefs().then(setPrefs);
  }, []);
  const cats = (useLiveQuery(() => getDb().budgetCategories.toArray(), []) ?? []).filter((c) => !c.deletedAt);
  if (!prefs) return null;
  return (
    <div className="flex flex-col gap-4">
      <Surface className="flex flex-col gap-3">
        <p className="text-sm text-muted">{t('finance.month.setupHint')}</p>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {cats.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => setCatDialog({ cat: c })} className="flex min-h-14 w-full flex-col justify-center rounded-2xl bg-surface-2 px-4 py-2 text-left transition active:scale-95">
                <span className="w-full truncate font-semibold text-fg">{c.name}</span>
                {c.planned > 0 && (
                  <span className="text-xs text-muted">
                    {t(c.kind === 'income' ? 'finance.month.expected' : 'finance.month.limit')}: <Money value={c.planned} currency={prefs.currency} />
                  </span>
                )}
              </button>
            </li>
          ))}
          <li>
            <button type="button" onClick={() => setCatDialog({})} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl px-3 text-sm font-semibold text-accent ring-2 ring-inset ring-accent/30 transition active:scale-95">
              <Plus className="h-4 w-4 shrink-0" aria-hidden />
              {t('finance.plan.newCategory')}
            </button>
          </li>
        </ul>
        <Field label={t('finance.fields.currency')}>
          {(id) => (
            <Select
              id={id}
              value={prefs.currency}
              onChange={(e) => {
                const next = { ...prefs, currency: e.target.value as PlanPrefs['currency'] };
                setPrefs(next);
                void savePlanPrefs(next);
              }}
            >
              {(['BRL', 'USD', 'EUR'] as const).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </Surface>
      <History />
      {catDialog && <CategoryDialog cat={catDialog.cat} onClose={() => setCatDialog(null)} />}
    </div>
  );
}

function CategoryDialog({ cat, onClose }: { cat?: BudgetCategory; onClose: () => void }) {
  const { t, settings } = useSettings();
  const [busy, lock] = useLock();
  const toast = useToast();
  const [name, setName] = useState(cat?.name ?? '');
  const [kind, setKind] = useState<'income' | 'expense'>(cat?.kind ?? 'expense');
  const [planned, setPlanned] = useState(cat ? typedText(cat.planned, settings.locale) : '');
  const save = lock(async () => {
    try {
      await saveBudgetCategory(cat?.id ?? null, name, kind, typedNumber(planned, settings.locale));
      toast.show(t('finance.saved'));
      onClose();
    } catch (e) {
      toast.show(e instanceof FinanceRuleError && e.code === 'duplicate' ? t('finance.plan.errors.duplicateCategory') : t('finance.errors.invalid'), 'error');
    }
  });
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={cat ? t('finance.plan.editCategory') : t('finance.plan.newCategory')}
      footer={
        <>
          {cat && (
            <Button
              variant="danger"
              className="mr-auto"
              icon={<Trash2 className="h-4 w-4" />}
              onClick={() =>
                void softDeleteBudgetCategory(cat.id).then(() => {
                  toast.show(t('finance.plan.categoryRemoved'), 'success', { label: t('notes.undo'), run: () => void restoreBudgetCategory(cat.id) });
                  onClose();
                })
              }
            >
              {t('finance.remove')}
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button loading={busy} variant="primary" disabled={!name.trim()} onClick={() => void save()}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label={t('finance.plan.categoryName')}>{(id) => <Input id={id} autoFocus value={name} maxLength={80} placeholder={t('finance.plan.categoryPlaceholder')} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label={t('finance.plan.kind')}>
          {(id) => (
            <Select id={id} value={kind} onChange={(e) => setKind(e.target.value as 'income' | 'expense')}>
              <option value="expense">{t('finance.plan.kinds.expense')}</option>
              <option value="income">{t('finance.plan.kinds.income')}</option>
            </Select>
          )}
        </Field>
        <Field label={t('finance.plan.planned')}>{(id) => <Input id={id} inputMode="decimal" value={planned} onChange={(e) => setPlanned(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}

function EntryDialog({ cats, entry, onClose }: { cats: BudgetCategory[]; entry: BudgetEntry | null; onClose: () => void }) {
  const { t, settings } = useSettings();
  const [busy, lock] = useLock();
  const toast = useToast();
  const today = todayKey();
  const [date, setDate] = useState(entry?.date ?? today);
  const [categoryId, setCategoryId] = useState(entry?.categoryId ?? cats[0]?.id ?? '');
  const [amount, setAmount] = useState(entry ? typedText(entry.amount, settings.locale) : '');
  const [description, setDescription] = useState(entry?.description ?? '');
  const save = lock(async () => {
    try {
      await saveBudgetEntry(entry?.id ?? null, date, categoryId, typedNumber(amount, settings.locale), description, today);
      toast.show(t('finance.saved'));
      onClose();
    } catch {
      toast.show(t('finance.errors.invalid'), 'error');
    }
  });
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={entry ? entry.description || t('finance.plan.newEntry') : t('finance.plan.newEntry')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button loading={busy} variant="primary" disabled={!amount.trim()} onClick={() => void save()}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={t('finance.fields.date')}>{(id) => <Input id={id} type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />}</Field>
        <Field label={t('finance.plan.category')}>
          {(id) => (
            <Select id={id} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {t(`finance.plan.kinds.${c.kind}`)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t('finance.plan.amount')}>{(id) => <Input id={id} autoFocus inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>
        <Field label={t('finance.plan.description')} optionalLabel={t('common.optional')}>
          {(id) => <Input id={id} value={description} maxLength={200} onChange={(e) => setDescription(e.target.value)} />}
        </Field>
      </div>
    </Dialog>
  );
}

/* ---------- Histórico ---------- */

function History() {
  const { t, settings } = useSettings();
  const changes = useLiveQuery(() => financeHistory(60), []) ?? [];
  const byDay = new Map<string, Map<string, number>>();
  for (const c of changes) {
    const day = toDateKey(new Date(c.at));
    const rows = byDay.get(day) ?? new Map<string, number>();
    const k = `${c.entityType}|${['create', 'delete', 'restore'].includes(c.action) ? c.action : 'update'}`;
    rows.set(k, (rows.get(k) ?? 0) + 1);
    byDay.set(day, rows);
  }
  const days = [...byDay];
  return (
    <Surface className="flex flex-col gap-2">
      <h3 className="font-semibold text-fg">{t('finance.plan.history')}</h3>
      {changes.length === 0 ? (
        <p className="text-sm text-muted">{t('finance.plan.noHistory')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line/60">
          {days.map(([day, rows]) => (
            <li key={day} className="flex gap-3 py-2.5">
              <span className="w-20 shrink-0 text-sm font-semibold text-muted">{new Intl.DateTimeFormat(settings.locale, { day: 'numeric', month: 'short' }).format(new Date(`${day}T12:00`))}</span>
              <ul className="flex min-w-0 flex-1 flex-col gap-1 text-fg">
                {[...rows].map(([k, n]) => {
                  const [entity, action] = k.split('|') as ['finAsset', 'create'];
                  return (
                    <li key={k} className="flex gap-2">
                      <span className="min-w-0 flex-1">
                        {t(`finance.plan.entities.${entity}`)} · {t(`finance.plan.actions.${action}`)}
                      </span>
                      {n > 1 && <span className="tabular text-muted">{t('finance.plan.times', { n })}</span>}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </Surface>
  );
}

/** O desenho do gasto pelo nome: lanche, Uber, jogo. */
function SpendIcon({ name, income }: { name: string; income: boolean }) {
  const look = lookFor(name, iconFor(name, 'task'));
  const Icon = income ? ArrowDownLeft : look.icon;
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white" style={income ? { background: '#13805B' } : paint(look)} aria-hidden>
      <Icon className="h-5 w-5" />
    </span>
  );
}
