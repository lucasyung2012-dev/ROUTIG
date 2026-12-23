import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { formatKg, exKey, repsText, type GymSet } from '@/domain/gym';

type Shown = Parameters<typeof repsText>[0] & { kg: number | null };
const one = (s: Shown, locale: string) => (s.kg ? `${repsText(s, locale)} × ${formatKg(s.kg, locale)} kg` : repsText(s, locale));
/** "3 × 10 com 20 kg" quando todas são iguais; senão, série por série. */
export function setsText(sets: readonly Shown[], locale: string): string {
  const same = sets.every((s) => s.reps === sets[0]!.reps && s.kg === sets[0]!.kg);
  return same ? `${sets.length} × ${repsText(sets[0]!, locale)}${sets[0]!.kg ? `, ${formatKg(sets[0]!.kg, locale)} kg` : ''}` : sets.map((s) => one(s, locale)).join(' / ');
}
export function setLines(sets: readonly GymSet[], locale: string): string[] {
  const by = new Map<string, GymSet[]>();
  for (const s of sets) by.set(exKey(s.ex), [...(by.get(exKey(s.ex)) ?? []), s]);
  return [...by.values()].map((l) => `${l[0]!.ex} ${setsText(l, locale)}`);
}

/** Menos, número e mais: o número também aceita digitar. */
export function Stepper({ label, value, step, unit, suffix, onChange }: { suffix?: string; label: string; value: number | null; step: number; unit?: string; onChange: (v: number | null) => void }) {
  const { t, settings } = useSettings();
  const [text, setText] = useState<string | null>(null);
  const move = (by: number) => {
    const n = Math.max(0, Math.round(((value ?? 0) + by) * 100) / 100);
    onChange(unit ? n || null : Math.max(1, n));
  };
  const commit = () => {
    if (text === null) return;
    const n = Number(text.replace(',', '.'));
    if (text.trim() === '' && unit) onChange(null);
    else if (Number.isFinite(n) && n >= (unit ? 0 : 1) && n <= (unit ? 999 : 300)) onChange(unit ? n || null : Math.round(n));
    setText(null);
  };
  return (
    <span role="group" aria-label={label} className="flex min-w-0 flex-1 items-center rounded-2xl bg-surface-2">
      <button type="button" aria-label={t('gym.less')} onClick={() => move(-step)} className="flex h-12 w-9 shrink-0 items-center justify-center text-muted active:scale-90">
        <Minus className="h-4 w-4" aria-hidden />
      </button>
      <span className="relative flex min-w-0 flex-1 flex-col items-center">
        <input aria-label={label} inputMode="decimal" value={text ?? (value === null ? '' : formatKg(value, settings.locale))} placeholder="0" onFocus={(e) => (setText(value === null ? '' : formatKg(value, settings.locale)), e.target.select())} onChange={(e) => setText(e.target.value)} onBlur={commit} className="w-full bg-transparent text-center text-lg font-bold tabular text-fg outline-none placeholder:text-muted" />
        {(unit ?? suffix) && <span className="-mt-1 text-[0.6875rem] leading-none text-muted" aria-hidden>{unit ?? suffix}</span>}
      </span>
      <button type="button" aria-label={t('gym.more')} onClick={() => move(step)} className="flex h-12 w-9 shrink-0 items-center justify-center text-muted active:scale-90">
        <Plus className="h-4 w-4" aria-hidden />
      </button>
    </span>
  );
}
