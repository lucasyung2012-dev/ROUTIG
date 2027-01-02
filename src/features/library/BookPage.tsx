import { OnToday } from '@/features/now/OnToday';
import { BackLink as BackTo } from '@/ui/BackLink';
import { StartFocus } from '@/features/focus/StartFocus';
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowUp, Check, Pencil, Play, Star, X, Search } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { addThought, markDay, readTo, removeThought, setChapters } from '@/data/bookRepo';
import { getDb } from '@/data/db';
import { patchBook, toggleFavorite } from '@/data/libraryRepo';
import { BOOK_UNITS, bookState, guessUnit, lastDays, readingOf, type BookState, type BookUnit } from '@/domain/books';
import { formatDateKey, todayKey } from '@/domain/dates';
import type { LibraryItem } from '@/domain/library';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { Input } from '@/ui/Field';
import { IconButton } from '@/ui/IconButton';
import { LoadingState } from '@/ui/States';
import { Stepper } from '@/ui/Stepper';
import { Surface } from '@/ui/Surface';
import { WeekBars } from '@/ui/WeekBars';
import { useToast } from '@/ui/toast';
import { cn } from '@/ui/cn';
import { useLock, wipe } from '@/ui/inFlight';
import { FindBook } from './Shelf';
import { Cover, coverColor } from './Cover';
import { ItemDialog } from './libraryUi';
import { ChapterDialog, DayList } from './ReadingDays';
import { chapterName, unitWords } from './units';

const BLOCK = 50;
const h2 = 'text-xl font-bold tracking-tight text-fg';

/** Um livro por dentro: capítulos em quadradinhos, o ritmo, o prazo e o diário de leitura. */
export function BookPage() {
  const { t } = useSettings();
  const { id = '' } = useParams();
  const [editing, setEditing] = useState(false);
  const [finding, setFinding] = useState(false);
  const [dividing, setDividing] = useState(false);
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
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-7 min-[1080px]:mx-0 min-[1080px]:max-w-none">
      <BackTo to="/library">{t('bookPage.back')}</BackTo>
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

      <div className="duo flex flex-col gap-7">
      {over && <Finished item={item} next={d.next} />}
      {!over && s.goal && <StartFocus refTo={{ type: 'goal', id: s.goal.id }} icon="book" variant="secondary" />}
      {!over && <OnToday thing={s.goal && s.book ? { goalId: s.goal.id, title: item.title } : { title: t('onToday.book', { name: item.title }), module: 'library' }} />}
      {dividing || (!over && !s.chapters && s.unit !== 'none') ? (
        <HowMany item={item} s={s} onDone={() => setDividing(false)} />
      ) : (
        <>
          {s.unit === 'none' ? !over && <Undivided item={item} s={s} /> : s.chapters > 0 && (s.unit === 'pages' ? <Pages item={item} s={s} /> : <Chapters item={item} s={s} />)}
          {!over && (
            <button type="button" onClick={() => setDividing(true)} className="-mt-5 min-h-11 w-fit text-sm font-semibold text-accent">
              {t('bookPage.change')}
            </button>
          )}
          {s.chapters > 0 && !over && <Pace item={item} s={s} />}
          {(s.unit === 'pages' || s.unit === 'none') && <DayList item={item} s={s} />}
        </>
      )}
      {!item.author && !item.coverId && !item.coverUrl && (
        <Button size="lg" icon={<Search className="h-5 w-5" aria-hidden />} onClick={() => setFinding(true)}>
          {t('shelf.fill')}
        </Button>
      )}
      <Diary item={item} unit={s.unit} />
      </div>
      {finding && <FindBook item={item} onClose={() => setFinding(false)} />}
      {editing && <ItemDialog item={item} collections={d.collections} onClose={() => setEditing(false)} />}
    </div>
  );
}

