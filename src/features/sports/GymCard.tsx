import { useLiveQuery } from 'dexie-react-hooks';
import { BicepsFlexed, Check, Footprints, PersonStanding, Plus, RotateCcw, TrendingUp, Dumbbell, Bike, type LucideIcon } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { saveArea } from '@/data/areaRepo';
import { gymActs } from '@/data/gymRepo';
import type { GymMove } from '@/domain/areaTalk';
import { diffDays, todayKey } from '@/domain/dates';
import { gymCard, movesOf } from '@/domain/gymCard';
import { short } from '@/features/today/LengthPills';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';
import { useToast } from '@/ui/toast';
import { useLock } from '@/ui/inFlight';

const ICON: Record<string, LucideIcon> = { Esteira: Footprints, Escada: TrendingUp, Bicicleta: Bike, Perna: PersonStanding, Braço: BicepsFlexed };
const FIRST = ['Esteira', 'Escada', 'Perna', 'Braço'];

/** A carta de jogador da academia: o que treinou de verdade vira número. Embaixo, um toque marca o que fez, sem precisar do nome do exercício. */
export function GymCard() {
  const { t } = useSettings();
  const toast = useToast();
  const [, lock] = useLock();
  const today = todayKey();
  const acts = useLiveQuery(gymActs, []);
  if (!acts) return null;
  const c = gymCard(acts, today);
  const now = movesOf(acts.filter((a) => a.date === today));
  const before = acts.filter((a) => a.date < today && movesOf([a]).length).sort((a, b) => b.date.localeCompare(a.date))[0];
  const last = before ? movesOf([before]) : [];
  const list = [...new Set([...c.top.map((x) => x.name), ...FIRST])].slice(0, 6);
  const lastOf = (name: string): { minutes: number | null; date: string } | null => {
    const a = acts.filter((x) => x.date < today && movesOf([x]).some((m) => m.name === name)).sort((x, y) => y.date.localeCompare(x.date))[0];
    return a ? { minutes: movesOf([a]).find((m) => m.name === name)!.minutes, date: a.date } : null;
  };
  const mark = lock(async (moves: GymMove[]) => {
    try {
      const undo = await saveArea({ k: 'gym', moves, at: null, date: today }, today, { stuckLine: () => '', learnedLine: () => '', gymLine: t('area.gymLine'), matchLine: () => '', hardTitle: '' });
      playSfx('done');
      toast.show(t('now.saved', { title: moves.map((m) => m.name).join(', ') }), 'success', { label: t('today.undo'), run: () => void undo() });
    } catch {
      toast.show(t('today.failed'), 'error');
    }
  });
  const tier = c.weeks >= 8 ? ['#FFE9A6', '#D9A93F', '#3A2A08'] : c.weeks >= 3 ? ['#F2F4F7', '#A9B2BF', '#20262F'] : ['#F0C39B', '#B9753F', '#321A08'];
  return (
    <section aria-label={t('gymCard.title')} className="mb-6 overflow-hidden rounded-[2rem] bg-surface-2">
      <div className="flex justify-center py-6" style={{ background: 'repeating-linear-gradient(180deg,#0F5C41 0 44px,#0C4D37 44px 88px)' }}>
        <div className="relative w-64 px-6 pb-14 pt-9" style={{ color: tier[2], background: `linear-gradient(160deg, ${tier[0]}, ${tier[1]})`, clipPath: 'polygon(50% 0,72% 5%,100% 9%,100% 84%,50% 100%,0 84%,0 9%,28% 5%)' }}>
          <div className="flex items-center gap-4">
            <p className="font-display leading-none">
              <span className="block text-5xl font-bold tabular">{c.weeks}</span>
              <span className="text-sm font-bold">{t('gymCard.weeks', { count: c.weeks })}</span>
            </p>
            <BicepsFlexed className="ml-auto h-20 w-20" strokeWidth={1.8} aria-hidden />
          </div>
          <p className="mt-3 text-center font-display text-xl font-bold">{t('gymCard.name')}</p>
          <div className="mx-auto mt-1 h-0.5 w-full bg-current opacity-30" />
          {c.top.length ? (
            <ul className="mt-2 flex justify-around text-center">
              {c.top.slice(0, 3).map((x) => (
                <li key={x.name}>
                  <span className="block font-display text-2xl font-bold leading-none tabular">{x.count}</span>
                  <span className="text-xs font-bold">{x.name}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-center text-sm font-bold leading-tight">{t('gymCard.empty')}</p>
          )}
        </div>
      </div>
      <div className="p-4">
        <h2 className="font-display text-xl font-bold text-fg">{t('gymCard.ask')}</h2>
        <p className="text-sm text-muted">{t('gymCard.askBody')}</p>
        <ul className="mt-3 flex flex-col gap-2">
          {list.map((name) => {
            const on = now.find((m) => m.name === name);
            const was = lastOf(name);
            const Icon = ICON[name] ?? Dumbbell;
            return (
              <li key={name}>
                <button type="button" disabled={!!on} onClick={() => void mark([{ name, minutes: was?.minutes ?? null }])} className={cn('flex min-h-16 w-full items-center gap-3 rounded-2xl p-2 pr-4 text-left transition active:scale-[0.98]', on ? 'bg-[#0D6B4B] text-white' : 'bg-surface text-fg')}>
                  <span className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-xl', on ? 'bg-white text-[#0D6B4B]' : 'bg-[#1C9A6C] text-white')}>
                    <Icon className="h-6 w-6" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-bold leading-tight">{name}</span>
                    <span className={cn('block text-sm', on ? 'text-white/90' : 'text-muted')}>
                      {on ? (on.minutes ? short(on.minutes) : t('gymCard.done')) : was ? [t(diffDays(today, was.date) === 1 ? 'gymCard.yesterday' : 'gymCard.ago', { count: diffDays(today, was.date) }), was.minutes ? short(was.minutes) : ''].filter(Boolean).join(', ') : t('gymCard.never')}
                    </span>
                  </span>
                  {on ? <Check className="h-6 w-6" strokeWidth={3} aria-hidden /> : <Plus className="h-6 w-6 text-muted" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
        {last.length > 1 && !now.length && (
          <button type="button" onClick={() => void mark(last)} className="mt-3 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-white px-4 text-lg font-bold text-[#0D4B37] ring-1 ring-line active:scale-[0.98]">
            <RotateCcw className="h-5 w-5 shrink-0" aria-hidden />
            <span className="truncate">{t('gymCard.again', { list: last.map((m) => m.name).join(', ') })}</span>
          </button>
        )}
      </div>
    </section>
  );
}
