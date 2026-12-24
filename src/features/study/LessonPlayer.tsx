import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Loader2, Volume2, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { answerText, check, shuffled, type Said } from '@/domain/lesson';
import type { TheoryAsk } from '@/domain/theory';
import { playNotes } from '@/services/notes';
import { playSfx } from '@/services/sfx';
import { gradeOpen, tutorReady, type Graded } from '@/services/tutor';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';

export interface LessonResult {
  right: number;
  total: number;
  wrong: string[];
  /** O que a pessoa explicou com as próprias palavras. */
  mine: string;
  minutes: number;
}
interface Props {
  title: string;
  color: string;
  explain?: readonly string[];
  example?: string;
  asks: readonly TheoryAsk[];
  /** O que dizer no fim, conforme o resultado. */
  after: (r: LessonResult) => string;
  onDone: (r: LessonResult) => Promise<unknown>;
  onClose: () => void;
  /** A pergunta está errada: some da lição. */
  onBad?: (id: string) => void;
}

/** A lição na tela inteira: uma coisa por vez, com a correção na hora. O que errou volta no fim, até acertar. */
export function LessonPlayer({ title, color, explain = [], example = '', asks, after, onDone, onClose, onBad }: Props) {
  const { t, settings } = useSettings();
  const pages = useMemo(() => [...explain.map((x) => ({ head: '', x })), ...(example ? [{ head: t('study.example'), x: example }] : [])], [explain, example, t]);
  const [page, setPage] = useState(0);
  const [queue, setQueue] = useState<TheoryAsk[]>(() => [...asks]);
  const [at, setAt] = useState(0);
  const [said, setSaid] = useState<Said>('');
  const [ok, setOk] = useState<boolean | null>(null);
  const [shown, setShown] = useState(false);
  const [grade, setGrade] = useState<Graded | null | 'busy'>(null);
  const [first, setFirst] = useState<Record<string, boolean>>({});
  const [mine, setMine] = useState('');
  const [result, setResult] = useState<LessonResult | null>(null);
  const [leaving, setLeaving] = useState(false);
  const began = useRef(Date.now());
  const box = useRef<HTMLDivElement>(null);
  const ask = queue[at];
  const reading = page < pages.length;
  const steps = pages.length + queue.length;
  const now = reading ? page : pages.length + at + (shown ? 1 : 0);

  useEffect(() => {
    const over = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = over;
    };
  }, []);
  useEffect(() => {
    box.current?.scrollTo?.(0, 0);
  }, [page, at]);

  const judge = (right: boolean) => {
    setOk(right);
    setShown(true);
    playSfx(right ? 'done' : 'tap');
    if (!(ask!.id in first)) setFirst((f) => ({ ...f, [ask!.id]: right }));
    // Resposta aberta não se repete: a explicação do lado já ensinou.
    // Volta no máximo 2 vezes: o que não entrou hoje volta na próxima revisão.
    if (!right && ask!.kind !== 'open') setQueue((q) => (q.filter((x) => x.id === ask!.id).length < 3 ? [...q, ask!] : q));
  };
  const answer = (v: Said) => {
    if (shown || !ask) return;
    setSaid(v);
    if (ask.kind === 'ear') return judge(v === ask.answer);
    const r = check(ask, v);
    if (r !== null) judge(r);
  };
  const finish = async (firsts: Record<string, boolean>) => {
    const list = Object.entries(firsts);
    const r: LessonResult = { right: list.filter(([, v]) => v).length, total: list.length, wrong: list.filter(([, v]) => !v).map(([id]) => id), mine, minutes: Math.max(1, Math.min(120, Math.round((Date.now() - began.current) / 60_000))) };
    await onDone(r);
    playSfx('streak');
    setResult(r);
  };
  const next = async (skip = false) => {
    const firsts = skip ? Object.fromEntries(Object.entries(first).filter(([k]) => k !== ask!.id)) : first;
    if (skip) setFirst(firsts);
    const rest = skip ? queue.filter((q, i) => i <= at || q.id !== ask!.id) : queue;
    setQueue(rest);
    if (at + 1 >= rest.length) return finish(firsts);
    setAt(at + 1);
    setSaid('');
    setOk(null);
    setShown(false);
    setGrade(null);
  };
  const sendOpen = async () => {
    const text = String(said).trim();
    if (!text) return;
    if (ask!.id === 'mine' || ask!.kind === 'open') setMine((m) => m || text);
    setGrade('busy');
    const g = ask!.kind === 'open' && (await tutorReady()) ? await gradeOpen(ask!.q, ask!.answer, text, settings.locale) : null;
    setGrade(g);
    if (g) judge(g.grade !== 'wrong');
    else setShown(true);
  };

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} className="screen-fill fixed inset-x-0 top-0 z-[80] flex flex-col bg-bg text-fg">
      <header className="mx-auto flex w-full max-w-xl items-center gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button type="button" onClick={() => (result || (!at && !shown) ? onClose() : setLeaving(true))} aria-label={t('common.close')} className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-muted active:scale-90">
          <X className="h-6 w-6" aria-hidden />
        </button>
        <span role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={steps} aria-valuenow={result ? steps : now} className="h-3.5 flex-1 overflow-hidden rounded-full bg-surface-3">
          <span className="block h-full rounded-full bg-[#58B947] transition-[width] duration-500" style={{ width: `${result ? 100 : (now / Math.max(1, steps)) * 100}%` }} />
        </span>
        <span className="w-10 text-right text-sm font-bold tabular">{result ? steps : Math.min(steps, now + (shown ? 0 : 1))}/{steps}</span>
      </header>

      <div ref={box} className="mx-auto min-h-0 w-full max-w-xl flex-1 overflow-y-auto px-5 pb-8 pt-7">
        {result ? (
          <div className="flex min-h-full flex-col items-center justify-center text-center">
            <Trophy right={result.right} total={result.total} color={color} />
            <h2 className="mt-6 font-display text-3xl font-bold">{t('study.score', { n: result.right, total: result.total })}</h2>
            <p className="mt-2 text-lg leading-snug text-muted">{after(result)}</p>
          </div>
        ) : reading ? (
          <div key={page} className="animate-fade-up">
            <p className="font-semibold text-muted">{title}</p>
            {pages[page]!.head && <h2 className="mt-1 font-display text-2xl font-bold">{pages[page]!.head}</h2>}
            <p className={cn('mt-4 whitespace-pre-line leading-relaxed', pages[page]!.x.length > 260 ? 'text-lg' : 'text-xl')}>{pages[page]!.x}</p>
          </div>
        ) : (
          ask && (
            <div key={at} className="animate-fade-up">
              <p className="font-semibold text-muted">{at >= asks.length ? t('study.again') : title}</p>
              <h2 className="mt-1 whitespace-pre-line font-display text-2xl font-bold leading-snug">{ask.kind === 'ear' ? t(ask.together ? 'study.earChord' : 'study.ear') : ask.q}</h2>
              <Question key={at} ask={ask} said={said} shown={shown} onPick={answer} onType={setSaid} />
            </div>
          )
        )}
      </div>

      <footer className={cn('w-full pb-[max(1rem,env(safe-area-inset-bottom))] pt-4', shown && !result && !reading && (ok === null ? 'bg-surface-2' : ok ? 'bg-[#1F5A2B] text-white' : 'bg-[#7A1E36] text-white'))}>
        <div className="mx-auto flex max-w-xl flex-col gap-3 px-5">
          {result ? (
            <Button size="lg" variant="primary" onClick={onClose}>
              {t('study.finish')}
            </Button>
          ) : reading ? (
            <Button size="lg" variant="primary" onClick={() => setPage(page + 1)}>
              {t(page + 1 < pages.length ? 'study.next' : 'study.toAsks')}
            </Button>
          ) : shown && ask ? (
            <>
              <div role="status">
                {ok !== null && <p className="font-display text-xl font-bold">{t(ask.kind === 'open' && grade && grade !== 'busy' && grade.grade === 'almost' ? 'study.almost' : ok ? 'study.right' : 'study.wrong')}</p>}
                {ok === false && ask.kind !== 'open' && ask.kind !== 'pairs' && <p className="font-semibold">{t('study.itIs', { text: ask.kind === 'ear' ? ask.options[ask.answer]! : answerText(ask) })}</p>}
                {'why' in ask && ask.why && <p className="leading-snug">{ask.why}</p>}
                {ask.kind === 'open' && (grade && grade !== 'busy' ? <p className="leading-snug">{grade.note}</p> : ask.answer && <p className="max-h-40 overflow-y-auto whitespace-pre-line leading-snug">{t('study.model', { text: ask.answer })}</p>)}
              </div>
              {ok === null ? (
                <div className="grid grid-cols-2 gap-2">
                  <Button size="lg" onClick={() => judge(false)}>
                    {t('study.missed')}
                  </Button>
                  <Button size="lg" variant="primary" onClick={() => judge(true)}>
                    {t('study.gotIt')}
                  </Button>
                </div>
              ) : (
                <div className="flex gap-2">
                  {onBad && ok === false && ask.kind !== 'open' && (
                    <button type="button" onClick={() => (onBad(ask.id), void next(true))} className="min-h-14 flex-1 rounded-2xl bg-black/25 px-3 font-semibold active:scale-[0.98]">
                      {t('study.bad')}
                    </button>
                  )}
                  <button type="button" onClick={() => void next()} className={cn('min-h-14 flex-[2] rounded-2xl bg-white px-3 text-lg font-bold active:scale-[0.98]', ok ? 'text-[#1F5A2B]' : 'text-[#7A1E36]')}>
                    {t('study.next')}
                  </button>
                </div>
              )}
            </>
          ) : ask?.kind === 'open' ? (
            <Button size="lg" variant="primary" disabled={!String(said).trim() || grade === 'busy'} icon={grade === 'busy' ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : undefined} onClick={() => void sendOpen()}>
              {t(grade === 'busy' ? 'study.checking' : 'study.compare')}
            </Button>
          ) : ask?.kind === 'blank' ? (
            <Button size="lg" variant="primary" disabled={!String(said).trim()} onClick={() => answer(String(said))}>
              {t('study.check')}
            </Button>
          ) : null}
        </div>
      </footer>

      {leaving && (
        <div className="absolute inset-0 z-10 flex items-end bg-black/60 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div role="alertdialog" aria-label={t('study.leave')} className="mx-auto w-full max-w-xl animate-sheet rounded-3xl bg-surface p-5">
            <p className="font-display text-xl font-bold">{t('study.leave')}</p>
            <p className="text-muted">{t('study.leaveBody')}</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button size="lg" onClick={onClose}>
                {t('study.quit')}
              </Button>
              <Button size="lg" variant="primary" onClick={() => setLeaving(false)}>
                {t('study.stay')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}

const pill = 'flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-lg font-semibold leading-snug ring-2 ring-inset transition active:scale-[0.99]';
function Question({ ask, said, shown, onPick, onType }: { ask: TheoryAsk; said: Said; shown: boolean; onPick: (v: Said) => void; onType: (v: string) => void }) {
  const { t } = useSettings();
  const [order, setOrder] = useState<string[]>([]);
  const [left, setLeft] = useState<string | null>(null);
  const [done, setDone] = useState<string[]>([]);
  const [slips, setSlips] = useState<string[]>([]);
  const [flash, setFlash] = useState<string | null>(null);
  const heard = ask.kind === 'ear' ? ask : null;
  useEffect(() => {
    if (heard) playNotes(heard.notes, heard.together);
  }, [heard]);
  const parts = useMemo(() => (ask.kind === 'order' ? shuffled(ask.parts, ask.id) : []), [ask]);
  const rights = useMemo(() => (ask.kind === 'pairs' ? shuffled(ask.pairs.map((p) => p[1]), ask.id) : []), [ask]);

  if (ask.kind === 'choice' || ask.kind === 'ear')
    return (
      <div className="mt-6 flex flex-col gap-3">
        {ask.kind === 'ear' && (
          <Button size="lg" icon={<Volume2 className="h-6 w-6" aria-hidden />} onClick={() => playNotes(ask.notes, ask.together)}>
            {t('study.listen')}
          </Button>
        )}
        {ask.options.map((o, i) => {
          const good = shown && i === ask.answer;
          const bad = shown && said === i && i !== ask.answer;
          return (
            <button key={o} type="button" disabled={shown} onClick={() => onPick(i)} className={cn(pill, good ? 'bg-[#58B947]/20 ring-[#58B947]' : bad ? 'bg-danger/15 ring-danger' : 'bg-surface ring-line')}>
              <span className="min-w-0 flex-1">{o}</span>
              {good && <Check className="h-6 w-6 shrink-0 text-[#58B947]" strokeWidth={3} aria-hidden />}
              {bad && <X className="h-6 w-6 shrink-0 text-danger" strokeWidth={3} aria-hidden />}
            </button>
          );
        })}
      </div>
    );
  if (ask.kind === 'blank')
    return (
      <form
        className="mt-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (String(said).trim()) onPick(String(said));
        }}
      >
        <input aria-label={t('study.type')} value={String(said)} disabled={shown} onChange={(e) => onType(e.target.value)} placeholder={t('study.type')} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} maxLength={120} className="h-16 w-full rounded-2xl bg-surface px-4 text-xl font-semibold ring-2 ring-inset ring-line focus:outline-none focus:ring-accent" />
      </form>
    );
  if (ask.kind === 'open') return <textarea aria-label={t('study.write')} value={String(said)} disabled={shown} rows={6} maxLength={2000} onChange={(e) => onType(e.target.value)} placeholder={t('study.write')} className="mt-6 w-full rounded-2xl bg-surface p-4 text-lg leading-relaxed ring-2 ring-inset ring-line focus:outline-none focus:ring-accent" />;
  if (ask.kind === 'order')
    return (
      <div className="mt-6 flex flex-col gap-3">
        <p className="text-muted">{t('study.order')}</p>
        {parts.map((p) => {
          const n = order.indexOf(p);
          return (
            <button
              key={p}
              type="button"
              disabled={shown}
              onClick={() => {
                const next = n >= 0 ? order.filter((x) => x !== p) : [...order, p];
                setOrder(next);
                if (next.length === parts.length) onPick(next);
              }}
              className={cn(pill, n >= 0 ? 'bg-accent/15 ring-accent' : 'bg-surface ring-line')}
            >
              <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-base font-bold tabular', n >= 0 ? 'bg-accent text-white' : 'bg-surface-3 text-muted')}>{n >= 0 ? n + 1 : ''}</span>
              <span className="min-w-0 flex-1">{p}</span>
            </button>
          );
        })}
      </div>
    );
  const tryPair = (r: string) => {
    if (!left) return;
    if (ask.pairs.some((p) => p[0] === left && p[1] === r)) {
      const d = [...done, left];
      setDone(d);
      setLeft(null);
      if (d.length === ask.pairs.length) onPick(slips);
    } else {
      setSlips((s) => [...new Set([...s, left])]);
      setFlash(r);
      window.setTimeout(() => setFlash(null), 400);
    }
  };
  const small = 'flex min-h-14 items-center rounded-2xl px-3 py-2 text-left text-base font-semibold leading-snug ring-2 ring-inset transition active:scale-[0.98] disabled:opacity-45';
  return (
    <div className="mt-6">
      <p className="mb-3 text-muted">{t('study.pairs')}</p>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-3">
          {ask.pairs.map(([a]) => (
            <button key={a} type="button" aria-pressed={left === a} disabled={shown || done.includes(a)} onClick={() => setLeft(a)} className={cn(small, left === a ? 'bg-accent/15 ring-accent' : 'bg-surface ring-line')}>
              {a}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-3">
          {rights.map((b) => (
            <button key={b} type="button" disabled={shown || done.some((d) => ask.pairs.find((p) => p[0] === d)![1] === b)} onClick={() => tryPair(b)} className={cn(small, flash === b ? 'bg-danger/15 ring-danger' : 'bg-surface ring-line')}>
              {b}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Três blocos empilhados: quanto mais acertos, mais inteiro o monte. */
function Trophy({ right, total, color }: { right: number; total: number; color: string }) {
  const n = total ? Math.max(1, Math.round((right / total) * 3)) : 3;
  return (
    <svg viewBox="0 0 160 150" className="h-44 w-48 animate-pop" aria-hidden>
      {[
        [80, 96],
        [44, 78],
        [80, 52],
      ].map(([x, y], i) => (
        <Cube key={i} x={x!} y={y!} s={34} top={i < n ? '#7CC860' : '#4A4654'} left={i < n ? '#8A5A34' : '#38343F'} right={i < n ? '#6D4526' : '#2C2933'} />
      ))}
      {n === 3 && (
        <path d="M80 4v32M80 6h26l-7 8 7 8H80" fill={color} stroke="#fff" strokeWidth="3" strokeLinejoin="round" />
      )}
    </svg>
  );
}
/** Um bloco visto de cima, desenhado com três faces. */
export function Cube({ x, y, s, top, left, right }: { x: number; y: number; s: number; top: string; left: string; right: string }) {
  const h = s / 2;
  const d = s * 0.86;
  return (
    <>
      <path d={`M${x} ${y - h}l${s} ${h}-${s} ${h}-${s}-${h}z`} fill={top} />
      <path d={`M${x - s} ${y}l${s} ${h}v${d}l-${s}-${h}z`} fill={left} />
      <path d={`M${x + s} ${y}l-${s} ${h}v${d}l${s}-${h}z`} fill={right} />
    </>
  );
}