/** Como o livro é dividido: capítulos, partes, edições, páginas ou nada. */
function HowMany({ item, s, onDone }: { item: LibraryItem; s: BookState; onDone?: () => void }) {
  const { t } = useSettings();
  const [busy, lock] = useLock();
  const toast = useToast();
  const [unit, setUnit] = useState<BookUnit>(() => (item.unit || s.chapters ? s.unit : guessUnit(item)));
  const [n, setN] = useState<Partial<Record<BookUnit, number>>>(s.chapters ? { [s.unit]: s.chapters } : {});
  const count = n[unit] ?? { chapters: 20, parts: 3, issues: 6, pages: item.pages ?? 200, none: 0 }[unit];
  const save = lock(async () => {
    const undo = await setChapters(item.id, count, unit);
    playSfx('added');
    if (s.read && unit !== s.unit) toast.show(t('bookPage.changed'), 'success', { label: t('today.undo'), run: () => void undo() });
    onDone?.();
  });
  return (
    <Surface className="flex flex-col gap-4">
      <h2 className={h2}>{t('bookPage.howMany')}</h2>
      <div role="group" aria-label={t('bookPage.howMany')} className="flex flex-wrap gap-2">
        {BOOK_UNITS.map((u) => (
          <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)} className={cn('min-h-11 rounded-xl px-4 font-semibold transition active:scale-95', unit === u ? 'bg-accent text-white' : 'bg-surface-2 text-fg')}>
            {t(`bookUnits.${u}.name`)}
          </button>
        ))}
      </div>
      <p className="text-muted">{t(unit === 'none' ? 'bookPage.noneWhy' : 'bookPage.howManyWhy')}</p>
      {unit !== 'none' && <Stepper key={unit} label={t(`bookUnits.${unit}.name`)} value={count} min={1} max={unit === 'pages' ? 5000 : 300} step={unit === 'pages' ? 10 : 1} onChange={(v) => setN({ ...n, [unit]: v })} />}
      <Button loading={busy} variant="primary" size="lg" onClick={() => void save()}>
        {t('common.save')}
      </Button>
    </Surface>
  );
}

/** Marcar por página: onde parou. */
function Pages({ item, s }: { item: LibraryItem; s: BookState }) {
  const { t } = useSettings();
  const mark = useMark(item, s);
  const [page, setPage] = useState('');
  const n = Math.round(Number(page));
  const ok = page !== '' && n > 0 && n <= s.chapters && n !== s.read;
  return (
    <section className="flex flex-col gap-3" aria-labelledby="book-ch">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="book-ch" className={h2}>
          {t('bookUnits.pages.name')}
        </h2>
        <p className="tabular text-muted">{t('bookPage.of', { read: s.read, total: s.chapters })}</p>
      </div>
      <span className="block h-3 overflow-hidden rounded-full bg-surface-3">
        <span className="block h-full rounded-full transition-[width]" style={{ width: `${(s.read / s.chapters) * 100}%`, backgroundColor: coverColor(item) }} />
      </span>
      {s.read < s.chapters && (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (ok) void mark.go(n).then(() => wipe(setPage, page));
            }}
            className="flex items-end gap-2"
          >
            <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium text-fg">
              {t('bookPage.pageAsk')}
              <Input type="number" inputMode="numeric" min={1} max={s.chapters} value={page} placeholder={String(Math.min(s.chapters, s.read + 10))} onChange={(e) => setPage(e.target.value)} />
            </label>
            <Button type="submit" variant="primary" size="lg" disabled={!ok || mark.busy}>
              {t('common.save')}
            </Button>
          </form>
          <Button variant="secondary" disabled={mark.busy} onClick={() => void mark.go(s.chapters)}>
            {t('bookPage.pageDone')}
          </Button>
        </>
      )}
    </section>
  );
}

/** Livro sem divisão: os dias de leitura e o fim. */
function Undivided({ item, s }: { item: LibraryItem; s: BookState }) {
  const { t } = useSettings();
  const toast = useToast();
  const today = todayKey();
  const did = !!s.log[today];
  const nameOf = (b: string) => b;
  const run = (what: Promise<() => Promise<unknown>>, said: string, sfx: 'done' | 'finish') =>
    void what.then(
      (undo) => {
        playSfx(sfx);
        toast.show(said, 'success', { label: t('today.undo'), run: () => void undo() });
      },
      () => toast.show(t('today.failed'), 'error'),
    );
  const finish = async () => {
    const back = did ? null : await markDay(item.id, today, nameOf);
    await patchBook(item.id, { readStatus: 'read' });
    return async () => {
      await patchBook(item.id, { readStatus: item.readStatus });
      await back?.();
    };
  };
  return (
    <div className="flex flex-col gap-2">
      <Button variant="primary" size="lg" className="w-full" disabled={did} icon={<Check className="h-5 w-5" strokeWidth={3} aria-hidden />} onClick={() => run(markDay(item.id, today, nameOf), t('bookPage.readTodayDone'), 'done')}>
        {t(did ? 'bookPage.readTodayDone' : 'bookPage.readToday')}
      </Button>
      <Button variant="secondary" size="lg" className="w-full" onClick={() => run(finish(), t('bookPage.done'), 'finish')}>
        {t('bookPage.pageDone')}
      </Button>
    </div>
  );
}

function useMark(item: LibraryItem, s: BookState) {
  const { t } = useSettings();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const words = unitWords(t, s.unit);
  const go = async (n: number) => {
    if (busy) return;
    setBusy(true);
    try {
      const undo = await readTo(item.id, n, (book, c) => chapterName(t, book, c, s.unit));
      playSfx(n >= s.chapters ? 'finish' : n > s.read ? 'done' : 'tap');
      navigator.vibrate?.(20);
      toast.show(n > s.read ? t('bookPage.marked', { ...words, n }) : t('bookPage.backTo', { ...words, n }), 'success', { label: t('today.undo'), run: () => void undo() });
    } catch {
      toast.show(t('today.failed'), 'error');
    } finally {
      setBusy(false);
    }
  };
  return { busy, go, words };
}

