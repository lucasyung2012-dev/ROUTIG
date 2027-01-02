import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Camera, RotateCw, Trash2 } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { addMiss, loadMisses, removeMiss, restoreMiss, tryMiss } from '@/data/missRepo';
import { languageOf } from '@/domain/areaTalk';
import { formatDateKey, todayKey } from '@/domain/dates';
import { mastered, MISS_GAPS, missesFor, type Miss } from '@/domain/misses';
import type { PhotoAsk } from '@/domain/theory';
import { useObjectUrl } from '@/features/files/useObjectUrl';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { Dialog } from '@/ui/Dialog';
import { Field, Input, Textarea } from '@/ui/Field';
import { useToast } from '@/ui/toast';
import { usePhoto } from '@/ui/usePhoto';
import { LessonPlayer } from './LessonPlayer';

export const missAsk = (m: Miss, q: string): PhotoAsk => ({ id: `miss:${m.id}`, kind: 'photo', q, fileId: m.fileId, answer: m.answer, why: m.note });
/** Guarda como foi cada erro refeito dentro de uma lição. */
export async function saveMisses(list: readonly Miss[], wrong: readonly string[], date = todayKey()) {
  for (const m of list) await tryMiss(m.id, date, !wrong.includes(`miss:${m.id}`));
}

