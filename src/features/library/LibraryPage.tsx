import { useModuleAdd } from '@/features/now/moduleAdd';
import { useMemo, useState } from 'react';
import { purgeForever } from '@/data/trashRepo';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, FileUp, Folder, Library, RotateCcw, Star, Trash2 } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { deleteCollection, restoreItem, saveCollection } from '@/data/libraryRepo';
import { EMPTY_LIBRARY_FILTER, folderTree, matchesLibrary, type LibraryCollection, type LibraryFilter, type LibraryItem, type LibraryKind } from '@/domain/library';
import { heroBook } from './current';
import { bookState, lastDays, readingOf } from '@/domain/books';
import { formatDateKey, todayKey } from '@/domain/dates';
import type { Goal } from '@/domain/goals';
import { Button } from '@/ui/Button';
import { ColorPicker, PALETTE } from '@/ui/ColorPicker';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { Dialog } from '@/ui/Dialog';
import { Field, Input } from '@/ui/Field';
import { IconButton } from '@/ui/IconButton';
import { PageHeader } from '@/ui/PageHeader';
import { EmptyState, LoadingState } from '@/ui/States';
import { Surface } from '@/ui/Surface';
import { useToast } from '@/ui/toast';
import { unitWords } from './units';
import { cn } from '@/ui/cn';
import { useKept } from '@/ui/useKept';
import { useLock } from '@/ui/inFlight';
import { Cover, coverColor } from './Cover';
import { Shelf } from './Shelf';
import { ImportDialog, ItemDialog } from './libraryUi';

