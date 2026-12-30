import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSettings } from '@/app/SettingsProvider';
import { loadJournalMonth } from '@/data/journalRepo';
import { isDateKey, todayKey, type DateKey } from '@/domain/dates';
import { monthDays, shiftMonth } from '@/domain/journal';
import { reducedMotion } from '@/features/home/period';
import { cn } from '@/ui/cn';
import { LoadingState } from '@/ui/States';
import { useMedia } from '@/ui/useMedia';
import { Cover } from './Cover';
import { DayPage } from './DayPage';
import { MonthPage } from './pages';
import { YearPage } from './YearPage';
import './journal.css';

/* Folhas: 0 capa, 1 mês, 2 em diante os dias. */
const DAY0 = 1;
interface Turn {
  to: number;
  fwd: boolean;
}

/** A capa abre sozinha só na primeira vez do dia; depois o caderno já chega na folha. */
const SEEN = 'routig.caderno';
function coverFirst(today: DateKey): boolean {
  try {
    if (localStorage.getItem(SEEN) === today) return false;
    localStorage.setItem(SEEN, today);
  } catch {
    /* sem armazenamento: abre com a capa */
  }
  return !reducedMotion();
}

/** Tocar em Caderno de novo, ou num link com o dia, abre no dia certo. */
export function JournalPage() {
  const { key, search } = useLocation();
  return <Book key={key + search} />;
}

