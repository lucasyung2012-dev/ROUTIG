import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Play, Plus, Shuffle, Sprout, Trophy } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { loadMissions, swapMission } from '@/data/historyRepo';
import { changePlan, loadPlan } from '@/data/myParkRepo';
import { addDays, diffDays, startOfWeek, type DateKey } from '@/domain/dates';
import { canFinish, type Mission } from '@/domain/missions';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';
import { useToast } from '@/ui/toast';
import { useQuickAdd } from '@/features/quick/QuickAdd';
import { Confetti } from './Celebrate';
import { lookFor, paint } from './routeLook';

export function useMissionText() {
  const { t } = useSettings();
  return (m: Mission) => t(`missions.kinds.${m.kind}`, { name: m.name, count: m.target });
}

/** A muda a mais de quem completa todas. */
const BONUS = 'all';

/** Missões da semana, feitas do que a pessoa já colocou no app. Cada uma completa dá uma muda para o parque, uma vez só. */
export function Missions({ today, onStart }: { today: DateKey; onStart: (m: Mission) => void }) {
  const { t, settings } = useSettings();
  const text = useMissionText();
  const quick = useQuickAdd();
  const toast = useToast();
  const list = useLiveQuery(() => loadMissions(today, settings.weekStartsOn), [today, settings.weekStartsOn]);
  const week = startOfWeek(today, settings.weekStartsOn);
  const [fresh, setFresh] = useState<string[]>([]);
  const first = useRef(true);
  const say = useRef((_all: boolean) => {});
  say.current = (all) => toast.show(t(all ? 'missions.wonAll' : 'missions.won'), 'success');
  useEffect(() => {
    if (!list) return;
    const opening = first.current;
    first.current = false;
    const done = list.filter((m) => m.done >= m.target).map((m) => m.id);
    if (!done.length) return;
    if (list.length > 1 && done.length === list.length) done.push(BONUS);
    let alive = true;
    let timer = 0;
    void loadPlan()
      .then(async (p) => {
        const news = done.filter((id) => !p.wins.includes(`${week}|${id}`));
        if (!news.length) return;
        await changePlan((x) => ({ ...x, wins: [...new Set([...x.wins, ...news.map((id) => `${week}|${id}`)])] }));
        // Só comemora o que se completa com a tela aberta.
        if (!alive || opening) return;
        setFresh(news);
        timer = window.setTimeout(() => {
          playSfx('finish');
          say.current(news.includes(BONUS));
        }, 900);
        window.setTimeout(() => alive && setFresh([]), 2600);
      })
      .catch(() => {
        /* tenta de novo na próxima mudança */
      });
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [list, week]);
  if (!list?.length) return null;
  const doneCount = list.filter((m) => m.done >= m.target).length;
  const all = doneCount === list.length;
  const days = diffDays(addDays(week, 6), today) + 1;
  // A próxima: a que está mais perto do fim entre as que dá para fazer agora.
  const next = list.filter((m) => m.done < m.target && !m.today && m.kind !== 'days' && canFinish(m, days)).sort((a, b) => b.done / b.target - a.done / a.target)[0];
  const rows = next ? [next, ...list.filter((m) => m !== next)] : list;
  const pace = (m: Mission) => {
    const left = m.target - m.done;
    const per = Math.ceil(left / days);
    if (!canFinish(m, days)) return t('missions.nextWeek');
    if (days === 1) return m.kind === 'days' ? '' : t('missions.now', { count: left });
    return m.today ? t('missions.tomorrow') : m.kind === 'days' ? '' : per > 1 || left === days ? t('missions.perDay', { count: per }) : t('missions.easy');
  };
  const swap = async (m: Mission) => {
    playSfx('tap');
    if (!(await swapMission(m.id.slice(5), today, settings.weekStartsOn).catch(() => false))) toast.show(t('missions.noSwap'), 'info');
  };
  return (
    <section className="mt-4" aria-labelledby="missions-title">
      <div className={cn('relative flex items-center gap-4 rounded-t-[2rem] p-5 text-white', all ? 'on-grid bg-[#CA3F68]' : 'on-grid bg-[#A045D8]')}>
        {fresh.length > 0 && (
          <span className="absolute left-1/2 top-1/2">
            <Confetti count={34} reach={200} />
          </span>
        )}
        <span className={cn('flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20', all && 'animate-hop')}>
          <Trophy className="h-7 w-7" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="missions-title" className="text-xl font-bold leading-tight tracking-tight">
            {t(all ? 'missions.allDone' : 'missions.title')}
          </h2>
          <p className="text-sm">
            {t('missions.count', { done: doneCount, total: list.length })} · {t('missions.daysLeft', { count: days })}
          </p>
          <span className="mt-2 flex gap-1.5" aria-hidden>
            {list.map((m, i) => (
              <span key={m.id} className={cn('h-2 flex-1 rounded-full transition-colors duration-700', i < doneCount ? 'bg-[#FFC24B]' : 'bg-white/25')} />
            ))}
          </span>
        </div>
      </div>
      <ul className="flex flex-col divide-y divide-line/60 rounded-b-[2rem] bg-surface px-4 shadow-soft ring-1 ring-line/70">
        {rows.map((m) => {
          const ok = m.done >= m.target;
          const canGo = !ok && !m.today && m.kind !== 'days' && canFinish(m, days);
          return (
            <li key={m.id} className={cn('flex flex-wrap items-center gap-x-3.5 gap-y-3 py-3.5', m === next && '-mx-4 bg-accent/10 px-4 py-5', fresh.includes(m.id) && 'animate-pop')}>
              {m === next && <span className="-mb-1 w-full text-sm font-bold text-accent">{t('missions.next')}</span>}
              <Ring mission={m} />
              <span className="min-w-0 flex-1">
                <span className={cn('line-clamp-3 font-semibold leading-snug', m === next && 'text-lg', ok ? 'text-muted' : 'text-fg')}>{text(m)}</span>
                <span className="mt-0.5 block text-sm text-muted" aria-label={t('missions.of', { done: m.done, total: m.target })}>
                  {ok ? t('missions.complete') : [t('missions.left', { count: m.target - m.done }), pace(m)].filter(Boolean).join(' · ')}
                </span>
              </span>
              {m === next ? null : canGo ? (
                <button type="button" onClick={() => onStart(m)} aria-label={t('missions.goLabel', { name: text(m) })} className="flex h-11 shrink-0 items-center gap-1.5 rounded-2xl bg-accent px-4 text-sm font-bold text-white transition active:scale-90">
                  <Play className="h-4 w-4 fill-current" aria-hidden />
                  {t('missions.go')}
                </button>
              ) : m.today && !ok ? (
                <span className="flex h-11 shrink-0 items-center gap-1.5 rounded-2xl bg-success/15 px-3.5 text-sm font-bold text-success">
                  <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
                  {t('missions.today')}
                </span>
              ) : (
                <span className={cn('flex h-10 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-bold', ok ? 'bg-success/15 text-success' : 'bg-surface-2 text-muted')} aria-hidden>
                  +1
                  <Sprout className="h-4 w-4" />
                </span>
              )}
              {m === next && (
                <span className="flex w-full gap-2">
                  <button type="button" onClick={() => onStart(m)} aria-label={t('missions.goLabel', { name: text(m) })} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-accent text-base font-bold text-white transition active:scale-95">
                    <Play className="h-4 w-4 fill-current" aria-hidden />
                    {t('missions.go')}
                  </button>
                  {m.id.startsWith('goal:') && (
                    <button type="button" onClick={() => void swap(m)} aria-label={t('missions.swapLabel', { name: text(m) })} className="flex min-h-12 items-center gap-2 rounded-2xl bg-surface px-4 font-semibold text-fg ring-1 ring-inset ring-line transition active:scale-95">
                      <Shuffle className="h-4 w-4" aria-hidden />
                      {t('missions.swap')}
                    </button>
                  )}
                </span>
              )}
            </li>
          );
        })}
        <li className="py-3.5">
          {list.length === 1 ? (
            <button type="button" onClick={() => quick.open('goal')} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 border-dashed border-line p-3 text-left transition active:scale-[0.98]">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent text-white">
                <Plus className="h-5 w-5" aria-hidden />
              </span>
              <span className="font-semibold leading-snug text-fg">{t('missions.more')}</span>
            </button>
          ) : (
            <p className="flex items-center gap-2 text-sm font-medium text-muted">
              <Sprout className="h-5 w-5 shrink-0 text-success" aria-hidden />
              {t('missions.prize')}
            </p>
          )}
        </li>
      </ul>
    </section>
  );
}

const R = 25;
/** O desenho do assunto com o anel do progresso em volta, partido em pedaços quando são poucos. */
function Ring({ mission: m }: { mission: Mission }) {
  const look = lookFor(m.name, m.icon);
  const { icon: Icon, from } = look;
  const ok = m.done >= m.target;
  const gap = m.target > 1 && m.target <= 10 ? 0.035 : 0;
  const parts = m.target <= 10 ? m.target : 1;
  return (
    <span className="relative flex h-[3.75rem] w-[3.75rem] shrink-0 items-center justify-center" aria-hidden>
      <svg viewBox="0 0 60 60" className="absolute inset-0 -rotate-90">
        {Array.from({ length: parts }, (_, i) => {
          const share = parts === 1 ? Math.min(1, m.done / m.target) : i < m.done ? 1 : 0;
          const len = 1 / parts - gap;
          const at = i / parts + gap / 2;
          return (
            <g key={i} fill="none" strokeWidth="5">
              <circle cx="30" cy="30" r={R} pathLength={1} stroke="rgb(var(--surface-3))" strokeDasharray={`${len} ${1 - len}`} strokeDashoffset={-at} />
              {share > 0 && <circle cx="30" cy="30" r={R} pathLength={1} stroke={from} strokeDasharray={`${len * share} ${1 - len * share}`} strokeDashoffset={-at} className="transition-[stroke-dasharray] duration-700" />}
            </g>
          );
        })}
      </svg>
      <span style={paint(look)} className="flex h-10 w-10 items-center justify-center rounded-full text-white">
        {ok ? <Check className="h-5 w-5 animate-pop" strokeWidth={3} /> : <Icon className="h-5 w-5" />}
      </span>
    </span>
  );
}
