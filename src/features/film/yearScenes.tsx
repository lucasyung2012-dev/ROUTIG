import type { ReactNode } from 'react';
import { BookOpen, Check, Moon, Music2 } from 'lucide-react';
import type { YearData } from '@/data/yearRepo';
import { formatDateKey } from '@/domain/dates';
import { Face } from '@/features/journal/ink';
import { lookFor, paint } from '@/features/today/routeLook';
import type { MessageKey } from '@/i18n';
import { cn } from '@/ui/cn';

type T = (key: MessageKey, vars?: Record<string, string | number>) => string;
const late = (i: number, step = 160, from = 250) => ({ animationDelay: `${from + i * step}ms` });
const rowClass = 'flex animate-fade-up items-center gap-3 rounded-2xl bg-white/15 p-3 text-left';

/** As cenas que só a retrospectiva do ano tem. Cada uma só aparece quando há o que contar. */
export function yearScenes(y: YearData, t: T, locale: string): Array<{ id: string; node: ReactNode }> {
  const out: Array<{ id: string; node: ReactNode }> = [];
  const date = (d: string) => formatDateKey(d, locale, { day: 'numeric', month: 'long' });
  const month = (m: number, style: 'long' | 'narrow') => new Intl.DateTimeFormat(locale, { month: style }).format(new Date(y.year, m, 15, 12));
  const time = (min: number) => (min >= 60 && min % 60 === 0 ? `${min / 60} h` : min >= 60 ? t('film.hours', { h: Math.floor(min / 60), m: min % 60 }) : t('today.minutes', { count: min }));
  const max = Math.max(...y.months);
  const top = y.months.indexOf(max);
  if (y.months.filter(Boolean).length > 1)
    out.push({
      id: 'months',
      node: (
        <>
          <p className="animate-fade-up text-2xl font-bold">{t('film.year.months')}</p>
          <ul className="flex h-56 w-full max-w-sm items-end gap-1.5">
            {y.months.map((n, m) => (
              <li key={m} aria-label={`${month(m, 'long')}: ${n}`} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                {m === top && <span className="text-sm font-bold tabular">{n}</span>}
                <span className="w-full animate-fade-up rounded-t-[4px]" style={{ height: `${n ? Math.max(4, (n / max) * 78) : 1.5}%`, background: m === top ? '#FFC24B' : 'rgb(255 255 255 / 0.55)', ...late(m, 90) }} aria-hidden />
                <span className="text-xs font-semibold uppercase" aria-hidden>{month(m, 'narrow')}</span>
              </li>
            ))}
          </ul>
          <p className="animate-fade-up text-balance text-xl font-semibold" style={late(6)}>
            {t('film.year.topMonth', { month: month(top, 'long').replace(/^./, (c) => c.toLocaleUpperCase(locale)) })}
          </p>
        </>
      ),
    });
  if (y.best && y.best.count > 2)
    out.push({
      id: 'best',
      node: (
        <>
          <p className="animate-fade-up text-xl font-semibold">{t('film.year.best')}</p>
          <p className="animate-pop text-balance text-5xl font-bold leading-tight tracking-tight">{date(y.best.date)}</p>
          <p className="animate-fade-up text-xl font-semibold">{y.best.count} {t('film.total', { count: y.best.count })}</p>
          <ul className="flex w-full max-w-sm flex-col gap-2.5">
            {y.best.titles.map((x, i) => (
              <li key={x} className={rowClass} style={late(i)}>
                <Check className="h-5 w-5 shrink-0 text-[#FFC24B]" strokeWidth={3} aria-hidden />
                <span className="line-clamp-2 font-semibold leading-tight">{x}</span>
              </li>
            ))}
          </ul>
        </>
      ),
    });
  if (y.areas.length > 1) {
    const most = Math.max(...y.areas.map((a) => a.count));
    out.push({
      id: 'areas',
      node: (
        <>
          <p className="animate-fade-up text-2xl font-bold">{t('film.year.areas')}</p>
          <ul className="flex w-full max-w-sm flex-col gap-4">
            {y.areas.map((a, i) => {
              const look = lookFor('', a.icon);
              const Icon = look.icon;
              return (
                <li key={a.icon} className="flex animate-fade-up items-center gap-3 text-left" style={late(i, 220)}>
                  <span style={paint(look)} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl">
                    <Icon className="h-6 w-6" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="font-bold">{t(`film.year.icons.${a.icon as 'music'}`)}</span>
                      <span className="text-sm font-semibold tabular">{[t('film.year.count', { count: a.count }), a.minutes >= 10 ? time(a.minutes) : ''].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span className="mt-1.5 block h-2.5 rounded-full bg-white/20">
                      <span className="block h-full rounded-full bg-white" style={{ width: `${Math.max(5, (a.count / most) * 100)}%` }} />
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      ),
    });
  }
  const books = y.reading.finished.length ? y.reading.finished : y.reading.now;
  if (y.reading.days || y.reading.finished.length)
    out.push({
      id: 'books',
      node: (
        <>
          <BookOpen className="h-16 w-16 animate-float" aria-hidden />
          <p className="animate-pop text-balance text-4xl font-bold leading-tight tracking-tight">{y.reading.finished.length ? t('film.year.books', { count: y.reading.finished.length }) : t('film.year.readDays', { count: y.reading.days })}</p>
          {books.length > 0 && (
            <>
              {!y.reading.finished.length && <p className="animate-fade-up text-lg">{t('film.year.reading')}</p>}
              <ul className="flex max-w-sm flex-wrap justify-center gap-3">
                {books.slice(0, 6).map((b, i) => (
                  <li key={b} className="on-grid flex h-32 w-[5.75rem] animate-fade-up items-center rounded-[5px_12px_12px_5px] border-l-[7px] border-black/25 p-2 text-left font-display text-sm font-bold leading-tight" style={{ backgroundColor: ['#2A5FC0', '#A32A60', '#0B7168', '#6A35D4', '#943F0C', '#2C439F'][i % 6], ...late(i) }}>
                    <span className="line-clamp-5 break-words">{b}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {y.reading.finished.length > 0 && y.reading.days > 0 && <p className="animate-fade-up text-lg">{t('film.year.readDays', { count: y.reading.days })}</p>}
        </>
      ),
    });
  if (y.songs.top.length || y.songs.mastered.length)
    out.push({
      id: 'songs',
      node: (
        <>
          <Music2 className="h-16 w-16 animate-hop" aria-hidden />
          <p className="animate-fade-up text-2xl font-bold">{t('film.year.songs')}</p>
          <ul className="flex w-full max-w-sm flex-col gap-2.5">
            {y.songs.top.map((s, i) => (
              <li key={s.name} className={cn(rowClass, 'justify-between')} style={late(i)}>
                <span className="line-clamp-2 font-semibold leading-tight">{s.name}</span>
                <span className="shrink-0 text-lg font-bold tabular">{s.count}×</span>
              </li>
            ))}
          </ul>
          {y.songs.mastered.length > 0 && (
            <p className="animate-fade-up text-balance text-lg" style={late(5)}>
              <b>{t('film.year.mastered')}:</b> {y.songs.mastered.slice(0, 5).join(', ')}
            </p>
          )}
        </>
      ),
    });
  if (y.moods.length)
    out.push({
      id: 'moods',
      node: (
        <>
          <p className="animate-fade-up text-2xl font-bold">{t('film.year.moods')}</p>
          <ul className="grid w-full max-w-sm grid-cols-2 gap-4">
            {y.moods.map((m, i) => (
              <li key={m.mood} className="flex animate-pop flex-col items-center gap-1.5" style={late(i, 220)}>
                <Face moods={[m.mood]} className={i === 0 ? 'h-24 w-24' : 'h-20 w-20'} />
                <span className="font-bold">{t(`journal.moods.${m.mood}`)}</span>
                <span className="text-sm">{t('film.year.moodDays', { count: m.count })}</span>
              </li>
            ))}
          </ul>
        </>
      ),
    });
  if (y.sleep)
    out.push({
      id: 'sleep',
      node: (
        <>
          <Moon className="h-20 w-20 animate-float fill-[#FFC24B] text-[#FFC24B]" aria-hidden />
          <p className="animate-pop text-6xl font-bold tracking-tight">{time(y.sleep.minutes)}</p>
          <p className="animate-fade-up text-xl font-semibold">{t('film.year.sleep')}</p>
          <p className="animate-fade-up">{t('film.year.nights', { count: y.sleep.nights })}</p>
        </>
      ),
    });
  if (y.phrase)
    out.push({
      id: 'phrase',
      node: (
        <figure className="note-paper w-full max-w-sm animate-pop rounded-md p-6 text-left shadow-xl">
          <blockquote className="font-hand text-2xl leading-snug">{y.phrase.text}</blockquote>
          <figcaption className="mt-4 text-sm font-semibold opacity-70">{t('film.year.phrase', { date: date(y.phrase.date) })}</figcaption>
        </figure>
      ),
    });
  return out;
}
