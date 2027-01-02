import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, Camera, Crop, Minus, Pencil, PenLine, Plus, Share2, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSettings } from '@/app/SettingsProvider';
import type { JournalHabit } from '@/data/journalRepo';
import { saveJournalDay, setDayPhoto, toggleHabitOn } from '@/data/journalRepo';
import { shortName } from '@/domain/route';
import { chapterIn } from '@/data/nightRepo';
import { loadDaySheet } from '@/data/notesRepo';
import { capitalizeFirst, formatDateKey, type DateKey } from '@/domain/dates';
import { hoursText, PHRASE_MAX, sleepHours, type JournalDay, type JournalPatch, type JournalSheet } from '@/domain/journal';
import { dayMoods } from '@/domain/moods';
import { strokePath, strokeWidth } from '@/domain/notes';
import { isTablet, PaperScreen } from '@/features/today/DayPaper';
import { useObjectUrl } from '@/features/files/useObjectUrl';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { ClockStep } from '@/ui/ClockStep';
import { cn } from '@/ui/cn';
import { Dialog } from '@/ui/Dialog';
import { failKey } from '@/ui/failKey';
import { useToast } from '@/ui/toast';
import { DayLines } from './DayLines';
import { Tick } from './ink';
import { PenGarland } from '@/features/festive/art';
import { useFestive } from '@/features/festive/useFestive';
import { Mood } from './Mood';
import { Label, PageHead } from './pages';
import { habitColor } from '@/features/today/routeLook';
import { usePhoto } from '@/ui/usePhoto';
import { getDb } from '@/data/db';

const HOLD = 450;

interface Props {
  sheet: JournalSheet;
  habits: JournalHabit[];
  today: DateKey;
  /** O sono da última folha preenchida: o toque começa por ele. */
  usual: [number, number];
  onPrev?: () => void;
  onNext?: () => void;
}
/** A folha do dia: primeiro o que só a pessoa sabe (carinha e frase), depois o que já veio escrito. */
export function DayPage({ sheet, habits: all, today, usual, onPrev, onNext }: Props) {
  // Hábito que não é deste dia só aparece se foi feito.
  const habits = all.filter((h) => !sheet.due || sheet.due.includes(h.id) || sheet.habits.includes(h.id));
  const { t, settings } = useSettings();
  const toast = useToast();
  const { date, entry } = sheet;
  const festive = useFestive(date);
  const [fresh, setFresh] = useState('');
  const [hint, setHint] = useState(false);
  const [open, setOpen] = useState<'sleep' | 'screen' | null>(null);
  const failed = (e: unknown) => toast.show(t(failKey(e)), 'error');
  const save = (p: JournalPatch) => void saveJournalDay(date, p).catch(failed);
  useEffect(() => {
    if (!hint) return;
    const id = window.setTimeout(() => setHint(false), 2600);
    return () => window.clearTimeout(id);
  }, [hint]);
  return (
    <div className="jn-grid">
      <PageHead title={capitalizeFirst(formatDateKey(date, settings.locale, { weekday: 'long', day: 'numeric' })).replace('-feira', '')} prev={t('journal.prevDay')} next={t('journal.nextDay')} onPrev={onPrev} onNext={onNext} />
      {festive && <PenGarland kind={festive} />}

      <Mood key={`m${date}`} date={date} feels={entry?.feels ?? []} shown={dayMoods(entry)} />

      <Phrase key={date} initial={entry?.phrase ?? ''} onSave={(phrase) => save({ phrase })} />
      <ChapterTip phrase={entry?.phrase ?? ''} date={date} />

      <Numbers entry={entry} usual={usual} done={sheet.habits.length} total={habits.length} onSave={save} open={open} setOpen={setOpen} />

      {habits.length > 0 && (
        <>
          <Label>{hint ? t('habitRow.hold') : t('habitRow.title')}</Label>
          <ul className="grid grid-cols-2 gap-x-6 px-4">
            {habits.map((h) => (
              <Habit
                key={h.id}
                habit={h}
                done={sheet.habits.includes(h.id)}
                fresh={fresh === h.id}
                onShort={() => setHint(true)}
                onToggle={(done) => {
                  setFresh(h.id);
                  if (!done) playSfx('done');
                  void toggleHabitOn(h, date, done).catch(failed);
                }}
              />
            ))}
          </ul>
        </>
      )}

      <Label>{t('journal.things')}</Label>
      <DayLines date={date} things={sheet.things} habits={sheet.habits.length} woke={entry?.wake ?? null} slept={sheet.nextBed ?? null} onSleep={() => setOpen('sleep')} empty={t(date === today ? 'journal.nothingYet' : 'journal.nothing')} />

      <Photo date={date} fileId={entry?.photoId ?? null} />
      <Drawing date={date} />
      {sheet.things.some((x) => x.done) && (
        <Link to={`/insights/weekly?dia=${date}`} className="mx-4 mt-5 flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-[var(--jink)] px-3 text-lg transition active:scale-[0.98]">
          <Share2 className="h-5 w-5" aria-hidden />
          {t('weeklyReport.day.send')}
        </Link>
      )}
    </div>
  );
}

