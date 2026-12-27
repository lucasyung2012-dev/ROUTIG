import { useEffect, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarClock, Hourglass, Moon, RotateCcw, Undo2 } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { undoPlan } from '@/data/planRepo';
import { loadPlan, type DayPlan } from '@/data/planStore';
import type { SpareGoal } from '@/data/routeRepo';
import { forgetMoves, updateTask } from '@/data/tasksRepo';
import { addDays, diffDays, startOfWeek, type DateKey } from '@/domain/dates';
import { fromMinutes } from '@/domain/events';
import { passed } from '@/domain/shift';
import { kindOfDay } from '@/data/knownDayRepo';
import { loadRouteDay } from '@/data/routeRepo';
import { kindName } from '@/features/plan/KnownAsk';
import { isSleep } from '@/domain/night';
import { behind, fitsNow } from '@/domain/planDay';
import { longTime, shortName, type Stop } from '@/domain/route';
import { cn } from '@/ui/cn';
import { useToast } from '@/ui/toast';

const chipBase = 'flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-semibold leading-tight transition active:scale-95';
const chip = `${chipBase} bg-surface-3 text-fg`;

/** O que o app faz pelo dia, uma coisa de cada vez: refazer, usar o tempo livre, destravar o que é adiado ou montar. */
export function PlanCards({ today, stops, spare, plan, running, free, titleOf, onPlan, onStart, onEdit, onStuck }: { /** Qual tarefa parada está no cartão agora. */ onStuck?: (key: string | null) => void; today: DateKey; stops: Stop[]; spare: SpareGoal[]; plan: DayPlan | null; running: boolean; /** "Tenho 40 minutos livres", dito no "+". */ free: number; titleOf: (s: Stop) => string; onPlan: (date: DateKey) => void; onStart: (s: Stop) => void; onEdit: (s: Stop) => void }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const tomorrow = addDays(today, 1);
  const next = useLiveQuery(() => loadPlan(tomorrow), [tomorrow]);
  const kind = useLiveQuery(async () => kindOfDay(await loadRouteDay(tomorrow, today, settings.weekStartsOn)), [tomorrow, today, settings.weekStartsOn]);
  const d = new Date();
  const now = d.getHours() * 60 + d.getMinutes();
  const open = stops.filter((s) => !s.done && !isSleep(s.title));
  const ids = open.flatMap((s) => (s.source === 'task' ? [s.refId] : []));
  const stuck = useLiveQuery(async () => {
    const list = (await getDb().tasks.bulkGet(ids)).flatMap((x) => (x && !x.recurrence && x.dueDate ? [{ id: x.id, moved: x.moved ?? 0, late: Math.max(0, diffDays(today, x.dueDate)) }] : []));
    return list.filter((x) => x.moved >= 3 || x.late >= 4).sort((a, b) => b.moved - a.moved || b.late - a.late)[0] ?? null;
  }, [ids.join(), today]);
  if (running) return null;

  if (!free && plan && behind(stops, now)) return <Card icon={<RotateCcw className="h-6 w-6" aria-hidden />} title={t('plan.redo')} sub={t('plan.redoSub')} onClick={() => onPlan(today)} strong />;

  // Tempo sobrando antes de um compromisso de verdade.
  const ahead = open.filter((s) => s.at !== null && s.at > now && s.at < 1440).sort((a, b) => a.at! - b.at!)[0];
  const gap = ahead && !ahead.planned && !open.some((s) => s.at !== null && s.at <= now && s.at + s.minutes > now) ? ahead.at! - now : 0;
  const idle = [
    ...open.filter((s) => (s.at === null || (free && s.planned)) && s.source !== 'event').map((s) => ({ stop: s, minutes: s.minutes, split: s.source === 'goal', weight: s.source === 'study' ? 6 : s.source === 'task' ? 3 : 2 })),
    ...spare.filter((g) => !g.doneToday).map((g) => ({ stop: { key: `goal:${g.id}`, source: 'goal', refId: g.id, title: g.name, from: '', icon: g.icon, minutes: g.minutes, at: null, approx: false, done: false, short: false } as Stop, minutes: g.minutes, split: true, weight: 1 })),
  ];
  const asked = free ? fitsNow(free + 5, idle) : null;
  if (asked) return <Card icon={<Hourglass className="h-6 w-6" aria-hidden />} title={t('plan.gap', { time: longTime(free) })} sub={t('plan.freeFor', { what: `${lower(titleOf(asked.stop))} (${longTime(asked.minutes)})` })} action={t('plan.gapGo')} onClick={() => onStart({ ...asked.stop, minutes: asked.minutes, short: asked.stop.short || asked.minutes < asked.stop.minutes })} />;
  const fit = gap >= 15 && gap <= 100 ? fitsNow(gap, idle) : null;
  if (fit && ahead)
    return (
      <Card
        icon={<Hourglass className="h-6 w-6" aria-hidden />}
        title={t('plan.gap', { time: longTime(gap) })}
        sub={t('plan.gapUntil', { title: titleOf(ahead), at: fromMinutes(ahead.at!), what: `${lower(titleOf(fit.stop))} (${longTime(fit.minutes)})` })}
        action={t('plan.gapGo')}
        onClick={() => onStart({ ...fit.stop, minutes: fit.minutes, short: fit.stop.short || fit.minutes < fit.stop.minutes })}
      />
    );

  // De noite, perguntar do amanhã vem antes do resto.
  if (now >= 19 * 60 && next === null) return <Card icon={<Moon className="h-6 w-6" aria-hidden />} title={t('plan.tomorrow')} sub={kind ? t('knownDay.card', { kind: kindName(kind, t) }) : t('plan.tomorrowSub')} onClick={() => onPlan(tomorrow)} />;

  const it = stuck ? open.find((s) => s.source === 'task' && s.refId === stuck.id) : undefined;
  if (stuck && it) {
    const decide = async (dueDate: DateKey | null, said: 'plan.stuckMoved' | 'plan.stuckDropped') => {
      const was = await getDb().tasks.get(stuck.id);
      await updateTask(stuck.id, dueDate ? { dueDate } : { dueDate: null, dueTime: null });
      await forgetMoves(stuck.id);
      toast.show(t(said), 'success', { label: t('today.undo'), run: () => void updateTask(stuck.id, { dueDate: was?.dueDate ?? null, dueTime: was?.dueTime ?? null }) });
    };
    return (
      <section className="mt-4 animate-fade-up rounded-3xl bg-surface-2 p-4" aria-label={titleOf(it)}>
        <Shown stop={it.key} tell={onStuck} />
        <p className="text-lg font-bold leading-tight text-fg">{titleOf(it)}</p>
        <p className="text-sm text-muted">{stuck.moved >= 3 ? t('plan.stuck', { count: stuck.moved }) : t('plan.stuckLate', { count: stuck.late })}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" className={cn(chipBase, 'bg-accent text-white')} onClick={() => onStart({ ...it, minutes: 10 })}>
            {t('plan.stuckTen')}
          </button>
          <button type="button" className={chip} onClick={() => void forgetMoves(stuck.id).then(() => onEdit(it))}>
            {t('plan.stuckSplit')}
          </button>
          <button type="button" className={chip} onClick={() => void decide(addDays(startOfWeek(today, settings.weekStartsOn), 7), 'plan.stuckMoved')}>
            {t('plan.stuckWeek')}
          </button>
          <button type="button" className={chip} onClick={() => void decide(null, 'plan.stuckDropped')}>
            {t('plan.stuckDrop')}
          </button>
        </div>
      </section>
    );
  }

  const loose = open.filter((s) => s.at === null).length;
  if (!plan && now < 21 * 60 && loose >= 2) return <Card icon={<CalendarClock className="h-6 w-6" aria-hidden />} title={t('plan.make')} sub={t('plan.makeSub', { count: open.filter((s) => !passed(s, now)).length })} onClick={() => onPlan(today)} strong />;
  return null;
}

