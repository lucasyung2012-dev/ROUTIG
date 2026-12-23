import { useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { cn } from './cn';

const DAY = 1440;
const text = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Um horário: os botões andam 5 minutos (segurar corre), e tocar no número abre o relógio do aparelho. */
export function ClockStep({ label, value, onChange, stacked }: { label: string; value: number; onChange: (v: number) => void; stacked?: boolean }) {
  const { t } = useSettings();
  // O que a pessoa já tocou aparece na hora e vale para o próximo toque; o banco pode chegar depois.
  const [mine, setMine] = useState<number | null>(null);
  const shown = mine ?? value;
  const now = useRef({ value: shown, onChange });
  now.current = { value: shown, onChange };
  useEffect(() => {
    if (mine === null) return;
    if (mine === value) return setMine(null);
    // Hora que não pôde ser guardada (dormir e acordar iguais) volta ao que era.
    const id = window.setTimeout(() => setMine(null), 3000);
    return () => window.clearTimeout(id);
  }, [mine, value]);
  const timer = useRef(0);
  const ran = useRef(false);
  const stop = () => window.clearTimeout(timer.current);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const go = (by: number) => {
    const v = (now.current.value + by + DAY) % DAY;
    now.current.value = v;
    setMine(v);
    now.current.onChange(v);
  };
  const hold = (by: number) => {
    ran.current = false;
    let n = 0;
    const tick = () => {
      ran.current = true;
      // Depois de um tempo segurando, anda de 15 em 15.
      go(++n > 8 ? by * 3 : by);
      timer.current = window.setTimeout(tick, 130);
    };
    stop();
    timer.current = window.setTimeout(tick, 420);
  };
  const button = (by: 5 | -5) => (
    <button
      type="button"
      aria-label={t(by < 0 ? 'journal.earlier' : 'journal.later', { what: label })}
      onPointerDown={() => hold(by)}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => (ran.current ? (ran.current = false) : go(by))}
      className="flex h-12 w-12 shrink-0 touch-manipulation select-none items-center justify-center rounded-full bg-accent/10 text-accent transition active:scale-90"
    >
      {by < 0 ? <Minus className="h-5 w-5" aria-hidden /> : <Plus className="h-5 w-5" aria-hidden />}
    </button>
  );
  return (
    <div role="group" aria-label={label} className={cn(stacked ? 'min-w-[11rem] flex-1 rounded-2xl bg-surface p-2 text-center' : 'flex items-center gap-2 rounded-2xl bg-surface-2 p-2 pl-4')}>
      <span className={stacked ? 'text-sm font-medium text-muted' : 'mr-auto font-medium text-fg'}>{label}</span>
      <div className={cn('flex items-center', stacked ? 'justify-between' : 'gap-1')}>
        {button(-5)}
        {/* O número é nosso (sempre 24 h); o campo do aparelho fica por cima, invisível, só para abrir o relógio. */}
        <span className="relative flex h-12 w-20 items-center justify-center rounded-xl text-2xl font-bold tabular text-fg underline decoration-line decoration-2 underline-offset-4 focus-within:ring-2 focus-within:ring-accent">
          <span aria-live="polite">{text(shown)}</span>
          <input
            type="time"
            aria-label={label}
            value={text(shown)}
            onClick={(e) => {
              try {
                e.currentTarget.showPicker?.();
              } catch {
                /* o toque já abre o relógio */
              }
            }}
            onChange={(e) => {
              const [h, m] = e.target.value.split(':').map(Number);
              if (Number.isFinite(h) && Number.isFinite(m)) onChange(h! * 60 + m!);
            }}
            className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
          />
        </span>
        {button(5)}
      </div>
    </div>
  );
}
