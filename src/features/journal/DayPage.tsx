import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Camera, Minus, Moon, PenLine, Plus, Smartphone, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import type { JournalHabit } from '@/data/journalRepo';
import { saveJournalDay, setDayPhoto, toggleHabitOn } from '@/data/journalRepo';
import { loadDaySheet } from '@/data/notesRepo';
import { capitalizeFirst, formatDateKey, type DateKey } from '@/domain/dates';
import { clock, hoursText, PHRASE_MAX, sleepHours, type JournalPatch, type JournalSheet } from '@/domain/journal';
import { strokePath, strokeWidth } from '@/domain/notes';
import { isTablet, PaperScreen } from '@/features/today/DayPaper';
import { ROUTE_LOOK } from '@/features/today/routeLook';
import { useObjectUrl } from '@/features/files/useObjectUrl';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';
import { useToast } from '@/ui/toast';
import { Face, Marker, Ring, Tick } from './ink';
import { habitColor, Label, PageHead } from './pages';
import { shrinkPhoto } from './photo';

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
export function DayPage({ sheet, habits, today, usual, onPrev, onNext }: Props) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const { date, entry } = sheet;
  const [fresh, setFresh] = useState('');
  const [hint, setHint] = useState(false);
  const failed = () => toast.show(t('errors.saveFailed'), 'error');
  const save = (p: JournalPatch) => void saveJournalDay(date, p).catch(failed);
  useEffect(() => {
    if (!hint) return;
    const id = window.setTimeout(() => setHint(false), 2600);
    return () => window.clearTimeout(id);
  }, [hint]);
  return (
    <div className="jn-grid">
      <PageHead title={capitalizeFirst(formatDateKey(date, settings.locale, { weekday: 'long', day: 'numeric' })).replace('-feira', '')} prev={t('journal.prevDay')} next={t('journal.nextDay')} onPrev={onPrev} onNext={onNext} />

      <Label>{t('journal.moodAsk')}</Label>
      <div role="group" aria-label={t('journal.moodAsk')} className="grid h-14 grid-cols-5 gap-1.5 px-4">
        {(['awful', 'bad', 'ok', 'good', 'great'] as const).map((name, m) => (
          <button
            key={m}
            type="button"
            aria-pressed={entry?.mood === m}
            aria-label={t(`journal.moods.${name}`)}
            onClick={() => {
              setFresh(`m${m}`);
              playSfx('tap');
              save({ mood: entry?.mood === m ? null : m });
            }}
            className="relative mx-auto flex w-full max-w-14 items-center justify-center"
          >
            <Face mood={m} className="w-[80%]" />
            {entry?.mood === m && <Ring fresh={fresh === `m${m}`} />}
          </button>
        ))}
      </div>

      <Phrase key={date} initial={entry?.phrase ?? ''} onSave={(phrase) => save({ phrase })} />

      <Label>{t('journal.things')}</Label>
      {sheet.things.length ? (
        <ul className="px-4 pt-1">
          {sheet.things.map((x) => {
            const { icon: Icon, from } = ROUTE_LOOK[x.icon];
            return (
              <li key={x.key} className="flex min-h-9 items-center gap-3 text-lg leading-snug">
                <Icon className="h-5 w-5 shrink-0" style={{ color: from }} aria-hidden />
                <span className="min-w-0 flex-1 truncate">{x.title}</span>
                <span className="shrink-0 text-base text-[var(--jsoft)]">{x.time ?? (x.minutes ? `${x.minutes} min` : '')}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-4 pt-1 text-lg leading-snug text-[var(--jsoft)]">{t(date === today ? 'journal.nothingYet' : 'journal.nothing')}</p>
      )}

      {habits.length > 0 && (
        <>
          <Label>{hint ? t('habitRow.hold') : t('habitRow.title')}</Label>
          <ul className="grid grid-cols-2 gap-x-2 px-4">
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

      <Sleep bed={entry?.bed ?? null} wake={entry?.wake ?? null} usual={usual} onSave={(bed, wake) => save({ bed, wake })} />
      <Screen hours={entry?.screen ?? null} onSave={(screen) => save({ screen })} />
      <Photo date={date} fileId={entry?.photoId ?? null} />
      <Drawing date={date} />
    </div>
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
          {done && <Marker color={habitColor(habit)} fresh={fresh} />}
          <span className="relative line-clamp-2">{habit.name}</span>
        </span>
      </button>
    </li>
  );
}

const dashed = 'flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--jsoft)] px-3 text-lg text-[var(--jsoft)] transition active:scale-[0.98]';

/** Um toque põe o sono de costume; os botões acertam de meia em meia hora. */
function Sleep({ bed, wake, usual, onSave }: { bed: number | null; wake: number | null; usual: [number, number]; onSave: (bed: number | null, wake: number | null) => void }) {
  const { t } = useSettings();
  const hours = sleepHours({ bed, wake });
  if (bed === null || wake === null || hours === null)
    return (
      <div className="mt-6 px-4">
        <button type="button" onClick={() => onSave(...usual)} className={dashed}>
          <Moon className="h-5 w-5" aria-hidden />
          {t('journal.sleepAsk')}
        </button>
      </div>
    );
  const turn = (v: number, by: number) => (v + by * 30 + 1440) % 1440;
  const step = (label: string, value: number, set: (v: number) => void) => (
    <div role="group" aria-label={label} className="text-center">
      <span className="text-base text-[var(--jsoft)]">{label}</span>
      <div className="flex items-center justify-between">
        <button type="button" aria-label={t('journal.earlier', { what: label })} onClick={() => set(turn(value, -1))} className={round}>
          <Minus className="h-5 w-5" aria-hidden />
        </button>
        <span className="text-2xl tabular-nums" aria-live="polite">
          {clock(value)}
        </span>
        <button type="button" aria-label={t('journal.later', { what: label })} onClick={() => set(turn(value, 1))} className={round}>
          <Plus className="h-5 w-5" aria-hidden />
        </button>
      </div>
    </div>
  );
  return (
    <>
      <div className="mt-5 flex items-center justify-between pl-4 pr-2">
        <h3 className="text-lg text-[var(--jpen)]">{t('journal.slept', { time: hoursText(hours) })}</h3>
        <button type="button" onClick={() => onSave(null, null)} aria-label={t('journal.clearSleep')} className="-my-2 flex h-11 w-11 items-center justify-center text-[var(--jsoft)]">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-x-4 gap-y-2 px-4">
        {step(t('journal.bedAt'), bed, (v) => v !== wake && onSave(v, wake))}
        {step(t('journal.wakeAt'), wake, (v) => v !== bed && onSave(bed, v))}
      </div>
    </>
  );
}
const round = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--jbtn)] text-[var(--jpen)] transition active:scale-90 disabled:opacity-40';

/** O tempo de tela do dia: horas e minutos, como o iPhone mostra em Tempo de Uso. */
function Screen({ hours, onSave }: { hours: number | null; onSave: (h: number | null) => void }) {
  const { t } = useSettings();
  if (hours === null)
    return (
      <div className="mt-6 px-4">
        <button type="button" onClick={() => onSave(2)} className={dashed}>
          <Smartphone className="h-5 w-5" aria-hidden />
          {t('journal.screenAsk')}
        </button>
      </div>
    );
  const min = Math.round(hours * 60);
  const step = (label: string, value: number, by: number) => (
    <div role="group" aria-label={label} className="text-center">
      <span className="text-base text-[var(--jsoft)]">{label}</span>
      <div className="flex items-center justify-between">
        <button type="button" disabled={min - by < 0} aria-label={t('today.goal.less', { name: label })} onClick={() => onSave((min - by) / 60)} className={round}>
          <Minus className="h-5 w-5" aria-hidden />
        </button>
        <span className="text-2xl tabular-nums" aria-live="polite">
          {value}
        </span>
        <button type="button" disabled={min + by > 1440} aria-label={t('today.goal.more', { name: label })} onClick={() => onSave((min + by) / 60)} className={round}>
          <Plus className="h-5 w-5" aria-hidden />
        </button>
      </div>
    </div>
  );
  return (
    <>
      <div className="mt-5 flex items-center justify-between pl-4 pr-2">
        <h3 className="text-lg text-[var(--jpen)]">{t('journal.screenDone', { time: hoursText(hours) })}</h3>
        <button type="button" onClick={() => onSave(null)} aria-label={t('journal.clearScreen')} className="-my-2 flex h-11 w-11 items-center justify-center text-[var(--jsoft)]">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-x-4 gap-y-2 px-4">
        {step(t('journal.hours'), Math.floor(min / 60), 60)}
        {step(t('journal.minutes'), min % 60, 10)}
      </div>
    </>
  );
}

/** A frase se guarda sozinha enquanto a pessoa escreve (e ao virar a folha ou sair do app). */
function Phrase({ initial, onSave }: { initial: string; onSave: (v: string) => void }) {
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
  // A frase guardada pode chegar depois da folha (troca rápida ou outro aparelho). Nunca por cima de quem está escrevendo.
  useEffect(() => {
    if (dirty.current === null && document.activeElement !== box.current) setText(initial);
  }, [initial]);
  useEffect(() => {
    const f = () => ref.current();
    window.addEventListener('pagehide', f);
    return () => {
      window.removeEventListener('pagehide', f);
      f();
    };
  }, []);
  return (
    <>
      <Label>{t('journal.phrase')}</Label>
      <textarea
        ref={box}
        className="jn-write px-4"
        rows={2}
        maxLength={PHRASE_MAX}
        aria-label={t('journal.phrase')}
        placeholder={t('journal.phraseAsk')}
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
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const put = async (f: File | null) => {
    setBusy(true);
    try {
      await setDayPhoto(date, f && (await shrinkPhoto(f)));
      if (f) playSfx('added');
    } catch {
      toast.show(t('journal.photoFailed'), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-6 px-4">
      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label={t('journal.photoAsk')}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void put(f);
        }}
      />
      {fileId ? (
        <figure className="relative mx-auto my-4 w-[82%] -rotate-2 bg-white p-2.5 pb-7 shadow-lg">
          {/* A fita que prende a foto na folha. */}
          <span className="absolute -top-3 left-1/2 h-6 w-20 -translate-x-1/2 rotate-3 bg-[#ffd24a]/80" aria-hidden />
          {url ? <img src={url} alt={t('journal.photoAlt')} draggable={false} className="block max-h-[24rem] w-full object-cover" /> : <div className="h-48 bg-[#eee]" />}
          <button type="button" disabled={busy} onClick={() => void put(null)} aria-label={t('journal.photoRemove')} className="absolute -right-3 -top-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#23233a] text-white shadow">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </figure>
      ) : (
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className={dashed}>
          <Camera className="h-5 w-5" aria-hidden />
          {busy ? t('common.loading') : t('journal.photoAsk')}
        </button>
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
