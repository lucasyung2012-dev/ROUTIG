import { BackLink as BackTo } from '@/ui/BackLink';
import { useMemo, useState } from 'react';
import { purgeForever } from '@/data/trashRepo';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Layers, LayoutTemplate, NotebookPen, Pencil, Plus, RotateCcw, Search, Star, Trash2, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import {
  createCollection,
  createNote,
  createNotebook,
  updateNotebook,
  deleteCollection,
  deleteNotebook,
  deleteTemplate,
  emptyNoteInput,
  restoreNote,
} from '@/data/notesRepo';
import { byWhen, cloneBlocks, hasTag, matchesNote, notePreview, strokePath, strokeWidth, tagCounts, tagsOf, type Note, type Notebook, type NoteTemplate, type Stroke } from '@/domain/notes';
import { LIST_COLORS } from '@/features/tasks/useTasksData';
import { Button } from '@/ui/Button';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { Dialog } from '@/ui/Dialog';
import { Input } from '@/ui/Field';
import { IconButton } from '@/ui/IconButton';
import { Segmented } from '@/ui/Segmented';
import { playSfx } from '@/services/sfx';
import { useObjectUrl } from '@/features/files/useObjectUrl';
import { forWhite } from '@/features/today/routeLook';
import { PageHeader } from '@/ui/PageHeader';
import { EmptyState, LoadingState } from '@/ui/States';
import { failKey } from '@/ui/failKey';
import { useToast } from '@/ui/toast';
import { ColorPicker } from '@/ui/ColorPicker';
import { cn } from '@/ui/cn';
import { useKept } from '@/ui/useKept';
import { once, useGoing, useLock } from '@/ui/inFlight';
import { NoteEditor } from './NoteEditor';
import { useNotesData, type NotesData } from './useNotesData';

type Filter = { kind: 'all' } | { kind: 'favorites' } | { kind: 'notebook'; id: string | null } | { kind: 'collection'; id: string };

