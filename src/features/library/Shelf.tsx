import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Plus, Search } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { createItem, patchBook, softDeleteItem } from '@/data/libraryRepo';
import type { LibraryItem } from '@/domain/library';
import { findBooks, type FoundBook } from '@/services/bookSearch';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Input } from '@/ui/Field';
import { Cube } from '@/features/study/LessonPlayer';
import { cn } from '@/ui/cn';
import { useToast } from '@/ui/toast';
import { useLock } from '@/ui/inFlight';
import { coverColor } from './Cover';

const width = (i: LibraryItem) => Math.round(Math.min(74, Math.max(34, 24 + (i.pages ?? (i.unit === 'pages' ? (i.chapters ?? 0) : (i.chapters ?? 14) * 13)) / 11)));
const height = (i: LibraryItem) => 128 + ([...i.id].reduce((a, c) => a + c.charCodeAt(0), 0) % 5) * 8;
const ORDER = { reading: 0, read: 1, want: 2 } as Record<string, number>;

/** A estante de verdade: a lombada é mais grossa quando o livro tem mais páginas. */
export function Shelf({ items }: { items: LibraryItem[] }) {
  const { t } = useSettings();
  const [adding, setAdding] = useState(false);
  const rows = useMemo(() => {
    const books = items.filter((i) => i.kind === 'book').sort((a, b) => (ORDER[a.readStatus ?? ''] ?? 3) - (ORDER[b.readStatus ?? ''] ?? 3) || a.title.localeCompare(b.title));
    const out: LibraryItem[][] = [[]];
    let used = 0;
    for (const b of books) {
      if (used + width(b) + 5 > 300) {
        out.push([]);
        used = 0;
      }
      out.at(-1)!.push(b);
      used += width(b) + 5;
    }
    if (out.length < 2) out.push([]);
    return out.map((l) => ({ l, left: 300 - l.reduce((n, b) => n + width(b) + 5, 0) }));
  }, [items]);
  return (
    <section aria-label={t('shelf.title')} className="overflow-hidden rounded-[2rem] bg-[#3A2618] pb-5 pt-5 text-[#F6EBDD]">
      <div className="px-5">
        <h2 className="font-display text-2xl font-bold">{t('shelf.title')}</h2>
        <p className="text-sm text-[#E4CFB6]">{t('shelf.body')}</p>
      </div>
      {rows.map(({ l, left }, r) => (
        <div key={r} className="mt-4">
          <ul className="flex h-44 items-end gap-[5px] px-5">
            {l.map((b) => (
              <li key={b.id} className="shrink-0">
                <Link to={`/library/${b.id}`} aria-label={b.title} className={cn('relative flex items-center justify-center overflow-hidden rounded-t-md transition active:-translate-y-2', b.readStatus === 'want' && 'opacity-70')} style={{ width: width(b), height: height(b), backgroundColor: coverColor(b) }}>
                  <i className="absolute inset-y-0 left-0 w-1.5 bg-black/30" aria-hidden />
                  <i className="absolute inset-y-0 right-0 w-1 bg-white/20" aria-hidden />
                  {/* Texto deitado girado: o Safari vira de cabeça para baixo o texto em pé (writing-mode) cortado em linhas. */}
                  <span className="absolute left-1/2 flex items-center justify-center" style={{ width: height(b) - (b.readStatus === 'reading' ? 50 : 16), height: width(b) - 10, bottom: 8 + (height(b) - (b.readStatus === 'reading' ? 50 : 16) - (width(b) - 10)) / 2, transform: 'translateX(-50%) rotate(-90deg)' }}>
                    <span className={cn('text-center text-sm font-bold leading-tight text-white', width(b) < 48 ? 'truncate' : 'line-clamp-2')}>{b.title}</span>
                  </span>
                  {b.readStatus === 'reading' && <i className="absolute right-1.5 top-0 h-9 w-2.5 bg-[#FFD45C] [clip-path:polygon(0_0,100%_0,100%_100%,50%_80%,0_100%)]" aria-hidden />}
                </Link>
              </li>
            ))}
            {r === rows.length - 1 && (
              <li className="min-w-0 flex-1 self-stretch pt-6">
                <button type="button" onClick={() => setAdding(true)} className="flex h-full min-h-24 w-full flex-col items-center justify-center gap-1 rounded-t-2xl border-2 border-dashed border-[#B98A5E] font-bold active:scale-[0.98]">
                  <Plus className="h-7 w-7" aria-hidden />
                  {left > 90 && t('shelf.add')}
                </button>
              </li>
            )}
            {r < rows.length - 1 && left > 90 && (
              <li className="ml-auto" aria-hidden>
                <svg viewBox="0 0 60 56" className="h-14 w-16">
                  <Cube x={30} y={16} s={24} top="#7CC860" left="#8A5A34" right="#6D4526" />
                </svg>
              </li>
            )}
          </ul>
          <div className="h-5 border-b-8 border-[#6A4325] bg-[#8A5A34] shadow-[0_8px_12px_rgba(0,0,0,.35)]" aria-hidden />
        </div>
      ))}
      {adding && <FindBook onClose={() => setAdding(false)} />}
    </section>
  );
}

