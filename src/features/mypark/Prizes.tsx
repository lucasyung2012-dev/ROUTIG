import { Lock } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { MARKS } from '@/domain/route';
import { PRIZES, type Prize } from '@/domain/town';
import { cn } from '@/ui/cn';
import { PRIZE_DRAW } from './Buildings';

export function PrizeArt({ kind, className = 'h-16 w-16' }: { kind: Prize; className?: string }) {
  return (
    <svg viewBox="-34 -56 68 60" className={className} aria-hidden>
      {PRIZE_DRAW[kind]}
    </svg>
  );
}

/** A trilha de prêmios: o que cada marco da sequência dá para o parque. O próximo fica em destaque. */
export function PrizeTrail({ best }: { best: number }) {
  const { t } = useSettings();
  const next = MARKS.findIndex((m) => m > best);
  return (
    <ul className="grid grid-cols-4 gap-2" aria-label={t('today.streak.marks')}>
      {MARKS.map((m, i) => {
        const kind = PRIZES[i]!;
        const on = best >= m;
        return (
          <li key={m} className={cn('relative flex min-w-0 flex-col items-center rounded-2xl px-1 pb-2 pt-1.5', on ? 'bg-[linear-gradient(160deg,#FFE3A3,#FFB877)] text-[#3B1500]' : i === next ? 'bg-surface ring-2 ring-[#FFC24B] text-fg' : 'bg-surface text-muted')} aria-label={`${t(on ? 'today.streak.markOn' : 'today.streak.markOff', { n: m })} ${t(`park2d.prizes.${kind}`)}`}>
            <PrizeArt kind={kind} className={cn('h-14 w-14', !on && i !== next && 'opacity-35 grayscale')} />
            <span aria-hidden className="mt-0.5 flex items-center gap-1 text-sm font-extrabold tabular">
              {!on && i !== next && <Lock className="h-3 w-3" />}
              {m}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
