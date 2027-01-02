import { memo, useEffect, useRef, useState, type MutableRefObject, type PointerEvent as RPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Eraser, Highlighter, PenLine, Undo2, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { loadDaySheet, saveDaySheet } from '@/data/notesRepo';
import { capitalizeFirst, formatDateKey, type DateKey } from '@/domain/dates';
import { strokePath, strokeWidth, type Stroke } from '@/domain/notes';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { IconButton } from '@/ui/IconButton';
import { LoadingState } from '@/ui/States';
import { failKey } from '@/ui/failKey';
import { useToast } from '@/ui/toast';
import { cn } from '@/ui/cn';
import { PenChip } from '@/ui/PenChip';
import { penOnlyNow, penTouched } from '@/ui/penSeen';

/** Medidas da folha (unidades do desenho). */
const W = 1000;
const H = 1300;
const INKS = ['#1B1840', '#6C4DF2', '#D8436F', '#0E8F83'] as const;

/** iPad e tablets: tela grande de toque. O iPad se apresenta como Mac, por isso olha o toque múltiplo, não o nome. */
export function isTablet(): boolean {
  if (typeof window === 'undefined') return false;
  return (navigator.maxTouchPoints ?? 0) > 1 && Math.min(window.screen?.width ?? 0, window.screen?.height ?? 0) >= 700;
}

/** A folha da caneta em tela cheia. O caderno abre a mesma folha do dia. */
export function PaperScreen({ date, onClose }: { date: DateKey; onClose: () => void }) {
  const { t } = useSettings();
  /** Esc sai pelo mesmo caminho do X: guarda antes. */
  const leave = useRef<() => void>(onClose);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && leave.current();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, []);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t('paper.title')} className="fixed inset-0 z-[80] animate-sheet bg-bg p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
      <Sheet date={date} onClose={onClose} leaveRef={leave} />
    </div>,
    document.body,
  );
}

/** Um traço pronto não muda: só o que está sendo feito se redesenha. */
const Line = memo(function Line({ s }: { s: Stroke }) {
  return <path d={strokePath(s.points)} stroke={s.color} strokeWidth={strokeWidth(s)} strokeOpacity={s.highlight ? 0.5 : 1} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
});

type Tool = 'pen' | 'mark' | 'erase';

interface SheetProps {
  date: DateKey;
  onClose: () => void;
  leaveRef: MutableRefObject<() => void>;
}

function Sheet({ date, onClose, leaveRef }: SheetProps) {
  const saved = useLiveQuery(() => loadDaySheet(date), [date]);
  const { t } = useSettings();
  if (saved === undefined) return <LoadingState label={t('common.loading')} lines={4} />;
  return <Ink key={date} date={date} initial={saved} onClose={onClose} leaveRef={leaveRef} />;
}