/** Só o título: autor, capa e páginas vêm sozinhos. Sem internet, o livro entra só com o nome. */
export function FindBook({ item, onClose }: { /** Completar um livro que já está na estante. */ item?: LibraryItem; onClose: () => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const [text, setText] = useState(item?.title ?? '');
  const [found, setFound] = useState<FoundBook[] | null>(null);
  const [, lock] = useLock();
  const [busy, setBusy] = useState(false);
  const search = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setFound(await findBooks(text.trim()));
    setBusy(false);
  };
  const put = lock(async (b: Pick<FoundBook, 'title' | 'author' | 'pages' | 'coverUrl'>) => {
    try {
      const extra = { ...(b.coverUrl ? { coverUrl: b.coverUrl } : {}), ...(b.pages ? { pages: b.pages } : {}) };
      if (item) await patchBook(item.id, { ...extra, author: b.author || item.author });
      else {
        const i = await createItem({ kind: 'book', title: b.title, author: b.author, url: '', folder: '', category: '', tags: [], collectionIds: [], favorite: false, readStatus: 'want', notes: '' });
        await patchBook(i.id, extra);
        toast.show(t('now.saved', { title: b.title }), 'success', { label: t('today.undo'), run: () => void softDeleteItem(i.id) });
      }
      onClose();
    } catch {
      toast.show(t('today.failed'), 'error');
    }
  });
  return (
    <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t('shelf.find')} module="library">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <Input autoFocus={!item} aria-label={t('shelf.name')} placeholder={t('shelf.name')} value={text} maxLength={160} enterKeyHint="search" onChange={(e) => (setText(e.target.value), setFound(null))} />
        <Button type="submit" variant="primary" aria-label={t('shelf.search')} disabled={!text.trim() || busy} icon={busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Search className="h-5 w-5" aria-hidden />} />
      </form>
      <ul className="mt-4 flex flex-col divide-y divide-line/70" aria-live="polite">
        {(found ?? []).map((b, i) => (
          <li key={i}>
            <button type="button" onClick={() => void put(b)} className="flex w-full items-center gap-3 py-3 text-left active:scale-[0.99]">
              {b.coverUrl ? <img src={b.coverUrl.replace('-L.', '-M.')} alt="" className="h-20 w-14 shrink-0 rounded-md bg-surface-3 object-cover" /> : <span className="h-20 w-14 shrink-0 rounded-md bg-surface-3" aria-hidden />}
              <span className="min-w-0">
                <span className="line-clamp-2 font-bold leading-tight text-fg">{b.title}</span>
                <span className="block text-sm text-muted">{[b.author, b.pages ? t('shelf.pages', { count: b.pages }) : ''].filter(Boolean).join(' · ')}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {found && !found.length && <p className="text-muted">{t('shelf.none')}</p>}
      {!item && text.trim() && (
        <Button className="mb-3 mt-4 w-full" size="lg" onClick={() => void put({ title: text.trim(), author: '', pages: null, coverUrl: null })}>
          {t('shelf.plain', { name: text.trim() })}
        </Button>
      )}
    </Dialog>
  );
}
