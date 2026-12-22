import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Plus } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { loadMissions } from '@/data/historyRepo';
import { startOfWeek, type DateKey } from '@/domain/dates';
import type { Mission } from '@/domain/missions';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';
import { useQuickAdd } from '@/features/quick/QuickAdd';
import { Confetti } from './Celebrate';
import { ROUTE_LOOK, lookStyle } from './routeLook';

const KEY = 'routig.missions.done';

export function useMissionText() {
  const { t } = useSettings();
  return (m: Mission) => t(`missions.kinds.${m.kind}`, { name: m.name, count: m.target });
}

/** Missões da semana, feitas do que a pessoa já colocou no app. Completar uma solta confete, uma vez só. */
export function Missions({ today }: { today: DateKey }) {
  const { t, settings } = useSettings();
  const text = useMissionText();
  const quick = useQuickAdd();
  const list = useLiveQuery(() => loadMissions(today, settings.weekStartsOn), [today, settings.weekStartsOn]);
  const week = startOfWeek(today, settings.weekStartsOn);
  const [fresh, setFresh] = useState<string[]>([]);
  const first = useRef(true);
  useEffect(() => {
    if (!list) return;
    const done = list.filter((m) => m.done >= m.target).map((m) => m.id);
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { week: string; ids: string[] } | null;
      const known = saved?.week === week ? saved.ids : [];
      const news = done.filter((id) => !known.includes(id));
      // Só comemora o que se completa com a tela aberta.
      if (news.length && !first.current) {
        setFresh(news);
        window.setTimeout(() => playSfx('finish'), 900);
        window.setTimeout(() => setFresh([]), 2600);
      }
      if (news.length || saved?.week !== week) localStorage.setItem(KEY, JSON.stringify({ week, ids: [...new Set([...known, ...done])] }));
    } catch {
      /* sem armazenamento: só não comemora */
    }
    first.current = false;
  }, [list, week]);
  if (!list?.length) return null;
  const doneCount = list.filter((m) => m.done >= m.target).length;
  return (
    <section className="mt-6" aria-labelledby="missions-title">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="missions-title" className="text-xl font-bold tracking-tight text-fg">
          {t('missions.title')}
        </h2>
        <span className="text-sm font-medium text-muted">{t('missions.count', { done: doneCount, total: list.length })}</span>
      </div>
      <ul className="mt-3 flex flex-col gap-2.5">
        {list.map((m) => {
          const ok = m.done >= m.target;
          const Icon = ROUTE_LOOK[m.icon].icon;
          return (
            <li key={m.id} className={cn('relative flex items-center gap-3 rounded-2xl bg-surface p-3 shadow-soft ring-1 ring-line/70', fresh.includes(m.id) && 'animate-pop')}>
              {fresh.includes(m.id) && <Confetti />}
              <span style={lookStyle(m.icon)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white" aria-hidden>
                {ok ? <Check className="h-6 w-6" strokeWidth={3} /> : <Icon className="h-5 w-5" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn('line-clamp-2 font-semibold leading-snug', ok ? 'text-muted' : 'text-fg')}>{text(m)}</span>
                <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                  <span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${(m.done / m.target) * 100}%`, ...lookStyle(m.icon) }} />
                </span>
              </span>
              <span className="shrink-0 text-sm font-bold tabular text-fg">{t('missions.of', { done: m.done, total: m.target })}</span>
            </li>
          );
        })}
      </ul>
      {list.length === 1 && (
        <button type="button" onClick={() => quick.open('goal')} className="mt-2.5 flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 border-dashed border-line p-3 text-left transition active:scale-[0.98]">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent text-white">
            <Plus className="h-5 w-5" aria-hidden />
          </span>
          <span className="font-semibold leading-snug text-fg">{t('missions.more')}</span>
        </button>
      )}
    </section>
  );
}