/** A frase conta um capítulo que o objetivo ainda não tem: um toque marca lá também. */
function ChapterTip({ phrase, date }: { phrase: string; date: DateKey }) {
  const { t } = useSettings();
  const toast = useToast();
  const tip = useLiveQuery(() => chapterIn(phrase, date), [phrase, date]);
  if (!tip) return null;
  return (
    <button
      type="button"
      onClick={() =>
        void tip
          .save()
          .then((undo) => {
            playSfx('done');
            toast.show(t('journal.chapterDone', { n: tip.n, name: shortName(tip.name) }), 'success', { label: t('today.undo'), run: () => void undo() });
          })
          .catch((e: unknown) => toast.show(t(failKey(e)), 'error'))
      }
      className="mx-4 mt-3 flex min-h-12 w-[calc(100%-2rem)] animate-fade-up items-center gap-3 rounded-2xl border-2 border-[var(--jpen)] bg-[var(--paper)] px-3 py-2 text-left text-lg leading-tight text-[var(--jpen)] transition active:scale-[0.98]"
    >
      <BookOpen className="h-6 w-6 shrink-0" aria-hidden />
      {t('journal.chapterAsk', { n: tip.n, name: shortName(tip.name) })}
    </button>
  );
}

/** Segurar pinta; um toque sem querer não marca nada. */
function Habit({ habit, done, fresh, onToggle, onShort }: { habit: JournalHabit; done: boolean; fresh: boolean; onToggle: (done: boolean) => void; onShort: () => void }) {
  const timer = useRef(0);
  const fired = useRef(false);
  const from = useRef([0, 0]);
  const cancel = () => window.clearTimeout(timer.current);
  useEffect(() => cancel, []);
  return (
    <li>
      <button
        type="button"
        aria-pressed={done}
        onPointerDown={(e) => {
          if (e.button > 0) return;
          fired.current = false;
          from.current = [e.clientX, e.clientY];
          timer.current = window.setTimeout(() => {
            fired.current = true;
            navigator.vibrate?.(30);
            onToggle(done);
          }, HOLD);
        }}
        onPointerMove={(e) => Math.hypot(e.clientX - from.current[0]!, e.clientY - from.current[1]!) > 10 && cancel()}
        onPointerUp={cancel}
        onPointerCancel={cancel}
        onPointerLeave={cancel}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          if (e.detail === 0) onToggle(done);
          else if (!fired.current) onShort();
        }}
        className="flex min-h-12 w-full select-none items-center gap-3 text-left text-lg leading-tight [-webkit-touch-callout:none]"
      >
        <span className="relative h-6 w-6 shrink-0 rounded-[3px_5px_4px_6px] border-2 border-[var(--jink)]">{done && <Tick fresh={fresh} />}</span>
        <span className="relative min-w-0">
          <span className="line-clamp-3 px-1.5 pb-1 pt-0.5 leading-[1.55]">
            {/* A caneta marca cada linha do nome, seja ele curto ou comprido. */}
            <span className={cn(done && 'jn-mark', done && fresh && 'jn-mark-new')} style={done ? ({ '--mark': habitColor(habit) } as CSSProperties) : undefined}>
              {habit.name}
            </span>
          </span>
        </span>
      </button>
    </li>
  );
}

