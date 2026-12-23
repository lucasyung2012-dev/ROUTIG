import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDown, ArrowUp, Minus } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import type { AcademicYear } from '@/domain/academy';
import { comparePeriods, compareYears } from '@/domain/gradeCompare';
import { cn } from '@/ui/cn';
import { formatGrade } from './useAcademyData';

/** As notas lado a lado: um período contra o outro, ou um ano contra o outro. */
export function GradeCompare({ year }: { year: AcademicYear }) {
  const { t, settings } = useSettings();
  const [by, setBy] = useState<'periods' | 'years'>('periods');
  const books = useLiveQuery(async () => {
    const db = getDb();
    const [years, subjects, assessments, results] = await Promise.all([db.academicYears.toArray(), db.subjects.toArray(), db.assessments.toArray(), db.periodResults.toArray()]);
    return { years, subjects, assessments, results };
  }, []);
  if (!books) return null;
  const all = { periods: comparePeriods(books, year), years: compareYears(books, year) };
  const both = !!all.periods && !!all.years;
  const mode = all[by] ? by : by === 'periods' ? 'years' : 'periods';
  const c = all[mode];
  const f = (n: number) => formatGrade(n, settings.locale);
  if (!c)
    return (
      <section>
        <h2 className="text-xl font-bold tracking-tight text-fg">{t('academy.compare.title')}</h2>
        <p className="mt-1 text-muted">{t('academy.compare.empty')}</p>
      </section>
    );
  const up = c.rows.filter((r) => (r.change ?? 0) > 0).length;
  const down = c.rows.filter((r) => (r.change ?? 0) < 0).length;
  return (
    <section className="flex flex-col gap-3" aria-label={t('academy.compare.title')}>
      <div>
        <h2 className="text-xl font-bold tracking-tight text-fg">{up || down ? t(up >= down ? 'academy.compare.up' : 'academy.compare.down', { count: up >= down ? up : down }) : t('academy.compare.same')}</h2>
        <p className="text-muted">{t('academy.compare.hint')}</p>
      </div>
      {both && (
        <div role="group" aria-label={t('academy.compare.title')} className="flex gap-2">
          {(['periods', 'years'] as const).map((k) => (
            <button key={k} type="button" aria-pressed={mode === k} onClick={() => setBy(k)} className={cn('min-h-11 rounded-xl px-4 font-semibold transition active:scale-95', mode === k ? 'bg-accent text-white' : 'bg-surface-2 text-fg')}>
              {t(`academy.compare.${k}`)}
            </button>
          ))}
        </div>
      )}
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <table className="w-full border-separate border-spacing-x-1 border-spacing-y-1.5">
          <thead>
            <tr className="text-sm text-muted">
              <th scope="col" className="text-left font-medium">{t('report.subject')}</th>
              {c.columns.map((x) => (
                <th key={x} scope="col" className="min-w-14 px-1 text-center text-xs font-medium leading-tight">{x}</th>
              ))}
              <th scope="col" className="w-14"><span className="sr-only">{t('academy.compare.change')}</span></th>
            </tr>
          </thead>
          <tbody>
            {c.rows.map((r) => (
              <tr key={r.key}>
                <th scope="row" className="max-w-[8.5rem] text-left font-semibold text-fg sm:max-w-none">
                  <Subject to={r.id ? `/academy/subjects/${r.id}` : null}>
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: r.color }} aria-hidden />
                    <span className="truncate">{r.name}</span>
                  </Subject>
                </th>
                {r.cells.map((x, i) => (
                  <td key={i} className={cn('h-11 rounded-lg text-center font-bold tabular', !x ? 'bg-surface-2 text-muted' : x.passing ? 'bg-success/15 text-fg' : 'bg-danger/15 text-danger')}>
                    {x ? f(x.value) : '–'}
                    {x?.partial && <span aria-label={t('academy.compare.partial')}>*</span>}
                  </td>
                ))}
                <td className="text-center"><Change n={r.change} f={f} /></td>
              </tr>
            ))}
            <tr>
              <th scope="row" className="pt-2 text-left font-bold text-fg">{t('academy.compare.mean')}</th>
              {c.means.map((m, i) => (
                <td key={i} className="pt-2 text-center text-lg font-bold tabular text-fg">{m === null ? '–' : f(m)}</td>
              ))}
              <td />
            </tr>
          </tbody>
        </table>
      </div>
      {c.rows.some((r) => r.cells.some((x) => x?.partial)) && <p className="text-sm text-muted">* {t('academy.compare.partial')}</p>}
    </section>
  );
}

function Subject({ to, children }: { to: string | null; children: React.ReactNode }) {
  const box = 'flex min-h-11 min-w-0 items-center gap-2';
  return to ? <Link to={to} className={box}>{children}</Link> : <span className={box}>{children}</span>;
}

function Change({ n, f }: { n: number | null; f: (n: number) => string }) {
  if (n === null) return null;
  const Icon = n > 0 ? ArrowUp : n < 0 ? ArrowDown : Minus;
  return (
    <span className={cn('inline-flex items-center gap-0.5 whitespace-nowrap text-sm font-bold tabular', n > 0 ? 'text-success' : n < 0 ? 'text-danger' : 'text-muted')}>
      <Icon className="h-4 w-4" aria-hidden />
      {n !== 0 && f(Math.abs(n))}
    </span>
  );
}
