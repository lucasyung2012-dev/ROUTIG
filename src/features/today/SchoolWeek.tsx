import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, FileText, GraduationCap, Play } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { loadSchoolWeek } from '@/data/routeRepo';
import { capitalizeFirst, formatDateKey, type DateKey } from '@/domain/dates';
import type { Stop } from '@/domain/route';
import type { SchoolThing } from '@/domain/schoolWeek';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';

const LOOK = { exam: { icon: GraduationCap, color: '#C93D3D' }, work: { icon: FileText, color: '#A85A08' }, study: { icon: BookOpen, color: '#6A35D4' } } as const;
const pathOf = (key: string) => (key.startsWith('assess:') ? `/academy/assessments/${key.slice(7)}` : key.startsWith('task:') ? '/tasks' : '/calendar');

/** A semana da escola: sete dias, e o dia tocado mostra a prova, a entrega e o que estudar. */
export function SchoolWeek({ today, stops, onStart }: { today: DateKey; stops: readonly Stop[]; onStart: (s: Stop) => void }) {
  const { t, settings } = useSettings();
  const week = useLiveQuery(() => loadSchoolWeek(today), [today]);
  const [picked, setPicked] = useState<DateKey | null>(null);
  if (!week?.some((d) => d.things.length)) return null;
  const day = week.find((d) => d.date === picked) ?? week.find((d) => d.things.length)!;
  const total = (kind: SchoolThing['kind']) => week.reduce((n, d) => n + d.things.filter((x) => x.kind === kind).length, 0);
  const studies = week.filter((d) => d.things.some((x) => x.kind === 'study')).length;
  const sum = [total('exam') && t('school.exams', { count: total('exam') }), total('work') && t('school.works', { count: total('work') }), studies && t('school.studies', { count: studies })].filter(Boolean).join(' · ');
  return (
    <section className="mt-4 animate-fade-up rounded-3xl bg-surface p-5 shadow-soft" aria-labelledby="school-week">
      <h2 id="school-week" className="text-xl font-bold tracking-tight text-fg">{t('school.title')}</h2>
      <p className="text-sm text-muted">{sum}</p>
      <div className="mt-3 grid grid-cols-7 gap-1.5" role="group" aria-label={t('school.title')}>
        {week.map((d) => {
          const on = d.date === day.date;
          const name = formatDateKey(d.date, settings.locale, { weekday: 'long', day: 'numeric' });
          const kinds = [...new Set(d.things.map((x) => x.kind))];
          return (
            <button
              key={d.date}
              type="button"
              aria-pressed={on}
              aria-label={t('school.day', { day: name, count: d.things.length })}
              onClick={() => {
                playSfx('tap');
                setPicked(d.date);
              }}
              className={cn('flex h-[4.75rem] flex-col items-center justify-center rounded-2xl transition active:scale-95', on ? 'bg-accent text-white' : 'bg-surface-2 text-fg')}
            >
              <span className={cn('text-xs font-medium', !on && 'text-muted')}>{capitalizeFirst(formatDateKey(d.date, settings.locale, { weekday: 'short' }).slice(0, 3))}</span>
              <span className="text-lg font-bold leading-tight tabular">{+d.date.slice(8)}</span>
              <span className="mt-1 flex h-2 gap-1" aria-hidden>
                {kinds.map((k) => (
                  <i key={k} className="h-2 w-2 rounded-full" style={{ background: on ? '#fff' : LOOK[k].color }} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      {day.things.length ? (
        <ul key={day.date} className="mt-2 animate-fade-up divide-y divide-line/60">
          {day.things.map((x) => {
            const { icon: Icon, color } = LOOK[x.kind];
            const stop = x.kind === 'study' && day.date === today ? stops.find((s) => !s.done && s.source === 'study' && s.refId === x.key) : undefined;
            return (
              <li key={x.kind + x.key} className="flex items-center gap-3 py-2.5">
                <Link to={pathOf(x.key)} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 transition active:opacity-70">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white" style={{ backgroundColor: color }}>
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold leading-snug text-fg">{x.title}</span>
                    <span className="block text-sm text-muted">{x.kind === 'study' ? t('school.study', { step: t(`today.studySteps.${x.step!}`) }) : t(x.kind === 'exam' ? 'school.exam' : 'school.due')}</span>
                  </span>
                </Link>
                {stop && (
                  <button type="button" onClick={() => onStart(stop)} className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-accent/10 px-4 text-sm font-bold text-accent transition active:scale-95">
                    <Play className="h-4 w-4 fill-current" aria-hidden />
                    {t('school.start')}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="py-4 text-muted">{t('school.none')}</p>
      )}
    </section>
  );
}