const dashed = 'flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--jsoft)] px-3 text-lg text-[var(--jsoft)] transition active:scale-[0.98]';

/** Sono, tela e hábitos do dia em três quadros. Tocar em um acerta o número. */
function Numbers({ entry, usual, done, total, onSave, open, setOpen }: { open: 'sleep' | 'screen' | null; setOpen: (v: 'sleep' | 'screen' | null) => void; entry: JournalDay | null; usual: [number, number]; done: number; total: number; onSave: (p: JournalPatch) => void }) {
  const { t } = useSettings();
  const slept = sleepHours(entry);
  const screen = entry?.screen ?? null;
  // Abrir só mostra uma sugestão; ela só entra no caderno ao mudar ou tocar em Pronto.
  const bed = entry?.bed ?? usual[0];
  const wake = entry?.wake ?? usual[1];
  const min = Math.round((screen ?? 2) * 60);
  const close = () => setOpen(null);
  const box = 'flex min-h-[4.5rem] flex-col items-center justify-center rounded-2xl border-2 bg-[var(--paper)] px-1 text-center transition';
  const value = (v: string | null) => (v ? <span className="text-[1.45rem] leading-tight">{v}</span> : <Plus className="mt-0.5 h-6 w-6" aria-hidden />);
  return (
    <div className={cn('mt-5 grid gap-2 px-4', total ? 'grid-cols-3' : 'grid-cols-2')}>
      <button
        type="button"
        aria-label={slept === null ? t('journal.sleepAsk') : t('journal.slept', { time: hoursText(slept) })}
        onClick={() => setOpen('sleep')}
        className={cn(box, 'active:scale-95')}
        style={{ borderColor: '#6a7cf0' }}
      >
        <span className="text-base text-[var(--jsoft)]">{t('journal.sleep')}</span>
        {value(slept === null ? null : hoursText(slept))}
      </button>
      <button
        type="button"
        aria-label={screen === null ? t('journal.screenAsk') : t('journal.screenDone', { time: hoursText(screen) })}
        onClick={() => setOpen('screen')}
        className={cn(box, 'active:scale-95')}
        style={{ borderColor: '#e8609a' }}
      >
        <span className="text-base text-[var(--jsoft)]">{t('journal.screen')}</span>
        {value(screen === null ? null : hoursText(screen))}
      </button>
      {total > 0 && (
        <div className={box} style={{ borderColor: '#30a46c' }}>
          <span className="text-base text-[var(--jsoft)]">{t('habitRow.title')}</span>
          {value(t('journal.ofTotal', { done, total }))}
        </div>
      )}
      <Dialog open={open !== null} onClose={close} closeLabel={t('common.close')} plain size="sm" title={open === 'screen' ? t('journal.screenDone', { time: hoursText(screen ?? 2) }) : t('journal.slept', { time: hoursText(slept ?? sleepHours({ bed, wake })!) })}>
        <div className="flex flex-col gap-3 pb-2">
          {open === 'sleep' ? (
            <>
              <ClockStep label={t('journal.bedAt')} value={bed} onChange={(v) => v !== wake && onSave({ bed: v, wake })} />
              <ClockStep label={t('journal.wakeAt')} value={wake} onChange={(v) => v !== bed && onSave({ bed, wake: v })} />
            </>
          ) : (
            ([['journal.hours', Math.floor(min / 60), 60], ['journal.minutes', min % 60, 10]] as const).map(([k, v, by]) => (
              <Step key={k} label={t(k)} value={String(v)} less={t('today.goal.less', { name: t(k) })} more={t('today.goal.more', { name: t(k) })} onStep={(d) => min + d * by >= 0 && min + d * by <= 1440 && onSave({ screen: (min + d * by) / 60 })} />
            ))
          )}
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button
              onClick={() => {
                onSave(open === 'screen' ? { screen: null } : { bed: null, wake: null });
                close();
              }}
            >
              {t(open === 'screen' ? 'journal.clearScreen' : 'journal.clearSleep')}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                if (open === 'screen' ? screen === null : slept === null) onSave(open === 'screen' ? { screen: min / 60 } : { bed, wake });
                close();
              }}
            >
              {t('common.done')}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

