import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, ChevronLeft, Clapperboard, Gift, Move, MoveHorizontal, PackageOpen, Play, Shuffle, Sprout, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { changePlan } from '@/data/myParkRepo';
import { loadTown } from '@/data/townRepo';
import { formatDateKey, todayKey } from '@/domain/dates';
import { COLS, DECOR, freeCells, grown, moveCell, pickUp, plant, plantAll, settle, stored, type Decor, type Item, type ParkPlan } from '@/domain/myPark';
import { MARKS } from '@/domain/route';
import { isPrize, nearest, partsAt, PRIZES, THEMES, type Built, type Prize } from '@/domain/town';
import { usePeriod } from '@/features/home/period';
import { Confetti } from '@/features/today/Celebrate';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { LoadingState } from '@/ui/States';
import { DECOR_DRAW, DecorArt } from './DecorArt';
import { BuildingArt, drawBuilding, Gold, PRIZE_DRAW } from './Buildings';
import { Growth } from './Growth';
import { XmasTree } from '@/features/festive/art';
import { useFestive } from '@/features/festive/useFestive';
import { Nature } from './Nature';
import { PrizeArt, PrizeTrail } from './Prizes';
import { BASE, xy } from './spots';

/** Neste aparelho a pessoa já descobriu que o parque anda para os lados. */
const DRAGGED = 'routig.park.dragged';
const W = 1180;
const H = 600;
/** Tamanho das construções: a de fim de obra é a maior. */
const SCALE = 1.75;
/** Flores do campo: nascem do que foi feito fora dos objetivos. */
const WILD = Array.from({ length: 36 }, (_, i) => [(i * 263 + 40) % W, [284, 366, 452, 512, 592][i % 5]! + ((i * 7) % 9), ['#EE4B7A', '#FFC24B', '#fff', '#B79BFF'][i % 4]!] as const);
/** Mato e árvores do fundo: o parque nunca começa vazio. */
const WOODS = Array.from({ length: 34 }, (_, i) => ({ x: i * 36 + ((i * 17) % 13), y: 207 + ((i * 29) % 12) - (i % 9 > 5 ? 6 : 0), s: 0.7 + ((i * 7) % 5) * 0.14, pine: i % 3 === 0 }));
const TUFTS = Array.from({ length: 30 }, (_, i) => [(i * 197 + 30) % W, [292, 330, 440, 520, 588][i % 5]!] as const);
const SHIRTS = ['#FFC24B', '#EE4B7A', '#2DD4BF', '#6C8CFF', '#F9A93B'];
const SKY = { morning: ['#6D7BF0', '#FFC9A8'], afternoon: ['#5C6BEA', '#C7A2FF'], night: ['#0B1030', '#4A2F9C'] } as const;

const BULBS = ['#FFC24B', '#EE4B7A', '#2DD4BF', '#6C8CFF'];
/** Em dezembro, um varal de luzes acompanha a rua. */
function Lights() {
  return (
    <g aria-hidden className="pointer-events-none">
      {Array.from({ length: 7 }, (_, i) => {
        const x = i * 197;
        return (
          <g key={i}>
            <path d={`M${x} 412v-92`} stroke="#5A4632" strokeWidth="6" strokeLinecap="round" />
            <path d={`M${x} 324Q${x + 98} 372 ${x + 197} 324`} stroke="#2A2154" strokeWidth="2" fill="none" />
            {Array.from({ length: 7 }, (_, k) => {
              const u = (k + 1) / 8;
              return <circle key={k} cx={x + 197 * u} cy={324 + 96 * u * (1 - u) + 6} r="5.5" fill={BULBS[(i + k) % 4]} className="animate-twinkle" style={{ animationDelay: `${((i * 7 + k) % 5) * 420}ms` }} />;
            })}
          </g>
        );
      })}
    </g>
  );
}
/** Na virada do ano, fogos no céu. */
function Fireworks() {
  return (
    <g aria-hidden className="pointer-events-none">
      {[[180, 80], [430, 54], [700, 90], [1040, 60]].map(([x, y], i) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <g className="animate-twinkle" style={{ animationDelay: `${i * 640}ms`, animationDuration: '1.8s' }}>
            {Array.from({ length: 12 }, (_, k) => (
              <path key={k} d="M0-12V-38" transform={`rotate(${k * 30})`} stroke={BULBS[(i + k) % 4]} strokeWidth="4" strokeLinecap="round" />
            ))}
          </g>
        </g>
      ))}
    </g>
  );
}

