import { useEffect, useRef, useState } from 'react';
import { Check, Dices, Play, Plus, Shuffle, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { isLow, loadIdeas, loadTaste, moodToday, tasteIdea } from '@/data/historyRepo';
import type { DateKey } from '@/domain/dates';
import { fromMinutes } from '@/domain/events';
import { dealOne, dealThree, fitIdeas, SLOTS, type Idea } from '@/domain/ideas';
import type { MoodId } from '@/domain/moods';
import { playSfx, playTap } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { useToast } from '@/ui/toast';
import { Dialog } from '@/ui/Dialog';
import { LoadingState } from '@/ui/States';
import { lookFor, paint } from './routeLook';

const RECENT = 'routig.ideas.recent';
const readRecent = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};
const remember = (ids: string[], room: number) => {
  try {
    localStorage.setItem(RECENT, JSON.stringify([...new Set([...ids, ...readRecent()])].slice(0, Math.min(12, Math.floor(room / 2)))));
  } catch {
    /* sem armazenamento: pode repetir */
  }
};

const ABOUT: ReadonlyArray<Idea['kind']> = ['recall', 'bit', 'resume', 'speak', 'songLang', 'test', 'improve'];
/** "Fazer Kumon" é sobre Kumon. */
const topic = (name: string) => {
  const s = name.replace(/^(?:fazer|estudar|tocar|praticar|jogar|treinar|aprender|desenvolver|terminar|ir (?:na|no|à|ao|para a)|study|play|practice|learn|do)\s+(?:(?:o|a|os|as|the)\s+)?/i, '');
  return s.charAt(0).toLocaleUpperCase() + s.slice(1);
};

export function useIdeaText() {
  const { t } = useSettings();
  return (i: Idea) => t(`draw.ideas.${i.kind}`, { name: ABOUT.includes(i.kind) ? topic(i.name) : i.name });
}

type Weighed = Idea & { weight: number };
type Pick = (i: Idea, title: string) => void;

