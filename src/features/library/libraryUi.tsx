import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AudioLines, BookOpen, Camera, Check, Copy, Crop, Download, ExternalLink, FileSpreadsheet, FileText, FileUp, Film, Image as ImageIcon, Link2, Plus, Presentation, Quote, Trash2, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { createItem, importFiles, LibraryRuleError, linkItem, prepareImport, softDeleteItem, restoreItem, unlinkItem, updateItem, type ImportCandidate } from '@/data/libraryRepo';
import type { EntityRef } from '@/domain/entity';
import { formatBytes, metaOf, normalizeTags, READ_STATUSES, type ItemMeta, type LibraryCollection, type LibraryItem, type LibraryKind } from '@/domain/library';
import { isOpenGoal } from '@/domain/goals';
import { sameThing } from '@/domain/habitLink';
import { readTitle, suggestTags } from '@/domain/libraryTags';
import { iconFor } from '@/domain/routeIcons';
import { storeNoteFile } from '@/data/notesRepo';
import { usePhoto } from '@/ui/usePhoto';
import { playSfx } from '@/services/sfx';
import { saveFile } from '@/features/files/saveFile';
import { useObjectUrl } from '@/features/files/useObjectUrl';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Field, Input, Select, Textarea } from '@/ui/Field';
import { IconButton } from '@/ui/IconButton';
import { useToast } from '@/ui/toast';
import { cn } from '@/ui/cn';
import { useLock } from '@/ui/inFlight';

export const KIND_ICON: Record<LibraryKind, typeof FileText> = {
  pdf: FileText,
  document: FileText,
  presentation: Presentation,
  spreadsheet: FileSpreadsheet,
  image: ImageIcon,
  video: Film,
  audio: AudioLines,
  link: Link2,
  book: BookOpen,
  reference: Quote,
};

/* ---------- Ligações com os módulos (Parte 18.4) ---------- */

export const LIB_REF_TYPES = ['subject', 'language', 'project', 'goal', 'instrument', 'sport', 'habit'] as const;
export type LibRefType = (typeof LIB_REF_TYPES)[number];
export const LIB_REF_PATH: Record<LibRefType, string> = { subject: '/academy/subjects/', language: '/languages/', project: '/projects/', goal: '/goals/', instrument: '/music/', sport: '/sports/', habit: '/habits/' };

export function useRefOptions() {
  return useLiveQuery(async () => {
    const db = getDb();
    const years = new Map((await db.academicYears.toArray()).map((y) => [y.id, y.label]));
    const out: Record<LibRefType, Array<{ id: string; name: string }>> = {
      subject: (await db.subjects.filter((s) => !s.deletedAt).toArray()).map((s) => ({ id: s.id, name: `${s.name}${years.get(s.yearId) ? ` · ${years.get(s.yearId)}` : ''}` })),
      language: (await db.languages.filter((l) => !l.deletedAt).toArray()).map((l) => ({ id: l.id, name: l.name })),
      project: (await db.projects.filter((p) => !p.deletedAt).toArray()).map((p) => ({ id: p.id, name: p.name })),
      goal: (await db.goals.filter((g) => !g.deletedAt && isOpenGoal(g)).toArray()).map((g) => ({ id: g.id, name: g.name })),
      instrument: (await db.instruments.filter((i) => !i.deletedAt).toArray()).map((i) => ({ id: i.id, name: i.name })),
      sport: (await db.sports.filter((s) => !s.deletedAt).toArray()).map((s) => ({ id: s.id, name: s.name })),
      habit: (await db.habits.filter((h) => !h.deletedAt).toArray()).map((h) => ({ id: h.id, name: h.name })),
    };
    for (const k of LIB_REF_TYPES) out[k].sort((a, b) => a.name.localeCompare(b.name));
    return out;
  }, []);
}

