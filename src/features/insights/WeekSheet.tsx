import { useLiveQuery } from 'dexie-react-hooks';
import { useSettings } from '@/app/SettingsProvider';
import { MODULE_COLORS } from '@/app/moduleColors';
import { loadHistory } from '@/data/historyRepo';
import { addDays, capitalizeFirst, diffDays, formatDateKey, todayKey } from '@/domain/dates';
import type { Range } from '@/domain/insights';
import type { ReportSection } from '@/domain/weeklyReport';
import type { JournalSheet } from '@/domain/journal';
import { lookFor, paint } from '@/features/today/routeLook';
import { PART, dayThings, type ReportModel } from './weeklyReport';

const colorOf = (s: ReportSection | 'day') => (s === 'day' ? '#8A2350' : MODULE_COLORS[s][0]);

/** O resumo como folha: o número da semana, os dias empilhados por assunto e, embaixo, o que vai no texto. */
export function WeekSheet({ model, range, sections, commentTitle, sheet, locked }: { sheet?: JournalSheet | null; locked?: ReadonlySet<ReportSection>; model: ReportModel; range: Range; sections: readonly ReportSection[]; commentTitle: string }) {
  const { t, settings } = useSettings();
  const history = useLiveQuery(() => loadHistory(), []);
  if (!history) return null;
  const things = sheet ? dayThings(sheet, locked) : [];
  const list = history.flatMap((d) => {
    const s = PART[d.source];
    return s && sections.includes(s) && d.date >= range.from && d.date <= range.to ? [{ date: d.date, s }] : [];
  });
  const parts = sections.map((s) => ({ s, n: list.filter((x) => x.s === s).length })).filter((x) => x.n).sort((a, b) => b.n - a.n);
  const length = diffDays(range.to, range.from) + 1;
  const days = length <= 31 ? Array.from({ length }, (_, i) => addDays(range.from, i)) : [];
  const count = (d: string) => list.filter((x) => x.date === d).length;
  const top = Math.max(1, ...days.map(count));
  const few = length <= 7;
  return (
    <section className="overflow-hidden rounded-3xl bg-surface ring-1 ring-line/70" data-private="insights">
      <header className="on-grid p-5 text-white" style={{ backgroundColor: '#8A2350' }}>
        <h2 className="text-lg font-semibold">{model.title}</h2>
        <p>
          {model.period}
          {model.partial ? ` (${model.partial})` : ''}
        </p>
        {sheet && things.length > 0 && <p className="mt-3 text-2xl font-bold leading-tight">{t('weeklyReport.sheet.did', { count: things.length })}</p>}
        {!sheet && list.length > 0 && (
          <p className="mt-3 text-balance text-2xl font-bold leading-tight">
            {t('weeklyReport.sheet.did', { count: list.length })} {t('weeklyReport.sheet.days', { count: new Set(list.map((x) => x.date)).size })}
          </p>
        )}
      </header>
      <div className="flex flex-col gap-6 p-5">
        {!sheet && list.length > 0 && days.length > 0 && (
          <figure className="flex flex-col gap-3">
            <div className={few ? 'flex h-40 items-end gap-2' : 'flex h-40 items-end gap-0.5'} role="img" aria-label={days.map((d) => `${formatDateKey(d, settings.locale, { day: 'numeric', month: 'long' })}: ${count(d)}`).join('; ')}>
              {days.map((d) => {
                const n = count(d);
                return (
                  <span key={d} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                    {few && n > 0 && <span className="text-sm font-bold tabular text-fg">{n}</span>}
                    <span className="flex w-full max-w-10 flex-col-reverse gap-0.5 overflow-hidden rounded-t" style={{ height: n ? `${(n / top) * 72}%` : 3 }}>
                      {n ? parts.map(({ s }) => ({ s, k: list.filter((x) => x.date === d && x.s === s).length })).filter((x) => x.k).map(({ s, k }) => <span key={s} style={{ flexGrow: k, flexBasis: 0, backgroundColor: colorOf(s) }} />) : <span className="h-full bg-surface-3" />}
                    </span>
                    <span className={d === todayKey() ? 'h-4 whitespace-nowrap text-xs font-bold leading-4 text-fg' : 'h-4 whitespace-nowrap text-xs leading-4 text-muted'}>
                      {few ? capitalizeFirst(formatDateKey(d, settings.locale, { weekday: 'short' }).replace('.', '')) : Number(d.slice(8)) % 5 === 0 || d.endsWith('-01') ? Number(d.slice(8)) : ''}
                    </span>
                  </span>
                );
              })}
            </div>
            <figcaption>
              <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
                {parts.map(({ s, n }) => (
                  <li key={s} className="flex items-center gap-2 text-fg">
                    <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: colorOf(s) }} aria-hidden />
                    {t(`weeklyReport.sections.${s}`)} <b className="tabular">{n}</b>
                  </li>
                ))}
              </ul>
            </figcaption>
          </figure>
        )}
        {model.blocks.length === 0 && <p className="text-muted">{t('weeklyReport.noSections')}</p>}
        {model.blocks.map((b) => (
          <section key={b.id} aria-label={b.title}>
            <h3 className="flex items-center gap-2 text-lg font-bold text-fg">
              <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: colorOf(b.id) }} aria-hidden />
              {b.title}
            </h3>
            {(b.id === 'day' && things.length ? b.lines.slice(0, b.lines.length - things.length) : b.lines).map((l, i) => (
              <p key={i} className="mt-1 text-fg">
                {l}
              </p>
            ))}
            {b.id === 'day' && things.length > 0 && (
              <ul className="mt-3 flex flex-col gap-2.5">
                {things.map((x) => {
                  const look = lookFor(x.title, x.icon);
                  const Icon = look.icon;
                  return (
                    <li key={x.key} className="flex items-center gap-3">
                      <span style={paint(look)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white" aria-hidden>
                        <Icon className="h-[1.125rem] w-[1.125rem]" />
                      </span>
                      <span className="min-w-0 flex-1 font-medium leading-snug text-fg">{x.title}</span>
                      {x.time && <span className="shrink-0 tabular text-muted">{x.approx ? `≈ ${x.time}` : x.time}</span>}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ))}
        {model.comment && (
          <section>
            <h3 className="text-lg font-bold text-fg">{commentTitle}</h3>
            <p className="mt-1 whitespace-pre-wrap text-fg">{model.comment}</p>
          </section>
        )}
        <p className="text-sm text-muted">{model.footer}</p>
      </div>
    </section>
  );
}
