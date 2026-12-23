import { useSettings } from '@/app/SettingsProvider';
import { cn } from '@/ui/cn';

const PRESETS = [30, 60, 90];
/** "1h30", "45 min": curto, para caber num botão. */
export const short = (n: number) => (n < 60 ? `${n} min` : `${Math.floor(n / 60)}h${n % 60 ? String(n % 60).padStart(2, '0') : ''}`);

/** Quanto tempo dura: três tamanhos comuns e um ajuste de 5 em 5. */
export function LengthPills({ value, onChange, dark }: { value: number; onChange: (n: number) => void; /** Sobre o céu do foco. */ dark?: boolean }) {
  const { t } = useSettings();
  const pill = 'min-h-11 min-w-0 flex-1 whitespace-nowrap rounded-xl px-1 text-sm font-bold transition active:scale-95';
  const off = dark ? 'bg-white/15 text-white' : 'bg-surface text-fg';
  const set = (n: number) => onChange(Math.min(600, Math.max(5, n)));
  return (
    <div role="group" aria-label={t('stop.howLong')} className="flex w-full gap-2">
      <button type="button" onClick={() => set(value - 5)} aria-label={t('stop.less5')} className={cn(pill, off)}>−5</button>
      {PRESETS.map((n) => (
        <button key={n} type="button" aria-pressed={n === value} onClick={() => set(n)} className={cn(pill, n === value ? (dark ? 'bg-white text-[#4A22C4]' : 'bg-accent text-white') : off)}>
          {short(n)}
        </button>
      ))}
      <button type="button" onClick={() => set(value + 5)} aria-label={t('stop.more5')} className={cn(pill, off)}>+5</button>
    </div>
  );
}
