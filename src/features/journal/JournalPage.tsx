import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { flushSync } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { loadJournalMonth } from '@/data/journalRepo';
import { isDateKey, todayKey, type DateKey } from '@/domain/dates';
import { reducedMotion } from '@/features/home/period';
import { cn } from '@/ui/cn';
import { LoadingState } from '@/ui/States';
import { useMedia } from '@/ui/useMedia';
import { Cover } from './Cover';
import { DayPage } from './DayPage';
import { MonthPage, PhrasesPage } from './pages';
import './journal.css';

/* Folhas: 0 capa, 1 mês, 2 frases, 3 em diante os dias. */
const DAY0 = 2;
interface Turn {
  to: number;
  fwd: boolean;
}

/** O caderno do mês: capa, folhas que viram com o dedo e o dia de hoje pronto para completar. */
export function JournalPage() {
  const { t } = useSettings();
  const [params] = useSearchParams();
  const today = todayKey();
  const asked = params.get('d');
  const start: DateKey = isDateKey(asked) && asked <= today ? asked : today;
  const [month, setMonth] = useState(start.slice(0, 7));
  const data = useLiveQuery(() => loadJournalMonth(month, today), [month, today]);
  const wide = useMedia('(min-width: 1024px)');
  const [cur, setCur] = useState(() => (reducedMotion() ? DAY0 + +start.slice(8) : 0));
  const [turn, setTurn] = useState<Turn | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const swipe = useRef<{ id: number; x: number; y: number; t: number; p: number; turn: Turn | null } | null>(null);
  const swallow = useRef(false);

  const now = month === today.slice(0, 7);
  const last = DAY0 + (now ? +today.slice(8) : (data?.days.length ?? 31));
  const home = now ? last : DAY0 + 1;
  // Aberto em duas páginas, o mês fica sempre à esquerda.
  const ok = (k: number) => k >= 0 && k <= last && !(wide && k === 1);
  const near = (by: 1 | -1) => (ok(cur + by) ? cur + by : ok(cur + 2 * by) ? cur + 2 * by : cur);

  const angle = (tn: Turn, p: number) => -180 * (tn.fwd ? p : 1 - p);
  const finish = (tn: Turn, yes: boolean, from: number) => {
    busy.current = true;
    const done = () => {
      busy.current = false;
      if (yes) setCur(tn.to);
      setTurn(null);
    };
    const el = top.current;
    if (!el?.animate || reducedMotion()) return done();
    const a = angle(tn, from);
    const b = angle(tn, yes ? 1 : 0);
    const an = el.animate([{ transform: `rotateY(${a}deg)` }, { transform: `rotateY(${b}deg)` }], { duration: 140 + Math.abs(b - a) * 2.6, easing: 'cubic-bezier(.3,.1,.3,1)', fill: 'forwards' });
    an.onfinish = () => {
      // Solta a animação: presa na folha, ela esconderia o próximo arrasto.
      el.style.transform = `rotateY(${b}deg)`;
      an.cancel();
      flushSync(done);
    };
  };
  const begin = (to: number): Turn => {
    const tn = { to, fwd: to > cur };
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    flushSync(() => setTurn(tn));
    if (top.current) top.current.style.transform = `rotateY(${angle(tn, 0)}deg)`;
    return tn;
  };
  const go = (k: number) => {
    if (busy.current || turn || k === cur || !ok(k)) return;
    finish(begin(k), true, 0);
    if ((stage.current?.getBoundingClientRect().top ?? 0) < -40) stage.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const goDay = (d: DateKey) => go(DAY0 + +d.slice(8));

  // Chega fechado e abre sozinho no dia.
  const opened = useRef(cur !== 0);
  const goRef = useRef(go);
  goRef.current = go;
  const ready = !!data;
  useEffect(() => {
    if (!ready || opened.current) return;
    const id = window.setTimeout(() => {
      opened.current = true;
      goRef.current(DAY0 + +start.slice(8));
    }, 650);
    return () => window.clearTimeout(id);
  }, [ready, start]);
  useLayoutEffect(() => {
    if (wide && cur === 1) setCur(2);
  }, [wide, cur]);

  const down = (e: RPointerEvent) => {
    swallow.current = false;
    if (busy.current || turn || e.button > 0) return;
    swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), p: 0, turn: null };
  };
  const move = (e: RPointerEvent) => {
    const s = swipe.current;
    if (!s || e.pointerId !== s.id) return;
    const dx = e.clientX - s.x;
    if (!s.turn) {
      if (Math.abs(e.clientY - s.y) > 12 && Math.abs(dx) < 12) return void (swipe.current = null);
      if (Math.abs(dx) < 12) return;
      const to = near(dx < 0 ? 1 : -1);
      if (to === cur) return void (swipe.current = null);
      opened.current = true;
      e.currentTarget.setPointerCapture?.(s.id);
      s.turn = begin(to);
      swallow.current = true;
    }
    s.p = Math.max(0, Math.min(1, (s.turn.fwd ? -dx : dx) / ((stage.current?.clientWidth ?? 360) * 1.1)));
    if (top.current) top.current.style.transform = `rotateY(${angle(s.turn, s.p)}deg)`;
  };
  const up = (e: RPointerEvent) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s?.turn) return;
    const fast = s.p / (performance.now() - s.t) > 0.0009;
    finish(s.turn, e.type === 'pointerup' && (s.p > 0.3 || fast), s.p);
    window.setTimeout(() => (swallow.current = false), 60);
  };
  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = (e) => {
    if (e.defaultPrevented || document.querySelector('[role=dialog]') || (e.target instanceof HTMLElement && /INPUT|TEXTAREA/.test(e.target.tagName))) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') go(near(e.key === 'ArrowRight' ? 1 : -1));
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => keys.current(e);
    document.addEventListener('keydown', f);
    return () => document.removeEventListener('keydown', f);
  }, []);

  if (!data) return <LoadingState label={t('common.loading')} lines={8} />;
  const changeMonth = (m: string) => {
    opened.current = true;
    setMonth(m);
    setCur(0);
  };
  const page = (k: number) => {
    if (k === 0) return <Cover data={data} today={today} onOpen={() => go(home)} onMonth={changeMonth} />;
    if (k === 1) return <MonthPage data={data} today={today} onDay={goDay} />;
    if (k === 2) return <PhrasesPage data={data} today={today} onDay={goDay} />;
    const sheet = data.days[k - DAY0 - 1];
    return sheet && <DayPage sheet={sheet} habits={data.habits} today={today} />;
  };
  // A folha de cima é a que gira: a atual indo para a frente, a que volta indo para trás.
  const leaves = !turn ? [{ k: cur, over: false }] : turn.fwd ? [{ k: turn.to, over: false }, { k: cur, over: true }] : [{ k: cur, over: false }, { k: turn.to, over: true }];
  const back = wide ? (cur === home ? 2 : home) : cur > DAY0 ? 1 : home;
  return (
    <div className="jn -mx-4 -mt-6 min-h-[calc(100dvh-8rem)] px-4 pb-10 pt-2 sm:mx-0 sm:mt-0 sm:rounded-3xl">
      <div className="mx-auto flex h-12 max-w-[960px] items-center text-white">
        <Link to="/" className="-ml-2 flex h-11 items-center gap-1 rounded-full pl-1 pr-3 text-lg">
          <ChevronLeft className="h-6 w-6" aria-hidden />
          {t('journal.home')}
        </Link>
        <h1 className="sr-only">{t('journal.title')}</h1>
        {cur !== 0 && (
          <button type="button" onClick={() => go(0)} className="ml-auto h-11 px-2 text-lg">
            {t('journal.cover')}
          </button>
        )}
      </div>
      <div className={cn('jn-book mt-3 pl-2', wide && 'wide')}>
        {wide && (
          <div className={cn('jn-left relative', (cur === 0 || turn?.to === 0) && 'invisible h-0 overflow-hidden')}>
            <div className="jn-page">
              <MonthPage data={data} today={today} onDay={goDay} />
            </div>
          </div>
        )}
        <div
          ref={stage}
          className="jn-stage"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onClickCapture={(e) => {
            if (!swallow.current) return;
            swallow.current = false;
            e.stopPropagation();
            e.preventDefault();
          }}
        >
          {leaves.map(({ k, over }) => (
            <div key={k} ref={over ? top : undefined} className="jn-leaf" data-top={over || undefined} data-leaf={k} data-short={(turn && k !== 0 && (cur === 0 || turn.to === 0)) || undefined} style={over ? undefined : { transform: 'none' }}>
              <div className="jn-page">{k === 0 ? <div className="jn-cover">{page(0)}</div> : page(k)}</div>
              <div className="jn-back" aria-hidden />
            </div>
          ))}
        </div>
        <div className="jn-rings" aria-hidden />
        {cur !== 0 && !turn && (
          <button type="button" className="jn-ribbon" onClick={() => go(back)} aria-label={t(back === home ? 'journal.toToday' : 'journal.toMonth')}>
            {t(back === home ? (now ? 'journal.today' : 'journal.days') : 'journal.month')}
          </button>
        )}
      </div>
      <p className="mx-auto mt-6 max-w-sm text-center text-base text-white">{t('journal.flip')}</p>
    </div>
  );
}