export function NotesPage() {
  const { t, settings } = useSettings();
  const { id } = useParams();
  const navigate = useNavigate();
  const data = useNotesData();
  const [rawFilter, setFilter] = useKept<Filter>('notes.filter', '/notes', () => ({ kind: 'all' }));
  // O caderno ou a coleção escolhida sumiu (apagada aqui ou em outro aparelho): mostra todas.
  const gone = !data.loading && ((rawFilter.kind === 'notebook' && !data.notebooks.some((x) => x.id === rawFilter.id)) || (rawFilter.kind === 'collection' && !data.collections.some((x) => x.id === rawFilter.id)));
  const filter = useMemo<Filter>(() => (gone ? { kind: 'all' } : rawFilter), [gone, rawFilter]);
  const [query, setQuery] = useKept('notes.query', '/notes', () => '');
  const [tag, setTag] = useKept<string | null>('notes.tag', '/notes', () => null);
  const tags = useMemo(() => tagCounts(data.notes), [data.notes]);
  const onTag = tag && tags.some((x) => x.tag === tag) ? tag : null;
  const going = useGoing();
  const [trashOpen, setTrashOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const toast = useToast();

  const list = useMemo(
    () =>
      data.notes.filter((n) => {
        if (filter.kind === 'favorites' && !n.favorite) return false;
        if (filter.kind === 'notebook' && n.notebookId !== filter.id) return false;
        if (filter.kind === 'collection' && !n.collectionIds.includes(filter.id)) return false;
        if (onTag && !hasTag(n, onTag)) return false;
        return matchesNote(n, query);
      }),
    [data.notes, filter, query, onTag],
  );
  const hasFavorites = data.notes.some((n) => n.favorite);
  const current = id ? data.notes.find((n) => n.id === id) : undefined;

  const create = (tpl?: NoteTemplate) => once('new:note', async () => {
    try {
      const note = await createNote(
        emptyNoteInput({
          ...(tpl ? { title: tpl.title, blocks: cloneBlocks(tpl.blocks), mode: 'blocks' as const } : {}),
          notebookId: filter.kind === 'notebook' ? filter.id : null,
          collectionIds: filter.kind === 'collection' ? [filter.id] : [],
          favorite: filter.kind === 'favorites',
        }),
      );
      setTemplatesOpen(false);
      navigate(`/notes/${note.id}`);
    } catch (e) {
      toast.show(t(failKey(e)), 'error');
    }
  });

  const fmt = new Intl.DateTimeFormat(settings.locale, { day: 'numeric', month: 'short' });

  return (
    <div className="flex flex-col gap-6">
      {/* Com uma nota aberta no celular, a tela é só dela. */}
      <PageHeader
        className={cn(current && 'hidden lg:flex')}
        icon={
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-amber/10 text-amber">
            <NotebookPen className="h-7 w-7" aria-hidden />
          </div>
        }
        title={t('modules.notes')}
        description={t('moduleSummary.notes')}
        actions={
          <>
            {data.trash.length > 0 && <IconButton label={t('notes.trash')} icon={<Trash2 className="h-5 w-5" />} onClick={() => setTrashOpen(true)} />}
            <IconButton label={t('notes.fromTemplate')} icon={<LayoutTemplate className="h-5 w-5" />} onClick={() => setTemplatesOpen(true)} />
            <Button variant="primary" size="sm" loading={going.has('new:note')} icon={<Plus className="h-4 w-4" aria-hidden />} onClick={() => void create()}>
              {t('notes.newNote')}
            </Button>
          </>
        }
      />

      <Shelf data={data} filter={filter} onFilter={setFilter} className={cn(current && 'hidden lg:flex')} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[20rem_1fr]">
        <section aria-label={t('modules.notes')} className={cn('flex min-w-0 flex-col gap-3', current && 'hidden lg:flex')}>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('notes.searchPlaceholder')} aria-label={t('notes.searchPlaceholder')} className="pl-9" />
          </div>
          {(tags.length > 0 || hasFavorites) && (
            <div role="group" aria-label={t('notes.tags')} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 lg:flex-wrap">
              {hasFavorites && (
                <button type="button" aria-pressed={filter.kind === 'favorites'} aria-label={t('notes.favorites')} onClick={() => setFilter({ kind: filter.kind === 'favorites' ? 'all' : 'favorites' })} className={cn('flex min-h-11 w-12 shrink-0 items-center justify-center rounded-xl transition active:scale-95', filter.kind === 'favorites' ? 'bg-accent text-white' : 'bg-surface text-fg ring-1 ring-inset ring-line')}>
                  <Star className={cn('h-5 w-5', filter.kind !== 'favorites' && 'fill-amber text-amber')} aria-hidden />
                </button>
              )}
              {tags.slice(0, 12).map((x) => (
                <button key={x.tag} type="button" aria-pressed={onTag === x.tag} onClick={() => setTag(onTag === x.tag ? null : x.tag)} className={cn('min-h-11 shrink-0 rounded-xl px-3.5 text-sm font-semibold transition active:scale-95', onTag === x.tag ? 'bg-accent text-white' : 'bg-surface text-fg ring-1 ring-inset ring-line')}>
                  #{x.tag} <span className={cn('tabular', onTag === x.tag ? 'text-white/80' : 'text-muted')}>{x.count}</span>
                </button>
              ))}
            </div>
          )}
          {data.loading ? (
            <LoadingState label={t('common.loading')} lines={4} />
          ) : list.length === 0 ? (
            <EmptyState
              icon={<NotebookPen className="h-6 w-6" aria-hidden />}
              title={data.notes.length === 0 ? t('notes.emptyTitle') : t('notes.emptyFiltered')}
              body={data.notes.length === 0 ? t('notes.emptyBody') : undefined}
            />
          ) : (
            byWhen(list, new Date()).map((g) => (
              <section key={g.when} className="flex flex-col gap-2.5">
                <h2 className="mt-2 text-lg font-bold tracking-tight text-fg">{t(`notes.when.${g.when}`)}</h2>
                <ul className="grid grid-cols-2 gap-2.5 lg:grid-cols-1">
                  {g.notes.map((n) => (
                    <NoteCard key={n.id} note={n} notebook={data.notebooks.find((b) => b.id === n.notebookId)} active={n.id === id} date={fmt.format(new Date(n.updatedAt))} />
                  ))}
                </ul>
              </section>
            ))
          )}
        </section>

        <section className={cn('min-w-0', !current && 'hidden lg:block')}>
          {current ? (
            <>
              <BackTo to="/notes" className="lg:hidden">{t('notes.back')}</BackTo>
              <NoteEditor key={current.id} note={current} data={data} onDeleted={() => navigate('/notes')} />
            </>
          ) : (
            <div className="flex h-full min-h-[16rem] items-center justify-center rounded-2xl bg-surface-2/40 p-8 text-center text-sm text-muted ring-1 ring-line/50">
              {id && !data.loading ? t('errors.notFoundBody') : t('notes.selectHint')}
            </div>
          )}
        </section>
      </div>

      {templatesOpen && <TemplatesDialog data={data} onPick={(tpl) => void create(tpl)} onClose={() => setTemplatesOpen(false)} />}
      {trashOpen && <NotesTrashDialog data={data} onClose={() => setTrashOpen(false)} />}
    </div>
  );
}