/** O caderno do mês. A folha vira pelas setas: arrastar brigava com o gesto de voltar do iPhone. */
function Book() {
  const { t } = useSettings();
  const [params] = useSearchParams();
  const today = todayKey();
  const asked = params.get('d');
  const [start] = useState<DateKey>(isDateKey(asked) && asked <= today ? asked : today);
  const [month, setMonth] = useState(start.slice(0, 7));
  const data = useLiveQuery(() => loadJournalMonth(month, today), [month, today]);
  const wide = useMedia('(min-width: 1024px)');
  const [cur, setCur] = useState(() => (coverFirst(today) ? 0 : DAY0 + +start.slice(8)));
  /** O ano aberto no lugar do livro; null = o livro. */
  const [year, setYear] = useState<number | null>(null);
  const [turn, setTurn] = useState<Turn | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  const now = month === today.slice(0, 7);
  const last = DAY0 + (now ? +today.slice(8) : monthDays(month).length);

  const go = (k: number) => {
    if (busy.current || turn || k === cur || k < 0 || k > last) return;
    const tn = { to: k, fwd: k > cur };
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    flushSync(() => setTurn(tn));
    if ((stage.current?.getBoundingClientRect().top ?? 0) < -40) stage.current?.scrollIntoView({ block: 'start' });
    const done = () => {
      busy.current = false;
      setCur(k);
      setTurn(null);
    };
    const el = top.current;
    if (!el?.animate || reducedMotion()) return done();
    busy.current = true;
    const [a, b] = tn.fwd ? [0, -180] : [-180, 0];
    el.style.transform = `rotateY(${a}deg)`;
    const an = el.animate([{ transform: `rotateY(${a}deg)` }, { transform: `rotateY(${b}deg)` }], { duration: 480, easing: 'cubic-bezier(.3,.1,.3,1)', fill: 'forwards' });
    an.onfinish = () => {
      // Solta a animação: presa na folha, ela esconderia a próxima virada.
      el.style.transform = `rotateY(${b}deg)`;
      an.cancel();
      flushSync(done);
    };
  };
  const goDay = (d: DateKey) => go(DAY0 + +d.slice(8));
  const changeMonth = (m: string, leaf: number) => {
    if (busy.current || turn) return;
    opened.current = true;
    setMonth(m);
    setCur(leaf);
  };
  const first = data?.first ?? month;
  /** Passa um dia; na ponta do mês, segue para o mês ao lado. */
  const step = (by: 1 | -1) => {
    const k = cur + by;
    if (k > DAY0 && k <= last) return go(k);
    const m = shiftMonth(month, by);
    if (by < 0 ? m >= first : !now) changeMonth(m, by < 0 ? DAY0 + monthDays(m).length : DAY0 + 1);
  };
  const stepMonth = (by: 1 | -1) => changeMonth(shiftMonth(month, by), wide ? DAY0 + 1 : 1);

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
  // Aberto em duas páginas, o mês fica sempre à esquerda.
  useEffect(() => {
    if (wide && cur === 1) setCur(now ? last : DAY0 + 1);
  }, [wide, cur, now, last]);

  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = (e) => {
    if (year !== null || cur <= DAY0 || e.defaultPrevented || document.querySelector('[role=dialog]') || (e.target instanceof HTMLElement && /INPUT|TEXTAREA/.test(e.target.tagName))) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') step(e.key === 'ArrowRight' ? 1 : -1);
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => keys.current(e);
    document.addEventListener('keydown', f);
    return () => document.removeEventListener('keydown', f);
  }, []);

  if (!data) return <LoadingState label={t('common.loading')} lines={8} />;
  const home = now ? last : DAY0 + 1;
  const back = data.month > data.first ? () => stepMonth(-1) : undefined;
  const next = now ? undefined : () => stepMonth(1);
  const monthPage = <MonthPage data={data} today={today} onDay={goDay} onPrev={back} onNext={next} />;
  const page = (k: number) => {
    if (k === 0) return <Cover data={data} today={today} onOpen={() => go(home)} onMonth={(m) => changeMonth(m, 0)} />;
    if (k === 1) return monthPage;
    const i = k - DAY0 - 1;
    const sheet = data.days[i];
    const before = data.days.slice(0, i).reverse().find((d) => d.entry?.bed != null && d.entry.wake != null)?.entry;
    return sheet && <DayPage sheet={sheet} habits={data.habits} today={today} usual={before ? [before.bed!, before.wake!] : [23 * 60, 7 * 60]} onPrev={k > DAY0 + 1 || back ? () => step(-1) : undefined} onNext={sheet.date < today ? () => step(1) : undefined} />;
  };
  // A folha de cima é a que gira: a atual indo para a frente, a que volta indo para trás.
  const leaves = !turn ? [{ k: cur, over: false }] : turn.fwd ? [{ k: turn.to, over: false }, { k: cur, over: true }] : [{ k: cur, over: false }, { k: turn.to, over: true }];
  const pill = 'h-11 rounded-full bg-black/25 px-5 text-lg transition active:scale-95';
  return (
    <div className="jn -mx-4 -mt-6 min-h-[calc(100dvh-8rem)] px-4 pb-10 pt-2 sm:mx-0 sm:mt-0 sm:rounded-3xl">
      <div className="mx-auto flex h-12 max-w-[960px] items-center gap-2 text-white">
        <h1 className="mr-auto text-2xl">{t('journal.title')}</h1>
        {(year !== null || cur > 0) && (
          <button type="button" onClick={() => setYear(year === null ? +month.slice(0, 4) : null)} className={pill}>
            {t(year === null ? 'journal.toYear' : 'journal.toBook')}
          </button>
        )}
        {year !== null ? null : cur > (wide ? 0 : 1) || cur === 0 ? null : (
          <button type="button" onClick={() => go(0)} className={pill}>
            {t('journal.cover')}
          </button>
        )}
        {year === null && wide && cur > 0 && (
          <button type="button" onClick={() => go(0)} className={pill}>
            {t('journal.cover')}
          </button>
        )}
        {year === null && !wide && cur > 0 && (
          <button type="button" onClick={() => go(cur === 1 ? home : 1)} className={pill}>
            {t(cur === 1 ? 'journal.toDay' : 'journal.toMonth')}
          </button>
        )}
      </div>
      {year !== null && (
        <div className="jn-book mt-2 pl-2">
          <div className="jn-page">
            <YearPage
              key={year}
              year={year}
              today={today}
              onYear={setYear}
              onDay={(d) => {
                setYear(null);
                changeMonth(d.slice(0, 7), DAY0 + +d.slice(8));
              }}
            />
          </div>
          <div className="jn-rings" aria-hidden />
        </div>
      )}
      <div className={cn('jn-book mt-2 pl-2', wide && 'wide', year !== null && 'hidden')}>
        {wide && (
          <div className={cn('jn-left relative', (cur === 0 || turn?.to === 0) && 'invisible h-0 overflow-hidden')}>
            <div className="jn-page">{monthPage}</div>
          </div>
        )}
        <div ref={stage} className="jn-stage">
          {leaves.map(({ k, over }) => (
            <div key={`${month}${k}`} ref={over ? top : undefined} className="jn-leaf" data-top={over || undefined} data-leaf={k} data-short={(turn && k !== 0 && (cur === 0 || turn.to === 0)) || undefined} style={over ? undefined : { transform: 'none' }}>
              <div className="jn-page">{k === 0 ? <div className="jn-cover">{page(0)}</div> : page(k)}</div>
              <div className="jn-back" aria-hidden />
            </div>
          ))}
        </div>
        <div className="jn-rings" aria-hidden />
      </div>
    </div>
  );
}