function Step({ label, value, less, more, onStep }: { label: string; value: string; less: string; more: string; onStep: (by: 1 | -1) => void }) {
  const round = 'flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent transition active:scale-90';
  return (
    <div role="group" aria-label={label} className="flex items-center gap-2 rounded-2xl bg-surface-2 p-2 pl-4">
      <span className="mr-auto font-medium text-fg">{label}</span>
      <button type="button" aria-label={less} onClick={() => onStep(-1)} className={round}>
        <Minus className="h-5 w-5" aria-hidden />
      </button>
      <span className="w-16 text-center text-2xl font-bold tabular text-fg" aria-live="polite">
        {value}
      </span>
      <button type="button" aria-label={more} onClick={() => onStep(1)} className={round}>
        <Plus className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );
}

/** A frase se guarda sozinha enquanto a pessoa escreve (e ao virar a folha ou sair do app). */
export function Phrase({ initial, onSave, motto }: { initial: string; onSave: (v: string) => void; motto?: boolean }) {
  const { t } = useSettings();
  const [text, setText] = useState(initial);
  const dirty = useRef<string | null>(null);
  const timer = useRef(0);
  const flush = () => {
    window.clearTimeout(timer.current);
    if (dirty.current !== null) onSave(dirty.current.trim());
    dirty.current = null;
  };
  const ref = useRef(flush);
  ref.current = flush;
  const box = useRef<HTMLTextAreaElement>(null);
  // A folha cresce com a frase: nada fica cortado.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);
  // A frase guardada pode chegar depois da folha (troca rápida ou outro aparelho). Nunca por cima de quem está escrevendo.
  useEffect(() => {
    if (dirty.current === null && document.activeElement !== box.current) setText(initial);
  }, [initial]);
  useEffect(() => {
    const f = () => ref.current();
    // No iPhone, trocar de app só avisa por aqui.
    const hide = () => void (document.hidden && f());
    window.addEventListener('pagehide', f);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('pagehide', f);
      document.removeEventListener('visibilitychange', hide);
      f();
    };
  }, []);
  return (
    <>
      {!motto && <Label>{t('journal.phrase')}</Label>}
      <textarea
        ref={box}
        className={cn('jn-write px-4', motto && 'text-center')}
        rows={motto ? 1 : 2}
        maxLength={motto ? 160 : PHRASE_MAX}
        aria-label={t(motto ? 'journal.motto' : 'journal.phrase')}
        placeholder={t(motto ? 'journal.mottoAsk' : 'journal.phraseAsk')}
        value={text}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
        onChange={(e) => {
          setText(e.target.value);
          dirty.current = e.target.value;
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => ref.current(), 600);
        }}
        onBlur={flush}
      />
    </>
  );
}

