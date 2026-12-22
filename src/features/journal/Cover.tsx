import { Backpack, ChevronLeft, ChevronRight, Drum, Flame, Flower2, Ghost, Gift, Leaf, Snowflake, Sun, TreePalm, Wind, type LucideIcon } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import type { JournalMonth } from '@/data/journalRepo';
import { shiftMonth, stickers } from '@/domain/journal';
import { capitalizeFirst, formatDateKey } from '@/domain/dates';
import { ROUTE_LOOK } from '@/features/today/routeLook';

/** A cara de cada mês: cores e desenho próprios. */
const LOOK: Array<{ a: string; b: string; art: LucideIcon }> = [
  { a: '#0b6fb8', b: '#0a3f7a', art: TreePalm },
  { a: '#a3348f', b: '#5a1f7a', art: Drum },
  { a: '#1f7a5c', b: '#124a45', art: Backpack },
  { a: '#8a5a1c', b: '#54331a', art: Leaf },
  { a: '#b23a63', b: '#6d2150', art: Flower2 },
  { a: '#b3441c', b: '#6b2220', art: Flame },
  { a: '#2f6f9f', b: '#1e3f70', art: Snowflake },
  { a: '#1f6fae', b: '#3a3f9a', art: Wind },
  { a: '#2c7d49', b: '#1c4f55', art: Flower2 },
  { a: '#8c4313', b: '#2b1f4a', art: Ghost },
  { a: '#6a45c9', b: '#36236f', art: Sun },
  { a: '#a92c42', b: '#5a1838', art: Gift },
];
/** Onde cada adesivo cai (centro em % da capa, giro em graus). */
const SPOTS = [
  [20, 73, -9],
  [79, 72, 8],
  [49, 74, -4],
  [34, 90, 10],
  [66, 90, -8],
  [83, 12, 7],
  [18, 12, -11],
] as const;

export function Cover({ data, today, onOpen, onMonth }: { data: JournalMonth; today: string; onOpen: () => void; onMonth: (m: string) => void }) {
  const { t, settings } = useSettings();
  const look = LOOK[+data.month.slice(5) - 1]!;
  const Art = look.art;
  const name = capitalizeFirst(formatDateKey(`${data.month}-01`, settings.locale, { month: 'long' }));
  const shift = (by: number) => shiftMonth(data.month, by);
  const label = (m: string) => capitalizeFirst(formatDateKey(`${m}-01`, settings.locale, { month: 'short' })).replace('.', '');
  const nav = 'absolute bottom-3 z-10 flex h-11 items-center gap-1 rounded-full bg-black/35 px-3 text-white transition active:scale-95';
  return (
    <div className="absolute inset-0 text-white" style={{ background: `linear-gradient(160deg, ${look.a}, ${look.b})` }}>
      <button type="button" onClick={onOpen} aria-label={t('journal.open', { month: name })} className="absolute inset-0 block w-full overflow-hidden text-center">
        <Art className="absolute left-1/2 top-[9%] h-[27%] w-auto -translate-x-1/2 opacity-95" strokeWidth={1.1} aria-hidden />
        <span className="absolute left-1/2 top-[41%] block -translate-x-1/2 -rotate-2 whitespace-nowrap rounded bg-[#fffefa] px-7 py-2.5 text-[2.6rem] leading-none text-[#23233a] shadow-lg">
          {name}
          <span className="block pt-1 text-lg leading-none text-[#5d5d78]">{t('journal.label', { year: data.month.slice(0, 4) })}</span>
        </span>
        {stickers(data.days).map(({ icon }, i) => {
          const s = SPOTS[i]!;
          const { icon: Icon, from, to } = ROUTE_LOOK[icon];
          return (
            <span key={icon} className="absolute flex h-16 w-16 animate-pop items-center justify-center rounded-[1.2rem] border-4 border-white text-white shadow-lg" style={{ left: `${s[0]}%`, top: `${s[1]}%`, rotate: `${s[2]}deg`, translate: '-50% -50%', animationDelay: `${i * 90}ms`, backgroundImage: `linear-gradient(145deg, ${from}, ${to})` }}>
              <Icon className="h-8 w-8" aria-hidden />
            </span>
          );
        })}
      </button>
      {data.month > data.first && (
        <button type="button" onClick={() => onMonth(shift(-1))} className={`${nav} left-3`}>
          <ChevronLeft className="h-5 w-5" aria-hidden />
          {label(shift(-1))}
        </button>
      )}
      {data.month < today.slice(0, 7) && (
        <button type="button" onClick={() => onMonth(shift(1))} className={`${nav} right-3`}>
          {label(shift(1))}
          <ChevronRight className="h-5 w-5" aria-hidden />
        </button>
      )}
    </div>
  );
}