/** Sorteia para mim: três cartas que cabem agora. Uma rápida, uma dos objetivos e uma surpresa; a que for jogada fora ensina. */
export function DrawIdea({ today, now, until, onClose, onStart, onLater }: { today: DateKey; now: number; until: { at: number; title: string } | null; onClose: () => void; onStart: Pick; onLater: Pick }) {
  const { t, settings } = useSettings();
  const text = useIdeaText();
  const toast = useToast();
  const [ideas, setIdeas] = useState<Weighed[] | null>(null);
  const [mood, setMood] = useState<MoodId | null>(null);
  const [cards, setCards] = useState<Array<Idea | null>>([]);
  const [chosen, setChosen] = useState<number | null>(null);
  const [turn, setTurn] = useState(0);
  /** O que já passou pela mesa não volta enquanto a janela está aberta. */
  const seen = useRef<string[]>([]);
  const free = Math.max(10, (until?.at ?? 22.5 * 60) - now);

  const put = (l: Array<Idea | null>, pool: Weighed[]) => {
    setCards(l);
    seen.current.push(...l.flatMap((i) => (i ? [i.id] : [])));
    remember(l.flatMap((i) => (i ? [i.id] : [])), pool.length);
  };
  const shuffle = (pool: Weighed[]) => {
    setChosen(null);
    setTurn((n) => n + 1);
    put(dealThree(pool, readRecent()), pool);
    playSfx('added');
  };
  useEffect(() => {
    let on = true;
    void Promise.all([loadIdeas(today, settings.locale), loadTaste(), moodToday(today)]).then(([all, taste, m]) => {
      if (!on) return;
      const pool = fitIdeas(all, taste, { now, free, low: isLow(m) });
      setMood(m);
      setIdeas(pool);
      shuffle(pool);
    }).catch(() => {
      if (!on) return;
      toast.show(t('today.failed'), 'error');
      onClose();
    });
    return () => {
      on = false;
    };
  }, []);

  const toss = (n: number) => {
    const i = cards[n]!;
    playTap();
    void tasteIdea(i, -1).catch(() => undefined);
    setChosen(null);
    const table = cards.flatMap((c) => (c ? [c.id] : []));
    const next = dealOne(SLOTS[n]!, ideas!, [...table, ...seen.current], []) ?? dealOne(SLOTS[n]!, ideas!, table, []);
    put(cards.map((c, k) => (k === n ? next : c)), ideas!);
  };
  const go = (run: Pick) => () => {
    const i = cards[chosen!]!;
    void tasteIdea(i, 1).catch(() => undefined);
    run(i, text(i));
  };

  if (!ideas)
    return (
      <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t('draw.title')} size="sm">
        <LoadingState label={t('common.loading')} lines={3} />
      </Dialog>
    );
  const why = (i: Idea) => (i.why.name ? t(i.why.count ? (i.why.kind === 'gap' ? 'draw.why.gap' : 'draw.why.did') : i.why.kind === 'did' ? 'draw.why.from' : 'draw.why.never', { name: topic(i.why.name), count: i.why.count }) : t('draw.why.surprise'));
  const context = [until ? t('draw.until', { time: fromMinutes(until.at), title: until.title }) : t('draw.free'), isLow(mood) ? t('draw.low') : ''].filter(Boolean).join(' ');
  return (
    <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t('draw.title')} description={context} size="sm">
      <div className="flex flex-col gap-3 pb-5">
        <ul className="flex flex-col gap-2.5" aria-live="polite">
          {cards.map((i, n) => {
            if (!i) return null;
            const look = lookFor(text(i), i.icon);
            const Icon = look.icon;
            const on = chosen === n;
            return (
              <li key={`${turn}-${n}-${i.id}`} className="relative animate-deal" style={{ animationDelay: `${n * 110}ms` }}>
                <button type="button" aria-pressed={on} onClick={() => (playTap(), setChosen(on ? null : n))} style={paint(look)} className={cn('flex min-h-[6.75rem] w-full items-center gap-3 rounded-3xl p-3.5 pr-10 text-left text-white transition duration-200 active:scale-[0.98]', on ? 'ring-4 ring-fg ring-offset-2 ring-offset-surface' : chosen !== null && 'opacity-55')}>
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20">{on ? <Check className="h-7 w-7 animate-pop" strokeWidth={3} aria-hidden /> : <Icon className="h-7 w-7" aria-hidden />}</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      {t(`draw.slots.${i.goalId ? 'goal' : i.minutes <= 15 && SLOTS[n] === 'quick' ? 'quick' : 'surprise'}`)}, {t('quickAdd.minutes', { count: i.minutes })}
                    </span>
                    <span className="mt-0.5 block text-[1.0625rem] font-bold leading-tight">{text(i)}</span>
                    <span className="mt-1 block text-sm leading-snug">{why(i)}</span>
                  </span>
                </button>
                <button type="button" onClick={() => toss(n)} aria-label={t('draw.toss', { name: text(i) })} className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-full text-white transition active:scale-90">
                  <X className="h-5 w-5" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
        {chosen === null ? (
          <>
            <p className="text-center text-sm text-muted">{t('draw.hint')}</p>
            <Button size="lg" icon={<Shuffle className="h-5 w-5" aria-hidden />} onClick={() => shuffle(ideas)}>
              {t('draw.shuffle')}
            </Button>
          </>
        ) : (
          <div className="grid animate-fade-up gap-2">
            <Button variant="primary" size="lg" icon={<Play className="h-5 w-5 fill-current" aria-hidden />} onClick={go(onStart)}>
              {t('draw.start', { count: cards[chosen]!.minutes })}
            </Button>
            <Button size="lg" icon={<Plus className="h-5 w-5" aria-hidden />} onClick={go(onLater)}>
              {t('draw.later')}
            </Button>
          </div>
        )}
      </div>
    </Dialog>
  );
}

export function DrawButton({ onClick }: { onClick: () => void }) {
  const { t } = useSettings();
  return (
    <button type="button" onClick={onClick} className="flex min-h-[10.5rem] flex-col items-start rounded-3xl on-grid bg-[#CA3F68] p-4 text-left text-white transition active:scale-[0.97]">
      <span className="flex h-14 w-14 animate-float items-center justify-center rounded-2xl bg-white/20">
        <Dices className="h-8 w-8" aria-hidden />
      </span>
      <span className="mt-auto pt-3">
        <span className="block text-lg font-bold leading-tight">{t('draw.title')}</span>
        <span className="mt-0.5 block text-sm leading-snug">{t('draw.sub')}</span>
      </span>
    </button>
  );
}