type Focus = { kind: 'place'; id: string } | { kind: 'person'; n: number } | null;

/** O parque de perto: passear, tocar nos lugares, plantar a muda do dia e arrumar do seu jeito. */
export function MyParkPage() {
  const { t, settings } = useSettings();
  const festive = useFestive();
  const period = usePeriod();
  const today = todayKey();
  const data = useLiveQuery(() => loadTown(today, settings.weekStartsOn), [today, settings.weekStartsOn]);
  const [focus, setFocus] = useState<Focus>(null);
  const [seed, setSeed] = useState<Item | null>(null);
  const [mode, setMode] = useState<'walk' | 'plant' | 'arrange' | 'swap'>('walk');
  const [held, setHeld] = useState<number | null>(null);
  /** O que cresceu nesta visita, e quantas partes cada um tinha antes. */
  const [fresh, setFresh] = useState<Record<string, number>>({});
  /** O que acabou de sair dos presentes. */
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [moved, setMoved] = useState(() => !!localStorage.getItem(DRAGGED));
  const won = useRef<HTMLElement>(null);
  // O botão de colocar o prêmio não pode ficar fora da tela.
  useEffect(() => {
    if (prizes.length) won.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [prizes]);
  const [hop, setHop] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ cell: number; moved: boolean } | null>(null);
  const [ghost, setGhost] = useState<{ cell: number; x: number; y: number } | null>(null);
  const opened = useRef(false);
  const touched = useRef(false);

  // Na chegada: vai até o que cresceu desde a última visita (ou ao que está mais perto de crescer).
  useEffect(() => {
    if (!data || opened.current) return;
    opened.current = true;
    const { town, plan } = data;
    const news = grown(town, plan);
    const target = news[0] ?? nearest(town);
    const el = box.current;
    if (target && el) el.scrollLeft = (xy(plan.spots[target.id]!)[0] / W) * el.scrollWidth - el.clientWidth / 2;
    const shown = news.filter((b) => b.doneAt || b.parts > partsAt(plan.built[b.id] ?? 0, b.total, b.theme));
    if (shown.length) {
      setFresh(Object.fromEntries(shown.map((b) => [b.id, b.doneAt ? b.parts : partsAt(plan.built[b.id] ?? 0, b.total, b.theme)])));
      setFocus({ kind: 'place', id: shown[0]!.id });
      playSfx('streak');
    }
    if (news.length || town.some((b) => plan.built[b.id] === undefined)) void changePlan((p) => ({ ...settle(p, town.map((b) => b.id)), built: Object.fromEntries(town.map((b) => [b.id, b.n])) }));
  }, [data]);

  if (!data) return <LoadingState label={t('common.loading')} lines={5} />;

  const { town, plan, history, seeds, gifts, best } = data;
  const bag = stored(plan);
  const md = today.slice(5);
  const lights = md >= '12-01' || md <= '01-06';
  const fireworks = md === '12-31' || md === '01-01';
  const free = freeCells(plan);
  const people = Math.min(SHIRTS.length, Math.ceil(data.days / 3));
  const recent = [...history].sort((a, b) => b.date.localeCompare(a.date));
  const change = (fn: (p: ParkPlan) => ParkPlan) => void changePlan((p) => fn(settle(p, town.map((b) => b.id))));
  const bounce = (key: string) => {
    setHop('');
    requestAnimationFrame(() => setHop(key));
  };
  const enter = (m: typeof mode, kind?: Item) => {
    setMode(m);
    if (m !== 'swap') setFocus(null);
    setHeld(null);
    setPrizes([]);
    setSeed(m === 'plant' ? (kind ?? (seeds ? 'tree' : (bag[0] ?? null))) : null);
  };
  const openGift = () => {
    const all = [...gifts];
    change((p) => ({ ...p, gifts: [...new Set([...p.gifts, ...all])] }));
    playSfx('streak');
    setFocus(null);
    setPrizes(all);
  };
  const placeAll = () => {
    const all = prizes;
    change((p) => plantAll(p, all));
    setPrizes([]);
    playSfx('finish');
    setHop('prizes');
    box.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  };
  const touch = (cell: number, id?: string) => {
    if (mode === 'arrange') {
      if (held !== null && held !== cell) {
        const from = held;
        change((p) => moveCell(p, from, cell));
        playSfx('done');
        setHeld(null);
      } else setHeld(held === cell ? null : cell);
      return;
    }
    if (mode === 'plant') return;
    setMode('walk');
    setPrizes([]);
    bounce(`c${cell}`);
    if (id) {
      playSfx('added');
      setFocus({ kind: 'place', id });
    }
  };
  const putSeed = (cell: number) => {
    if (!seed || (!isPrize(seed) && seeds < 1)) return;
    change((p) => plant(p, cell, seed));
    playSfx('done');
    bounce(`c${cell}`);
    if (isPrize(seed) || seeds === 1) enter('walk');
  };

  /* Arrastar, só no modo de arrumar. */
  const at = (e: RPointerEvent) => {
    const m = svg.current?.getScreenCTM?.();
    if (!m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  const closest = (x: number, y: number) => Array.from({ length: COLS * BASE.length }, (_, i) => i).reduce((a, b) => (Math.hypot(xy(b)[0] - x, xy(b)[1] - 20 - y) < Math.hypot(xy(a)[0] - x, xy(a)[1] - 20 - y) ? b : a));
  const dragProps = (cell: number) =>
    mode !== 'arrange'
      ? {}
      : {
          onPointerDown: (e: RPointerEvent<SVGGElement>) => {
            drag.current = { cell, moved: false };
            e.currentTarget.setPointerCapture?.(e.pointerId);
          },
          onPointerMove: (e: RPointerEvent<SVGGElement>) => {
            const p = drag.current && at(e);
            if (!p || !drag.current) return;
            if (!drag.current.moved && Math.hypot(p.x - xy(cell)[0], p.y - xy(cell)[1] + 30) < 45) return;
            drag.current.moved = true;
            setGhost({ cell, ...p });
          },
          onPointerUp: (e: RPointerEvent<SVGGElement>) => {
            const p = at(e);
            if (drag.current?.moved && p) {
              const to = closest(p.x, p.y);
              change((q) => moveCell(q, cell, to));
              playSfx('done');
              setHeld(null);
              // O clique que vem depois de arrastar não escolhe nada.
              window.setTimeout(() => (drag.current = null), 0);
            } else drag.current = null;
            setGhost(null);
          },
          onPointerCancel: () => {
            drag.current = null;
            setGhost(null);
          },
        };
  const press = (run: () => void) => ({
    role: 'button',
    tabIndex: 0,
    onClick: () => {
      if (!drag.current?.moved) run();
    },
    onKeyDown: (e: { key: string; preventDefault: () => void }) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      run();
    },
  });

  const things = [...town.map((b) => ({ cell: plan.spots[b.id]!, place: b, decor: null })), ...plan.decor.map((d) => ({ cell: d.cell, place: null, decor: d.kind }))].sort((a, b) => a.cell - b.cell);
  function partsText(b: Built) {
    if (b.doneAt) return t('park2d.monument', { date: formatDateKey(b.doneAt, settings.locale, { day: 'numeric', month: 'long', year: 'numeric' }) });
    if (b.theme === 'tower' && b.total) return t('park2d.floors', { n: b.parts, total: b.full });
    return b.parts ? t('park2d.parts', { n: b.parts, total: b.full }) : t('park2d.empty');
  }
  const nextText = (b: Built) => (b.next === null ? t('park2d.full') : b.parts === 0 ? t('park2d.first') : t(`park2d.next.${b.unit}`, { count: b.next }));
  const isNight = period === 'night';
  const [skyA, skyB] = SKY[period];

  const drawThing = ({ cell, place, decor }: (typeof things)[number]) => {
    const moving = ghost?.cell === cell;
    const [x, y] = moving ? [ghost.x, ghost.y + 30] : xy(cell);
    const name = place ? place.name : isPrize(decor) ? t(`park2d.prizes.${decor}`) : t(`park2d.decor.${decor as Decor}`);
    const size = place ? SCALE : isPrize(decor) ? 1.7 : 2.1;
    return (
      <g key={place ? place.id : `d${cell}`} transform={`translate(${x} ${y})`} className={cn('cursor-pointer outline-none', mode === 'arrange' && 'touch-none')} opacity={moving ? 0.75 : 1} aria-label={place ? `${name}. ${t(`park2d.themes.${place.theme}`)}, ${partsText(place)}` : name} aria-pressed={mode === 'arrange' ? held === cell : undefined} {...press(() => touch(cell, place?.id))} {...dragProps(cell)}>
        {(held === cell || (focus?.kind === 'place' && focus.id === place?.id)) && <ellipse rx="54" ry="16" cy="2" fill="#FFC24B" opacity=".75" />}
        <ellipse rx={(place ? 26 : 20) * size} ry={4.5 * size} cy="1" fill="#0B1030" opacity=".2" />
        <rect x="-50" y="-90" width="100" height="100" fill="transparent" />
        <g className={hop === `c${cell}` ? 'animate-hop' : undefined} style={{ transformBox: 'fill-box', transformOrigin: '50% 100%' }}>
          {place && !place.parts ? (
            <g>
              <g transform="translate(0 -4) scale(1.35)" opacity=".3">
                {drawBuilding({ ...place, parts: place.full > 8 ? 4 : 2 })}
              </g>
              <path d="M-44 0v-13M44 0v-13M-15 0v-13M15 0v-13M-47-9h94" stroke="#E0954F" strokeWidth="4.5" strokeLinecap="round" />
              <circle cx="34" cy="-52" r="13" fill="#fff" />
              <path d="M34-59v14M27-52h14" stroke="#4A22C4" strokeWidth="3.600" strokeLinecap="round" />
            </g>
          ) : (
            <g transform={`scale(${size})`}>{place ? drawBuilding(place, fresh[place.id]) : isPrize(decor) ? PRIZE_DRAW[decor] : DECOR_DRAW[decor as Decor]}</g>
          )}
        </g>
      </g>
    );
  };

  const walkers = Array.from({ length: people }, (_, n) => (
    <g key={n} className="park-walk" style={{ animationDuration: `${34 + n * 9}s`, animationDelay: `${-n * 13 - 6}s` }}>
      <g transform={`translate(0 ${402 + (n % 2) * 16})`} className="cursor-pointer outline-none" aria-label={t('park2d.person')} {...press(() => (mode === 'walk' ? (setFocus({ kind: 'person', n }), playSfx('added')) : undefined))}>
        <rect x="-24" y="-52" width="48" height="58" fill="transparent" />
        {focus?.kind === 'person' && focus.n === n && <ellipse rx="18" ry="6" cy="1" fill="#FFC24B" />}
        <g className="park-step" style={{ transformBox: 'fill-box', transformOrigin: '50% 100%' }}>
          <path d="M-4 0v-12M4 0v-12" stroke="#2A2154" strokeWidth="5" strokeLinecap="round" />
          <rect x="-8" y="-29" width="16" height="19" rx="7" fill={SHIRTS[n]} />
          <circle cy="-36" r="7.5" fill={['#F2C6A0', '#8D5B3E', '#D99A6C'][n % 3]} />
          <path d="M-7.5-37a7.5 7.5 0 0 1 15 0z" fill={['#3A2418', '#1E1420', '#7A4A22'][n % 3]} />
        </g>
      </g>
    </g>
  ));

  const info = focus?.kind === 'place' ? town.find((b) => b.id === focus.id) : undefined;
  const memories = info ? recent.filter((d) => d.source === 'goal' && d.refId === info.id).slice(0, 3) : [];
  const said = focus?.kind === 'person' ? recent[focus.n % Math.max(1, Math.min(recent.length, 8))] : undefined;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <header className="flex items-center gap-2">
        <Link to="/" aria-label={t('park2d.back')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-fg transition active:scale-90">
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-2xl font-bold tracking-tight text-fg">{t('park2d.title')}</h1>
        <span className="flex h-11 items-center gap-2 rounded-full bg-success/15 px-4 font-bold text-fg" aria-label={t('park2d.seeds', { count: seeds })}>
          <Sprout className="h-5 w-5 text-success" aria-hidden />
          {seeds}
        </span>
      </header>

      <div className="relative -mx-4 overflow-hidden sm:mx-0 sm:rounded-[2rem]">
        <div
          ref={box}
          onPointerDown={() => (touched.current = true)}
          onScroll={() => {
            // O parque rola sozinho ao abrir; só o dedo (ou o mouse) conta.
            if (moved || !touched.current) return;
            localStorage.setItem(DRAGGED, '1');
            setMoved(true);
          }}
          className="overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="block h-[clamp(20rem,54vh,36rem)] min-w-full max-w-none select-none" style={{ aspectRatio: `${W} / ${H}` }} preserveAspectRatio="xMidYMid slice" role="group" aria-label={t('park2d.title')}>
            <defs>
              <linearGradient id="mp-sky" x1="0" y1="0" x2="0" y2="1">
                <stop stopColor={skyA} />
                <stop offset="1" stopColor={skyB} />
              </linearGradient>
              <Gold />
            </defs>
            <rect width={W} height="260" fill="url(#mp-sky)" />
            {isNight && Array.from({ length: 26 }, (_, i) => <circle key={i} cx={(i * 173) % W} cy={12 + ((i * 47) % 110)} r={i % 3 ? 1.6 : 2.6} fill="#fff" className="animate-twinkle" style={{ animationDelay: `${i * 190}ms` }} />)}
            <circle cx="930" cy="82" r="58" fill={isNight ? '#C9C2FF' : '#FFE3A3'} opacity=".2" />
            <circle cx="930" cy="82" r="36" fill={isNight ? '#EDEAFF' : '#FFE08F'} />
            {!isNight && (
              <g fill="#fff" opacity=".6" className="animate-drift">
                <path d="M120 92h84a17 17 0 0 0 0-34 27 27 0 0 0-50-9 23 23 0 0 0-34 43z" />
                <path d="M560 70h60a12 12 0 0 0 0-24 19 19 0 0 0-35-7 16 16 0 0 0-25 31z" />
              </g>
            )}
            {(fireworks || festive === 'newYear' || festive === 'birthday') && <Fireworks />}
            <path d={`M0 190Q150 120 330 172T660 150T980 168T${W} 146V300H0z`} fill={isNight ? '#33408F' : '#7FA6F2'} opacity=".7" />
            <path d={`M0 206Q300 176 600 200T${W} 194V${H}H0z`} fill={isNight ? '#1F6B62' : '#5CC98F'} />
            <g opacity={isNight ? 0.75 : 1}>
              {WOODS.map((w) => (
                <g key={w.x} transform={`translate(${w.x} ${w.y}) scale(${w.s})`}>
                  {DECOR_DRAW[w.pine ? 'pine' : 'tree']}
                </g>
              ))}
            </g>
            {festive === 'xmas' && (
              <g aria-hidden className="pointer-events-none">
                {[[185, 226, 1.5], [530, 232, 2.5], [875, 226, 1.5]].map(([x, y, s]) => (
                  <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
                    <XmasTree gifts />
                  </g>
                ))}
              </g>
            )}
            <path d={`M0 300Q300 280 600 300T${W} 292V${H}H0z`} fill={isNight ? '#1B5F58' : '#4DBD83'} />
            <path d={`M0 398Q300 380 600 396T${W} 392`} stroke={isNight ? '#A98F7C' : '#F6E3BE'} strokeWidth="46" fill="none" />
            <path d={`M0 500Q300 486 600 502T${W} 496V${H}H0z`} fill={isNight ? '#175249' : '#43AF77'} />
            <g stroke={isNight ? '#2C8A7A' : '#7CDDA6'} strokeWidth="2.5" strokeLinecap="round" fill="none">
              {TUFTS.map(([x, y]) => (
                <path key={x} d={`M${x - 5} ${y}l-3-8M${x} ${y}v-10M${x + 5} ${y}l3-8`} />
              ))}
            </g>
            <g aria-hidden>
              {WILD.slice(0, data.wild).map(([x, y, c]) => (
                <g key={`${x}.${y}`} transform={`translate(${x} ${y})`}>
                  <path d="M0 0v-9" stroke="#1F8A72" strokeWidth="2" />
                  <circle cy="-11" r="4.4" fill={c} />
                  <circle cy="-11" r="1.600" fill="#7A3E12" />
                </g>
              ))}
            </g>
            {isNight && Array.from({ length: 12 }, (_, i) => <circle key={i} cx={(i * 211 + 60) % W} cy={236 + ((i * 83) % 320)} r="3" fill="#FFE29A" className="animate-twinkle" style={{ animationDelay: `${i * 330}ms` }} />)}
            {(mode === 'plant' || (mode === 'arrange' && held !== null)) &&
              free.map((c) => {
                const [x, y] = xy(c);
                return (
                  <g key={c} transform={`translate(${x} ${y - 6})`} className="cursor-pointer outline-none" aria-label={t('park2d.spot', { n: c + 1 })} {...press(() => (mode === 'plant' ? putSeed(c) : touch(c)))}>
                    <rect x="-50" y="-42" width="100" height="62" fill="transparent" />
                    <ellipse rx="38" ry="13" fill="#fff" opacity=".35" stroke="#fff" strokeWidth="3" strokeDasharray="7 7" />
                    <path d="M-7 0H7M0-7V7" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
                  </g>
                );
              })}
            {mode !== 'plant' && !(mode === 'arrange' && held !== null) && <Nature cells={free} night={isNight} />}
            {lights && <Lights />}
            {things.filter((x) => x.cell < COLS * 2).map(drawThing)}
            {walkers}
            {things.filter((x) => x.cell >= COLS * 2).map(drawThing)}
          </svg>
        </div>
        {!moved && mode === 'walk' && (
          <p className="pointer-events-none absolute inset-x-0 bottom-3 flex animate-fade-up justify-center lg:hidden">
            <span className="flex items-center gap-2 rounded-full bg-[#17151D]/80 px-4 py-2 text-sm font-semibold text-white">
              <MoveHorizontal className="h-5 w-5" aria-hidden />
              {t('park2d.dragHint')}
            </span>
          </p>
        )}
        {(Object.keys(fresh).length > 0 || prizes.length > 0 || hop === 'prizes') && (
          <span key={prizes[0] ?? (hop === 'prizes' ? hop : 'grow')} className="pointer-events-none absolute left-1/2 top-1/3" aria-hidden>
            <Confetti count={40} reach={220} />
          </span>
        )}
      </div>

      {mode === 'walk' && gifts.length > 0 && !prizes.length && (
        <button type="button" onClick={openGift} className="flex w-full animate-fade-up items-center gap-4 rounded-3xl bg-[#FFC24B] p-4 text-left text-[#2B0F00] transition active:scale-[0.98]">
          <Gift className="h-11 w-11 shrink-0 animate-hop [animation-iteration-count:infinite] [animation-duration:1.6s]" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-extrabold leading-tight">{gifts.length > 1 ? t('park2d.giftsTitle', { count: gifts.length }) : t('park2d.giftTitle', { count: giftDays(gifts[0]!) })}</span>
            <span className="block text-sm font-semibold">{gifts.length > 1 ? t('park2d.giftsHint', { count: best }) : t('park2d.giftHint')}</span>
          </span>
          <span className="flex h-11 shrink-0 items-center rounded-full bg-white px-4 font-bold">{t(gifts.length > 1 ? 'park2d.giftsOpen' : 'park2d.giftOpen')}</span>
        </button>
      )}

      {prizes.length > 0 && mode === 'walk' ? (
        <section ref={won} role="status" className="flex animate-pop flex-col items-center gap-3 rounded-3xl bg-surface p-5 text-center ring-1 ring-line/70">
          {prizes.length === 1 ? (
            <PrizeArt kind={prizes[0]!} className="h-36 w-40" />
          ) : (
            <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1">
              {prizes.map((k, i) => (
                <li key={k} className="flex w-24 animate-pop flex-col items-center text-sm font-semibold text-fg" style={{ animationDelay: `${i * 140}ms` }}>
                  <PrizeArt kind={k} className="h-20 w-20" />
                  {t(`park2d.prizes.${k}`)}
                </li>
              ))}
            </ul>
          )}
          <h2 className="text-balance text-2xl font-bold leading-tight text-fg">{prizes.length === 1 ? t('park2d.giftYours', { name: t(`park2d.prizes.${prizes[0]!}`) }) : t('park2d.giftsYours', { count: prizes.length })}</h2>
          <p className="text-sm text-muted">{prizes.length === 1 ? t('park2d.giftKeep', { count: giftDays(prizes[0]!) }) : t('park2d.giftsKeep')}</p>
          <Button variant="primary" size="lg" className="w-full" onClick={() => {
              if (prizes.length > 1) return placeAll();
              enter('plant', prizes[0]!);
              box.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
            }}>
            {t(prizes.length > 1 ? 'park2d.giftsPlace' : 'park2d.giftPlace')}
          </Button>
        </section>
      ) : mode === 'plant' ? (
        <section className="flex animate-fade-up flex-col gap-3 rounded-3xl bg-surface p-4 ring-1 ring-line/70">
          <Head title={t('park2d.plantTitle')} hint={t('park2d.plantHint')} onClose={() => enter('walk')} close={t('common.close')} />
          <div role="radiogroup" aria-label={t('park2d.plantTitle')} className="grid grid-cols-4 gap-2">
            {[...bag, ...(seeds ? DECOR : [])].map((k) => (
              <button key={k} type="button" role="radio" aria-checked={seed === k} onClick={() => setSeed(k)} className={cn('flex min-w-0 flex-col items-center rounded-2xl px-1 pb-2 pt-1 text-xs font-semibold transition active:scale-95', seed === k ? 'bg-accent text-white' : 'bg-surface-2 text-fg')}>
                {isPrize(k) ? <PrizeArt kind={k} className="h-12 w-12" /> : <DecorArt kind={k} />}
                {isPrize(k) ? t(`park2d.prizes.${k}`) : t(`park2d.decor.${k}`)}
              </button>
            ))}
          </div>
        </section>
      ) : mode === 'arrange' ? (
        <section className="flex animate-fade-up flex-col gap-3 rounded-3xl bg-surface p-4 ring-1 ring-line/70">
          <Head title={t('park2d.arrange')} hint={t(held === null ? 'park2d.arrangeHint' : 'park2d.arrangeTo')} onClose={() => enter('walk')} close={t('common.close')} />
          <div className="flex gap-2 [&>button]:flex-1">
            {held !== null && plan.decor.some((d) => d.cell === held) && (
              <Button
                size="lg"
                icon={<PackageOpen className="h-5 w-5" />}
                onClick={() => {
                  change((p) => pickUp(p, held));
                  setHeld(null);
                }}
              >
                {t('park2d.pickUp')}
              </Button>
            )}
            <Button variant="primary" size="lg" icon={<Check className="h-5 w-5" />} onClick={() => enter('walk')}>
              {t('park2d.ready')}
            </Button>
          </div>
        </section>
      ) : mode === 'swap' && info ? (
        <section className="flex animate-fade-up flex-col gap-3 rounded-3xl bg-surface p-4 ring-1 ring-line/70">
          <Head title={t('park2d.swapTitle')} hint={t('park2d.swapHint', { name: info.name })} onClose={() => setMode('walk')} close={t('common.close')} />
          <div role="radiogroup" aria-label={t('park2d.swapTitle')} className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {THEMES.map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={info.theme === k}
                onClick={() => {
                  change((p) => ({ ...p, looks: { ...p.looks, [info.id]: k } }));
                  playSfx('added');
                  bounce(`c${plan.spots[info.id]}`);
                  setMode('walk');
                }}
                className={cn('flex min-w-0 flex-col items-center rounded-2xl px-1 pb-2 pt-1 text-center text-xs font-semibold leading-tight transition active:scale-95', info.theme === k ? 'bg-accent text-white' : 'bg-surface-2 text-fg')}
              >
                <BuildingArt b={{ theme: k, parts: k === 'tower' ? 9 : 8, full: k === 'tower' ? 10 : 8, doneAt: null }} className="h-[4.5rem] w-full" />
                {t(`park2d.themes.${k}`)}
              </button>
            ))}
          </div>
        </section>
      ) : info ? (
        <section key={info.id} role="status" className="flex animate-fade-up flex-col gap-4 rounded-3xl bg-surface p-4 ring-1 ring-line/70">
          <div className="flex items-center gap-3">
            <BuildingArt b={info} from={fresh[info.id]} className="h-24 w-24 shrink-0" />
            <div className="min-w-0 flex-1">
              <h2 className="text-balance text-xl font-bold leading-tight text-fg">{info.id in fresh ? t(info.doneAt ? 'park2d.golden' : fresh[info.id] ? 'park2d.grew' : 'park2d.opened', { name: info.name }) : info.name}</h2>
              <p className="mt-0.5 text-sm font-semibold text-muted">
                {t(`park2d.themes.${info.theme}`)} · {partsText(info)}
              </p>
            </div>
            <button type="button" onClick={() => setFocus(null)} aria-label={t('common.close')} className="flex h-11 w-11 shrink-0 items-center justify-center self-start text-muted">
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
          {!info.doneAt && (
            <div className="flex flex-col gap-1.5">
              <Growth b={info} />
              <p className="text-sm text-muted">{nextText(info)}</p>
            </div>
          )}
          {memories.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-muted">{t('park2d.memories')}</h3>
              <ul className="mt-1.5 flex flex-col gap-1">
                {memories.map((m, i) => (
                  <li key={i} className="flex items-baseline gap-3">
                    <span className="min-w-0 flex-1 truncate font-medium text-fg">{m.title}</span>
                    <span className="shrink-0 text-sm text-muted">{formatDateKey(m.date, settings.locale, { day: 'numeric', month: 'short' })}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex gap-2">
            <Link to={info.doneAt ? `/film/goal/${info.id}` : `/?begin=${encodeURIComponent(info.id)}`} className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl bg-brand font-bold text-white transition active:scale-95">
              {info.doneAt ? <Clapperboard className="h-5 w-5" aria-hidden /> : <Play className="h-5 w-5 fill-current" aria-hidden />}
              {t(info.doneAt ? 'film.watch' : 'park2d.begin')}
            </Link>
            <button type="button" onClick={() => enter('swap')} className="flex h-12 shrink-0 items-center gap-2 rounded-2xl bg-surface-2 px-4 font-bold text-fg transition active:scale-95">
              <Shuffle className="h-5 w-5" aria-hidden />
              {t('park2d.swap')}
            </button>
          </div>
        </section>
      ) : focus?.kind === 'person' && said ? (
        <section role="status" className="relative animate-pop rounded-3xl bg-surface p-5 text-lg font-semibold leading-snug text-fg ring-1 ring-line/70">
          {t(`park2d.says.s${((focus.n % 3) + 1) as 1 | 2 | 3}`, { title: said.title })}
        </section>
      ) : null}
      {mode === 'walk' && (
        <div className="grid grid-cols-2 gap-2">
          <Action icon={<Sprout className="h-6 w-6" aria-hidden />} label={t('park2d.plant')} hint={bag.length ? t('park2d.bag', { count: bag.length }) : seeds ? t('park2d.seeds', { count: seeds }) : t('park2d.noSeeds')} disabled={(!seeds && !bag.length) || !free.length} onClick={() => enter('plant')} />
          <Action icon={<Move className="h-6 w-6" aria-hidden />} label={t('park2d.arrange')} hint={t('park2d.arrangeSub')} onClick={() => enter('arrange')} />
        </div>
      )}

      {!town.length && (
        <Link to="/goals" className="flex animate-fade-up flex-col gap-1 rounded-3xl bg-brand p-4 text-white transition active:scale-[0.98]">
          <span className="text-lg font-bold">{t('park2d.noneTitle')}</span>
          <span className="text-sm">{t('park2d.noneHint')}</span>
        </Link>
      )}

      <section className="rounded-3xl bg-surface-2 p-4">
        <h2 className="text-lg font-bold text-fg">{t('park2d.trail')}</h2>
        <p className="mb-3 mt-0.5 text-sm text-muted">{t('park2d.trailHint')}</p>
        <PrizeTrail best={best} />
      </section>

      <section className="rounded-3xl bg-surface p-4 ring-1 ring-line/70">
        <h2 className="text-lg font-bold text-fg">{t('park2d.howTitle')}</h2>
        <ol className="mt-3 grid grid-cols-3 gap-2 text-center text-sm font-semibold leading-tight text-fg">
          <li className="flex flex-col items-center gap-2 rounded-2xl bg-surface-2 px-2 py-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand text-white">
              <Check className="h-6 w-6" strokeWidth={3} aria-hidden />
            </span>
            {t('park2d.how1')}
          </li>
          <li className="flex flex-col items-center gap-2 rounded-2xl bg-surface-2 px-2 py-3">
            <BuildingArt b={{ theme: 'stage', parts: 5, full: 8, doneAt: null }} className="h-12 w-14" />
            {t('park2d.how2')}
          </li>
          <li className="flex flex-col items-center gap-2 rounded-2xl bg-surface-2 px-2 py-3">
            <DecorArt kind="tree" />
            {t('park2d.how3')}
          </li>
        </ol>
        <p className="mt-3 text-sm leading-relaxed text-muted">{t('park2d.howNote')}</p>
      </section>
    </div>
  );
}

const giftDays = (k: Prize) => MARKS[PRIZES.indexOf(k)]!;

function Head({ title, hint, onClose, close }: { title: string; hint: string; onClose: () => void; close: string }) {
  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1" role="status">
        <h2 className="text-lg font-bold text-fg">{title}</h2>
        <p className="text-sm text-muted">{hint}</p>
      </div>
      <button type="button" onClick={onClose} aria-label={close} className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center text-muted">
        <X className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );
}

function Action({ icon, label, hint, ...rest }: { icon: JSX.Element; label: string; hint: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" {...rest} className="flex min-h-[4.75rem] min-w-0 items-center gap-3 rounded-3xl bg-surface-2 px-3 py-2 text-left transition active:scale-95 disabled:opacity-60">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-white">{icon}</span>
      <span className="min-w-0">
        <span className="block font-bold leading-tight text-fg">{label}</span>
        <span className="block text-xs leading-tight text-muted">{hint}</span>
      </span>
    </button>
  );
}