function Ink({ date, initial, onClose, leaveRef }: SheetProps & { initial: Stroke[] }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const svg = useRef<SVGSVGElement>(null);
  const [strokes, setStrokes] = useState(initial);
  const [live, setLive] = useState<Stroke | null>(null);
  const [past, setPast] = useState<Stroke[][]>([]);
  const [tool, setTool] = useState<Tool>('pen');
  const [ink, setInk] = useState<string>(INKS[0]);
  const cur = useRef<{ id: number; touch: boolean; stroke: Stroke | null; before: Stroke[] } | null>(null);
  const list = useRef(strokes);
  const dirty = useRef(false);
  const timer = useRef(0);
  const title = capitalizeFirst(formatDateKey(date, settings.locale, { weekday: 'long', day: 'numeric', month: 'long' }));

  const saving = useRef<Promise<boolean> | null>(null);
  const store = async (quiet: boolean): Promise<boolean> => {
    dirty.current = false;
    try {
      await saveDaySheet(date, t('paper.noteTitle', { date: title }), list.current);
      return true;
    } catch (e) {
      // Não guardou: continua por guardar, e a próxima chance tenta de novo.
      dirty.current = true;
      if (!quiet) toast.show(t(failKey(e)), 'error');
      return false;
    } finally {
      saving.current = null;
    }
  };
  /** Guarda o que falta, um de cada vez. Responde se está tudo guardado. */
  const flush = async (quiet = false): Promise<boolean> => {
    window.clearTimeout(timer.current);
    while (saving.current) await saving.current;
    if (!dirty.current) return true;
    return (saving.current = store(quiet));
  };
  const [asking, setAsking] = useState(false);
  const leaving = useRef(false);
  /** Fechar espera guardar. Se não der, pergunta. */
  const leave = async () => {
    if (leaving.current) return;
    leaving.current = true;
    setAsking(false);
    const ok = await flush(true);
    leaving.current = false;
    if (ok) onClose();
    else setAsking(true);
  };
  leaveRef.current = () => !asking && void leave();
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => {
    // Trocar de app no iPad pode encerrar a página: guarda antes.
    const hide = () => void (document.hidden && flushRef.current());
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      void flushRef.current();
    };
  }, []);
  // Folha mudou em outro aparelho: mostra, se aqui não há nada por guardar.
  useEffect(() => {
    if (dirty.current || cur.current) return;
    list.current = initial;
    setStrokes(initial);
  }, [initial]);

  const change = (next: Stroke[]) => {
    list.current = next;
    setStrokes(next);
    dirty.current = true;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flushRef.current(), 900);
  };
  const at = (e: { clientX: number; clientY: number; pressure: number; pointerType: string }): [number, number, number] => {
    const r = svg.current!.getBoundingClientRect();
    const k = Math.min(r.width / W, r.height / H) || 1;
    const x = (e.clientX - r.left - (r.width - W * k) / 2) / k;
    const y = (e.clientY - r.top) / k;
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10, e.pointerType === 'pen' ? Math.round((e.pressure || 0.5) * 100) / 100 : 0.5];
  };
  const erase = ([x, y]: [number, number, number]) => {
    const keep = list.current.filter((s) => !s.points.some(([px, py]) => Math.hypot(px - x, py - y) < 16 + s.width));
    if (keep.length !== list.current.length) change(keep);
  };
  const down = (e: RPointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'pen') {
      penTouched();
      // A mão já estava apoiada: o risco dela some e a caneta assume.
      if (cur.current?.touch) {
        if (list.current !== cur.current.before) change(cur.current.before);
        cur.current = null;
        setLive(null);
      }
    }
    // Com "Só a caneta", a mão apoiada na tela não risca.
    if (cur.current || (e.pointerType === 'touch' && penOnlyNow())) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const p = at(e);
    cur.current = { id: e.pointerId, touch: e.pointerType === 'touch', before: list.current, stroke: tool === 'erase' ? null : { color: tool === 'mark' ? '#FFD84A' : ink, width: tool === 'mark' ? 26 : 4, points: [p], ...(tool === 'mark' ? { highlight: true } : {}) } };
    if (tool === 'erase') erase(p);
    else setLive(cur.current.stroke);
  };
  const move = (e: RPointerEvent<SVGSVGElement>) => {
    const c = cur.current;
    if (!c || c.id !== e.pointerId) return;
    const native = e.nativeEvent;
    const more = native.getCoalescedEvents?.() ?? [];
    const pts = (more.length ? more : [native]).map(at);
    if (!c.stroke) return pts.forEach(erase);
    c.stroke = { ...c.stroke, points: [...c.stroke.points, ...pts] };
    setLive(c.stroke);
  };
  const up = (e: RPointerEvent<SVGSVGElement>) => {
    const c = cur.current;
    if (!c || c.id !== e.pointerId) return;
    cur.current = null;
    setLive(null);
    if (c.stroke && e.type !== 'pointercancel') change([...list.current, c.stroke]);
    if (list.current !== c.before) setPast((h) => [...h.slice(-60), c.before]);
  };

  const toolButton = (id: Tool, label: string, icon: JSX.Element) => (
    <button type="button" aria-label={label} aria-pressed={tool === id} onClick={() => setTool(id)} className={cn('flex h-11 w-11 items-center justify-center rounded-2xl transition active:scale-90', tool === id ? 'bg-brand text-white' : 'text-muted hover:bg-surface-2')}>
      {icon}
    </button>
  );

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-[2rem] bg-surface ring-1 ring-line/60">
      {/* Na tela estreita (iPad dividido), as tintas descem para a segunda fileira. */}
      <div className="flex flex-wrap items-center gap-1 px-3 py-2 sm:flex-nowrap">
        {toolButton('pen', t('paper.pen'), <PenLine className="h-5 w-5" aria-hidden />)}
        {toolButton('mark', t('paper.marker'), <Highlighter className="h-5 w-5" aria-hidden />)}
        {toolButton('erase', t('paper.eraser'), <Eraser className="h-5 w-5" aria-hidden />)}
        <span className="mx-1 hidden h-6 w-px bg-line sm:block" aria-hidden />
        <div className="order-last flex min-h-11 w-full items-center sm:order-none sm:w-auto sm:flex-1">
        {INKS.map((c, i) => (
          <button
            key={c}
            type="button"
            aria-label={t(`paper.inks.i${i as 0 | 1 | 2 | 3}`)}
            aria-pressed={tool === 'pen' && ink === c}
            onClick={() => {
              setInk(c);
              setTool('pen');
            }}
            className="flex h-11 w-9 items-center justify-center"
          >
            <span className={cn('h-6 w-6 rounded-full ring-1 ring-line transition', tool === 'pen' && ink === c && 'scale-125 ring-2 ring-accent ring-offset-2 ring-offset-surface')} style={{ background: c }} />
          </button>
        ))}
          <PenChip className="ml-auto sm:mr-1" />
        </div>
        <IconButton
          className="ml-auto sm:ml-0"
          label={t('paper.undo')}
          icon={<Undo2 className="h-5 w-5" />}
          disabled={!past.length}
          onClick={() => {
            change(past.at(-1)!);
            setPast((h) => h.slice(0, -1));
          }}
        />
        <IconButton label={t('common.close')} icon={<X className="h-5 w-5" />} onClick={() => void leave()} />
      </div>
      {/* O papel é claro também no tema escuro: a tinta é sempre a mesma. */}
      <div className="relative min-h-0 flex-1 bg-[#FFFDF8]">
        {!strokes.length && !live && <p className="pointer-events-none absolute inset-x-0 top-[38%] text-center text-[#6B6788]">{t('paper.empty')}</p>}
        <svg ref={svg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMin meet" className="h-full w-full cursor-crosshair select-none" style={{ touchAction: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' } as React.CSSProperties} role="img" aria-label={t('paper.title')} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <defs>
            <pattern id="paper-dots" width="40" height="40" patternUnits="userSpaceOnUse">
              <circle cx="20" cy="20" r="1.8" fill="#D9D3EE" />
            </pattern>
          </defs>
          <rect x={-3 * W} width={7 * W} height={2 * H} fill="url(#paper-dots)" />
          <text x="40" y="74" fontSize="40" fontWeight="700" fill="#1B1840">
            {title}
          </text>
          {strokes.map((s, i) => (
            <Line key={i} s={s} />
          ))}
          {live && <Line s={live} />}
        </svg>
      </div>
      {asking && (
        <Dialog
          open
          above
          plain
          size="sm"
          onClose={() => setAsking(false)}
          closeLabel={t('common.close')}
          title={t('paper.lost')}
          description={t('paper.lostBody')}
          footer={
            <>
              <Button
                variant="ghost"
                onClick={() => {
                  dirty.current = false;
                  onClose();
                }}
              >
                {t('paper.closeAnyway')}
              </Button>
              <Button variant="primary" onClick={() => void leave()}>
                {t('paper.again')}
              </Button>
            </>
          }
        />
      )}
    </div>
  );
}