/** O que já foi montado, sempre com como mudar e como voltar atrás. */
export function PlanBack({ today, plan, onPlan }: { today: DateKey; plan: DayPlan | null; onPlan: (date: DateKey) => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const tomorrow = addDays(today, 1);
  const next = useLiveQuery(() => loadPlan(tomorrow), [tomorrow]);
  const d = new Date();
  const now = d.getHours() * 60 + d.getMinutes();
  const undo = async (date: DateKey) => {
    try {
      const redo = await undoPlan(date);
      toast.show(t('plan.undone'), 'success', { label: t('plan.redoIt'), run: () => void redo().catch(() => toast.show(t('today.failed'), 'error')) });
    } catch {
      toast.show(t('today.failed'), 'error');
    }
  };
  const row = (date: DateKey, title: string, sub: string) => (
    <section key={date} aria-label={title} className="mt-3 rounded-3xl bg-surface-2 p-4">
      <p className="font-bold leading-tight text-fg">{title}</p>
      {sub && <p className="text-sm text-muted">{sub}</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" className={chip} onClick={() => onPlan(date)}>
          {t('plan.change')}
        </button>
        <button type="button" className={cn(chip, 'gap-2')} onClick={() => void undo(date)}>
          <Undo2 className="h-4 w-4 shrink-0" aria-hidden />
          {t('plan.undo')}
        </button>
      </div>
    </section>
  );
  return (
    <>
      {plan && row(today, t('plan.isMade'), plan.treat && plan.treat.at + plan.treat.minutes > now ? t('plan.treatAt', { time: fromMinutes(plan.treat.at), length: longTime(plan.treat.minutes) }) : '')}
      {next && row(tomorrow, t('plan.isReady'), '')}
    </>
  );
}

const lower = (s: string) => {
  const x = shortName(s);
  // Nome próprio ("Hunger Games") fica como está; verbo no começo vira minúscula.
  return /^\S+[aeiou]r\b/i.test(x) ? x.charAt(0).toLowerCase() + x.slice(1) : x;
};

function Card({ icon, title, sub, action, strong, onClick }: { icon: ReactNode; title: string; sub: string; action?: string; strong?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn('mt-4 flex w-full animate-fade-up items-center gap-4 rounded-3xl p-4 text-left transition active:scale-[0.98]', strong ? 'on-grid bg-[#6542E0] text-white' : 'bg-surface-2 text-fg')}>
      <span className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl', strong ? 'bg-white/15' : 'bg-accent text-white')}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-bold leading-tight">{title}</span>
        <span className={cn('block text-sm', !strong && 'text-muted')}>{sub}</span>
        {action && <span className="mt-1 block text-sm font-bold text-accent">{action}</span>}
      </span>
    </button>
  );
}

/** Conta para a rota qual tarefa está neste cartão, enquanto ele estiver na tela. */
function Shown({ stop, tell }: { stop: string; tell?: (key: string | null) => void }) {
  useEffect(() => {
    tell?.(stop);
    return () => tell?.(null);
  }, [stop, tell]);
  return null;
}
