import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Camera, PenLine, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import type { JournalHabit } from '@/data/journalRepo';
import { saveJournalDay, setDayPhoto, toggleHabitOn } from '@/data/journalRepo';
import { loadDaySheet } from '@/data/notesRepo';
import { capitalizeFirst, formatDateKey, type DateKey } from '@/domain/dates';
import { clock, hoursText, PHRASE_MAX, sleepHours, STRIP, stripMin, stripPos, type JournalPatch, type JournalSheet } from '@/domain/journal';
import { strokePath, strokeWidth } from '@/domain/notes';
import { isTablet, PaperScreen } from '@/features/today/DayPaper';
import { ROUTE_LOOK } from '@/features/today/routeLook';
import { useObjectUrl } from '@/features/files/useObjectUrl';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';
import { useToast } from '@/ui/toast';
import { Face, Marker, Ring, Tick } from './ink';
import { habitColor } from './pages';
import { shrinkPhoto } from './photo';

const HOLD = 450;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function DayPage({ sheet, habits, today }: { sheet: JournalSheet; habits: JournalHabit[]; today: DateKey }) {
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
  const full = capitalizeFirst(formatDateKey(date, settings.locale, { weekday: 'long', day: 'numeric' }));
  return (
    <div className="jn-grid">
      <h2 className="h-[calc(var(--c)*3)] truncate px-[.3em] pt-[calc(var(--c)*.5)] text-[calc(var(--c)*1.7)] leading-[calc(var(--c)*2)]">{full}</h2>
      <div role="group" aria-label={t('journal.moodAsk')} className="flex h-[calc(var(--c)*3)] gap-[calc(var(--c)*.4)] px-[calc(var(--c)*.5)]">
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
            className="relative flex flex-1 items-center justify-center"
          >
            <Face mood={m} className="h-[calc(var(--c)*2.1)]" />
            {entry?.mood === m && <Ring fresh={fresh === `m${m}`} />}
          </button>
        ))}
      </div>

      {habits.length > 0 && (
        <>
          <Label>{hint ? t('habitRow.hold') : t('habitRow.title')}</Label>
          <ul className="grid grid-cols-2">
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
      {sheet.things.length ? (
        <ul>
          {sheet.things.map((x) => {
            const { icon: Icon, from } = ROUTE_LOOK[x.icon];
            return (
              <li key={x.key} className="flex h-[calc(var(--c)*1.5)] items-center gap-[calc(var(--c)*.5)] px-[calc(var(--c)*.6)] text-[calc(var(--c)*1)]">
                <Icon className="h-[calc(var(--c)*1)] w-[calc(var(--c)*1)] shrink-0" style={{ color: from }} aria-hidden />
                <span className="min-w-0 truncate">{x.title}</span>
                <span className="ml-auto shrink-0 text-[calc(var(--c)*.8)] text-[var(--jsoft)]">{x.time ?? (x.minutes ? `${x.minutes} min` : '')}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-[calc(var(--c)*.6)] leading-[calc(var(--c)*1.5)] text-[var(--jsoft)]">{t(date === today ? 'journal.nothingYet' : 'journal.nothing')}</p>
      )}

      <SleepStrip bed={entry?.bed ?? null} wake={entry?.wake ?? null} onSave={(bed, wake) => save({ bed, wake })} />
      <ScreenStrip hours={entry?.screen ?? null} onSave={(screen) => save({ screen })} />
      <Phrase key={date} initial={entry?.phrase ?? ''} onSave={(phrase) => save({ phrase })} />
      <Photo date={date} fileId={entry?.photoId ?? null} />
      <Drawing date={date} />
    </div>
  );
}

const Label = ({ children }: { children: React.ReactNode }) => <h3 className="mt-[calc(var(--c)*.5)] px-[calc(var(--c)*.5)] text-[calc(var(--c)*.9)] leading-[calc(var(--c)*1.5)] text-[var(--jpen)]">{children}</h3>;

/** Segurar pinta; um toque, ou o dedo que está virando a folha, não marca nada. */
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
        className="flex min-h-[calc(var(--c)*2)] w-full items-center gap-[calc(var(--c)*.5)] pl-[calc(var(--c)*.6)] pr-3 text-left text-[calc(var(--c)*1.05)] leading-[1.1] [-webkit-touch-callout:none]"
      >
        <span className="relative h-[calc(var(--c)*1.1)] w-[calc(var(--c)*1.1)] shrink-0 rounded-[3px_5px_4px_6px] border-2 border-[var(--jink)]">{done && <Tick fresh={fresh} />}</span>
        <span className="relative min-w-0">
          {done && <Marker color={habitColor(habit)} fresh={fresh} />}
          <span className="relative line-clamp-2">{habit.name}</span>
        </span>
      </button>
    </li>
  );
}

/** Uma fita de 16 quadradinhos: só muda quando o dedo desliza para o lado. Rolar a tela ou encostar não mexe. */
function useStrip(onDrag: (from: number, to: number) => void, onEnd: () => void) {
  const g = useRef<{ x: number; at: number; on: boolean; id: number } | null>(null);
  const pos = (e: RPointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return clamp(((e.clientX - r.left) / r.width) * STRIP, 0, STRIP);
  };
  return {
    onPointerDown: (e: RPointerEvent) => {
      e.stopPropagation();
      g.current = { x: e.clientX, at: pos(e), on: false, id: e.pointerId };
    },
    onPointerMove: (e: RPointerEvent) => {
      const c = g.current;
      if (!c) return;
      if (!c.on && Math.abs(e.clientX - c.x) < 8) return;
      if (!c.on) e.currentTarget.setPointerCapture?.(c.id);
      c.on = true;
      onDrag(c.at, pos(e));
    },
    onPointerUp: () => {
      if (g.current?.on) onEnd();
      g.current = null;
    },
    onPointerCancel: () => {
      if (g.current?.on) onEnd();
      g.current = null;
    },
  };
}
const arrow = (key: string) => (key === 'ArrowRight' || key === 'ArrowUp' ? 1 : key === 'ArrowLeft' || key === 'ArrowDown' ? -1 : 0);
const Clear = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" onClick={onClick} aria-label={label} className="-my-2 ml-auto flex h-11 w-11 items-center justify-center text-[var(--jsoft)]">
    <X className="h-4 w-4" aria-hidden />
  </button>
);
const stripHead = 'mt-[calc(var(--c)*.5)] flex min-h-[calc(var(--c)*1.5)] items-center px-[calc(var(--c)*.5)] text-[calc(var(--c)*.9)] text-[var(--jpen)]';

function SleepStrip({ bed, wake, onSave }: { bed: number | null; wake: number | null; onSave: (bed: number | null, wake: number | null) => void }) {
  const { t } = useSettings();
  const [draft, setDraft] = useState<[number, number] | null>(null);
  const saved: [number, number] | null = bed === null || wake === null ? null : [stripPos(bed), stripPos(wake)];
  const base = useRef<[number, number] | null>(null);
  const last = useRef<[number, number] | null>(null);
  const put = (r: [number, number] | null) => {
    last.current = r;
    setDraft(r);
  };
  const quarter = (v: number) => Math.min(STRIP - 0.25, Math.round(v * 4) / 4);
  // O que foi guardado chegou: solta o rascunho.
  useEffect(() => setDraft(null), [bed, wake]);
  const handlers = useStrip(
    (from, to) => {
      // Já marcado: puxa a ponta mais perto. Vazio: pinta de onde encostou até onde está.
      if (!last.current) base.current = saved;
      const b = base.current;
      const anchor = b ? (Math.abs(from - b[0]) < Math.abs(from - b[1]) ? b[1] : b[0]) : quarter(from);
      const x = quarter(to);
      if (Math.abs(x - anchor) >= 0.25) put([Math.min(x, anchor), Math.max(x, anchor)]);
    },
    () => {
      if (last.current) onSave(stripMin(last.current[0]), stripMin(last.current[1]));
      last.current = null;
    },
  );
  const cur = draft ?? saved;
  const [b, w] = cur ? [stripMin(cur[0]), stripMin(cur[1])] : [0, 0];
  const nudge = (i: 0 | 1, by: number) => {
    const n: [number, number] = saved ? [...saved] : [3, 11];
    if (saved) n[i] = clamp(n[i] + by / 4, i ? n[0] + 0.25 : 0, i ? STRIP - 0.25 : n[1] - 0.25);
    onSave(stripMin(n[0]), stripMin(n[1]));
  };
  return (
    <>
      <div className={stripHead}>
        {cur ? t('journal.slept', { from: clock(b), to: clock(w), time: hoursText(sleepHours({ bed: b, wake: w })!) }) : t('journal.sleepAsk')}
        {cur && <Clear label={t('journal.clearSleep')} onClick={() => onSave(null, null)} />}
      </div>
      <div className="jn-strip" data-strip="sleep" style={{ '--k': 'var(--night)' } as React.CSSProperties} {...handlers}>
        {cur && <div className="jn-fill" style={{ left: `${(cur[0] / STRIP) * 100}%`, width: `${((cur[1] - cur[0]) / STRIP) * 100}%` }} />}
        {[0, 2, 4, 6, 8, 10, 12, 14].map((h) => (
          <u key={h} style={{ left: `calc(var(--c) * ${h})` }}>
            {(20 + h) % 24}h
          </u>
        ))}
        {([0, 1] as const).map((i) => (
          <div
            key={i}
            role="slider"
            tabIndex={0}
            aria-label={t(i ? 'journal.wakeAt' : 'journal.bedAt')}
            aria-valuemin={0}
            aria-valuemax={STRIP}
            aria-valuenow={cur ? cur[i] : 0}
            aria-valuetext={cur ? clock(stripMin(cur[i])) : t('journal.empty')}
            onKeyDown={(e) => {
              const v = arrow(e.key);
              if (!v) return;
              e.preventDefault();
              e.stopPropagation();
              nudge(i, v);
            }}
            style={{ left: `${((cur?.[i] ?? 0) / STRIP) * 100}%` }}
          />
        ))}
      </div>
    </>
  );
}

function ScreenStrip({ hours, onSave }: { hours: number | null; onSave: (h: number | null) => void }) {
  const { t } = useSettings();
  const [draft, setDraft] = useState<number | null>(null);
  const last = useRef<number | null>(null);
  useEffect(() => setDraft(null), [hours]);
  const handlers = useStrip(
    (_, to) => {
      const n = to < 0.35 ? 0 : Math.ceil(to);
      last.current = n;
      setDraft(n);
    },
    () => last.current !== null && onSave(last.current),
  );
  const cur = draft ?? hours;
  return (
    <>
      <div className={stripHead}>
        {cur === null ? t('journal.screenAsk') : t('journal.screen', { n: cur })}
        {cur !== null && <Clear label={t('journal.clearScreen')} onClick={() => onSave(null)} />}
      </div>
      <div
        className="jn-strip"
        data-strip="screen"
        role="slider"
        tabIndex={0}
        aria-label={t('journal.screenLabel')}
        aria-valuemin={0}
        aria-valuemax={STRIP}
        aria-valuenow={cur ?? 0}
        aria-valuetext={cur === null ? t('journal.empty') : `${cur} h`}
        onKeyDown={(e) => {
          const v = arrow(e.key);
          if (!v) return;
          e.preventDefault();
          e.stopPropagation();
          onSave(clamp((hours ?? 0) + v, 0, STRIP));
        }}
        style={{ '--k': 'var(--scr)' } as React.CSSProperties}
        {...handlers}
      >
        {!!cur && <div className="jn-fill" style={{ left: 0, width: `${(cur / STRIP) * 100}%` }} />}
        {Array.from({ length: STRIP }, (_, h) => (
          <u key={h} style={{ left: `calc(var(--c) * ${h})` }}>
            {h + 1}
          </u>
        ))}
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
        className="jn-write px-[calc(var(--c)*.6)]"
        rows={2}
        maxLength={PHRASE_MAX}
        aria-label={t('journal.phrase')}
        placeholder={t('journal.phraseAsk')}
        value={text}
        onPointerDown={(e) => e.stopPropagation()}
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
    <div className="mt-[calc(var(--c)*.5)] px-[calc(var(--c)*1)]">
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
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="flex h-[calc(var(--c)*4)] w-full -rotate-1 items-center justify-center gap-2 rounded border-2 border-dashed border-[var(--jsoft)] text-[calc(var(--c)*1)] text-[var(--jsoft)] transition active:scale-[0.98]">
          <Camera className="h-6 w-6" aria-hidden />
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
    <span className="flex h-[calc(var(--c)*4)] items-center justify-center gap-2 text-[calc(var(--c)*1)] text-[var(--jsoft)]">
      <PenLine className="h-6 w-6" aria-hidden />
      {t('journal.penAsk')}
    </span>
  );
  return (
    <>
      <Label>{t('paper.title')}</Label>
      <div className="px-[calc(var(--c)*1)]">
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