/** Uma nota na mesa: o começo do que ela tem (foto, desenho ou texto) e de que caderno é. */
function NoteCard({ note: n, notebook, active, date }: { note: Note; notebook?: Notebook; active: boolean; date: string }) {
  const { t } = useSettings();
  const image = n.blocks.find((b) => b.type === 'image' && b.fileId);
  const url = useObjectUrl(image?.type === 'image' ? image.fileId : null);
  const art = n.blocks.find((b) => b.type === 'drawing' && b.strokes.length > 0);
  const todos = n.blocks.filter((b) => b.type === 'todo' && b.text.trim());
  const ready = todos.filter((b) => b.type === 'todo' && b.checked).length;
  return (
    <li className="min-w-0">
      <Link to={`/notes/${n.id}`} aria-current={active ? 'page' : undefined} className={cn('note-paper relative flex h-full flex-col overflow-hidden rounded-[4px_4px_18px_4px] shadow-soft transition active:scale-[0.98] max-lg:min-h-44', active && 'outline outline-[3px] outline-offset-2 outline-accent')}>
        <span className="absolute inset-x-0 top-0 z-10 h-1.5" style={{ backgroundColor: notebook?.color ?? '#D9A441' }} aria-hidden />
        {url ? <img src={url} alt="" className="h-24 w-full object-cover" /> : art?.type === 'drawing' ? <Sketch strokes={art.strokes} height={art.height} /> : null}
        <span className="flex flex-1 flex-col p-3.5">
          <span className="flex items-start gap-2 pt-0.5">
            <span className="line-clamp-2 min-w-0 flex-1 font-display text-lg font-bold leading-tight">{n.title || t('notes.untitled')}</span>
            {n.favorite && <Star className="mt-0.5 h-4 w-4 shrink-0 fill-[#D98A00] text-[#D98A00]" aria-label={t('notes.favorites')} />}
          </span>
          {notePreview(n) && <span className={cn('font-hand mt-1.5 text-[1.05rem] leading-[1.3] text-[#3c3c55]', url || art ? 'line-clamp-2' : 'line-clamp-5')}>{notePreview(n)}</span>}
          {tagsOf(n).length > 0 && <span className="mt-2 line-clamp-1 text-sm font-semibold text-[#5B34C9]">{tagsOf(n).map((x) => `#${x}`).join(' ')}</span>}
          <span className="mt-auto flex items-center gap-1.5 pt-2.5 text-xs font-medium text-[#55556b]">
            {notebook && <span className="h-3.5 w-2.5 shrink-0 rounded-[2px_4px_4px_2px]" style={{ backgroundColor: notebook.color }} aria-hidden />}
            <span className="min-w-0 flex-1 truncate">{notebook ? notebook.name : date}</span>
            {todos.length > 0 ? <span className="shrink-0 tabular">{t('journal.ofTotal', { done: ready, total: todos.length })}</span> : notebook && <span className="shrink-0">{date}</span>}
          </span>
        </span>
      </Link>
    </li>
  );
}
const Sketch = ({ strokes, height }: { strokes: Stroke[]; height: number }) => {
  const xs = strokes.flatMap((s) => s.points.map((p) => p[0]));
  const ys = strokes.flatMap((s) => s.points.map((p) => p[1]));
  const [x, y] = [Math.max(0, Math.min(...xs) - 20), Math.max(0, Math.min(...ys) - 20)];
  return (
    <svg viewBox={`${x} ${y} ${Math.min(1000, Math.max(...xs) + 20) - x} ${Math.min(height, Math.max(...ys) + 20) - y}`} className="h-24 w-full bg-white" aria-hidden>
      {strokes.map((s, i) => (
        <path key={i} d={strokePath(s.points)} fill="none" strokeLinecap="round" strokeLinejoin="round" stroke={s.color} strokeWidth={strokeWidth(s)} opacity={s.highlight ? 0.35 : 1} />
      ))}
    </svg>
  );
};

