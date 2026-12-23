import { useEffect, useState } from 'react';
import { PurgeButton } from '@/features/trash/PurgeButton';
import { Link, useSearchParams } from 'react-router-dom';
import { Archive, ChartPie, ChevronLeft, Eye, EyeOff, FileUp, GraduationCap, Info, KeyRound, NotebookPen, PiggyBank, Plus, RotateCcw, SlidersHorizontal, TrendingUp, Wallet, type LucideIcon } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { loadHideValues, restoreAsset, saveHideValues, setAssetArchived } from '@/data/financeRepo';
import { CURRENCIES, distribution, type AssetCategory, type Currency, type FinAsset } from '@/domain/finance';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { PageHeader } from '@/ui/PageHeader';
import { EmptyState, LoadingState } from '@/ui/States';
import { Surface } from '@/ui/Surface';
import { cn } from '@/ui/cn';
import { AssetDialog, ImportDialog, Money, Qty } from './financeUi';
import { HideContext, useFinance, useHidden, type FinanceData } from './useFinance';
import { FinanceAcademy } from './FinanceAcademy';
import { MarketArea } from './MarketArea';
import { MonthArea, PlanningArea, SetupArea } from './PlanningArea';
import { JournalArea } from './JournalArea';
import { FinanceLock, PinDialog } from './FinanceLock';
import { visible } from '@/features/today/routeLook';
import { useQuickPrivacy } from '@/features/security/QuickPrivacy';

/** As áreas internas (Parte 16.1). */
const AREAS = ['month', 'planning', 'investments', 'market', 'journal', 'academy', 'setup'] as const;
type Area = (typeof AREAS)[number];
/** O que há além do mês, com o desenho e a cor de cada uma. */
const MORE: Record<Exclude<Area, 'month'>, { icon: LucideIcon; color: string }> = {
  planning: { icon: PiggyBank, color: '#0E8F83' },
  investments: { icon: ChartPie, color: '#2F6FCC' },
  market: { icon: TrendingUp, color: '#7340F5' },
  journal: { icon: NotebookPen, color: '#C93D6E' },
  academy: { icon: GraduationCap, color: '#D2600F' },
  setup: { icon: SlidersHorizontal, color: '#5B6478' },
};

/** Uma cor para cada tipo de investimento, a mesma na lista e na divisão. */
const SLICE: Record<AssetCategory, string> = { fixedIncome: '#2F6FCC', treasury: '#0E8F83', savings: '#13805B', stocks: '#7340F5', reits: '#C93D6E', etfs: '#D2600F', funds: '#A85B1E', crypto: '#4B45D6', international: '#B4233C', other: '#5B6478' };

/** Liga e desliga "ocultar valores" (padrão: escondidos). Guardado no aparelho. */
export function useHideToggle() {
  const [hide, setHide] = useState(true);
  // A privacidade rápida (Parte 26.4) esconde os valores enquanto estiver ligada.
  const forced = useQuickPrivacy().hides('finance');
  useEffect(() => {
    void loadHideValues().then(setHide);
  }, []);
  return {
    hide: hide || forced,
    toggle: () => {
      if (forced) return;
      const next = !hide;
      setHide(next);
      void saveHideValues(next);
    },
  };
}

export function HideButton({ hide, toggle }: { hide: boolean; toggle: () => void }) {
  const { t } = useSettings();
  const forced = useQuickPrivacy().hides('finance');
  return <IconButton disabled={forced} label={forced ? t('privacy.quick.financeForced') : hide ? t('finance.showValues') : t('finance.hideValues')} icon={hide ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />} onClick={toggle} />;
}

export function Disclaimer() {
  const { t } = useSettings();
  return (
    <p className="flex items-start gap-2 rounded-2xl bg-surface-2/70 p-3 text-sm text-muted ring-1 ring-inset ring-line">
      <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      {t('finance.disclaimer')}
    </p>
  );
}

