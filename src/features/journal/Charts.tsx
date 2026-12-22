import { useState } from 'react';
import { useSettings } from '@/app/SettingsProvider';
import type { JournalMonth } from '@/data/journalRepo';
import { formatDateKey, type DateKey } from '@/domain/dates';
import { hoursText, sleepHours, type JournalSheet } from '@/domain/journal';
import { habitColor } from '@/features/today/routeLook';
import { Label } from './pages';

const W = 320;
const H = 150;
const [L, R, T, B] = [30, 6, 10, 22];
const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);

/** Um gráfico na folha: o eixo, a média tracejada e um dia por vez, com um toque. */
function Chart({ title, days, total, of, top, step, unit, target, color, stack }: { title: string; days: JournalSheet[]; total: number; of: (d: JournalSheet) => number | null; top: number; step: number; unit: (n: number) => string; target?: number; color: string; stack?: (d: JournalSheet) => string[] }) {
  const { t, settings } = useSettings();
  const vals = days.map(of);
  const known = vals.filter((v): v is number => v !== null);
  const [sel, setSel] = useState<DateKey | null>(null);
  const mean = sum(known) / known.length;
  const best = days[vals.indexOf(Math.max(...known))]!;
  const at = days.find((d) => d.date === sel && of(d) !== null);
  const slot = (W - L - R) / total;
  const x = (i: number) => L + slot * (i + 0.5);
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const w = Math.min(slot - 2, 12);
  const name = (d: JournalSheet) => formatDateKey(d.date, settings.locale, { day: 'numeric', month: 'short' });
  return (
    <figure className="mt-5 px-4">
      <figcaption className="flex items-baseline gap-2">
        <span className="text-xl">{title}</span>
        <span className="ml-auto text-right text-lg" style={{ color: `color-mix(in srgb, ${color} 70%, var(--jink))` }}>
          {at ? `${name(at)}: ${unit(of(at)!)}` : t('journal.mean', { n: unit(mean) })}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-1 block w-full cursor-pointer"
        role="img"
        aria-label={`${title}. ${t('journal.mean', { n: unit(mean) })}. ${t('journal.best', { day: name(best), n: unit(of(best)!) })}`}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const i = Math.floor((((e.clientX - box.left) / box.width) * W - L) / slot);
          const d = days[Math.max(0, Math.min(days.length - 1, i))]!;
          setSel(d.date === sel ? null : d.date);
        }}
      >
        {Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step).map((v) => (
          <g key={v}>
            <path d={`M${L} ${y(v)}H${W - R}`} stroke="var(--jsoft)" strokeWidth={v ? 0.6 : 1.4} opacity={v ? 0.4 : 0.9} />
            <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="13" fill="var(--jsoft)">
              {v}
            </text>
          </g>
        ))}
        {target && <rect x={L} y={y(target + 1)} width={W - L - R} height={y(target) - y(target + 1)} fill={color} opacity="0.16" />}
        {days.map((d, i) => {
          const v = vals[i];
          if (v == null) return null;
          const parts = stack?.(d);
          const dim = sel && sel !== d.date ? 0.35 : 1;
          return (
            <g key={d.date} opacity={dim}>
              {parts ? (
                parts.map((c, k) => <rect key={k} x={x(i) - w / 2} y={y(k + 1) + 0.7} width={w} height={Math.max(1, y(k) - y(k + 1) - 1.4)} rx="1.5" fill={c} />)
              ) : (
                <rect x={x(i) - w / 2} y={y(v)} width={w} height={Math.max(1, y(0) - y(v))} rx="3" fill={color} />
              )}
            </g>
          );
        })}
        <path d={`M${L} ${y(mean)}H${W - R}`} stroke="var(--jink)" strokeWidth="1.6" strokeDasharray="5 4" />
        {[1, 5, 10, 15, 20, 25, 30].filter((d) => d <= total).map((d) => (
          <text key={d} x={x(d - 1)} y={H - 6} textAnchor="middle" fontSize="13" fill="var(--jsoft)">
            {d}
          </text>
        ))}
      </svg>
      <p className="text-base leading-snug text-[var(--jsoft)]">{t('journal.best', { day: name(best), n: unit(of(best)!) })}</p>
    </figure>
  );
}

/** Os gráficos do mês: hábitos (cada um na sua cor), sono e tela. A tela fica embaixo das linhas. Só aparecem com dois dias marcados. */
export function Charts({ data, today, only }: { data: JournalMonth; today: DateKey; only?: 'screen' }) {
  const { t, settings } = useSettings();
  const days = data.days.filter((d) => d.date <= today);
  const total = data.days.length;
  const began = days.findIndex((d) => d.habits.length > 0);
  const colors = new Map(data.habits.map((h) => [h.id, habitColor(h)]));
  const enough = (of: (d: JournalSheet) => number | null) => days.filter((d) => of(d) !== null).length >= 2;
  // Antes do primeiro hábito não há o que contar.
  const habits = (d: JournalSheet) => (began < 0 || days.indexOf(d) < began ? null : d.habits.length);
  const slept = (d: JournalSheet) => sleepHours(d.entry);
  const screen = (d: JournalSheet) => d.entry?.screen ?? null;
  const top = (of: (d: JournalSheet) => number | null, min: number, step: number) => Math.ceil(Math.max(min, ...days.map((d) => of(d) ?? 0)) / step) * step;
  const n = data.habits.length;
  const step = n > 8 ? 3 : n > 4 ? 2 : 1;
  if (only)
    return enough(screen) ? <Chart title={t('journal.lineScreen')} days={days} total={total} of={screen} top={top(screen, 4, top(screen, 4, 2) > 12 ? 4 : 2)} step={top(screen, 4, 2) > 12 ? 4 : 2} unit={hoursText} color="#e8609a" /> : null;
  return (
    <>
      {n > 0 && enough(habits) && (
        <Chart title={t('journal.lineHabits')} days={days} total={total} of={habits} top={Math.ceil(n / step) * step} step={step} unit={(v) => t('journal.ofTotal', { done: v.toLocaleString(settings.locale, { maximumFractionDigits: 1 }), total: n })} color="#e0355f" stack={(d) => data.habits.filter((h) => d.habits.includes(h.id)).map((h) => colors.get(h.id)!)} />
      )}
      {enough(slept) && <Chart title={t('journal.lineSleep')} days={days} total={total} of={slept} top={top(slept, 10, 2)} step={2} unit={hoursText} target={8} color="#6a7cf0" />}
    </>
  );
}

/** Quantos dias cada hábito teve, do mais feito para o menos. */
export function HabitTotals({ data, today }: { data: JournalMonth; today: DateKey }) {
  const { t } = useSettings();
  const days = data.days.filter((d) => d.date <= today);
  const rows = data.habits.map((h) => ({ h, n: days.filter((d) => d.habits.includes(h.id)).length })).filter((r) => r.n).sort((a, b) => b.n - a.n);
  if (!rows.length) return null;
  return (
    <>
      <Label>{t('journal.eachHabit')}</Label>
      <ul className="flex flex-col gap-2.5 px-4 pt-1.5">
        {rows.map(({ h, n }) => (
          <li key={h.id} className="text-lg leading-tight">
            <span className="flex gap-2">
              <span className="min-w-0 flex-1 break-words">{h.name}</span>
              <span>{t('journal.daysOf', { count: n })}</span>
            </span>
            <span className="mt-1 block h-3 rounded-full" style={{ background: 'color-mix(in srgb, var(--jsoft) 22%, transparent)' }}>
              <span className="block h-full rounded-full" style={{ width: `${(n / days.length) * 100}%`, background: habitColor(h) }} />
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
