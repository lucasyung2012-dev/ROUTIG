import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowUp, Check, ChevronLeft, Pencil, Play, Star, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { addThought, readTo, removeThought, setChapters } from '@/data/bookRepo';
import { getDb } from '@/data/db';
import { patchBook, toggleFavorite } from '@/data/libraryRepo';
import { bookState, lastDays, readingOf, type BookState } from '@/domain/books';
import { capitalizeFirst, formatDateKey, todayKey } from '@/domain/dates';
import type { LibraryItem } from '@/domain/library';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { LoadingState } from '@/ui/States';
import { Stepper } from '@/ui/Stepper';
import { Surface } from '@/ui/Surface';
import { useToast } from '@/ui/toast';
import { cn } from '@/ui/cn';
import { Cover, coverColor } from './Cover';
import { ItemDialog } from './libraryUi';

const BLOCK = 50;
const h2 = 'text-xl font-bold tracking-tight text-fg';

/** Um livro por dentro: capítulos em quadradinhos, o ritmo, o prazo e o diário de leitura. */
export function BookPage() {
  const { t } = useSettings();
  const { id = '' } = useParams();
  const [editing, setEditing] = useState(false);
  const d = useLiveQuery(async () => {
    const db = getDb();
    const items = await db.libraryItems.filter((i) => !i.deletedAt).toArray();
    return { item: items.find((i) => i.id === id), next: items.filter((i) => i.kind === 'book' && i.readStatus === 'want').sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.createdAt.localeCompare(b.createdAt))[0], goals: await db.goals.toArray(), collections: (await db.libraryCollections.toArray()).filter((c) => !c.deletedAt) };
  }, [id]);
  if (!d) return <LoadingState label={t('common.loading')} lines={5} />;
  if (!d.item) return <Navigate to="/library" replace />;
  if (d.item.kind !== 'book') return <Navigate to={`/library?q=${encodeURIComponent(d.item.title)}`} replace />;
  const item = d.item;
  const s = bookState(item, d.goals);
  const over = item.readStatus === 'read' || (s.chapters > 0 && s.read >= s.chapters);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-7">
      <Link to="/library" className="inline-flex min-h-11 w-fit items-center gap-1 text-muted hover:text-fg">
        <ChevronLeft className="h-4 w-4" aria-hidden />
        {t('bookPage.back')}
      </Link>
      <header className="-mt-4 flex items-start gap-4">
        <span className="w-28 shrink-0">
          <Cover item={item} small />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-balance text-2xl font-bold leading-tight text-fg">{item.title}</h1>
          {item.author && <p className="mt-1 text-muted">{item.author}</p>}
          {s.goal && (
            <Link to={`/goals/${s.goal.id}`} className="mt-1 block font-medium text-accent">
              {s.goal.name}
            </Link>
          )}
          <div className="mt-2 flex gap-1">
            <IconButton label={t('library.edit')} icon={<Pencil className="h-4 w-4" />} onClick={() => setEditing(true)} />
            <IconButton label={t(item.favorite ? 'library.unfavorite' : 'library.favorite')} icon={<Star className={cn('h-4 w-4', item.favorite && 'fill-current text-amber')} />} onClick={() => void toggleFavorite(item.id)} />
          </div>
        </div>
      </header>

      {over && <Finished item={item} next={d.next} />}
      {s.chapters ? <Chapters item={item} s={s} /> : !over && <HowMany item={item} />}
      {s.chapters > 0 && !over && <Pace item={item} s={s} />}
      <Diary item={item} />
      {editing && <ItemDialog item={item} collections={d.collections} onClose={() => setEditing(false)} />}
    </div>
  );
}

/** Sem o número de capítulos: uma pergunta só. */
function HowMany({ item }: { item: LibraryItem }) {
  const { t } = useSettings();
  const [n, setN] = useState(20);
  return (
    <Surface className="flex flex-col gap-3">
      <h2 className={h2}>{t('bookPage.howMany')}</h2>
      <p className="text-muted">{t('bookPage.howManyWhy')}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Stepper label={t('today.goal.chapters')} value={n} min={1} max={300} onChange={setN} />
        <Button variant="primary" onClick={() => void setChapters(item.id, n)}>
          {t('common.save')}
        </Button>
      </div>
    </Surface>
  );
}

