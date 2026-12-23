import { useState } from 'react';
import { useSettings } from '@/app/SettingsProvider';
import { formatDateKey } from '@/domain/dates';
import { gradeTrend, trendOf } from '@/domain/gradeTrend';
import type { Assessment, GradingModel } from '@/domain/academy';
import { forWhite } from '@/features/today/routeLook';
import { cn } from '@/ui/cn';
import { formatGrade } from './useAcademyData';

/** As notas da matéria no ano, prova por prova, com a linha da média para passar. */
export function GradeEvolution({ list, model, color, onOpen }: { list: Assessment[]; model: GradingModel; color: string; onOpen: (id: string) => void }) {
  const { t, settings } = useSettings();
  const dots = gradeTrend(list, model.scale);
  const [picked, setPicked] = useState<string | null>(null);
  if (dots.length < 2) return null;
  const on = dots.find((d) => d.id === picked) ?? dots.at(-1)!;
  const trend = trendOf(dots, model.scale);
  const f = (n: number) => formatGrade(n, settings.locale);
  const ink = forWhite(color);
  const x = (i: number) => 20 + (i / (dots.length - 1)) * 75;
  // A linha começa um pouco abaixo da menor nota, para a diferença entre as provas aparecer.
  const low = Math.max(0, Math.min(model.passing, ...dots.map((d) => d.value)) - model.scale * 0.1);
  const high = Math.min(model.scale, Math.max(model.passing, ...dots.map((d) => d.value)) + model.scale * 0.1);
  const y = (v: number) => 84 - ((v - low) / (high - low)) * 66;
  const day = (d: string) => formatDateKey(d, settings.locale, { day: 'numeric', month: 'short' });
  return (
    <section className="flex flex-col gap-3" aria-label={t('academy.trend.title')}>
      <h2 className="text-xl font-bold tracking-tight text-fg">{t(trend ? `academy.trend.${trend}` : 'academy.trend.title')}</h2>
      <div className="relative h-44">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          <line x1="13" x2="100" y1={y(model.passing)} y2={y(model.passing)} className="stroke-subtle" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
          <path d={dots.map((d, i) => `${i ? 'L' : 'M'}${x(i)} ${y(d.value)}`).join('')} fill="none" stroke={ink} strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
        <span className="absolute left-0 w-10 -translate-y-1/2 text-xs leading-tight text-muted" style={{ top: `${y(model.passing)}%` }}>
          {t('academy.trend.passing', { value: f(model.passing) })}
        </span>
        {dots.map((d, i) => (
          <button
            key={d.id}
            type="button"
            aria-pressed={d.id === on.id}
            aria-label={`${d.name}, ${day(d.date)}: ${f(d.score)}/${f(d.max)}`}
            onClick={() => setPicked(d.id)}
            className="absolute flex h-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
            style={{ left: `${x(i)}%`, top: `${y(d.value)}%`, width: `min(2.75rem, ${75 / (dots.length - 1)}%)` }}
          >
            <span className={cn('shrink-0 rounded-full ring-2 ring-bg transition-all', d.id === on.id ? 'h-4 w-4' : 'h-2.5 w-2.5')} style={{ backgroundColor: ink }} />
            {(dots.length <= 6 || d.id === on.id) && <span className={cn('absolute', d.value < model.passing ? 'top-[calc(50%+0.5rem)]' : 'bottom-[calc(50%+0.55rem)]', 'text-sm font-bold tabular text-fg')}>{f(d.value)}</span>}
          </button>
        ))}
      </div>
      <button type="button" onClick={() => onOpen(on.id)} className="flex min-h-12 items-center gap-3 rounded-2xl bg-surface-2 px-4 py-2 text-left active:scale-[0.99]">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-fg">{on.name}</span>
          <span className="block text-sm text-muted">{day(on.date)}</span>
        </span>
        <span className="shrink-0 font-bold tabular text-fg">{t('academy.trend.of', { score: f(on.score), max: f(on.max) })}</span>
      </button>
    </section>
  );
}