/** Abre o arquivo guardado (nova aba) ou baixa (Parte 18.5: exportação). */
export function FileActions({ item }: { item: LibraryItem }) {
  const { t } = useSettings();
  const url = useObjectUrl(item.fileId);
  const toast = useToast();
  if (!item.fileId) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {url && (
        <a href={url} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-surface-2 px-3 text-sm text-fg ring-1 ring-inset ring-line hover:bg-surface-3">
          <ExternalLink className="h-4 w-4" aria-hidden />
          {t('library.open')}
        </a>
      )}
      <Button
        size="sm"
        variant="secondary"
        icon={<Download className="h-4 w-4" />}
        onClick={() =>
          void getDb()
            .files.get(item.fileId!)
            .then(async (f) => {
              if (f) await saveFile(new File([f.blob], item.fileName || f.name, { type: f.mime }));
              else toast.show(t('library.errors.missingFile'), 'error');
            })
        }
      >
        {t('library.download')}
      </Button>
    </div>
  );
}

/** Miniatura: a capa ou a foto; ícone para o resto. */
export function Thumb({ item, className }: { item: LibraryItem; className?: string }) {
  const url = useObjectUrl(item.coverId ?? (item.kind === 'image' ? item.fileId : null));
  const Icon = KIND_ICON[item.kind];
  if (url ?? item.coverUrl) return <img src={(url ?? item.coverUrl)!} alt="" className={cn('object-cover', className)} />;
  return (
    <span className={cn('flex items-center justify-center bg-surface-2 text-muted', className)}>
      <Icon className="h-6 w-6" aria-hidden />
    </span>
  );
}

/* ---------- Editar material ---------- */

const LINKABLE = ['goal', 'project', 'subject', 'instrument', 'language', 'sport'] as const;
const chip = (on: boolean) => cn('inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[0.95rem] font-medium transition active:scale-95', on ? 'bg-accent text-white' : 'bg-surface-2 text-fg ring-1 ring-inset ring-line');

