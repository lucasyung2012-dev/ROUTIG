import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import type { BusStop } from '@/domain/busLine';
import { formatDateKey, todayKey } from '@/domain/dates';
import { fromMinutes } from '@/domain/events';
import { formatClock, phaseElapsed, phaseRemaining } from '@/domain/focus';
import { holdEnd } from '@/features/focus/activeStop';
import { endFocus } from '@/features/focus/FocusEnd';
import { useFocus } from '@/features/focus/FocusProvider';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';
import type { Cine, CinePlan } from './cine';
import { CineView } from './cine/CineView';

/** O que a tela mostra: a estrada, a pergunta da pausa, parado, chegando, o trecho feito, na parada e o carimbo. */
type Phase = 'road' | 'ask' | 'stopped' | 'arriving' | 'done' | 'there' | 'stamp';
type Undo = () => Promise<unknown>;

const CAMERAS: Array<[CinePlan, ReactNode]> = [
  ['lado', <><path d="M3 6.5h16.5l1.5 5.5v5H3zM3 11.5h17.5" /><circle cx="7.5" cy="17.5" r="1.8" /><circle cx="16.5" cy="17.5" r="1.8" /></>],
  ['tras', <path d="M6.5 4h11v14h-11zM6.5 10.5h11M9 14.5h1M14 14.5h1M8.5 18v2M15.5 18v2" />],
  ['alto', <path d="M3.5 13l11-4.5 6 3-11 5zM3.5 13v3.5l6 3.5v-3.5M20.5 11.5V15l-11 5M7 7l-1.500-2.500M12 5.500V3M17 6l1.500-2" />],
];
/** Que fachada o motor desenha em cada lugar; sem uma própria, ele usa a casa comum. */
const FACADE: Partial<Record<NonNullable<BusStop['place']>, string>> = { school: 'escola', music: 'musica', cinema: 'cinema' };
const KM_PER_MIN = 0.6;
const quiet = 'min-h-12 px-5 font-semibold';

/**
 * A viagem em tela cheia. A bordo, o tempo é o do foco do app (a sessão fica registrada lá);
 * numa parada de verdade, o ônibus vai até o lugar e espera.
 */