/** Library (Parte 18): um lugar para todos os materiais, usados em vários módulos sem enviar de novo. */
export function LibraryPage() {
  const { t } = useSettings();
  const navigate = useNavigate();
  const all = useLiveQuery(() => getDb().libraryItems.toArray(), []);
  const collections = (useLiveQuery(() => getDb().libraryCollections.toArray(), []) ?? []).filter((c) => !c.deletedAt).sort((a, b) => a.name.localeCompare(b.name));
  const [params] = useSearchParams();
  // Veio com uma busca pronta: ela tem a chave dela e não mistura com a que estava aqui.
  const asked = params.get('q') ?? '';
  const [filter, setFilter] = useKept<LibraryFilter>(`library.filter.${asked}`, '/library', () => ({ ...EMPTY_LIBRARY_FILTER, text: asked }));
  const [group, setGroup] = useKept<(typeof GROUPS)[number]['id'] | null>('library.group', '/library', () => null);
  const goals = useLiveQuery(() => getDb().goals.filter((g) => !g.deletedAt).toArray(), []) ?? [];
  const [editing, setEditing] = useState<{ item?: LibraryItem } | null>(null);
  useModuleAdd(t('library.add'), () => setEditing({}));
  const [importing, setImporting] = useState(false);
  const [collectionDialog, setCollectionDialog] = useState<{ c?: LibraryCollection } | null>(null);
  const live = useMemo(() => (all ?? []).filter((i) => !i.deletedAt), [all]);
  const folders = useMemo(() => folderTree(live), [live]);
  const tags = useMemo(() => [...new Set(live.flatMap((i) => i.tags))].sort((a, b) => a.localeCompare(b)), [live]);
  if (!all) return <LoadingState label={t('common.loading')} lines={5} />;
  const shown = live.filter((i) => matchesLibrary(i, filter)).sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.updatedAt.localeCompare(a.updatedAt));
  const trash = all.filter((i) => i.deletedAt);
  const set = (p: Partial<LibraryFilter>) => setFilter((f) => ({ ...f, ...p }));
  const filtered = JSON.stringify(filter) !== JSON.stringify(EMPTY_LIBRARY_FILTER);

  const groups = GROUPS.filter((g) => live.some((i) => g.kinds.includes(i.kind)));
  const pill = (on: boolean) => cn('inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[0.95rem] font-medium transition active:scale-95', on ? 'bg-accent text-white' : 'bg-surface text-fg ring-1 ring-inset ring-line');
  const reading = filtered || group ? [] : live.filter((i) => i.kind === 'book' && i.readStatus === 'reading').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const hero = filtered || group ? undefined : heroBook(goals, live);
  const also = reading.filter((i) => i !== hero);
  const rest = shown.filter((i) => !reading.includes(i) && (!group || GROUPS.find((g) => g.id === group)!.kinds.includes(i.kind)));

  const shelfOf = (i: LibraryItem) => (i.kind !== 'book' ? 'other' : i.readStatus === 'read' ? 'read' : i.readStatus === 'reading' ? 'reading' : 'want');
  const shelves = (['reading', 'want', 'read', 'other'] as const).map((id) => ({ id, items: rest.filter((i) => shelfOf(i) === id) })).filter((x) => x.items.length > 0);
  const today = todayKey();
  const week = live.reduce((n, i) => n + (i.readLog && (i.unit ?? 'chapters') === 'chapters' ? lastDays(i.readLog, today).reduce((a, d) => a + d.n, 0) : 0), 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('modules.library')}
        icon={<Library className="h-7 w-7" aria-hidden />}
        actions={
          <>
            <Button variant="secondary" icon={<FileUp className="h-5 w-5" />} onClick={() => setImporting(true)}>
              {t('library.files')}
            </Button>
          </>
        }
      />

      {(live.length > 3 || filtered) && (
        <div className="flex flex-col gap-3">
          <Input aria-label={t('library.search')} placeholder={t('library.search')} value={filter.text} onChange={(e) => set({ text: e.target.value })} />
          {(filtered || groups.length > 1 || tags.length + folders.length + collections.length > 0 || live.some((i) => i.favorite)) && <div role="group" aria-label={t('library.show')} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
            <button type="button" aria-pressed={!group && !filtered} onClick={() => { setGroup(null); setFilter(EMPTY_LIBRARY_FILTER); }} className={pill(!group && !filtered)}>
              {t('library.all')}
            </button>
            {groups.length > 1 && groups.map((g) => (
              <button key={g.id} type="button" aria-pressed={group === g.id} onClick={() => setGroup(group === g.id ? null : g.id)} className={pill(group === g.id)}>
                {t(`library.groups.${g.id}`)}
              </button>
            ))}
            {live.some((i) => i.favorite) && (
              <button type="button" aria-pressed={filter.favorites} onClick={() => set({ favorites: !filter.favorites })} className={pill(filter.favorites)}>
                <Star className="h-4 w-4" aria-hidden />
                {t('library.favorites')}
              </button>
            )}
            {tags.map((x) => (
              <button key={x} type="button" aria-pressed={filter.tag === x} onClick={() => set({ tag: filter.tag === x ? null : x })} className={pill(filter.tag === x)}>
                {x}
              </button>
            ))}
            {folders.map((x) => (
              <button key={x} type="button" aria-pressed={filter.folder === x} onClick={() => set({ folder: filter.folder === x ? null : x })} className={pill(filter.folder === x)}>
                <Folder className="h-4 w-4" aria-hidden />
                {x}
              </button>
            ))}
            {collections.map((c) => (
              <button key={c.id} type="button" aria-pressed={filter.collectionId === c.id} onClick={() => set({ collectionId: filter.collectionId === c.id ? null : c.id })} className={pill(filter.collectionId === c.id)}>
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} aria-hidden />
                {c.name}
              </button>
            ))}
          </div>}
          {filter.collectionId && (
            <Button size="sm" variant="ghost" className="self-start" onClick={() => setCollectionDialog({ c: collections.find((c) => c.id === filter.collectionId) })}>
              {t('library.editCollection')}
            </Button>
          )}
        </div>
      )}

      {!filtered && !group && live.length === 0 && <Shelf items={live} />}

      {also.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-xl font-bold tracking-tight text-fg">{t(hero ? 'library.readingToo' : 'library.reading')}</h2>
            {week > 0 && <p className="text-sm text-muted">{t('bookPage.last7', { ...unitWords(t), count: week })}</p>}
          </div>
          <ul className="grid grid-cols-1 gap-3">
            {also.map((i) => (
              <li key={i.id}>
                <Reading item={i} goals={goals} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {!filtered && !group && live.length > 0 && <Shelf items={live.filter((i) => !reading.includes(i))} />}

      {live.length === 0 ? (
        <div className="flex flex-col items-center gap-3 p-8 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent text-white">
            <BookOpen className="h-8 w-8" aria-hidden />
          </span>
          <span className="text-lg font-bold text-fg">{t('library.emptyTitle')}</span>
          <span className="text-muted">{t('library.empty')}</span>
        </div>
      ) : rest.length === 0 ? (
        !reading.length && (
          <Surface tone="flat">
            <EmptyState title={t('library.noMatch')} />
          </Surface>
        )
      ) : (
        <div className="duo flex flex-col gap-6">
        {shelves.map(({ id, items }) => (
          <section key={id} className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-xl font-bold tracking-tight text-fg">{t(`bookPage.shelves.${id}`)}</h2>
              <span className="tabular text-muted">{items.length}</span>
            </div>
            <ul className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 lg:grid-cols-6 min-[1080px]:grid-cols-3">
              {items.map((i) => (
                <li key={i.id} className="relative animate-pop">
                  <button type="button" onClick={() => (i.kind === 'book' ? navigate(`/library/${i.id}`) : setEditing({ item: i }))} className="group flex w-full flex-col gap-2 text-left transition active:scale-95">
                    <Cover item={i} small />
                    <span className="block w-full text-sm leading-snug text-muted">
                      <span className="line-clamp-2 font-semibold text-fg">{i.title}</span>
                      {i.kind !== 'book' ? <span className="block">{t(`library.kinds.${i.kind}`)}</span> : i.rating ? <Stars n={i.rating} /> : i.author && <span className="line-clamp-1">{i.author}</span>}
                    </span>
                  </button>
                  {i.favorite && <Star className="absolute right-1.5 top-1.5 h-5 w-5 fill-[#FFC24B] text-[#FFC24B]" aria-label={t('library.favorites')} />}
                </li>
              ))}
            </ul>
          </section>
        ))}
        </div>
      )}

      {trash.length > 0 && <Trash items={trash} />}

      {editing && <ItemDialog item={editing.item} collections={collections} onClose={() => setEditing(null)} />}
      {importing && <ImportDialog collections={collections} onClose={() => setImporting(false)} />}
      {collectionDialog && <CollectionDialog collection={collectionDialog.c} used={collections.length} onClose={() => setCollectionDialog(null)} onDeleted={() => set({ collectionId: null })} />}
    </div>
  );
}

const GROUPS: Array<{ id: 'books' | 'files' | 'links' | 'media'; kinds: LibraryKind[] }> = [
  { id: 'books', kinds: ['book', 'reference'] },
  { id: 'files', kinds: ['pdf', 'document', 'presentation', 'spreadsheet'] },
  { id: 'links', kinds: ['link'] },
  { id: 'media', kinds: ['image', 'video', 'audio'] },
];

/** O livro da vez, com quanto falta. */
function Reading({ item, goals }: { item: LibraryItem; goals: Goal[] }) {
  const { t, settings } = useSettings();
  const s = bookState(item, goals);
  const { ends } = readingOf(s, todayKey());
  return (
    <Link to={`/library/${item.id}`} className="flex w-full items-center gap-4 rounded-3xl bg-surface p-4 text-left shadow-soft transition active:scale-[0.98]">
      <span className="w-28 shrink-0">
        <Cover item={item} small />
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-3 font-display text-2xl font-bold leading-tight text-fg">{item.title}</span>
        {item.author && <span className="block truncate text-sm text-muted">{item.author}</span>}
        {s.chapters > 0 ? (
          <>
            <span className="mt-2.5 block h-2.5 overflow-hidden rounded-full bg-surface-3">
              <span className="block h-full rounded-full" style={{ width: `${(s.read / s.chapters) * 100}%`, backgroundColor: coverColor(item) }} />
            </span>
            <span className="mt-1 block text-sm text-muted">{t('goals.chapters', { ...unitWords(t, s.unit), read: s.read, total: s.chapters })}</span>
            {ends && <span className="block text-sm text-muted">{t('bookPage.endsShort', { date: formatDateKey(ends, settings.locale) })}</span>}
          </>
        ) : s.unit !== 'none' ? (
          <span className="mt-1 block text-sm font-medium text-accent">{t('bookPage.addChapters')}</span>
        ) : null}
      </span>
    </Link>
  );
}

function Stars({ n }: { n: number }) {
  const { t } = useSettings();
  return (
    <span className="flex text-amber" role="img" aria-label={t('bookPage.stars', { count: n })}>
      {Array.from({ length: n }, (_, i) => (
        <Star key={i} className="h-3.5 w-3.5 fill-current" aria-hidden />
      ))}
    </span>
  );
}

/* ---------- Lixeira ---------- */

function Trash({ items }: { items: LibraryItem[] }) {
  const { t } = useSettings();
  const toast = useToast();
  const [purging, setPurging] = useState<LibraryItem | null>(null);
  return (
    <Surface tone="flat" className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold text-fg">{t('library.trash')}</h2>
      {items.map((i) => (
        <div key={i.id} className="flex items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 truncate text-muted">{i.title}</span>
          <Button size="sm" variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={() => void restoreItem(i.id)}>
            {t('academy.assessment.restore')}
          </Button>
          <IconButton label={t('library.purge')} icon={<Trash2 className="h-4 w-4" />} onClick={() => setPurging(i)} />
        </div>
      ))}
      <ConfirmDialog
        open={!!purging}
        title={t('library.purgeTitle')}
        body={purging?.fileId ? t('library.purgeBodyFile') : t('library.purgeBody')}
        confirmLabel={t('library.purge')}
        cancelLabel={t('common.cancel')}
        danger
        onCancel={() => setPurging(null)}
        onConfirm={() => {
          const p = purging;
          setPurging(null);
          if (p) void purgeForever([{ table: 'libraryItems', id: p.id }]).then(() => toast.show(t('library.purged')));
        }}
      />
    </Surface>
  );
}

/* ---------- Coleções ---------- */

function CollectionDialog({ collection, used, onClose, onDeleted }: { collection?: LibraryCollection; used: number; onClose: () => void; onDeleted: () => void }) {
  const { t } = useSettings();
  const [busy, lock] = useLock();
  const toast = useToast();
  const [name, setName] = useState(collection?.name ?? '');
  const [color, setColor] = useState<string>(collection?.color ?? PALETTE[(used + 10) % PALETTE.length]!);
  const save = lock(async () => {
    try {
      await saveCollection(collection?.id ?? null, name, color);
      toast.show(t('library.saved'));
      onClose();
    } catch {
      toast.show(t('library.errors.collection'), 'error');
    }
  });
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={collection ? t('library.editCollection') : t('library.newCollection')}
      footer={
        <>
          {collection && (
            <Button
              variant="danger"
              className="mr-auto"
              onClick={() =>
                void deleteCollection(collection.id).then(() => {
                  toast.show(t('library.collectionRemoved'));
                  onDeleted();
                  onClose();
                })
              }
            >
              {t('library.removeCollection')}
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button loading={busy} variant="primary" disabled={!name.trim()} onClick={() => void save()}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t('library.collectionName')}>{(id) => <Input id={id} autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />}</Field>
        <ColorPicker value={color} onChange={setColor} label={t('library.fields.color')} showLabel />
        {collection && <p className="text-xs text-muted">{t('library.removeCollectionHint')}</p>}
      </div>
    </Dialog>
  );
}