function Chapters({ item, s }: { item: LibraryItem; s: BookState }) {
  const { t } = useSettings();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const color = coverColor(item);
  const left = s.read < s.chapters;
  // Livro comprido: só o pedaço onde a pessoa está.
  const from = s.chapters > BLOCK ? Math.floor(Math.min(s.read, s.chapters - 1) / BLOCK) * BLOCK : 0;
  const to = Math.min(s.chapters, from + BLOCK);
  const go = async (n: number) => {
    if (busy) return;
    setBusy(true);
    try {
      const undo = await readTo(item.id, n, (book, c) => t('today.chapter', { book, n: c }));
      playSfx(n >= s.chapters ? 'finish' : n > s.read ? 'done' : 'tap');
      navigator.vibrate?.(20);
      toast.show(n > s.read ? t('bookPage.marked', { n }) : t('bookPage.backTo', { n }), 'success', { label: t('today.undo'), run: () => void undo() });
    } catch {
      toast.show(t('today.failed'), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="flex flex-col gap-3" aria-labelledby="book-ch">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="book-ch" className={h2}>
          {t('bookPage.chapters')}
        </h2>
        <p className="tabular text-muted">{t('bookPage.of', { read: s.read, total: s.chapters })}</p>
      </div>
      {left && (
        <Button variant="primary" size="lg" className="w-full" disabled={busy} icon={<Check className="h-5 w-5" strokeWidth={3} aria-hidden />} onClick={() => void go(s.read + 1)}>
          {t('bookPage.readNext', { n: s.read + 1 })}
        </Button>
      )}
      <ol className="grid grid-cols-8 gap-1.5 sm:grid-cols-10" aria-label={t('bookPage.chapters')}>
        {Array.from({ length: to - from }, (_, i) => from + i + 1).map((n) => {
          const on = n <= s.read;
          return (
            <li key={n}>
              <button
                type="button"
                aria-pressed={on}
                aria-label={t('bookPage.chapter', { n })}
                disabled={busy}
                onClick={() => void go(on ? n - 1 : n)}
                className={cn('flex aspect-square w-full items-center justify-center rounded-lg text-sm font-bold tabular transition active:scale-90', on ? 'text-white' : n === s.read + 1 ? 'border-2 border-accent text-accent' : 'border-2 border-line text-muted')}
                style={on ? { backgroundColor: color } : undefined}
              >
                {n}
              </button>
            </li>
          );
        })}
      </ol>
      <p className="text-sm text-muted">{t('bookPage.gridHint')}</p>
    </section>
  );
}

function Pace({ item, s }: { item: LibraryItem; s: BookState }) {
  const { t, settings } = useSettings();
  const today = todayKey();
  const r = readingOf(s, today);
  const days = lastDays(s.log, today);
  const top = Math.max(1, ...days.map((d) => d.n));
  const total = days.reduce((n, d) => n + d.n, 0);
  const day = (k: string) => formatDateKey(k, settings.locale, { day: 'numeric', month: 'long' });
  return (
    <section className="flex flex-col gap-3" aria-labelledby="book-pace">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="book-pace" className={h2}>
          {t('bookPage.pace')}
        </h2>
        {total > 0 && <p className="text-muted">{t('bookPage.last7', { count: total })}</p>}
      </div>
      <Surface>
        <p className="text-lg font-bold leading-snug text-fg">{r.ends ? t('bookPage.ends', { date: day(r.ends) }) : t('bookPage.noPace')}</p>
        {r.need && r.deadline && <p className={cn('mt-1', r.onTime === false ? 'font-semibold text-warning' : 'text-muted')}>{t('bookPage.need', { count: r.need, date: day(r.deadline) })}</p>}
        <ul className="mt-5 flex h-28 items-end gap-2" aria-label={t('bookPage.pace')}>
          {days.map((d) => (
            <li key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1" aria-label={`${day(d.date)}: ${d.n}`}>
              {d.n > 0 && <span className="text-sm font-bold tabular text-fg">{d.n}</span>}
              <span className={cn('w-full max-w-9 rounded-t', !d.n && 'bg-surface-3')} style={{ height: d.n ? `${(d.n / top) * 62}%` : 4, ...(d.n ? { backgroundColor: coverColor(item) } : {}) }} />
              <span className={cn('text-xs', d.date === today ? 'font-bold text-fg' : 'text-muted')}>{d.date === today ? t('bookPage.today') : capitalizeFirst(formatDateKey(d.date, settings.locale, { weekday: 'short' }).replace('.', ''))}</span>
            </li>
          ))}
        </ul>
      </Surface>
    </section>
  );
}

function Finished({ item, next }: { item: LibraryItem; next?: LibraryItem }) {
  const { t } = useSettings();
  const navigate = useNavigate();
  return (
    <section className="on-grid flex flex-col items-start gap-3 rounded-3xl p-5 text-white" style={{ backgroundColor: coverColor(item) }}>
      <h2 className="text-2xl font-bold">{t('bookPage.done')}</h2>
      <div role="group" aria-label={t('bookPage.rate')} className="-ml-2 flex">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-label={t('bookPage.stars', { count: n })} aria-pressed={(item.rating ?? 0) >= n} onClick={() => void patchBook(item.id, { rating: item.rating === n ? null : n })} className="flex h-12 w-12 items-center justify-center transition active:scale-90">
            <Star className={cn('h-8 w-8', (item.rating ?? 0) >= n && 'fill-current')} aria-hidden />
          </button>
        ))}
      </div>
      {next && (
        <button
          type="button"
          onClick={() => {
            playSfx('start');
            void patchBook(next.id, { readStatus: 'reading' }).then(() => navigate(`/library/${next.id}`));
          }}
          className="flex min-h-12 max-w-full items-center gap-2 rounded-xl bg-white px-5 py-2 text-left font-bold text-[#211D2A] transition active:scale-95"
        >
          <Play className="h-5 w-5 shrink-0 fill-current" aria-hidden />
          {t('bookPage.next', { title: next.title })}
        </button>
      )}
    </section>
  );
}