/** A estante: cada caderno é um caderno de capa colorida. Tocar abre só as notas dele. */
function Shelf({ data, filter, onFilter, className }: { data: NotesData; filter: Filter; onFilter: (f: Filter) => void; className?: string }) {
  const { t } = useSettings();
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [deletingNb, setDeletingNb] = useState<Notebook | null>(null);
  const [editingNb, setEditingNb] = useState<Notebook | null>(null);
  const fail = (e: unknown) => toast.show(t(failKey(e)), 'error');
  const count = (pred: (n: Note) => boolean) => data.notes.filter(pred).length;
  const loose = count((n) => !n.notebookId);
  const chosen = filter.kind === 'notebook' ? data.notebooks.find((b) => b.id === filter.id) : undefined;
  const group = filter.kind === 'collection' ? data.collections.find((c) => c.id === filter.id) : undefined;
  const cover = (key: string, name: string, n: number, color: string | null, active: boolean, onClick: () => void) => (
    <li key={key} className="shrink-0">
      <button
        type="button"
        aria-pressed={active}
        onClick={onClick}
        className={cn('relative flex h-32 w-[6.5rem] flex-col justify-between overflow-hidden rounded-[6px_16px_16px_6px] p-3 pl-5 text-left transition active:scale-95', color ? 'on-grid text-white' : 'bg-surface-2 text-fg ring-1 ring-inset ring-line', active && 'outline outline-[3px] outline-offset-2 outline-accent')}
        style={color ? { backgroundColor: forWhite(color) } : undefined}
      >
        <span className="absolute inset-y-0 left-0 w-2.5 bg-black/20" aria-hidden />
        <span className="line-clamp-3 w-full break-words font-display font-bold leading-tight">{name}</span>
        <span className="text-2xl font-bold tabular">{n}</span>
      </button>
    </li>
  );
  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <ul aria-label={t('notes.notebooks')} className="-mx-4 flex gap-3 overflow-x-auto px-4 py-1.5 sm:-mx-1.5 sm:px-1.5">
        {cover('all', t('notes.all'), data.notes.length, null, filter.kind === 'all', () => onFilter({ kind: 'all' }))}
        {data.notebooks.map((nb) => {
          const on = filter.kind === 'notebook' && filter.id === nb.id;
          return cover(nb.id, nb.name, count((n) => n.notebookId === nb.id), nb.color, on, () => onFilter(on ? { kind: 'all' } : { kind: 'notebook', id: nb.id }));
        })}
        {data.notebooks.length > 0 && loose > 0 && cover('none', t('notes.noNotebook'), loose, null, filter.kind === 'notebook' && filter.id === null, () => onFilter({ kind: 'notebook', id: null }))}
        <li className="shrink-0">
          <button type="button" onClick={() => setCreating(true)} className="flex h-32 w-[6.5rem] flex-col items-center justify-center gap-2 rounded-[6px_16px_16px_6px] border-2 border-dashed border-line p-2 text-center text-sm font-semibold text-muted transition active:scale-95">
            <Plus className="h-6 w-6" aria-hidden />
            {t('notes.addNotebook')}
          </button>
        </li>
      </ul>
      {data.collections.length > 0 && (
        <div role="group" aria-label={t('notes.collections')} className="-mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {data.collections.map((c) => {
            const on = filter.kind === 'collection' && filter.id === c.id;
            return (
              <button key={c.id} type="button" aria-pressed={on} onClick={() => onFilter(on ? { kind: 'all' } : { kind: 'collection', id: c.id })} className={cn('flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition active:scale-95', on ? 'bg-accent text-white' : 'bg-surface text-fg ring-1 ring-inset ring-line')}>
                <Layers className="h-4 w-4" aria-hidden />
                {c.name}
                <span className={cn('tabular', on ? 'text-white/80' : 'text-muted')}>{count((n) => n.collectionIds.includes(c.id))}</span>
              </button>
            );
          })}
        </div>
      )}
      {(chosen || group) && (
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 flex-1 truncate text-xl font-bold tracking-tight text-fg">{(chosen ?? group)!.name}</h2>
          {chosen && <IconButton label={t('notes.editNotebook', { name: chosen.name })} icon={<Pencil className="h-5 w-5" />} onClick={() => setEditingNb(chosen)} />}
          {group && (
            <IconButton
              label={t('notes.deleteCollection', { name: group.name })}
              icon={<Trash2 className="h-5 w-5" />}
              onClick={() => {
                void deleteCollection(group.id).catch(fail);
                onFilter({ kind: 'all' });
              }}
            />
          )}
        </div>
      )}
      {creating && <NewShelfDialog data={data} onClose={() => setCreating(false)} />}
      {editingNb && (
        <NotebookDialog
          notebook={editingNb}
          onClose={() => setEditingNb(null)}
          onDelete={() => {
            setDeletingNb(editingNb);
            setEditingNb(null);
          }}
        />
      )}
      <ConfirmDialog
        open={!!deletingNb}
        danger
        title={deletingNb ? t('notes.deleteNotebookTitle', { name: deletingNb.name }) : ''}
        body={t('notes.deleteNotebookBody')}
        confirmLabel={deletingNb ? t('notes.deleteNotebook', { name: deletingNb.name }) : ''}
        cancelLabel={t('common.cancel')}
        onCancel={() => setDeletingNb(null)}
        onConfirm={() => {
          const target = deletingNb;
          setDeletingNb(null);
          if (target) {
            void deleteNotebook(target.id).catch(fail);
            if (filter.kind === 'notebook' && filter.id === target.id) onFilter({ kind: 'all' });
          }
        }}
      />
    </div>
  );
}