export function Trip({ b, title, time, where, now, calm, onStamp, onClose, onPark, onLeave }: {
  b: BusStop;
  title: string;
  time: string;
  where: string;
  now: number;
  calm: boolean;
  onStamp: (minutes: number, note: string) => Promise<Undo>;
  onClose: (saved?: Promise<Undo>) => void;
  /** A pessoa saiu da tela, e o ônibus ficou esperando na parada. */
  onPark: () => void;
  onLeave: () => void;
}) {
  const { t, settings } = useSettings();
  const focus = useFocus();
  const aboard = b.kind === 'aboard';
  const [phase, setPhase] = useState<Phase>(() => (aboard && focus.timer && focus.timer.runningSince === null && !focus.ended ? 'stopped' : 'road'));
  const [ready, setReady] = useState(false);
  const [landed, setLanded] = useState(false);
  const [cams, setCams] = useState(0);
  const [plano, setPlano] = useState('lado');
  const [note, setNote] = useState('');
  const [went, setWent] = useState(0);
  const cine = useRef<Cine | null>(null);
  const timer = useRef(focus.timer);
  if (focus.timer) timer.current = focus.timer;
  const live = useRef({ phase, ended: focus.ended, onClose, onPark, minimize: () => undefined as void });
  const settled = useRef(false);

  const left = () => (timer.current ? (phaseRemaining(timer.current, Date.now()) ?? 0) : 0);
  const planned = timer.current?.plannedMin ?? b.stop.minutes;

  const arrive = () => {
    if (live.current.phase === 'arriving') return;
    if (aboard) {
      const all = focus.ended || !timer.current ? planned : Math.round(phaseElapsed(timer.current, Date.now()) / 60_000);
      setWent(all);
      // O relógio para na chegada: o tempo olhando a tela não é tempo feito.
      if (!focus.ended) focus.pause();
    }
    live.current.phase = 'arriving';
    setPhase('arriving');
    if (cine.current) cine.current.chegar();
    else land();
  };
  const land = () => {
    setPhase(aboard ? 'done' : 'there');
    if (!cine.current) setLanded(true);
  };
  const landRef = useRef(land);
  landRef.current = land;
  // Minimizar: o foco segue correndo; na parada, o ônibus fica esperando.
  const minimize = () => (phase === 'there' ? onPark() : onClose());
  live.current = { phase, ended: focus.ended, onClose, onPark, minimize };

  useEffect(() => {
    if (!aboard) return;
    // O fim do tempo é a chegada do ônibus; a pergunta comum do foco espera.
    holdEnd(true);
    return () => {
      holdEnd(false);
      // Saiu por fora, com o tempo cumprido e sem carimbar: volta a valer o fim comum do foco, que guarda e pergunta.
      if (live.current.ended && !settled.current) endFocus();
    };
  }, [aboard]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && ['road', 'stopped', 'there'].includes(live.current.phase) && live.current.minimize();
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);

  // A estrada começa quando a paisagem chega nesta tela.
  useEffect(() => {
    if (!ready) return;
    const c = cine.current;
    if (!c) {
      // Sem desenho no aparelho não há caminho para mostrar: já está lá.
      if (!aboard) landRef.current();
      return;
    }
    const offs = [
      c.on('plano', () => setPlano(c.plano)),
      c.on('chegando', () => setPhase((p) => (p === 'road' ? 'arriving' : p))),
      c.on('cartao', () => landRef.current()),
      c.on('chegou', () => setLanded(true)),
    ];
    const trip = { tipo: aboard ? ('bordo' as const) : ('parada' as const), nome: title, hora: time || fromMinutes(now), lugarTipo: (b.place && FACADE[b.place]) || 'generica', minutos: aboard ? planned : 1 };
    c.viagem(trip, aboard ? { left: () => left() / 1000 } : { fast: 4 });
    if (live.current.phase === 'stopped') c.pausa(true);
    return () => {
      offs.forEach((f) => f());
      c.seguir();
    };
  }, [ready]);

  // O tempo acabou (ou já tinha acabado com o celular guardado).
  useEffect(() => {
    if (aboard && ready && focus.ended) arrive();
  }, [aboard, ready, focus.ended]);

  useEffect(() => {
    if (!cams) return;
    const id = window.setTimeout(() => setCams(0), 5000);
    return () => window.clearTimeout(id);
  }, [cams]);

  const stamp = () => {
    if (settled.current) return;
    settled.current = true;
    navigator.vibrate?.(30);
    playSfx('done');
    setPhase('stamp');
    const saved = onStamp(went, note.trim());
    // Quem mostra o erro é a página, quando esta tela fecha.
    saved.catch(() => undefined);
    window.setTimeout(() => live.current.onClose(saved), 1700);
  };
  const tapScene = () => {
    if (phase === 'road') setCams((n) => (n ? 0 : 1));
    else if (phase === 'arriving' || (phase === 'there' && !landed)) cine.current?.pular();
  };
  const clock = formatClock(left());

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} className="painel-viagem fixed inset-0 z-[60] animate-fade overflow-hidden">
      <div className="absolute inset-0" onClick={tapScene}>
        <CineView
          scene={{ terra: b.land, hora: now / 60, diretor: true, velocidade: 20 }}
          onReady={(c) => {
            cine.current = c;
            setReady(true);
          }}
          className="absolute inset-0"
        />
      </div>
      <div className="veu pointer-events-none absolute inset-0" aria-hidden />

      <Scene on={phase === 'road' && aboard}>
        <p className="painel-sombra">{t(`painel.land.${b.land}`)}</p>
        <h1 className="painel-sombra mt-0.5 line-clamp-2 font-display text-[1.7rem] font-bold leading-tight">{title}</h1>
        <p role="timer" className="painel-relogio painel-sombra mb-2 mt-1 font-display text-[5.5rem] font-extrabold leading-none tracking-tight tabular">{clock}</p>
        <p className="painel-sombra max-w-[22em] text-[1.06rem]">{t('painel.letGo')}</p>
        <div className="-mx-3 mt-auto flex justify-between">
          <button type="button" className={quiet} onClick={() => setPhase('ask')}>{t('painel.pause')}</button>
          <button type="button" className={quiet} onClick={arrive}>{t('painel.early')}</button>
        </div>
      </Scene>
      <Scene on={phase === 'road' && !aboard}>
        <p className="painel-sombra">{t('painel.heading')}</p>
        <Name>{title}</Name>
        <p className="painel-sombra">{[time, where].filter(Boolean).join(' · ')}</p>
        <p className="painel-sombra">{t('painel.keepPhone')}</p>
        <button type="button" className={cn(quiet, '-mr-3 ml-auto mt-auto')} onClick={arrive}>{t('painel.arrived')}</button>
      </Scene>
      <Scene on={phase === 'ask'}>
        <p className="mb-3.5 mt-auto font-display text-2xl font-bold">{t('painel.askPause')}</p>
        <button type="button" className="painel-btn" onClick={() => setPhase('road')}>{t('painel.keep')}</button>
        <button type="button" className={quiet} onClick={() => {
            playSfx('pause');
            focus.pause();
            cine.current?.pausa(true);
            setPhase('stopped');
          }}>{t('painel.pause')}</button>
      </Scene>
      <Scene on={phase === 'stopped'}>
        <p className="painel-sombra">{t('painel.stopped')}</p>
        <p role="timer" className="painel-relogio painel-sombra mb-2 mt-1 font-display text-[5.5rem] font-extrabold leading-none tracking-tight tabular">{clock}</p>
        <p className="painel-sombra">{t('painel.stoppedHint')}</p>
        <button type="button" className="painel-btn mt-auto" onClick={() => {
            playSfx('start');
            focus.resume();
            cine.current?.pausa(false);
            setPhase('road');
          }}>{t('painel.ahead')}</button>
        <button type="button" className={quiet} onClick={() => {
            settled.current = true;
            onLeave();
          }}>{t('painel.leave')}</button>
      </Scene>
      <Scene on={phase === 'arriving'}>
        <p className="painel-sombra">{t('painel.arriving')}</p>
        <Name>{title}</Name>
      </Scene>
      <Scene on={phase === 'done'}>
        <p className="painel-sombra font-semibold text-[#ffd447]">{t('painel.stretch')}</p>
        <Name>{title}</Name>
        <p className="painel-sombra">{t('painel.distance', { min: went, km: Math.max(1, Math.round(went * KM_PER_MIN)) })}</p>
        <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && stamp()} placeholder={t('painel.phrase')} aria-label={`${t('painel.phrase')} (${t('common.optional')})`} autoComplete="off" className="mb-2.5 mt-auto h-[3.4rem] w-full rounded-2xl bg-[#181132]/80 px-4 text-base text-white placeholder:text-[#c5bedd]" />
        <button type="button" className="painel-btn" onClick={stamp}>{t('painel.stamp')}</button>
      </Scene>
      <Scene on={phase === 'there'}>
        <p className="painel-sombra font-semibold text-[#ffd447]">{t('painel.reached')}</p>
        <Name>{title}</Name>
        <p className="painel-sombra">{[time, where].filter(Boolean).join(' · ')}</p>
        <div className={cn('mt-auto flex flex-col transition-opacity duration-700', !landed && 'invisible opacity-0')}>
          <p className="painel-sombra mb-3.5 font-display text-2xl font-bold">{t('painel.waits')}</p>
          <button type="button" className="painel-btn" onClick={stamp}>{t('painel.returned')}</button>
          <button type="button" className={quiet} onClick={onPark}>{t('painel.useApp')}</button>
        </div>
      </Scene>

      {phase === 'road' && aboard && (
        <button type="button" onClick={minimize} aria-label={t('painel.minimize')} title={t('painel.minimize')} className="absolute right-4 top-[max(2.4rem,calc(env(safe-area-inset-top,0px)+0.4rem))] flex h-11 w-11 items-center justify-center rounded-full bg-[#181132]/50">
          <ChevronDown className="h-6 w-6" aria-hidden />
        </button>
      )}
      {cams > 0 && phase === 'road' && (
        <div className="absolute right-3.5 top-[44%] flex animate-fade flex-col gap-2">
          {CAMERAS.map(([p, art]) => (
            <button key={p} type="button" aria-label={t(`painel.cameras.${p}`)} aria-pressed={plano === p} onClick={() => {
                cine.current?.set({ plano: p });
                setCams((n) => n + 1);
              }} className={cn('grid h-12 w-12 place-items-center rounded-2xl', plano === p ? 'bg-white text-[#1b1430]' : 'bg-[#181132]/75')}>
              <svg viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:1.8]" aria-hidden>{art}</svg>
            </button>
          ))}
        </div>
      )}
      {phase === 'stamp' && <Stamp title={title} line={`${formatDateKey(todayKey(), settings.locale, { day: 'numeric', month: 'short' }).replace(/ de |\./g, ' ').trim().toLocaleUpperCase()} · ${fromMinutes(now)}`} still={calm} />}
    </div>,
    document.body,
  );
}