function Chapters({ item, s }: { item: LibraryItem; s: BookState }) {
  const { t } = useSettings();
  const { busy, go, words } = useMark(item, s);
  const [open, setOpen] = useState<number | null>(null);
  const color = coverColor(item);
  const left = s.read < s.chapters;
  // Livro comprido: só o pedaço onde a pessoa está.
  const from = s.chapters > BLOCK ? Math.floor(Math.min(s.read, s.chapters - 1) / BLOCK) * BLOCK : 0;
  const to = Math.min(s.chapters, from + BLOCK);
  return (
    <section className="flex flex-col gap-3" aria-labelledby="book-ch">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="book-ch" className={h2}>
          {t(`bookUnits.${s.unit}.name`)}
        </h2>
        <p className="tabular text-muted">{t('bookPage.of', { read: s.read, total: s.chapters })}</p>
      </div>
      {left && (
        <Button variant="primary" size="lg" className="w-full" disabled={busy} icon={<Check className="h-5 w-5" strokeWidth={3} aria-hidden />} onClick={() => void go(s.read + 1)}>
          {t('bookPage.readNext', { ...words, n: s.read + 1 })}
        </Button>
      )}
      <ol className="grid grid-cols-8 gap-1.5 sm:grid-cols-10" aria-label={t(`bookUnits.${s.unit}.name`)}>
        {Array.from({ length: to - from }, (_, i) => from + i + 1).map((n) => {
          const on = n <= s.read;
          return (
            <li key={n}>
              <button
                type="button"
                aria-pressed={on}
                aria-label={t('bookPage.chapter', { ...words, n })}
                disabled={busy && !on}
                onClick={() => (on ? setOpen(n) : void go(n))}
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
      {open !== null && <ChapterDialog item={item} s={s} n={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

function Pace({ item, s }: { item: LibraryItem; s: BookState }) {
  const { t, settings } = useSettings();
  const today = todayKey();
  const r = readingOf(s, today);
  const days = lastDays(s.log, today);
  const total = days.reduce((n, d) => n + d.n, 0);
  const day = (k: string) => formatDateKey(k, settings.locale, { day: 'numeric', month: 'long' });
  return (
    <section className="flex flex-col gap-3" aria-labelledby="book-pace">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="book-pace" className={h2}>
          {t('bookPage.pace')}
        </h2>
        {total > 0 && <p className="text-muted">{t('bookPage.last7', { ...unitWords(t, s.unit), count: total })}</p>}
      </div>
      <Surface>
        <p className="text-lg font-bold leading-snug text-fg">{r.ends ? t('bookPage.ends', { date: day(r.ends) }) : t('bookPage.noPace')}</p>
        {r.need && r.deadline && <p className={cn('mt-1', r.onTime === false ? 'font-semibold text-warning' : 'text-muted')}>{r.need >= 1 ? t('bookPage.need', { ...unitWords(t, s.unit), count: Math.ceil(r.need), date: day(r.deadline) }) : t('bookPage.needEvery', { ...unitWords(t, s.unit), count: Math.floor(1 / r.need), date: day(r.deadline) })}</p>}
        {total > 0 && <div className="mt-5">
          <WeekBars days={days} color={coverColor(item)} label={t('bookPage.pace')} />
        </div>}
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

function Diary({ item, unit }: { item: LibraryItem; unit: BookUnit }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const [text, setText] = useState('');
  const list = [...(item.thoughts ?? [])].reverse();
  const [, lock] = useLock();
  const save = lock(async () => {
    if (!text.trim()) return;
    await addThought(item.id, text);
    playSfx('added');
    wipe(setText, text);
  });
  return (
    <section className="flex flex-col gap-3" aria-labelledby="book-diary">
      <h2 id="book-diary" className={h2}>
        {t('bookPage.diary')}
      </h2>
      <form onSubmit={(e) => (e.preventDefault(), void save())} className="flex items-center gap-2 rounded-xl bg-surface p-1.5 pl-4 ring-1 ring-line focus-within:ring-2 focus-within:ring-accent">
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
                <p className="mt-0.5 text-sm text-muted">{[x.chapter ? t('bookPage.upTo', { ...unitWords(t, unit), n: x.chapter }) : '', formatDateKey(x.date, settings.locale)].filter(Boolean).join(' · ')}</p>
              </div>
              <IconButton label={t('bookPage.removeThought')} icon={<X className="h-4 w-4" />} onClick={() => void removeThought(item.id, x.id).then((undo) => toast.show(t('bookPage.removed'), 'success', { label: t('today.undo'), run: () => void undo() }))} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