/** Caderno (uma nota fica em um só) ou coleção (junta notas de vários cadernos). */
function NewShelfDialog({ data, onClose }: { data: NotesData; onClose: () => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const [kind, setKind] = useState<'notebook' | 'collection'>('notebook');
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(LIST_COLORS[data.notebooks.length % LIST_COLORS.length]!);
  const [busy, lock] = useLock();
  const save = lock(() => (kind === 'notebook' ? createNotebook(name, color) : createCollection(name)).then(() => (playSfx('added'), onClose()), (e: unknown) => toast.show(t(failKey(e)), 'error')));
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t(kind === 'notebook' ? 'notes.addNotebook' : 'notes.addCollection')}
      footer={
        <Button variant="primary" loading={busy} disabled={!name.trim()} onClick={() => void save()}>
          {t('common.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <Segmented label={t('notes.organize')} value={kind} onChange={setKind} options={[{ value: 'notebook', label: t('notes.notebook') }, { value: 'collection', label: t('notes.collection') }]} />
        <p className="text-sm text-muted">{t(kind === 'notebook' ? 'notes.notebookHint' : 'notes.collectionHint')}</p>
        <Input autoFocus aria-label={t(kind === 'notebook' ? 'notes.notebookName' : 'notes.collectionName')} placeholder={t(kind === 'notebook' ? 'notes.notebookName' : 'notes.collectionName')} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && name.trim() && save()} />
        {kind === 'notebook' && <ColorPicker value={color} onChange={setColor} label={t('projects.fields.color')} showLabel />}
      </div>
    </Dialog>
  );
}

/** Nome e cor do caderno; apagar fica aqui também (com confirmação). */
function NotebookDialog({ notebook, onClose, onDelete }: { notebook: Notebook; onClose: () => void; onDelete: () => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const [name, setName] = useState(notebook.name);
  const [color, setColor] = useState(notebook.color);
  const save = () =>
    void updateNotebook(notebook.id, { name, color }).then(onClose, (e: unknown) => toast.show(t(failKey(e)), 'error'));
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.cancel')}
      title={t('notes.editNotebook', { name: notebook.name })}
      footer={
        <>
          <Button variant="danger" className="mr-auto" icon={<Trash2 className="h-4 w-4" />} onClick={onDelete}>
            {t('notes.deleteNotebook', { name: notebook.name })}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" disabled={!name.trim()} onClick={save}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Input aria-label={t('notes.notebookName')} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && name.trim() && save()} />
        <ColorPicker value={color} onChange={setColor} label={t('projects.fields.color')} showLabel />
      </div>
    </Dialog>
  );
}

function TemplatesDialog({ data, onPick, onClose }: { data: NotesData; onPick: (tpl: NoteTemplate) => void; onClose: () => void }) {
  const { t } = useSettings();
  return (
    <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t('notes.templates')}>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {data.templates.map((tpl) => (
          <li key={tpl.id} className="flex items-stretch gap-1">
            <button type="button" onClick={() => onPick(tpl)} className="flex min-h-[3.5rem] flex-1 flex-col justify-center rounded-xl bg-surface-2 px-4 py-3 text-left ring-1 ring-line/60 hover:bg-surface-3">
              <span className="font-medium text-fg">{tpl.name}</span>
              <span className="mt-0.5 line-clamp-1 text-xs text-muted">{notePreview({ title: '', blocks: tpl.blocks }, 60) || tpl.blocks.length}</span>
            </button>
            {!tpl.builtin && <IconButton size="sm" label={t('notes.deleteTemplate', { name: tpl.name })} icon={<X className="h-4 w-4" />} className="self-center" onClick={() => void deleteTemplate(tpl.id)} />}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

function NotesTrashDialog({ data, onClose }: { data: NotesData; onClose: () => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const [purging, setPurging] = useState<Note | null>(null);
  return (
    <>
      <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t('notes.trash')}>
        {data.trash.length === 0 ? (
          <EmptyState icon={<Trash2 className="h-6 w-6" aria-hidden />} title={t('notes.trashEmpty')} />
        ) : (
          <ul className="flex flex-col divide-y divide-line/60">
            {data.trash.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center gap-2 py-3">
                <span className="min-w-0 flex-1 truncate font-medium text-fg">{n.title || t('notes.untitled')}</span>
                <Button size="sm" icon={<RotateCcw className="h-4 w-4" aria-hidden />} onClick={() => void restoreNote(n.id)}>
                  {t('notes.restoreNote')}
                </Button>
                <Button size="sm" variant="danger" onClick={() => setPurging(n)}>
                  {t('notes.purge')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Dialog>
      <ConfirmDialog
        open={!!purging}
        danger
        title={purging ? t('notes.purgeTitle', { title: purging.title || t('notes.untitled') }) : ''}
        body={t('notes.purgeBody')}
        confirmLabel={t('notes.purge')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setPurging(null)}
        onConfirm={() => {
          const target = purging;
          setPurging(null);
          if (target) void purgeForever([{ table: 'notes', id: target.id }]).then(() => toast.show(t('notes.purge')));
        }}
      />
    </>
  );
}