/** Caderno de erros: a foto da questão errada volta até sair certa três vezes. */
export function Misses({ subjects, first, only, auto }: { subjects: readonly string[]; first: string; only?: 'language'; /** Chegou pelo Hoje: já abre. */ auto?: boolean }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const today = todayKey();
  const all = useLiveQuery(loadMisses, []);
  const [photo, setPhoto] = useState<File | null>(null);
  const [open, setOpen] = useState<Miss | null>(null);
  const [redo, setRedo] = useState<Miss[] | null>(null);
  const [came, setCame] = useState(!auto);
  const shot = usePhoto({ label: t('miss.add'), onPhoto: setPhoto });
  if (!all) return null;
  const list = all.filter((m) => !only || languageOf(m.subject)).sort((a, b) => Number(mastered(a)) - Number(mastered(b)) || a.due.localeCompare(b.due));
  const due = missesFor(list, today);
  if (!came) {
    setCame(true);
    if (due.length) setRedo(due.slice(0, 8));
  }
  return (
    <section aria-label={t('miss.title')} className="mt-4 rounded-[2rem] bg-surface-2 p-5">
      <h2 className="font-display text-2xl font-bold text-fg">{t('miss.title')}</h2>
      <p className="leading-snug text-muted">{t('miss.body')}</p>
      {list.length > 0 && (
        <ul className="-mx-5 mt-4 flex gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
          {list.map((m) => (
            <li key={m.id} className="w-40 shrink-0">
              <button type="button" onClick={() => setOpen(m)} className="block w-full text-left active:scale-[0.98]" aria-label={`${m.subject}. ${when(m)}`}>
                <Thumb fileId={m.fileId} />
                <span className="mt-1.5 flex gap-1" aria-hidden>
                  {MISS_GAPS.map((_, i) => (
                    <i key={i} className={cn('h-1.5 flex-1 rounded-full', i < m.rights ? 'bg-[#58B947]' : 'bg-surface-3')} />
                  ))}
                </span>
                <span className="mt-1 block truncate font-semibold text-fg">{m.subject}</span>
                <span className="block truncate text-sm text-muted">{when(m)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className={cn('mt-4 grid gap-2', due.length > 0 && 'grid-cols-2')}>
        {due.length > 0 && (
          <Button size="lg" variant="primary" icon={<RotateCw className="h-5 w-5" aria-hidden />} onClick={() => setRedo(due.slice(0, 8))}>
            {t('miss.redo', { count: due.length })}
          </Button>
        )}
        <Button size="lg" icon={<Camera className="h-5 w-5" aria-hidden />} onClick={shot.pick}>
          {t('miss.add')}
        </Button>
      </div>
      {shot.element}
      {photo && (
        <Add
          photo={photo}
          subjects={subjects}
          first={first}
          onClose={() => setPhoto(null)}
          onSave={async (x) => {
            const m = await addMiss({ ...x, photo, date: today });
            setPhoto(null);
            toast.show(t('miss.saved', { date: formatDateKey(m.due, settings.locale) }), 'success');
          }}
        />
      )}
      {open && (
        <Dialog
          open
          onClose={() => setOpen(null)}
          closeLabel={t('common.close')}
          title={open.subject}
          footer={
            <>
              <Button
                size="lg"
                icon={<Trash2 className="h-5 w-5" aria-hidden />}
                onClick={() => {
                  const m = open;
                  setOpen(null);
                  void removeMiss(m.id).then(() => toast.show(t('miss.removed'), 'success', { label: t('notes.undo'), run: () => void restoreMiss(m.id) }));
                }}
              >
                {t('miss.delete')}
              </Button>
              <Button size="lg" variant="primary" onClick={() => (setRedo([open]), setOpen(null))}>
                {t('miss.again')}
              </Button>
            </>
          }
        >
          <Big fileId={open.fileId} />
          <p className="mt-3 font-semibold text-fg">{when(open)}</p>
          {open.note && <p className="mt-1 whitespace-pre-line leading-snug text-muted">{open.note}</p>}
        </Dialog>
      )}
      {redo && (
        <LessonPlayer
          title={t('miss.title')}
          color="#A83A2A"
          asks={redo.map((m) => missAsk(m, t('miss.solve')))}
          after={(r) => t(r.wrong.length ? 'miss.afterWrong' : 'miss.afterRight')}
          onDone={(r) => saveMisses(redo, r.wrong)}
          onClose={() => setRedo(null)}
        />
      )}
    </section>
  );
  function when(m: Miss) {
    return mastered(m) ? t('miss.mastered') : m.due <= today ? t('miss.now') : t('miss.on', { date: formatDateKey(m.due, settings.locale) });
  }
}
function Thumb({ fileId }: { fileId: string }) {
  const url = useObjectUrl(fileId);
  return url ? <img src={url} alt="" className="h-32 w-40 rounded-2xl bg-white object-cover object-left-top" /> : <span className="block h-32 w-40 rounded-2xl bg-surface-3" />;
}
function Big({ fileId }: { fileId: string }) {
  const { t } = useSettings();
  const url = useObjectUrl(fileId);
  return url ? <img src={url} alt={t('miss.photo')} className="max-h-[50vh] w-full rounded-2xl bg-white object-contain" /> : <p className="rounded-2xl bg-surface-2 p-8 text-center text-muted">{t('miss.noPhoto')}</p>;
}
function Add({ photo, subjects, first, onClose, onSave }: { photo: File; subjects: readonly string[]; first: string; onClose: () => void; onSave: (x: { subject: string; answer: string; note: string }) => Promise<void> }) {
  const { t } = useSettings();
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (typeof URL.createObjectURL !== 'function') return;
    const made = URL.createObjectURL(photo);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [photo]);
  const [subject, setSubject] = useState(first || subjects[0] || '');
  const [answer, setAnswer] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t('miss.addTitle')}
      footer={
        <Button
          size="lg"
          variant="primary"
          className="w-full"
          loading={busy}
          disabled={busy || !subject}
          onClick={() => {
            setBusy(true);
            void onSave({ subject, answer, note }).finally(() => setBusy(false));
          }}
        >
          {t('common.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        {url && <img src={url} alt={t('miss.photo')} className="max-h-56 w-full rounded-2xl bg-white object-contain" />}
        <div role="radiogroup" aria-label={t('study.subjects')} className="flex flex-wrap gap-2">
          {subjects.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={s === subject} onClick={() => setSubject(s)} className={cn('min-h-11 rounded-xl px-4 font-semibold active:scale-95', s === subject ? 'bg-accent text-white' : 'bg-surface-3 text-fg')}>
              {s}
            </button>
          ))}
        </div>
        <Field label={t('miss.answer')} hint={t('miss.answerHint')}>
          {(id, d) => <Input id={id} aria-describedby={d} value={answer} maxLength={600} onChange={(e) => setAnswer(e.target.value)} />}
        </Field>
        <Field label={t('miss.note')} optionalLabel={t('common.optional')}>
          {(id) => <Textarea id={id} value={note} rows={3} maxLength={600} placeholder={t('miss.notePlaceholder')} onChange={(e) => setNote(e.target.value)} />}
        </Field>
      </div>
    </Dialog>
  );
}
