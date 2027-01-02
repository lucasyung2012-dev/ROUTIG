import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Eraser } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { changeLetter, loadLetter } from '@/data/myLetterRepo';
import { ALL, BASE, buildFont, PER_PAGE, ready, SMALL, TALL, thin, type Ink } from '@/domain/myLetter';
import { playSfx } from '@/services/sfx';
import { BackLink } from '@/ui/BackLink';
import { Button } from '@/ui/Button';
import { PenChip } from '@/ui/PenChip';
import { penOnlyNow, penTouched, usePenOnly, useTouchGuard } from '@/ui/penSeen';
import { PageHeader } from '@/ui/PageHeader';
import { LoadingState } from '@/ui/States';
import { Switch } from '@/ui/Switch';
import { cn } from '@/ui/cn';

const PAGES = Math.ceil(ALL.length / PER_PAGE);
const path = (s: Ink) => {
  let d = `M${s[0]} ${s[1]}`;
  if (s.length === 2) d += 'l0.1 0';
  for (let i = 2; i < s.length; i += 2) d += `L${s[i]} ${s[i + 1]}`;
  return d;
};

/** Um quadro para uma letra. Depois que a caneta encosta, a palma da mão não risca mais. */
function Cell({ ch, ink, onInk }: { ch: string; ink: Ink[]; onInk: (l: Ink[]) => void }) {
  const { t } = useSettings();
  const [live, setLive] = useState<Ink | null>(null);
  const line = useRef<Ink | null>(null);
  const by = useRef(-1);
  const svg = useRef<SVGSVGElement>(null);
  const penOnly = usePenOnly();
  useTouchGuard(svg, () => line.current !== null);
  const at = (e: { clientX: number; clientY: number }, el: Element) => {
    const r = el.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 1000, ((e.clientY - r.top) / r.height) * 1000];
  };
  return (
    <div className="note-paper relative overflow-hidden rounded-2xl ring-1 ring-line">
      <svg
        ref={svg}
        viewBox="0 0 1000 1000"
        role="img"
        aria-label={t(ink.length ? 'myLetter.cellDone' : 'myLetter.cell', { letter: ch })}
        className={cn('block aspect-square w-full select-none', penOnly ? 'touch-pan-y' : 'touch-none')}
        onPointerDown={(e) => {
          if (e.pointerType === 'pen') penTouched();
          else if (line.current || (penOnlyNow() && e.pointerType === 'touch')) return;
          by.current = e.pointerId;
          e.preventDefault();
          e.currentTarget.setPointerCapture?.(e.pointerId);
          line.current = at(e, e.currentTarget);
          setLive([...line.current]);
        }}
        onPointerMove={(e) => {
          if (!line.current || e.pointerId !== by.current) return;
          const all = e.nativeEvent.getCoalescedEvents?.() ?? [];
          for (const p of all.length ? all : [e.nativeEvent]) line.current.push(...at(p, e.currentTarget));
          setLive([...line.current]);
        }}
        onPointerUp={(e) => {
          if (e.pointerId !== by.current) return;
          if (line.current) onInk([...ink, thin(line.current)]);
          line.current = null;
          setLive(null);
        }}
        onPointerCancel={(e) => {
          if (e.pointerId !== by.current) return;
          line.current = null;
          setLive(null);
        }}
      >
        <path d={`M0 ${SMALL}H1000M0 ${TALL}H1000`} stroke="#8fa3cf" strokeWidth={5} strokeDasharray="14 18" />
        <path d={`M0 ${BASE}H1000`} stroke="#c92a1f" strokeOpacity={0.6} strokeWidth={8} />
        {[...ink, ...(live ? [live] : [])].map((s, i) => (
          <path key={i} d={path(s)} fill="none" stroke="#2450c4" strokeWidth={42} strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </svg>
      <span className="pointer-events-none absolute left-2 top-1 text-lg font-bold text-[#23233a]" aria-hidden>
        {ch}
      </span>
      {ink.length > 0 && (
        <button type="button" aria-label={t('myLetter.clear', { letter: ch })} onClick={() => onInk([])} className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-[#5d5d78]">
          <Eraser className="h-5 w-5" aria-hidden />
        </button>
      )}
    </div>
  );
}

/** "Minha letra": a pessoa escreve o alfabeto uma vez e o app passa a usar a letra dela. */
export function MyLetterPage() {
  const { t } = useSettings();
  const mine = useLiveQuery(() => loadLetter(), []);
  const [page, setPage] = useState<number | null>(null);
  const first = useRef<number | null>(null);
  const letters = mine?.letters;
  // A amostra usa a letra mesmo antes de ligar no app inteiro.
  useEffect(() => {
    if (!letters || typeof FontFace === 'undefined' || !document.fonts || !Object.values(letters).some((l) => l.length)) return;
    let face: FontFace | null = null;
    let gone = false;
    void new FontFace('Amostra', buildFont(letters).buffer as ArrayBuffer).load().then(
      (f) => {
        if (gone) return;
        document.fonts.add((face = f));
      },
      () => undefined,
    );
    return () => {
      gone = true;
      if (face) document.fonts.delete(face);
    };
  }, [letters]);
  if (!mine || !letters) return <LoadingState label={t('common.loading')} lines={6} />;
  const missing = ALL.findIndex((c) => !letters[c]?.length);
  // Abre na primeira folha incompleta e fica nela: escrever a última letra não pode virar a folha sozinho.
  first.current ??= missing < 0 ? 0 : Math.floor(missing / PER_PAGE);
  const at = page ?? first.current;
  const chars = ALL.slice(at * PER_PAGE, (at + 1) * PER_PAGE);
  const count = ALL.filter((c) => letters[c]?.length).length;
  const can = ready(letters);
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <BackLink to="/settings/appearance">{t('settings.pages.appearance')}</BackLink>
      <PageHeader title={t('myLetter.title')} description={t('myLetter.sub')} />
      <div className="note-paper rounded-2xl px-4 py-3 text-[1.7rem] leading-snug ring-1 ring-line" style={{ fontFamily: "'Amostra', 'Patrick Hand', cursive" }}>
        {t('myLetter.sample')}
      </div>
      <div className="-my-1 flex min-h-11 items-center justify-between gap-3">
        <p className="text-sm text-muted" aria-live="polite">
          {t('myLetter.progress', { page: at + 1, pages: PAGES, count, total: ALL.length })}
        </p>
        <PenChip />
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        {chars.map((c) => (
          <Cell
            key={c}
            ch={c}
            ink={letters[c] ?? []}
            onInk={(ink) =>
              void changeLetter((l) => {
                const next = { ...l, letters: { ...l.letters, [c]: ink } };
                // As 26 pequenas acabaram de ficar prontas: já liga.
                return !ready(l.letters) && ready(next.letters) ? { ...next, on: true } : next;
              })
            }
          />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Button disabled={at === 0} onClick={() => setPage(at - 1)}>
          {t('common.back')}
        </Button>
        <Button
          variant="primary"
          disabled={at === PAGES - 1}
          onClick={() => {
            playSfx('done');
            setPage(at + 1);
          }}
        >
          {t('myLetter.next')}
        </Button>
      </div>
      {can ? (
        <div className="rounded-2xl bg-surface p-4 ring-1 ring-line">
          <Switch checked={mine.on} label={t('myLetter.use')} onChange={(on) => void changeLetter((l) => ({ ...l, on }))} />
        </div>
      ) : (
        <p className="text-sm text-muted">{t('myLetter.need')}</p>
      )}
    </div>
  );
}