/** Adicionar ou editar: o nome (ou um link), a foto da capa e o resto o app sugere. */
export function ItemDialog({ item, collections, preset, refs, onClose }: { item?: LibraryItem; collections: LibraryCollection[]; folders?: string[]; preset?: Partial<ItemMeta>; refs?: EntityRef[]; onClose: () => void }) {
  const { t, settings } = useSettings();
  const [locked, lock] = useLock();
  const toast = useToast();
  const options = useRefOptions();
  const all = useLiveQuery(() => getDb().libraryItems.filter((i) => !i.deletedAt).toArray(), []);
  const [meta, setMeta] = useState<ItemMeta>(() => (item ? metaOf(item) : { kind: 'book', title: '', author: '', url: '', folder: '', category: '', tags: [], collectionIds: [], favorite: false, readStatus: 'reading', notes: '', coverId: null, ...preset }));
  const [links, setLinks] = useState<EntityRef[]>(() => item?.refs ?? refs ?? []);
  const [touched, setTouched] = useState(false);
  const [tag, setTag] = useState('');
  const [busy, setBusy] = useState(false);
  const cover = useObjectUrl(meta.coverId ?? (item?.kind === 'image' ? item.fileId : null));
  const set = (p: Partial<ItemMeta>) => setMeta((m) => ({ ...m, ...p }));
  const read = item ? { title: meta.title, url: '' } : readTitle(meta.title);
  const isLink = !item && !!read.url;
  const kind: LibraryKind = isLink ? 'link' : meta.kind;
  const title = read.title.trim();

  const known = useMemo(() => LINKABLE.flatMap((type) => (options?.[type] ?? []).map((o) => ({ type, ...o }))), [options]);
  const has = (list: EntityRef[], o: { type: string; id: string }) => list.some((r) => r.type === o.type && r.id === o.id);
  // "Hunger Games" já vem ligado a "Ler Hunger Games até o fim das férias", até a pessoa mexer.
  const guess = useMemo(() => (item || touched || !title ? [] : known.filter((o) => sameThing(title, o.name, iconFor(o.name)))), [item, touched, title, known]);
  const linked = touched || item ? links : [...links, ...guess.filter((o) => !has(links, o)).map(({ type, id }) => ({ type, id }))];
  const names = known.filter((o) => has(linked, o)).map((o) => o.name);
  const shown = [...known].sort((a, b) => Number(has(linked, b)) - Number(has(linked, a))).slice(0, Math.max(10, linked.length));
  const ideas = suggestTags({ title, url: read.url || meta.url, kind, author: meta.author, tags: meta.tags, linked: names, pt: settings.locale === 'pt-BR' }, all ?? []);
  const addTag = (raw: string) => {
    const next = normalizeTags([...meta.tags, ...raw.split(',')]);
    set({ tags: next });
    setTag('');
  };

  const pick = async (f: File) => {
    setBusy(true);
    try {
      set({ coverId: (await storeNoteFile(f, f.name)).id });
    } catch {
      toast.show(t('journal.photoFailed'), 'error');
    } finally {
      setBusy(false);
    }
  };
  const photo = usePhoto({ aspect: 3 / 4, label: t('library.coverPick'), onPhoto: pick });
  const adjust = async () => {
    const f = meta.coverId ? await getDb().files.get(meta.coverId) : undefined;
    if (f) photo.adjust(f.blob);
  };
  const save = lock(async () => {
    const data: ItemMeta = { ...meta, title, kind, url: read.url || meta.url, readStatus: kind === 'book' ? meta.readStatus : null, tags: normalizeTags([...meta.tags, ...tag.split(',')]) };
    try {
      if (item) {
        await updateItem(item.id, data);
        for (const r of item.refs) if (!has(links, r)) await unlinkItem(item.id, r);
        for (const r of links) if (!has(item.refs, r)) await linkItem(item.id, r);
      } else await createItem(data, linked);
      playSfx('added');
      toast.show(t('library.saved'));
      onClose();
    } catch (e) {
      const code = e instanceof LibraryRuleError ? e.code : 'invalid';
      toast.show(code === 'duplicate' ? t('library.errors.duplicateLink') : meta.url && !/^https?:\/\//i.test(meta.url) ? t('library.errors.url') : t('library.errors.invalid'), 'error');
    }
  });
  const remove = async () => {
    if (!item) return;
    await softDeleteItem(item.id);
    toast.show(t('library.moved'), 'success', { label: t('notes.undo'), run: () => void restoreItem(item.id) });
    onClose();
  };
  const head = 'text-base font-bold text-fg';
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      size="lg"
      title={item ? item.title : t('library.add')}
      description={item?.fileId ? `${item.fileName} · ${formatBytes(item.size, settings.locale)}` : undefined}
      footer={
        <>
          {item && (
            <Button variant="danger" className="mr-auto" icon={<Trash2 className="h-4 w-4" />} onClick={() => void remove()}>
              {t('library.delete')}
            </Button>
          )}
          <Button loading={locked} variant="primary" disabled={!title || busy} onClick={() => void save()}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {item && <FileActions item={item} />}
        <Field label={t('library.fields.title')}>{(id) => <Input id={id} autoFocus={!item} value={meta.title} maxLength={item ? 200 : 1000} placeholder={t('library.titleHint')} onChange={(e) => set({ title: e.target.value })} />}</Field>
        <div className="flex items-start gap-4">
          {photo.element}
          <div className="flex w-24 shrink-0 flex-col gap-1">
            <button type="button" onClick={photo.pick} aria-label={t(cover ? 'library.coverChange' : 'library.coverAdd')} className={cn('relative flex aspect-[3/4] w-24 shrink-0 flex-col items-center justify-center gap-1.5 overflow-hidden rounded-2xl text-sm font-semibold transition active:scale-95', cover ? 'shadow-lift' : 'border-2 border-dashed border-accent/50 bg-accent/10 text-accent')}>
            {cover ? (
              <>
                <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" />
                <span className="absolute bottom-1.5 right-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white">
                  <Camera className="h-4 w-4" aria-hidden />
                </span>
              </>
            ) : (
              <>
                <Camera className={cn('h-7 w-7', busy && 'animate-pulse')} aria-hidden />
                <span className="px-2 leading-tight">{t('library.coverAdd')}</span>
              </>
            )}
          </button>
            {meta.coverId && (
              <button type="button" onClick={() => void adjust()} className="flex min-h-11 items-center justify-center gap-1.5 text-sm font-semibold text-accent">
                <Crop className="h-4 w-4" aria-hidden />
                {t('photo.adjustShort')}
              </button>
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            {isLink ? (
              <p className="flex items-center gap-2 text-sm text-muted">
                <Link2 className="h-4 w-4 shrink-0 text-accent" aria-hidden />
                {t('library.asLink', { title })}
              </p>
            ) : kind === 'book' ? (
              <Field label={t('library.fields.author')} optionalLabel={t('common.optional')}>
                {(id) => <Input id={id} value={meta.author} maxLength={200} autoCorrect="off" autoCapitalize="words" spellCheck={false} onChange={(e) => set({ author: e.target.value })} />}
              </Field>
            ) : null}
            {item && item.kind === 'link' && <Field label={t('library.fields.url')}>{(id) => <Input id={id} type="url" inputMode="url" value={meta.url} onChange={(e) => set({ url: e.target.value.trim() })} />}</Field>}
          </div>
        </div>
        {item?.url && (
          <a href={item.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 w-fit items-center gap-2 rounded-2xl bg-accent px-4 font-semibold text-white">
            <ExternalLink className="h-4 w-4" aria-hidden />
            {t('library.open')}
          </a>
        )}

        {kind === 'book' && (
          <div role="group" aria-label={t('library.fields.readStatus')} className="grid grid-cols-3 gap-2">
            {READ_STATUSES.map((s) => (
              <button key={s} type="button" aria-pressed={meta.readStatus === s} onClick={() => set({ readStatus: s })} className={cn(chip(meta.readStatus === s), 'justify-center whitespace-nowrap px-1')}>
                {t(`library.readStatuses.${s}`)}
              </button>
            ))}
          </div>
        )}

        {shown.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className={head}>{t('library.partOf')}</h3>
            <div className="flex flex-wrap gap-2">
              {shown.map((o) => {
                const on = has(linked, o);
                return (
                  <button
                    key={`${o.type}:${o.id}`}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      setTouched(true);
                      setLinks(on ? linked.filter((r) => !(r.type === o.type && r.id === o.id)) : [...linked, { type: o.type, id: o.id }]);
                    }}
                    className={chip(on)}
                  >
                    {on && <Check className="h-4 w-4" aria-hidden />}
                    {o.name}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section className="flex flex-col gap-2">
          <h3 className={head}>{t('library.fields.tags')}</h3>
          <div className="flex flex-wrap gap-2">
            {meta.tags.map((x) => (
              <button key={x} type="button" aria-label={t('library.tagRemove', { tag: x })} onClick={() => set({ tags: meta.tags.filter((y) => y !== x) })} className={chip(true)}>
                {x}
                <X className="h-4 w-4" aria-hidden />
              </button>
            ))}
            {ideas.map((x) => (
              <button key={x} type="button" aria-label={t('library.tagAdd', { tag: x })} onClick={() => addTag(x)} className={cn(chip(false), 'text-muted')}>
                <Plus className="h-4 w-4" aria-hidden />
                {x}
              </button>
            ))}
          </div>
          <Input
            aria-label={t('library.tagNew')}
            placeholder={t('library.tagNew')}
            value={tag}
            maxLength={40}
            enterKeyHint="done"
            onChange={(e) => (e.target.value.endsWith(',') ? addTag(e.target.value) : setTag(e.target.value))}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || !tag.trim()) return;
              e.preventDefault();
              addTag(tag);
            }}
          />
        </section>

        {collections.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className={head}>{t('library.fields.collections')}</h3>
            <div className="flex flex-wrap gap-2">
              {collections.map((c) => {
                const on = meta.collectionIds.includes(c.id);
                return (
                  <button key={c.id} type="button" aria-pressed={on} onClick={() => set({ collectionIds: on ? meta.collectionIds.filter((x) => x !== c.id) : [...meta.collectionIds, c.id] })} className={chip(on)}>
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} aria-hidden />
                    {c.name}
                  </button>
                );
              })}
            </div>
          </section>
        )}
        <Field label={t('library.fields.notes')} optionalLabel={t('common.optional')}>
          {(id) => <Textarea id={id} rows={2} maxLength={20000} value={meta.notes} onChange={(e) => set({ notes: e.target.value })} />}
        </Field>
      </div>
    </Dialog>
  );
}

/* ---------- Importação com prévia (Parte 18.3) ---------- */

export function ImportDialog({ collections, onClose, refs }: { collections: LibraryCollection[]; folders?: string[]; onClose: () => void; refs?: EntityRef }) {
  const { t, settings } = useSettings();
  const [, lock] = useLock();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [cands, setCands] = useState<ImportCandidate[] | null>(null);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [collectionIds, setCollectionIds] = useState<string[]>([]);
  const [tags, setTags] = useState('');
  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    setReading(true);
    try {
      setCands(await prepareImport(Array.from(files)));
    } finally {
      setReading(false);
    }
  };
  const chosen = useMemo(() => cands?.filter((c) => c.include && !c.tooLarge) ?? [], [cands]);
  const confirm = lock(async () => {
    if (!cands) return;
    setBusy(true);
    try {
      const before = new Set((await getDb().libraryItems.toCollection().primaryKeys()) as string[]);
      const n = await importFiles(cands, { folder: '', collectionIds, tags: tags.split(',').map((x) => x.trim()).filter(Boolean) });
      if (refs) for (const id of (await getDb().libraryItems.toCollection().primaryKeys()) as string[]) if (!before.has(id)) await linkItem(id, refs);
      toast.show(t('library.imported', { count: n }));
      onClose();
    } catch (e) {
      toast.show(e instanceof LibraryRuleError && e.code === 'quota' ? t('library.errors.quota') : t('library.errors.import'), 'error');
    } finally {
      setBusy(false);
    }
  });
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      size="lg"
      title={t('library.import')}
      description={t('library.importHint')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          {cands && (
            <Button variant="primary" loading={busy} disabled={!chosen.length || busy} onClick={() => void confirm()}>
              {t('library.importConfirm', { count: chosen.length })}
            </Button>
          )}
        </>
      }
    >
      <input ref={input} type="file" multiple className="hidden" onChange={(e) => void pick(e.target.files).then(() => (e.target.value = ''))} />
      {!cands ? (
        <div className="flex flex-col items-start gap-3">
          <Button variant="primary" icon={<FileUp className="h-4 w-4" />} loading={reading} onClick={() => input.current?.click()}>
            {t('library.chooseFiles')}
          </Button>
          <p className="text-sm text-muted">{t('library.importTypes')}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <ul className="flex max-h-[40vh] flex-col divide-y divide-line/60 overflow-auto rounded-xl ring-1 ring-line">
            {cands.map((c, i) => (
              <li key={`${c.name}-${i}`} className={cn('flex items-center gap-3 px-3 py-2 text-sm', (c.duplicateOf || c.tooLarge) && 'bg-warning/5')}>
                <input type="checkbox" aria-label={c.name} checked={c.include} disabled={c.tooLarge} onChange={(e) => setCands((cs) => cs && cs.map((x, j) => (j === i ? { ...x, include: e.target.checked } : x)))} className="h-4 w-4 accent-[rgb(var(--accent))]" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-fg">{c.name}</span>
                  <span className="block text-xs text-muted">
                    {t(`library.kinds.${c.kind}`)} · {formatBytes(c.size, settings.locale)}
                  </span>
                </span>
                {c.tooLarge ? (
                  <Badge tone="danger">{t('library.tooLarge')}</Badge>
                ) : c.duplicateOf ? (
                  <span className="inline-flex items-center gap-1 text-xs text-warning" title={c.duplicateOf.title}>
                    <Copy className="h-3.5 w-3.5" aria-hidden />
                    {c.duplicateOf.id ? t('library.alreadyIn', { title: c.duplicateOf.title }) : t('library.repeatedHere')}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
          {cands.some((c) => c.duplicateOf) && <p className="text-xs text-muted">{t('library.duplicateHint')}</p>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t('library.fields.tags')} optionalLabel={t('common.optional')}>
              {(id) => <Input id={id} value={tags} placeholder={t('library.tagsHint')} onChange={(e) => setTags(e.target.value)} />}
            </Field>
          </div>
          {collections.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {collections.map((c) => {
                const on = collectionIds.includes(c.id);
                return (
                  <button key={c.id} type="button" aria-pressed={on} onClick={() => setCollectionIds(on ? collectionIds.filter((x) => x !== c.id) : [...collectionIds, c.id])} className={cn('rounded-full px-3 py-1.5 text-sm ring-1 ring-inset', on ? 'bg-accent/15 text-accent ring-accent/40' : 'bg-surface-2 text-muted ring-line')}>
                    {c.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}

/* ---------- Da Library (nos Materiais de cada módulo) ---------- */

/** Materiais da Library ligados a um registro de outro módulo: ligar um que já existe ou enviar um novo. */
export function LibraryLinked({ refType, refId }: { refType: LibRefType; refId: string }) {
  const { t } = useSettings();
  const all = useLiveQuery(() => getDb().libraryItems.filter((i) => !i.deletedAt).toArray(), []) ?? [];
  const collections = (useLiveQuery(() => getDb().libraryCollections.toArray(), []) ?? []).filter((c) => !c.deletedAt);
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<LibraryItem | null>(null);
  const linked = all.filter((i) => i.refs.some((r) => r.type === refType && r.id === refId));
  const others = all.filter((i) => !linked.includes(i)).sort((a, b) => a.title.localeCompare(b.title));
  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="min-w-0 flex-1 text-sm font-semibold text-fg">{t('library.fromLibrary')}</h3>
        {others.length > 0 && (
          <Select aria-label={t('library.addFromLibrary')} value="" onChange={(e) => e.target.value && void linkItem(e.target.value, { type: refType, id: refId })} className="h-9 w-auto max-w-56">
            <option value="">{t('library.addFromLibrary')}</option>
            {others.map((i) => (
              <option key={i.id} value={i.id}>
                {i.title}
              </option>
            ))}
          </Select>
        )}
        <Button size="sm" variant="secondary" icon={<FileUp className="h-4 w-4" />} onClick={() => setImporting(true)}>
          {t('library.uploadHere')}
        </Button>
      </div>
      {linked.length === 0 ? (
        <p className="text-sm text-muted">{t('library.noneLinked')}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {linked.map((i) => (
            <li key={i.id} className="flex items-center gap-2 rounded-2xl bg-surface p-2 shadow-soft ring-1 ring-line/70">
              <button type="button" onClick={() => setEditing(i)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <Thumb item={i} className="h-11 w-11 shrink-0 rounded-lg" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-fg">{i.title}</span>
                  <span className="block truncate text-xs text-muted">{t(`library.kinds.${i.kind}`)}</span>
                </span>
              </button>
              {i.url && (
                <a href={i.url} target="_blank" rel="noreferrer" aria-label={t('library.open')} className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg">
                  <ExternalLink className="h-4 w-4" />
                </a>
              )}
              <IconButton label={t('library.unlink')} icon={<X className="h-4 w-4" />} onClick={() => void unlinkItem(i.id, { type: refType, id: refId })} />
            </li>
          ))}
        </ul>
      )}
      {importing && <ImportDialog collections={collections} folders={[]} refs={{ type: refType, id: refId }} onClose={() => setImporting(false)} />}
      {editing && <ItemDialog item={editing} collections={collections} folders={[]} onClose={() => setEditing(null)} />}
    </section>
  );
}
