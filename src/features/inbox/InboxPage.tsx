import { useMemo, useRef, useState } from 'react';
import { MODULE_COLORS } from '@/app/moduleColors';
import { MODULES, type NavModuleId as ModuleId } from '@/app/modules';
import { deliveriesOf, sentPath, type Delivery, type Home } from '@/data/inboxSend';
import { playSfx } from '@/services/sfx';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowRight,
  Clock,
  FileText,
  Inbox as InboxIcon,
  Mic,
  Paperclip,
  RotateCcw,
  Square,
} from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import {
  archive,
  captureFile,
  captureText,
  convertToEvent,
  convertToLibrary,
  convertToNote,
  convertToTask,
  InboxRuleError,
  reopen,
  restoreItem,
  snooze,
  softDeleteItem,
  unsnooze,
} from '@/data/inboxRepo';
import { addDays, formatDateKey, todayKey, type DateKey } from '@/domain/dates';
import { emptyEventInput } from '@/domain/events';
import { findDuplicates, suggest, type InboxItem, type Suggestion } from '@/domain/inbox';
import { emptyTaskInput, normalizeTags } from '@/domain/tasks';
import { useEventEditor } from '@/features/calendar/EventEditor';
import { useCalendarData } from '@/features/calendar/useCalendarData';
import { useTaskEditor } from '@/features/tasks/TaskEditor';
import { useAudioRecorder } from './useAudioRecorder';
import { useObjectUrl } from '@/features/files/useObjectUrl';
import { useNavigate } from 'react-router-dom';
import { textToBlocks, type Block } from '@/domain/notes';
import { emptyNoteInput } from '@/data/notesRepo';
import { formatBytes } from '@/services/storage';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Field, Input } from '@/ui/Field';
import { PageHeader } from '@/ui/PageHeader';
import { EmptyState, LoadingState } from '@/ui/States';
import { failKey } from '@/ui/failKey';
import { useToast } from '@/ui/toast';
import { cn } from '@/ui/cn';
import { useLock, wipe } from '@/ui/inFlight';

type Tab = 'open' | 'snoozed' | 'processed' | 'archived';
const TABS: Tab[] = ['open', 'snoozed', 'processed', 'archived'];