/** Um momento da viagem por vez; os outros saem do caminho do toque e do leitor de tela. */
function Scene({ on, children }: { on: boolean; children: ReactNode }) {
  if (!on) return null;
  return (
    <section className="pointer-events-none absolute inset-0 flex animate-fade flex-col px-6 pb-[max(1.6rem,calc(env(safe-area-inset-bottom,0px)+0.9rem))] pt-[max(3.25rem,calc(env(safe-area-inset-top,0px)+0.9rem))] sm:px-12 [&_button]:pointer-events-auto [&_input]:pointer-events-auto">
      {children}
    </section>
  );
}
const Name = ({ children }: { children: string }) => <h1 className="painel-sombra my-1 line-clamp-3 font-display text-[2.6rem] font-extrabold leading-[1.04] tracking-tight sm:text-6xl">{children}</h1>;

/** O carimbo redondo, com o nome em cima e o dia e a hora embaixo. */
function Stamp({ title, line, still }: { title: string; line: string; still: boolean }) {
  const name = title.length > 18 ? `${title.slice(0, 17)}…` : title;
  return (
    <div role="status" aria-label={title} className={cn('pointer-events-none absolute left-1/2 top-[39%] -ml-[6.75rem] -mt-[6.75rem] h-[13.5rem] w-[13.5rem]', still ? '-rotate-[9deg]' : 'painel-carimbo')}>
      <svg viewBox="0 0 216 216" className="h-full w-full" aria-hidden>
        <defs>
          <path id="painel-arco-a" d="M34 108a74 74 0 0 1 148 0" />
          <path id="painel-arco-b" d="M24 108a84 84 0 0 0 168 0" />
        </defs>
        <circle cx="108" cy="108" r="104" fill="rgb(24 17 50 / .82)" />
        <g fill="none" stroke="#ffd447">
          <circle cx="108" cy="108" r="100" strokeWidth="5" />
          <circle cx="108" cy="108" r="92" strokeWidth="2" />
          <circle cx="108" cy="108" r="62" strokeWidth="2" />
          <g transform="translate(72 66) scale(3)" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
            <path d="M3 6.5h16.5l1.500 5.500v5H3zM3 11.500h17.500M8 6.500v5M13 6.500v5M18 6.500v5.500" />
            <circle cx="7.5" cy="17.5" r="1.8" />
            <circle cx="16.5" cy="17.5" r="1.8" />
          </g>
        </g>
        <g fill="#ffd447" fontWeight="750" fontSize="18" textAnchor="middle" className="font-display">
          <text>
            <textPath href="#painel-arco-a" startOffset="50%">{name}</textPath>
          </text>
          <text fontSize="15">
            <textPath href="#painel-arco-b" startOffset="50%">{line}</textPath>
          </text>
        </g>
      </svg>
    </div>
  );
}
