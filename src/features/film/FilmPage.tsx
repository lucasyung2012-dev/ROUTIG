import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Clapperboard, Clock3, Flag, Pause, Play, RotateCcw, Trophy, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { loadFilm, type FilmKind } from '@/data/historyRepo';
import { loadTown } from '@/data/townRepo';
import { loadYear } from '@/data/yearRepo';
import { addDays, diffDays, formatDateKey, todayKey } from '@/domain/dates';
import { reducedMotion, usePeriod } from '@/features/home/period';
import { useQuickAdd } from '@/features/quick/QuickAdd';
import { Confetti } from '@/features/today/Celebrate';
import { lookFor, paint } from '@/features/today/routeLook';
import { Scenery } from '@/features/today/Scenery';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';
import { yearScenes } from './yearScenes';
import { LoadingState } from '@/ui/States';

const SCENE_MS = 4200;
const BG = ['linear-gradient(165deg,#241667,#7B3FF6 60%,#EE4B7A)', 'linear-gradient(165deg,#0B3A5A,#2F6FCC 60%,#2DD4BF)', 'linear-gradient(165deg,#5A1A57,#C93D6E 55%,#FB923C)', 'linear-gradient(165deg,#06403C,#0E8F83 60%,#34D399)'];

/** O filme: cenas curtas com o que a pessoa fez num objetivo, numa temporada ou num período. */
export function FilmPage() {
  const { kind = 'range', id = '' } = useParams();
  const { t, settings } = useSettings();
  const navigate = useNavigate();
  const quick = useQuickAdd();
  const period = usePeriod();
  const today = todayKey();
  const year = kind === 'year' ? Number(id) : null;
  const y = useLiveQuery(async () => (year ? loadYear(year, today) : null), [year, today]);
  const other = useLiveQuery(async () => (year ? null : loadFilm(kind as FilmKind, id, today)), [kind, id, year, today]);
  const data = useMemo(() => (year ? y && { title: t('film.year.title', { year }), from: y.from, to: y.to, film: y.film, goals: y.goals } : other), [year, y, other, t]);
  const park = useLiveQuery(() => loadTown(today, settings.weekStartsOn), [today, settings.weekStartsOn]);
  const [scene, setScene] = useState(0);
  // Com "menos movimento", as cenas só passam no toque.
  const [paused, setPaused] = useState(reducedMotion);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => (window.history.length > 1 ? navigate(-1) : navigate('/')), [navigate]);
  const f = data?.film;

  const scenes = useMemo(() => {
    if (!data || !f || !park) return [];
    const date = (d: string) => formatDateKey(d, settings.locale, { day: 'numeric', month: 'long' });
    const title = data.title || t('film.period');
    const list: Array<{ id: string; node: ReactNode }> = [
      {
        id: 'open',
        node: (
          <>
            <Clapperboard className="h-16 w-16 animate-hop" aria-hidden />
            <p className="animate-fade-up text-lg font-semibold">{t('film.presents')}</p>
            <h1 className="animate-pop text-balance text-5xl font-bold leading-[1.05] tracking-tight">{title}</h1>
            <p className="animate-fade-up text-lg">{t(year === Number(today.slice(0, 4)) ? 'film.year.until' : 'film.dates', { from: date(data.from), to: date(data.to) })}</p>
          </>
        ),
      },
    ];
    if (!f.total) return [...list, { id: 'none', node: <p className="animate-fade-up text-balance text-2xl font-bold">{t('film.none')}</p> }];
    list.push({
      id: 'total',
      node: (
        <>
          <p className="animate-pop text-[7rem] font-bold leading-none tracking-tighter">{f.total}</p>
          <p className="animate-fade-up text-balance text-2xl font-semibold">{t('film.total', { count: f.total })}</p>
          <p className="animate-fade-up text-lg" style={{ animationDelay: '400ms' }}>
            {t('film.days', { count: f.days })}
          </p>
        </>
      ),
    });
    if (y) list.push(...yearScenes(y, t, settings.locale));
    const span = y ? 0 : Math.min(56, diffDays(data.to < today ? data.to : today, data.from) + 1);
    if (span > 2) {
      const end = data.to < today ? data.to : today;
      list.push({
        id: 'days',
        node: (
          <>
            <p className="animate-fade-up text-2xl font-bold">{t('film.calendar')}</p>
            <div className="grid w-full max-w-xs grid-cols-7 gap-2" aria-hidden>
              {Array.from({ length: span }, (_, i) => {
                const n = f.perDay.get(addDays(end, i - span + 1)) ?? 0;
                return <span key={i} className="aspect-square animate-pop rounded-lg" style={{ animationDelay: `${300 + i * (1800 / span)}ms`, background: n ? '#FFC24B' : 'rgb(255 255 255 / 0.16)', opacity: n ? Math.min(1, 0.55 + n * 0.15) : 1 }} />;
              })}
            </div>
            {f.run > 1 && <p className="animate-fade-up text-lg font-semibold">{t('film.run', { count: f.run })}</p>}
          </>
        ),
      });
    }
    const [star] = f.top;
    if (star && f.top.length > 1) {
      const look = lookFor(star.title, star.icon);
      const Icon = look.icon;
      list.push({
        id: 'star',
        node: (
          <>
            <p className="animate-fade-up text-xl font-semibold">{t('film.star')}</p>
            <span style={paint(look)} className="flex h-40 w-40 animate-pop items-center justify-center rounded-full ring-8 ring-white/20">
              <Icon className="h-20 w-20 animate-float" aria-hidden />
            </span>
            <p className="animate-fade-up text-balance text-4xl font-bold tracking-tight">{star.title}</p>
            <p className="animate-fade-up text-xl">{t('film.times', { count: star.count })}</p>
          </>
        ),
      });
      list.push({
        id: 'cast',
        node: (
          <>
            <p className="animate-fade-up text-2xl font-bold">{t('film.cast')}</p>
            <ul className="flex w-full max-w-sm flex-col gap-3">
              {f.top.slice(0, 5).map((x, i) => {
                const look = lookFor(x.title, x.icon);
                const I = look.icon;
                return (
                  <li key={x.title} className="flex animate-fade-up items-center gap-3 rounded-2xl bg-white/15 p-3 text-left" style={{ animationDelay: `${250 + i * 260}ms` }}>
                    <span style={paint(look)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
                      <I className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="line-clamp-2 min-w-0 flex-1 font-semibold leading-tight">{x.title}</span>
                    <span className="text-lg font-bold tabular">{x.count}×</span>
                  </li>
                );
              })}
            </ul>
          </>
        ),
      });
    }
    if (f.minutes >= 10)
      list.push({
        id: 'time',
        node: (
          <>
            <Clock3 className="h-20 w-20 animate-spinslow" aria-hidden />
            <p className="animate-pop text-6xl font-bold tracking-tight">{f.minutes >= 60 ? t('film.hours', { h: Math.floor(f.minutes / 60), m: f.minutes % 60 }) : t('today.minutes', { count: f.minutes })}</p>
            <p className="animate-fade-up text-xl font-semibold">{t('film.time')}</p>
          </>
        ),
      });
    if (data.goals.length)
      list.push({
        id: 'goals',
        node: (
          <>
            <Trophy className="h-20 w-20 animate-hop fill-[#FFC24B] text-[#FFC24B]" aria-hidden />
            <p className="animate-fade-up text-2xl font-bold">{t('film.goals', { count: data.goals.length })}</p>
            <ul className="flex flex-col gap-2 text-xl font-semibold">
              {data.goals.slice(0, 5).map((g, i) => (
                <li key={g} className="animate-fade-up" style={{ animationDelay: `${300 + i * 200}ms` }}>
                  {g}
                </li>
              ))}
            </ul>
          </>
        ),
      });
    return list;
  }, [data, f, park, settings.locale, t, today, y, year]);

  const total = scenes.length + (f?.total ? 1 : 0);
  const last = total > 0 && scene >= total - 1;
  const go = (n: number) => setScene((s) => Math.max(0, Math.min(total - 1, s + n)));

  useEffect(() => {
    if (!total || paused || last) return;
    const id = window.setTimeout(() => setScene((s) => s + 1), SCENE_MS);
    return () => window.clearTimeout(id);
  }, [scene, total, paused, last]);
  useEffect(() => {
    if (!total) return;
    playSfx(last && f?.total ? 'streak' : scene === 0 ? 'start' : 'added');
  }, [scene, total > 0]);
  useEffect(() => {
    box.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [total]);

  if (data === undefined || !park) return <LoadingState label={t('common.loading')} lines={5} />;
  if (!data) return <p className="text-muted">{year ? t('film.year.few', { year }) : t('film.missing')}</p>;
  const ending = last && !!f?.total;
  return createPortal(
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t('film.label', { title: data.title || t('film.period') })} className="fixed inset-0 z-[65] flex flex-col overflow-hidden text-white outline-none" style={{ background: ending ? '#0B1030' : BG[scene % BG.length] }}>
      {ending && <Scenery period={period} park={park} className="absolute inset-0 h-full w-full" />}
      <div className="relative z-20 flex items-center gap-2 px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="flex flex-1 gap-1" aria-hidden>
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
              <span className={cn('block h-full rounded-full bg-white', i < scene || (i === scene && (last || paused)) ? 'w-full' : i === scene ? 'animate-film-bar' : 'w-0')} style={i === scene ? { animationDuration: `${SCENE_MS}ms` } : undefined} />
            </span>
          ))}
        </div>
        {!last && (
          <button type="button" onClick={() => setPaused((p) => !p)} aria-label={t(paused ? 'film.play' : 'film.pause')} className="flex h-11 w-11 items-center justify-center rounded-full bg-black/25">
            {paused ? <Play className="h-5 w-5 fill-current" /> : <Pause className="h-5 w-5 fill-current" />}
          </button>
        )}
        <button type="button" onClick={close} aria-label={t('common.close')} className="flex h-11 w-11 items-center justify-center rounded-full bg-black/25">
          <X className="h-5 w-5" />
        </button>
      </div>
      {!last && (
        <>
          <button type="button" data-quiet aria-label={t('film.prev')} onClick={() => go(-1)} className="absolute inset-y-0 left-0 z-10 w-1/3" />
          <button type="button" data-quiet aria-label={t('film.next')} onClick={() => go(1)} className="absolute inset-y-0 right-0 z-10 w-2/3" />
        </>
      )}
      {ending ? (
        <div className="relative z-20 flex flex-1 flex-col items-center px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-14 text-center">
          <span className="relative">
            <Confetti count={44} reach={260} />
            <Flag className="h-14 w-14 animate-hop fill-[#EE4B7A]" aria-hidden />
          </span>
          <p className="mt-4 animate-pop text-4xl font-bold tracking-tight">{year ? t('film.year.end', { next: year + 1 }) : t('film.end')}</p>
          <p className="mt-2 max-w-sm text-lg">{t(year ? 'film.year.endBody' : 'film.endBody')}</p>
          <div className="mt-auto flex w-full max-w-sm flex-col gap-2.5">
            <button
              type="button"
              onClick={() => {
                close();
                quick.open('goal');
              }}
              className="h-14 rounded-2xl bg-white text-lg font-bold text-[#5B2FD6] transition active:scale-95"
            >
              {t('film.another')}
            </button>
            <button type="button" onClick={() => setScene(0)} className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-black/40 font-semibold transition active:scale-95">
              <RotateCcw className="h-4 w-4" aria-hidden />
              {t('film.again')}
            </button>
          </div>
        </div>
      ) : (
        <div key={scene} className="relative flex flex-1 flex-col items-center justify-center gap-6 px-6 pb-16 text-center" aria-live="polite">
          {scenes[scene]?.node}
        </div>
      )}
    </div>,
    document.body,
  );
}