function Photo({ date, fileId }: { date: DateKey; fileId: string | null }) {
  const { t } = useSettings();
  const toast = useToast();
  const url = useObjectUrl(fileId);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const put = async (f: File | null) => {
    setBusy(true);
    try {
      const had = !!fileId;
      const undo = await setDayPhoto(date, f);
      setAsking(false);
      if (had) toast.show(t(f ? 'journal.photoSwapped' : 'journal.photoGone'), 'success', { label: t('today.undo'), run: () => void undo().catch(() => toast.show(t('journal.photoFailed'), 'error')) });
      if (f) playSfx('added');
    } catch {
      toast.show(t('journal.photoFailed'), 'error');
    } finally {
      setBusy(false);
    }
  };
  const photo = usePhoto({ label: t('journal.photoAsk'), onPhoto: put });
  const adjust = async () => {
    const f = fileId ? await getDb().files.get(fileId) : undefined;
    if (f) photo.adjust(f.blob);
  };
  return (
    <div className="mt-6 px-4">
      {photo.element}
      {fileId ? (
        <figure className="relative mx-auto my-4 w-[82%] -rotate-2 bg-white p-2.5 pb-7 shadow-lg">
          {/* A fita que prende a foto na folha. */}
          <span className="absolute -top-3 left-1/2 h-6 w-20 -translate-x-1/2 rotate-3 bg-[#ffd24a]/80" aria-hidden />
          {url ? <img src={url} alt={t('journal.photoAlt')} draggable={false} className="block max-h-[24rem] w-full object-cover" /> : <div className="h-48 bg-[#eee]" />}
          <button type="button" disabled={busy} onClick={() => setAsking(true)} aria-label={t('journal.photoEdit')} className="absolute -bottom-3 right-2 flex h-11 w-11 items-center justify-center rounded-full bg-[#23233a] text-white shadow transition active:scale-90">
            <Pencil className="h-5 w-5" aria-hidden />
          </button>
        </figure>
      ) : (
        <button type="button" disabled={busy} onClick={photo.pick} className={dashed}>
          <Camera className="h-5 w-5" aria-hidden />
          {busy ? t('common.loading') : t('journal.photoAsk')}
        </button>
      )}
      {asking && (
        <Dialog open onClose={() => setAsking(false)} closeLabel={t('common.close')} title={t('journal.photoEdit')} size="sm">
          <div className="flex flex-col gap-2 pb-4">
            {url && <img src={url} alt="" className="mb-2 max-h-56 w-full rounded-2xl object-contain" />}
            <Button variant="primary" size="lg" loading={busy} icon={<Crop className="h-5 w-5" aria-hidden />} onClick={() => void adjust()}>
              {t('photo.adjust')}
            </Button>
            <Button variant="secondary" size="lg" disabled={busy} icon={<Camera className="h-5 w-5" aria-hidden />} onClick={photo.pick}>
              {t('journal.photoSwap')}
            </Button>
            <Button variant="danger" size="lg" disabled={busy} icon={<Trash2 className="h-5 w-5" aria-hidden />} onClick={() => void put(null)}>
              {t('journal.photoRemove')}
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/** A folha da caneta do iPad, a mesma do Hoje. No celular ela só aparece quando já tem alguma coisa. */
function Drawing({ date }: { date: DateKey }) {
  const { t } = useSettings();
  const strokes = useLiveQuery(() => loadDaySheet(date), [date]);
  const [open, setOpen] = useState(false);
  const pen = isTablet();
  if (!strokes || (!strokes.length && !pen)) return null;
  const bottom = Math.min(1300, Math.max(420, ...strokes.flatMap((s) => s.points.map((p) => p[1] + 30))));
  const art = strokes.length ? (
    <svg viewBox={`0 0 1000 ${bottom}`} className="w-full rounded bg-white" role="img" aria-label={t('paper.title')}>
      {strokes.map((s, i) => (
        <path key={i} d={strokePath(s.points)} className="jn-ink" stroke={s.color} strokeWidth={strokeWidth(s)} opacity={s.highlight ? 0.35 : 1} />
      ))}
    </svg>
  ) : (
    <span className="flex h-20 items-center justify-center gap-2 text-lg text-[var(--jsoft)]">
      <PenLine className="h-6 w-6" aria-hidden />
      {t('journal.penAsk')}
    </span>
  );
  return (
    <>
      <Label>{t('paper.title')}</Label>
      <div className="px-4 pt-1">
        {pen ? (
          <button type="button" aria-label={t('journal.penAsk')} onClick={() => setOpen(true)} className={cn('block w-full transition active:scale-[0.98]', !strokes.length && 'rounded border-2 border-dashed border-[var(--jsoft)]')}>
            {art}
          </button>
        ) : (
          art
        )}
      </div>
      {open && <PaperScreen date={date} onClose={() => setOpen(false)} />}
    </>
  );
}
