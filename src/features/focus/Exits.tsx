import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ShieldCheck } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { loadExits } from '@/data/exitsRepo';
import { addDays, todayKey } from '@/domain/dates';
import { Dialog } from '@/ui/Dialog';

/** Quantas vezes saiu do foco hoje e ontem. Só números: sem bronca. */
export function ExitLine() {
  const { t } = useSettings();
  const today = todayKey();
  const d = useLiveQuery(async () => ({ now: await loadExits(today), old: await loadExits(addDays(today, -1)) }), [today]);
  if (!d || !(d.now || d.old)) return null;
  return (
    <p className="w-full font-semibold">
      {t('exits.today', { count: d.now })}
      {d.old > 0 && ` ${t('exits.yesterday', { count: d.old })}`}
    </p>
  );
}
/** O app não consegue bloquear outros: mostra como o próprio iPhone faz isso. */
export function BlockHelp() {
  const { t } = useSettings();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-11 w-full items-center gap-2 text-left font-semibold underline decoration-white/50 underline-offset-4">
        <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden />
        {t('exits.help')}
      </button>
      {open && (
        <Dialog open onClose={() => setOpen(false)} closeLabel={t('common.close')} title={t('exits.helpTitle')} module="focus">
          <p className="text-fg">{t('exits.helpBody')}</p>
          <ol className="mb-4 mt-4 flex flex-col gap-3">
            {(['a', 'b', 'c', 'd', 'e'] as const).map((k, i) => (
              <li key={k} className="flex gap-3 text-fg">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent font-bold text-white">{i + 1}</span>
                <span className="pt-1">{t(`exits.steps.${k}`)}</span>
              </li>
            ))}
          </ol>
        </Dialog>
      )}
    </>
  );
}
/** Estrelas esticadas, como na velocidade da luz: tudo aponta para o centro, onde está o tempo. */
export function Hyperspace() {
  return (
    <svg viewBox="-100 -100 200 200" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
      {Array.from({ length: 44 }, (_, i) => {
        const a = i * 2.39996;
        const r = 44 + ((i * 37) % 46);
        const l = 10 + ((i * 23) % 34);
        return <line key={i} x1={Math.cos(a) * r} y1={Math.sin(a) * r} x2={Math.cos(a) * (r + l)} y2={Math.sin(a) * (r + l)} stroke={i % 5 ? '#B9C6FF' : '#fff'} strokeOpacity={0.22 + (i % 4) * 0.12} strokeWidth={0.5 + (i % 3) * 0.4} strokeLinecap="round" />;
      })}
    </svg>
  );
}
