import { useEffect, useRef, useState } from 'react';
import { Dices, Play, Plus, RefreshCw } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { loadIdeas } from '@/data/historyRepo';
import type { DateKey } from '@/domain/dates';
import { drawIdea, type Idea } from '@/domain/ideas';
import { reducedMotion } from '@/features/home/period';
import { playSfx, playTap } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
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

export function useIdeaText() {
  const { t } = useSettings();
  return (i: Idea) => t(`draw.ideas.${i.kind}`, { name: i.name });
}

/** Sorteia para mim: a roleta gira e para numa ideia tirada do histórico inteiro da pessoa. */
export function DrawIdea({ today, onClose, onStart, onLater }: { today: DateKey; onClose: () => void; onStart: (i: Idea, title: string) => void; onLater: (i: Idea, title: string) => void }) {
  const { t, settings } = useSettings();
  const text = useIdeaText();
  const [ideas, setIdeas] = useState<Array<Idea & { weight: number }> | null>(null);
  const [idea, setIdea] = useState<Idea | null>(null);
  const [spin, setSpin] = useState(true);
  const timer = useRef(0);

  const roll = (list: Array<Idea & { weight: number }>) => {
    window.clearTimeout(timer.current);
    const recent = readRecent();
    const chosen = drawIdea(list, recent);
    if (!chosen) return;
    const land = () => {
      setIdea(chosen);
      setSpin(false);
      playSfx('added');
      try {
        localStorage.setItem(RECENT, JSON.stringify([chosen.id, ...recent.filter((x) => x !== chosen.id)].slice(0, Math.min(8, Math.floor(list.length / 2)))));
      } catch {
        /* sem armazenamento: pode repetir */
      }
    };
    if (reducedMotion()) return land();
    setSpin(true);
    // Passa por outras ideias cada vez mais devagar, como uma roleta.
    let i = 0;
    const step = () => {
      if (i >= 11) return land();
      setIdea(list[Math.floor(Math.random() * list.length)]!);
      if (i % 3 === 0) playTap();
      i++;
      timer.current = window.setTimeout(step, 55 + i * i * 2.2);
    };
    step();
  };
  useEffect(() => {
    let on = true;
    void loadIdeas(today, settings.locale).then((l) => {
      if (!on) return;
      setIdeas(l);
      roll(l);
    });
    return () => {
      on = false;
      window.clearTimeout(timer.current);
    };
  }, []);

  if (!ideas || !idea)
    return (
      <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t('draw.title')} size="sm">
        <LoadingState label={t('common.loading')} lines={3} />
      </Dialog>
    );
  const look = lookFor(text(idea), idea.icon);
  const Icon = look.icon;
  const why = idea.why;
  return (
    <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t('draw.title')} size="sm">
      <div className="flex flex-col gap-3 pb-5">
        <div key={spin ? 'spin' : idea.id} style={paint(look)} className={cn('relative flex min-h-60 flex-col items-center justify-center gap-4 overflow-hidden rounded-3xl p-6 text-center text-white', !spin && 'animate-pop')} aria-live="polite" aria-busy={spin}>
          <span className={cn('flex h-20 w-20 items-center justify-center rounded-full bg-white/20', !spin && 'animate-hop')}>
            <Icon className="h-10 w-10" aria-hidden />
          </span>
          <p className={cn('text-balance text-2xl font-bold leading-tight tracking-tight transition', spin && 'opacity-60 blur-[1px]')}>{text(idea)}</p>
          {!spin && <p className="animate-fade-up text-[0.9375rem] text-white">{why.name ? t(why.count ? (why.kind === 'gap' ? 'draw.why.gap' : 'draw.why.did') : why.kind === 'did' ? 'draw.why.from' : 'draw.why.never', { name: why.name, count: why.count }) : t('draw.why.surprise')}</p>}
        </div>
        <Button variant="primary" size="lg" disabled={spin} icon={<Play className="h-5 w-5 fill-current" aria-hidden />} onClick={() => onStart(idea, text(idea))}>
          {t('draw.start', { count: idea.minutes })}
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button disabled={spin} icon={<RefreshCw className="h-4 w-4" aria-hidden />} onClick={() => roll(ideas)}>
            {t('draw.again')}
          </Button>
          <Button disabled={spin} icon={<Plus className="h-4 w-4" aria-hidden />} onClick={() => onLater(idea, text(idea))}>
            {t('draw.later')}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

export function DrawButton({ onClick }: { onClick: () => void }) {
  const { t } = useSettings();
  return (
    <button type="button" onClick={onClick} className="flex min-h-[10.5rem] flex-col items-start rounded-3xl bg-[linear-gradient(140deg,#FF8A3D,#EE4B7A_60%,#A045D8)] p-4 text-left text-white transition active:scale-[0.97]">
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
