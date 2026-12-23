import { useMemo, useState } from 'react';
import { purgeForever } from '@/data/trashRepo';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, FileUp, Folder, Library, Plus, RotateCcw, Star, Trash2 } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { deleteCollection, restoreItem, saveCollection, toggleFavorite } from '@/data/libraryRepo';
import { EMPTY_LIBRARY_FILTER, folderTree, matchesLibrary, type LibraryCollection, type LibraryFilter, type LibraryItem, type LibraryKind } from '@/domain/library';
import type { Goal } from '@/domain/goals';
import { sameThing } from '@/domain/habitLink';
import { routeOf } from '@/domain/route';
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
import { cn } from '@/ui/cn';
import { ImportDialog, ItemDialog, Thumb } from './libraryUi';

/** Library (Parte 18): um lugar para todos os materiais, usados em vários módulos sem enviar de novo. */
export function LibraryPage() {
  const { t } = useSettings();
  const all = useLiveQuery(() => getDb().libraryItems.toArray(), []);
  const collections = (useLiveQuery(() => getDb().libraryCollections.toArray(), []) ?? []).filter((c) => !c.deletedAt).sort((a, b) => a.name.localeCompare(b.name));
  const [params] = useSearchParams();
  const [filter, setFilter] = useState<LibraryFilter>(() => ({ ...EMPTY_LIBRARY_FILTER, text: params.get('q') ?? '' }));
  const [group, setGroup] = useState<(typeof GROUPS)[number]['id'] | null>(null);
  const goals = useLiveQuery(() => getDb().goals.filter((g) => !g.deletedAt).toArray(), []) ?? [];
  const [editing, setEditing] = useState<{ item?: LibraryItem } | null>(null);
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
  const rest = shown.filter((i) => !reading.includes(i) && (!group || GROUPS.find((g) => g.id === group)!.kinds.includes(i.kind)));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('modules.library')}
        icon={<Library className="h-7 w-7" aria-hidden />}
        actions={
          <>
            <Button variant="primary" icon={<Plus className="h-5 w-5" />} onClick={() => setEditing({})}>
              {t('library.add')}
            </Button>
            <Button variant="secondary" icon={<FileUp className="h-5 w-5" />} onClick={() => setImporting(true)}>
              {t('library.files')}
            </Button>
          </>
        }
      />

      {(live.length > 3 || filtered) && (
        <div className="flex flex-col gap-3">
          <Input aria-label={t('library.search')} placeholder={t('library.search')} value={filter.text} onChange={(e) => set({ text: e.target.value })} />
          <div role="group" aria-label={t('library.show')} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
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
          </div>
          {filter.collectionId && (
            <Button size="sm" variant="ghost" className="self-start" onClick={() => setCollectionDialog({ c: collections.find((c) => c.id === filter.collectionId) })}>
              {t('library.editCollection')}
            </Button>
          )}
        </div>
      )}

      {reading.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold tracking-tight text-fg">{t('library.reading')}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {reading.map((i) => (
              <li key={i.id}>
                <Reading item={i} goals={goals} onOpen={() => setEditing({ item: i })} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {live.length === 0 ? (
        <button type="button" onClick={() => setEditing({})} className="flex flex-col items-center gap-3 rounded-[2rem] border-2 border-dashed border-line p-8 text-center transition active:scale-[0.98]">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent text-white">
            <BookOpen className="h-8 w-8" aria-hidden />
          </span>
          <span className="text-lg font-bold text-fg">{t('library.emptyTitle')}</span>
          <span className="text-muted">{t('library.empty')}</span>
        </button>
      ) : rest.length === 0 ? (
        !reading.length && (
          <Surface tone="flat">
            <EmptyState title={t('library.noMatch')} />
          </Surface>
        )
      ) : (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-4 lg:grid-cols-5">
          {rest.map((i) => (
            <li key={i.id} className="relative animate-pop">
              <button type="button" onClick={() => setEditing({ item: i })} className="group flex w-full flex-col gap-2 text-left transition active:scale-95">
                <Cover item={i} />
                <span className="block w-full text-sm leading-snug text-muted">
                  <span className="block font-semibold text-fg">{i.readStatus ? t(`library.readStatuses.${i.readStatus}`) : t(`library.kinds.${i.kind}`)}</span>
                  {i.author && <span className="line-clamp-2">{i.author}</span>}
                </span>
              </button>
              <IconButton label={i.favorite ? t('library.unfavorite') : t('library.favorite')} icon={<Star className={cn('h-4 w-4', i.favorite && 'fill-current')} />} onClick={() => void toggleFavorite(i.id)} className="absolute right-1.5 top-1.5 bg-black/40 text-white hover:bg-black/50 hover:text-white" />
            </li>
          ))}
        </ul>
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

/** O livro da vez, com os capítulos que o objetivo já contou. */
function Reading({ item, goals, onOpen }: { item: LibraryItem; goals: Goal[]; onOpen: () => void }) {
  const { t } = useSettings();
  const goal = goals.find((g) => item.refs.some((r) => r.type === 'goal' && r.id === g.id));
  const books = goal ? routeOf(goal).books : [];
  const book = books.find((b) => sameThing(item.title, b.title, 'book')) ?? (books.length === 1 ? books[0] : undefined);
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-4 rounded-[1.75rem] bg-surface p-3 text-left shadow-soft ring-1 ring-line/70 transition active:scale-[0.98]">
      <span className="w-20 shrink-0">
        <Cover item={item} small />
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-lg font-bold leading-tight text-fg">{item.title}</span>
        {item.author && <span className="block truncate text-sm text-muted">{item.author}</span>}
        {book && book.chapters > 0 && (
          <>
            <span className="mt-2.5 block h-2.5 overflow-hidden rounded-full bg-surface-3">
              <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (book.read / book.chapters) * 100)}%` }} />
            </span>
            <span className="mt-1 block text-sm text-muted">{t('goals.chapters', { read: book.read, total: book.chapters })}</span>
          </>
        )}
        {!book && goal && <span className="mt-1 block truncate text-sm font-medium text-accent">{goal.name}</span>}
      </span>
    </button>
  );
}

/** Cor de capa para o que não tem foto: sempre a mesma para o mesmo material. */
const COVERS = ['#7340F5,#3A1C9C', '#D2600F,#7A2C05', '#0E8F83,#064A52', '#C93D6E,#6B1746', '#2F6FCC,#173A85', '#5B3FE0,#A045D8'];
function Cover({ item, small }: { item: LibraryItem; small?: boolean }) {
  if (item.kind === 'image' || item.coverId) return <Thumb item={item} className="aspect-[3/4] w-full rounded-2xl shadow-soft" />;
  const n = [...item.id].reduce((a, c) => a + c.charCodeAt(0), 0) % COVERS.length;
  return (
    <span className={cn('relative flex aspect-[3/4] w-full flex-col justify-end overflow-hidden rounded-2xl text-white shadow-soft', small ? 'p-2' : 'p-3')} style={{ backgroundImage: `linear-gradient(155deg, ${COVERS[n]})` }} aria-hidden>
      <span className="absolute inset-y-0 left-0 w-2 bg-black/20" />
      <Thumb item={item} className={cn('absolute rounded-xl !bg-white/20 !text-white', small ? 'inset-x-0 mx-auto top-1/2 h-10 w-10 -translate-y-1/2' : 'right-3 top-16 h-10 w-10')} />
      {!small && <span className="line-clamp-4 pl-1.5 text-lg font-bold leading-tight">{item.title}</span>}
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
  const toast = useToast();
  const [name, setName] = useState(collection?.name ?? '');
  const [color, setColor] = useState<string>(collection?.color ?? PALETTE[(used + 10) % PALETTE.length]!);
  const save = async () => {
    try {
      await saveCollection(collection?.id ?? null, name, color);
      toast.show(t('library.saved'));
      onClose();
    } catch {
      toast.show(t('library.errors.collection'), 'error');
    }
  };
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
          <Button variant="primary" disabled={!name.trim()} onClick={() => void save()}>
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