/** Finanças (Parte 16): abre no mês (entrou, saiu, sobrou); aprender, acompanhar e organizar. Nada aqui compra, vende ou recomenda. */
export function FinancePage() {
  const { t } = useSettings();
  const data = useFinance();
  const { hide, toggle } = useHideToggle();
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [params, setParams] = useSearchParams();
  const area: Area = AREAS.find((a) => a === params.get('view')) ?? 'month';
  const setArea = (a: Area) => setParams(a === 'month' ? {} : { view: a });
  const [pinOpen, setPinOpen] = useState(false);
  const [lockKey, setLockKey] = useState(0);
  if (data.loading) return <LoadingState label={t('common.loading')} lines={5} />;
  return (
    <FinanceLock key={lockKey}>
    <HideContext.Provider value={hide}>
      <div className="flex flex-col gap-6">
        {area !== 'month' && (
          <Button variant="secondary" size="sm" className="-mb-2 w-fit" icon={<ChevronLeft className="h-4 w-4" />} onClick={() => setArea('month')}>
            {t('modules.finance')}
          </Button>
        )}
        <PageHeader
          eyebrow={t('modules.finance')}
          title={t(area === 'month' ? 'modules.finance' : `finance.areas.${area}`)}
          description={t('moduleSummary.finance')}
          icon={<Wallet className="h-7 w-7" aria-hidden />}
          actions={
            <>
              <HideButton hide={hide} toggle={toggle} />
              {area === 'month' && <IconButton label={t('finance.lock.button')} icon={<KeyRound className="h-4 w-4" />} onClick={() => setPinOpen(true)} />}
              {area === 'investments' && (
                <>
                  <Button variant="secondary" size="sm" icon={<FileUp className="h-4 w-4" />} onClick={() => setImporting(true)}>
                    {t('finance.import')}
                  </Button>
                  <Button variant="primary" size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>
                    {t('finance.newAsset')}
                  </Button>
                </>
              )}
            </>
          }
        />
        {area === 'month' ? (
          <>
            <MonthArea hide={hide} onToggleHide={toggle} />
            <nav aria-label={t('finance.moreTitle')}>
              <h2 className="text-lg font-bold tracking-tight text-fg">{t('finance.moreTitle')}</h2>
              <ul className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                {(Object.keys(MORE) as Array<keyof typeof MORE>).map((a) => {
                  const { icon: Icon, color } = MORE[a];
                  return (
                    <li key={a}>
                      <button type="button" onClick={() => setArea(a)} className="flex h-full min-h-[5.5rem] w-full flex-col justify-between gap-2 rounded-2xl bg-surface p-3 text-left text-sm font-semibold leading-tight text-fg shadow-soft ring-1 ring-line/70 transition active:scale-95">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl text-white" style={{ background: color }}>
                          <Icon className="h-5 w-5" aria-hidden />
                        </span>
                        {t(`finance.areas.${a}`)}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </>
        ) : area === 'academy' ? (
          <FinanceAcademy />
        ) : area === 'market' ? (
          <MarketArea />
        ) : area === 'setup' ? (
          <SetupArea />
        ) : area === 'planning' ? (
          <PlanningArea />
        ) : area === 'journal' ? (
          <JournalArea assets={[...data.assets, ...data.archived]} />
        ) : data.assets.length === 0 && data.archived.length === 0 ? (
          <Surface tone="flat">
            <EmptyState icon={<Wallet className="h-6 w-6" />} title={t('finance.emptyTitle')} body={t('finance.empty')} />
          </Surface>
        ) : (
          <Investments data={data} />
        )}
        {area === 'investments' && data.trash.length > 0 && (
          <Surface tone="flat" className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold text-fg">{t('finance.trash')}</h2>
            {data.trash.map((a) => (
              <div key={a.id} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate text-muted">{a.name}</span>
                <Button size="sm" variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={() => void restoreAsset(a.id)}>
                  {t('academy.assessment.restore')}
                </Button>
                <PurgeButton table="finAssets" id={a.id} />
              </div>
            ))}
          </Surface>
        )}
        {area !== 'month' && area !== 'planning' && area !== 'setup' && <Disclaimer />}
        {creating && <AssetDialog onClose={() => setCreating(false)} />}
        {importing && <ImportDialog onClose={() => setImporting(false)} />}
        {pinOpen && <PinDialog onClose={() => setPinOpen(false)} onLocked={() => setLockKey((k) => k + 1)} />}
      </div>
    </HideContext.Provider>
    </FinanceLock>
  );
}

/* ---------- Investimentos (Parte 16.3) ---------- */

function Investments({ data }: { data: FinanceData }) {
  const { t } = useSettings();
  const [showArchived, setShowArchived] = useState(false);
  const currencies = CURRENCIES.filter((c) => data.assets.some((a) => a.currency === c));
  return (
    <div className="flex flex-col gap-4">
      {currencies.map((cur) => (
        <Summary key={cur} currency={cur} assets={data.assets.filter((a) => a.currency === cur)} data={data} />
      ))}
      <Surface className="flex flex-col gap-2">
        <h3 className="font-semibold text-fg">{t('finance.assets')}</h3>
        <ul className="flex flex-col divide-y divide-line/60">
          {data.assets.map((a) => (
            <AssetRow key={a.id} a={a} data={data} />
          ))}
        </ul>
        {data.archived.length > 0 && (
          <>
            <button type="button" className="mt-2 flex w-fit items-center gap-2 text-sm text-muted hover:text-fg" aria-expanded={showArchived} onClick={() => setShowArchived((s) => !s)}>
              <Archive className="h-4 w-4" aria-hidden />
              {t('finance.archivedTitle', { count: data.archived.length })}
            </button>
            {showArchived && (
              <ul className="flex flex-col divide-y divide-line/60 opacity-70">
                {data.archived.map((a) => (
                  <li key={a.id} className="flex items-center gap-2 py-2 text-sm">
                    <Link to={`/finance/assets/${a.id}`} className="min-w-0 flex-1 truncate text-fg hover:text-accent">
                      {a.name}
                    </Link>
                    <Button size="sm" variant="secondary" onClick={() => void setAssetArchived(a.id, false)}>
                      {t('finance.unarchive')}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Surface>
      <Diversification data={data} />
    </div>
  );
}

function AssetRow({ a, data }: { a: FinAsset; data: FinanceData }) {
  const { t } = useSettings();
  const p = data.positionOf(a.id);
  return (
    <li>
      <Link to={`/finance/assets/${a.id}`} className="flex items-center gap-3 py-3 transition hover:bg-surface-2/40">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-lg font-bold text-white" style={{ backgroundColor: SLICE[a.category] }} aria-hidden>
          {(a.ticker || a.name).charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <span className="block truncate font-medium text-fg">{a.name}</span>
          <span className="block truncate text-xs text-muted">{[a.ticker, t(`finance.categories.${a.category}`), a.custody].filter(Boolean).join(' · ')}</span>
        </div>
        <div className="hidden w-24 text-right text-sm sm:block">
          <Qty value={p.quantity} />
          <span className="block text-xs text-muted">{t('finance.qtyShort')}</span>
        </div>
        <div className="hidden w-32 text-right text-sm sm:block">
          <Money value={p.invested} currency={a.currency} />
          <span className="block text-xs text-muted">{t('finance.invested')}</span>
        </div>
        <div className={cn('shrink-0 text-right', p.currentValue === null && 'sm:hidden')}>
          <Money value={p.currentValue ?? p.invested} currency={a.currency} className="font-semibold" />
          <span className="block text-xs text-muted">{p.currentValue === null ? t('finance.invested') : p.lastQuote ? t('finance.currentOn', { date: p.lastQuote.date.split('-').reverse().join('/') }) : t('finance.noQuote')}</span>
        </div>
      </Link>
    </li>
  );
}

function Summary({ currency, assets, data }: { currency: Currency; assets: FinAsset[]; data: FinanceData }) {
  const { t } = useSettings();
  const pos = assets.map((a) => data.positionOf(a.id));
  const held = pos.filter((p) => p.quantity > 0);
  const withQuote = held.filter((p) => p.currentValue !== null);
  const invested = pos.reduce((s, p) => s + p.invested, 0);
  const value = withQuote.reduce((s, p) => s + (p.currentValue ?? 0), 0);
  const investedQuoted = withQuote.reduce((s, p) => s + p.invested, 0);
  const income = pos.reduce((s, p) => s + p.income, 0);
  const realized = pos.reduce((s, p) => s + p.realized, 0);
  const gain = withQuote.length ? value - investedQuoted : null;
  const partial = held.length > 0 && withQuote.length < held.length;
  const shown = withQuote.length ? value : invested;
  return (
    <section className="on-grid rounded-3xl p-5 text-white" style={{ backgroundColor: '#2F6FCC' }} aria-label={t('finance.summaryIn', { currency })}>
      <p className="font-medium">{withQuote.length ? (partial ? t('finance.partialValue', { n: withQuote.length, total: held.length }) : t('finance.currentValue')) : t('finance.invested')}</p>
      <p className="font-display text-4xl font-bold tracking-tight">
        <Money value={shown} currency={currency} plain />
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
        {([
          [t('finance.invested'), <Money key="i" value={invested} currency={currency} plain />, withQuote.length > 0],
          [t('finance.unrealized'), <Money key="g" value={gain} currency={currency} signed plain />, gain !== null],
          [t('finance.incomeAndRealized'), <Money key="r" value={income + realized} currency={currency} signed plain />, true],
        ] as const).map(([label, money, show]) => show && (
          <div key={label}>
            <dt className="text-sm text-white/90">{label}</dt>
            <dd className="text-lg font-bold">{money}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ---------- Diversificação ---------- */

function Diversification({ data }: { data: FinanceData }) {
  const { t } = useSettings();
  const hidden = useHidden();
  const [by, setBy] = useState<'category' | 'custody'>('category');
  const rows = data.assets.map((a) => ({ key: by === 'category' ? a.category : a.custody || t('finance.noCustody'), currency: a.currency, value: data.positionOf(a.id).invested }));
  const dist = distribution(rows);
  if (!dist.size) return null;
  return (
    <Surface className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="min-w-0 flex-1 font-semibold text-fg">{t('finance.diversification')}</h3>
        <div className="flex gap-1">
          {(['category', 'custody'] as const).map((k) => (
            <button key={k} type="button" aria-pressed={by === k} onClick={() => setBy(k)} className={cn('min-h-11 rounded-xl px-3.5 text-sm font-semibold', by === k ? 'bg-accent text-white' : 'bg-surface-2 text-fg')}>
              {t(`finance.by.${k}`)}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-muted">{t('finance.diversificationHint')}</p>
      {[...dist.entries()].map(([cur, list]) => (
        <div key={cur} className="flex flex-col gap-1.5">
          {dist.size > 1 && <span className="text-xs font-semibold text-subtle">{cur}</span>}
          {list.map((r) => (
            <div key={r.key} className="flex items-center gap-2 text-sm">
              <span className="w-36 truncate text-fg">{by === 'category' ? t(`finance.categories.${r.key as AssetCategory}`) : r.key}</span>
              <span className="h-3 flex-1 overflow-hidden rounded-r bg-surface-3">
                <span className="block h-full rounded-r" style={{ width: `${Math.round(r.share * 100)}%`, backgroundColor: by === 'category' ? visible(SLICE[r.key as AssetCategory]) : '#2F6FCC' }} />
              </span>
              <span className="w-12 text-right text-xs tabular text-muted">{hidden ? '••' : `${Math.round(r.share * 100)}%`}</span>
            </div>
          ))}
        </div>
      ))}
    </Surface>
  );
}