export function InboxPage() {
  const { t } = useSettings();
  const items = useLiveQuery(() => getDb().inbox.orderBy('createdAt').reverse().toArray(), []);
  const [tab, setTab] = useState<Tab>('open');
  const today = todayKey();

  const groups = useMemo(() => {
    const list = (items ?? []).filter((i) => !i.deletedAt);
    return {
      open: list.filter((i) => i.status === 'open' && (!i.snoozedUntil || i.snoozedUntil <= today)),
      snoozed: list.filter((i) => i.status === 'open' && i.snoozedUntil && i.snoozedUntil > today),
      processed: list.filter((i) => i.status === 'processed'),
      archived: list.filter((i) => i.status === 'archived'),
    } satisfies Record<Tab, InboxItem[]>;
  }, [items, today]);

  const shown = groups[tab];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-surface-3 text-muted">
            <InboxIcon className="h-7 w-7" aria-hidden />
          </div>
        }
        title={t('modules.inbox')}
        description={t('moduleSummary.inbox')}
      />

      <CaptureBox />

      <div>
        <div role="tablist" aria-label={t('modules.inbox')} className="grid grid-cols-2 gap-1 rounded-2xl bg-surface-2 p-1 sm:inline-flex">
          {TABS.map((id) => (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn('inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition', tab === id ? 'bg-surface text-fg shadow-soft ring-1 ring-line' : 'text-muted hover:text-fg')}
            >
              {t(`inbox.tabs.${id}`)}
              <span className="rounded-full bg-surface-3 px-1.5 text-xs tabular">{groups[id].length}</span>
            </button>
          ))}
        </div>
      </div>

      {!items ? (
        <LoadingState label={t('common.loading')} lines={4} />
      ) : shown.length === 0 ? (
        <EmptyState icon={<InboxIcon className="h-6 w-6" aria-hidden />} title={t(`inbox.empty.${tab}`)} body={tab === 'open' ? t('inbox.empty.openBody') : undefined} />
      ) : (
        <ul className="flex flex-col gap-6">
          {shown.map((item) => (
            <li key={item.id}>
              <ItemCard item={item} openItems={groups.open} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------- Captura ---------- */

function CaptureBox() {
  const { t } = useSettings();
  const toast = useToast();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const recorder = useAudioRecorder(async (blob, name) => {
    await saveFile(blob, name);
  });

  const reportError = (e: unknown) => {
    if (e instanceof InboxRuleError && e.code === 'too_large') toast.show(t('inbox.fileTooLarge'), 'error');
    else if (e instanceof InboxRuleError && e.code === 'quota') toast.show(t('inbox.quota'), 'error');
    else toast.show(t('errors.saveFailed'), 'error');
  };

  const saveText = async () => {
    if (!text.trim()) return;
    const value = text;
    // Limpa na hora: a próxima captura pode começar sem esperar.
    setText('');
    setBusy(true);
    try {
      await captureText(value);
      toast.show(t('inbox.captured'));
    } catch (e) {
      setText((cur) => cur || value);
      reportError(e);
    } finally {
      setBusy(false);
    }
  };

  const saveFile = async (blob: Blob, name: string) => {
    setBusy(true);
    try {
      const r = await captureFile(blob, name, text);
      wipe(setText, text);
      toast.show(r.reusedFile ? t('inbox.fileReused') : t('inbox.captured'), r.reusedFile ? 'info' : 'success');
    } catch (e) {
      reportError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-3xl bg-surface p-3 shadow-soft ring-1 ring-line/70 sm:p-4">
      <label htmlFor="inbox-capture" className="sr-only">
        {t('inbox.capturePlaceholder')}
      </label>
      <textarea
        id="inbox-capture"
        value={text}
        rows={2}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            void saveText();
          }
        }}
        placeholder={t('inbox.capturePlaceholder')}
        className="w-full resize-none bg-transparent px-2 py-1.5 text-base leading-relaxed text-fg placeholder:text-subtle focus:outline-none"
      />
      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-line/60 pt-3">
        <input
          ref={fileInput}
          type="file"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void saveFile(f, f.name);
            e.target.value = '';
          }}
        />
        <Button size="sm" variant="ghost" icon={<Paperclip className="h-4 w-4" aria-hidden />} onClick={() => fileInput.current?.click()} disabled={busy}>
          {t('inbox.addFile')}
        </Button>
        {recorder.supported ? (
          recorder.recording ? (
            <Button size="sm" variant="danger" icon={<Square className="h-4 w-4" aria-hidden />} onClick={recorder.stop}>
              {t('inbox.stopRecording')} · {t('inbox.recording', { seconds: recorder.seconds })}
            </Button>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              icon={<Mic className="h-4 w-4" aria-hidden />}
              disabled={busy}
              onClick={() => void recorder.start().catch(() => toast.show(t('inbox.micDenied'), 'error'))}
            >
              {t('inbox.record')}
            </Button>
          )
        ) : (
          <span className="text-xs text-subtle">{t('inbox.audioUnsupported')}</span>
        )}
        <span className="hidden text-xs text-subtle md:inline">{t('inbox.captureHint')}</span>
        <Button size="sm" variant="primary" className="ml-auto" onClick={() => void saveText()} disabled={!text.trim()} loading={busy}>
          {t('inbox.capture')}
        </Button>
      </div>
    </div>
  );
}

/* ---------- Item ---------- */

/** O que o app faria com isto, com a cara do módulo. */
const HOME: Record<Home, ModuleId> = { finance: 'finance', languages: 'languages', sports: 'sports', academy: 'academy' };
const PLAIN = { task: 'tasks', event: 'calendar', note: 'notes', library: 'library' } as const;
type Plain = keyof typeof PLAIN;

function ItemCard({ item, openItems }: { item: InboxItem; openItems: InboxItem[] }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const tasks = useTaskEditor();
  const events = useEventEditor();
  const navigate = useNavigate();
  const fileUrl = useObjectUrl(item.fileId);
  const today = todayKey();
  const s = useMemo(() => suggest(item), [item]);
  const homes = useLiveQuery(() => (item.status === 'open' ? deliveriesOf(item, today, (name) => t('dayTalk.gradeName', { name })) : Promise.resolve([])), [item, today]);
  const [converting, setConverting] = useState<'task' | 'event' | 'note' | null>(null);
  const fmt = new Intl.DateTimeFormat(settings.locale, { dateStyle: 'medium', timeStyle: 'short' });

  const act = (p: Promise<unknown>, msg: string, undo?: () => Promise<unknown>) =>
    p.then(
      () => toast.show(msg, 'success', undo ? { label: t('inbox.undo'), run: () => void undo() } : undefined),
      (e: unknown) => toast.show(t(failKey(e)), 'error'),
    );
  const library = () =>
    void convertToLibrary(item.id).then(
      (r) => toast.show(r.existed ? t('inbox.inLibraryAlready') : t('inbox.savedToLibrary'), 'success'),
      (e: unknown) => toast.show(t(failKey(e)), 'error'),
    );
  const deliver = async (d: Delivery) => {
    try {
      const undo = await d.send((c) => t(`now.finance.cats.${c as 'food'}`));
      playSfx('added');
      toast.show(t('inbox.sent', { module: t(`modules.${HOME[d.to]}`) }), 'success', { label: t('inbox.undo'), run: () => void undo() });
    } catch (e) {
      toast.show(t(failKey(e)), 'error');
    }
  };
  const go = (k: Plain) => (k === 'library' ? library() : setConverting(k));

  const canLibrary = !!item.fileId || !!item.url || s.type === 'link';
  const best: Plain = s.type === 'link' || (canLibrary && item.kind !== 'text') ? 'library' : s.type === 'idea' ? 'note' : s.type;
  const smart = homes?.length ? homes : null;
  const others = (['task', 'event', 'note', 'library'] as const).filter((k) => (k !== 'library' || canLibrary) && (smart || k !== best));
  const day = (d: DateKey) => formatDateKey(d, settings.locale, { weekday: 'short', day: 'numeric', month: 'short' });
  const verb = { task: t('inbox.toTask'), event: t('inbox.toEvent'), note: t('inbox.toNote'), library: t('inbox.toLibrary') };
  const main = (id: ModuleId, label: string, sub: string, run: () => void, key: string) => {
    const Icon = MODULES[id].icon;
    return (
      <button key={key} type="button" onClick={run} className="flex min-h-16 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-white transition active:scale-[0.98]" style={{ backgroundColor: MODULE_COLORS[id][1] }}>
        <Icon className="h-7 w-7 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold leading-tight">{label}</span>
          {sub && <span className="line-clamp-2 text-sm leading-snug">{sub}</span>}
        </span>
        <ArrowRight className="h-5 w-5 shrink-0" aria-hidden />
      </button>
    );
  };
  const small = 'inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition active:scale-95';
  const waiting = !!item.snoozedUntil && item.snoozedUntil > today;
  const sent = item.processedTo;
  const sentTo: ModuleId = !sent ? 'tasks' : sent.type === 'event' ? 'calendar' : sent.type === 'note' ? 'notes' : sent.type === 'library' ? 'library' : sent.type === 'budgetEntry' ? 'finance' : sent.type === 'language' ? 'languages' : sent.type === 'sport' ? 'sports' : sent.type === 'subject' ? 'academy' : 'tasks';

  return (
    <article className="flex flex-col gap-3 border-t border-line pt-5" aria-label={t('inbox.actions', { title: item.text.slice(0, 60) })}>
      <div>
        <p className="whitespace-pre-wrap break-words text-xl font-semibold leading-snug text-fg">{item.text}</p>
        {item.url && item.url !== item.text.trim() && (
          <a href={item.url} target="_blank" rel="noreferrer noopener" className="mt-1 block truncate text-sm text-accent hover:underline">
            {item.url}
          </a>
        )}
        {item.kind === 'image' && fileUrl && <img src={fileUrl} alt={item.fileName ?? ''} className="mt-3 max-h-64 rounded-xl object-contain ring-1 ring-line" />}
        {item.kind === 'audio' && fileUrl && <audio controls src={fileUrl} className="mt-3 w-full max-w-md" />}
        {item.kind === 'file' && fileUrl && (
          <a href={fileUrl} download={item.fileName ?? undefined} className="mt-2 inline-flex items-center gap-2 text-sm text-accent hover:underline">
            <FileText className="h-4 w-4" aria-hidden />
            {item.fileName} · {formatBytes(item.size, settings.locale)}
          </a>
        )}
        <p className="mt-1 text-sm text-muted">
          {waiting ? t('inbox.snoozeUntil', { date: formatDateKey(item.snoozedUntil!, settings.locale) }) : fmt.format(new Date(item.createdAt))}
        </p>
      </div>

      {item.status === 'processed' && sent ? (
        main(sentTo, t('inbox.sent', { module: t(`modules.${sentTo}`) }), t('inbox.open'), () => {
          if (sent.type === 'task') return tasks.openTask(sent.id);
          if (sent.type === 'event') return events.openEvent(sent.id, '');
          const to = sentPath(sent);
          if (to) navigate(to);
        }, 'sent')
      ) : item.status === 'archived' ? (
        <button type="button" onClick={() => void act(reopen(item.id), t('inbox.reopen'))} className={cn(small, 'self-start bg-surface-2 text-fg')}>
          <RotateCcw className="h-4 w-4" aria-hidden />
          {t('inbox.reopen')}
        </button>
      ) : (
        <>
          {smart
            ? smart.map((d) => main(HOME[d.to], t('inbox.sendTo', { module: d.to === 'languages' && smart.length > 1 ? d.detail : t(`modules.${HOME[d.to]}`) }), [d.title, d.money && `${d.money.income ? '+' : '−'}${new Intl.NumberFormat(settings.locale, { style: 'currency', currency: 'BRL' }).format(d.money.amount)}`, smart.length === 1 && d.detail, d.date && day(d.date)].filter(Boolean).join(' · '), () => void deliver(d), d.key))
            : main(PLAIN[best], verb[best], [best !== 'library' && s.title !== item.text ? s.title : '', s.date && day(s.date), s.time, ...s.tags.map((x) => `#${x}`)].filter(Boolean).join(' · '), () => go(best), best)}
          <div className="flex flex-wrap items-center gap-1">
            {others.map((k) => (
              <button key={k} type="button" onClick={() => go(k)} className={cn(small, 'bg-surface-2 text-fg')}>
                {verb[k]}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="-ml-3 flex flex-wrap items-center text-muted">
        {item.status === 'open' &&
          (waiting ? (
            <button type="button" onClick={() => void act(unsnooze(item.id), t('inbox.reopen'))} className={small}>
              <RotateCcw className="h-4 w-4" aria-hidden />
              {t('inbox.unsnooze')}
            </button>
          ) : (
            <>
              <button type="button" onClick={() => void act(snooze(item.id, addDays(today, 1)), t('inbox.snoozed'), () => unsnooze(item.id))} className={small}>
                <Clock className="h-4 w-4" aria-hidden />
                {t('inbox.snoozeTomorrow')}
              </button>
              <button type="button" onClick={() => void act(archive(item.id), t('inbox.archived'), () => reopen(item.id))} className={small}>
                {t('inbox.archive')}
              </button>
            </>
          ))}
        <button type="button" onClick={() => void act(softDeleteItem(item.id), t('inbox.removed'), () => restoreItem(item.id))} className={small}>
          {t('inbox.remove')}
        </button>
      </div>

      {converting && <ConvertDialog item={item} suggestion={s} type={converting} openItems={openItems} onClose={() => setConverting(null)} />}
    </article>
  );
}

/* ---------- Conversão com prévia e confirmação (Parte 20.2) ---------- */

/** Também usado pela bandeja de chegadas do Campus (park/LiveFeed.tsx): a mesma conversão, com prévia. */
export function ConvertDialog({ item, suggestion, type, openItems, onClose }: { item: InboxItem; suggestion: Suggestion; type: 'task' | 'event' | 'note'; openItems: InboxItem[]; onClose: () => void }) {
  const { t, settings } = useSettings();
  const [busy, lock] = useLock();
  const navigate = useNavigate();
  const toast = useToast();
  const cal = useCalendarData();
  const taskEditor = useTaskEditor();
  const eventEditor = useEventEditor();
  // Arquivo sem texto (ex.: áudio gravado): o nome do arquivo não serve de título; o campo começa vazio.
  const onlyFileName = !!item.fileName && item.text === item.fileName;
  const [title, setTitle] = useState(onlyFileName ? '' : suggestion.title || item.text.slice(0, 120));
  const audioUrl = useObjectUrl(item.kind === 'audio' ? item.fileId : null);
  const [date, setDate] = useState<DateKey | ''>(suggestion.date ?? (type === 'event' ? todayKey() : ''));
  const [time, setTime] = useState(suggestion.time ?? '');
  const [tags, setTags] = useState(suggestion.tags.join(', '));
  const [error, setError] = useState<string | null>(null);

  const duplicates = useMemo(
    () =>
      findDuplicates(title, [
        ...cal.tasks.active.map((x) => ({ ref: { type: 'task', id: x.id }, title: x.title })),
        ...cal.events.map((x) => ({ ref: { type: 'event', id: x.id }, title: x.title })),
        ...openItems.filter((x) => x.id !== item.id).map((x) => ({ ref: { type: 'inbox', id: x.id }, title: x.text })),
      ]),
    [title, cal, openItems, item.id],
  );

  const create = lock(async () => {
    if (!title.trim()) {
      setError(t('tasks.editor.titleRequired'));
      return;
    }
    const description = item.text !== title ? item.text : '';
    try {
      if (type === 'note') {
        // A nota leva o texto e o arquivo (foto, áudio ou documento) do item, sem copiar o arquivo.
        const blocks: Block[] = item.kind === 'text' || item.kind === 'link' ? textToBlocks(item.text) : [];
        if (item.fileId && item.kind === 'image') blocks.push({ id: `blk_${item.id}`, type: 'image', fileId: item.fileId, caption: '' });
        else if (item.fileId) blocks.push({ id: `blk_${item.id}`, type: 'file', fileId: item.fileId, name: item.fileName ?? '', size: item.size ?? 0 });
        if (item.url && item.kind !== 'link') blocks.push({ id: `lnk_${item.id}`, type: 'link', url: item.url, title: '' });
        const id = await convertToNote(item.id, emptyNoteInput({ title: title.trim(), tags: normalizeTags(tags.split(',')), ...(blocks.length ? { blocks } : {}) }));
        toast.show(t('inbox.convertedNote'), 'success', { label: t('inbox.open'), run: () => navigate(`/notes/${id}`) });
      } else if (type === 'task') {
        const id = await convertToTask(
          item.id,
          emptyTaskInput({
            title: title.trim(),
            description,
            dueDate: date || null,
            dueTime: date && time ? time : null,
            tags: normalizeTags(tags.split(',')),
            attachments: suggestion.url ? [{ id: `att_${item.id}`, name: suggestion.url, url: suggestion.url }] : [],
          }),
        );
        toast.show(t('inbox.convertedTask'), 'success', { label: t('inbox.open'), run: () => taskEditor.openTask(id) });
      } else {
        const start = date || todayKey();
        const id = await convertToEvent(item.id, emptyEventInput({ title: title.trim(), description, start, endDate: start, startTime: time || null, allDay: !time }));
        toast.show(t('inbox.convertedEvent'), 'success', { label: t('inbox.open'), run: () => eventEditor.openEvent(id, start) });
      }
      onClose();
    } catch {
      setError(t('tasks.editor.invalid'));
    }
  });

  const typeName = t(`inbox.types.${type}`).toLocaleLowerCase(settings.locale);
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.cancel')}
      title={t('inbox.convertTitle', { type: typeName })}
      description={t('inbox.convertBody')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button loading={busy} variant="primary" onClick={() => void create()}>
            {t('inbox.confirm')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {audioUrl && <audio controls src={audioUrl} className="w-full" aria-label={item.fileName ?? undefined} />}
        <Field label={t('inbox.titleLabel')}>{(id) => <Input id={id} value={title} maxLength={300} autoFocus={onlyFileName} onChange={(e) => setTitle(e.target.value)} />}</Field>
        {type !== 'note' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t('inbox.dateLabel')} optionalLabel={type === 'task' ? t('common.optional') : undefined}>
            {(id) => <Input id={id} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
          </Field>
          <Field label={t('inbox.timeLabel')} optionalLabel={t('common.optional')}>
            {(id) => <Input id={id} type="time" value={time} onChange={(e) => setTime(e.target.value)} />}
          </Field>
        </div>
        )}
        {type !== 'event' && <Field label={t('inbox.tagsLabel')}>{(id) => <Input id={id} value={tags} onChange={(e) => setTags(e.target.value)} />}</Field>}
        {duplicates.length > 0 && (
          <div role="status" className="rounded-xl bg-warning/10 px-3 py-2.5 text-sm ring-1 ring-warning/30">
            <div className="font-medium text-fg">{t('inbox.duplicates')}</div>
            <ul className="mt-1 list-inside list-disc text-muted">
              {duplicates.map((d) => (
                <li key={`${d.ref.type}:${d.ref.id}`}>
                  {d.title}{' '}
                  <span className="text-xs text-subtle">
                    ({d.ref.type === 'event' ? t('inbox.types.event') : d.ref.type === 'task' ? t('inbox.types.task') : t('modules.inbox')})
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-1 text-xs text-subtle">{t('inbox.duplicatesHint')}</div>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