function Diary({ item }: { item: LibraryItem }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const [text, setText] = useState('');
  const list = [...(item.thoughts ?? [])].reverse();
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    void addThought(item.id, text).then(() => {
      playSfx('added');
      setText('');
    });
  };
  return (
    <section className="flex flex-col gap-3" aria-labelledby="book-diary">
      <h2 id="book-diary" className={h2}>
        {t('bookPage.diary')}
      </h2>
      <form onSubmit={save} className="flex items-center gap-2 rounded-xl bg-surface p-1.5 pl-4 ring-1 ring-line focus-within:ring-2 focus-within:ring-accent">
        <input value={text} maxLength={2000} aria-label={t('bookPage.diary')} placeholder={t('bookPage.diaryPh')} enterKeyHint="done" onChange={(e) => setText(e.target.value)} className="h-11 min-w-0 flex-1 bg-transparent text-base text-fg outline-none focus-visible:outline-none placeholder:text-muted" />
        <button type="submit" disabled={!text.trim()} aria-label={t('common.save')} className="flex h-11 w-11 items-center justify-center rounded-lg bg-accent text-white transition active:scale-90 disabled:opacity-40">
          <ArrowUp className="h-5 w-5" aria-hidden />
        </button>
      </form>
      {list.length > 0 && (
        <ul className="flex flex-col divide-y divide-line">
          {list.map((x) => (
            <li key={x.id} className="flex items-start gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="select-text whitespace-pre-wrap break-words text-fg">{x.text}</p>
                <p className="mt-0.5 text-sm text-muted">{[x.chapter ? t('bookPage.upTo', { n: x.chapter }) : '', formatDateKey(x.date, settings.locale)].filter(Boolean).join(' · ')}</p>
              </div>
              <IconButton label={t('bookPage.removeThought')} icon={<X className="h-4 w-4" />} onClick={() => void removeThought(item.id, x.id).then((undo) => toast.show(t('bookPage.removed'), 'success', { label: t('today.undo'), run: () => void undo() }))} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
