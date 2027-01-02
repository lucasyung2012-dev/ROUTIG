import { OnToday } from '@/features/now/OnToday';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { CircleCheck, Dumbbell, PenLine, Play, Plus, Trash2, Trophy } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { loadLive, loadPlans, newPlan, savePlan, savePlans, startWorkout } from '@/data/gymRepo';
import { formatDateKey, todayKey } from '@/domain/dates';
import { exerciseLine, exerciseStats, formatKg, nextPlan, parsePlan, planMissed, repsText, templatePlans, type ExerciseStat, type GymPlan } from '@/domain/gym';
import { newId } from '@/domain/ids';
import type { Sport, SportActivity } from '@/domain/sports';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Field, Input, Textarea } from '@/ui/Field';
import { useToast } from '@/ui/toast';
import { useLock } from '@/ui/inFlight';
import { Weeks } from '../Weeks';
import { setLines, setsText } from './gymUi';

/** A academia por dentro: a ficha da vez, as outras fichas, as cargas e os últimos treinos. */
export function GymPanel({ sport, acts, onOpen }: { sport: Sport; acts: SportActivity[]; onOpen: (a: SportActivity) => void }) {
  const { t, settings } = useSettings();
  const navigate = useNavigate();
  const d = useLiveQuery(async () => ({ plans: await loadPlans(), live: await loadLive() }), []);
  const [editing, setEditing] = useState<GymPlan | 'new' | null>(null);
  const [, lock] = useLock();
  const takeTemplate = lock(() => savePlans(templatePlans(() => newId('gym'))));
  const [stat, setStat] = useState<ExerciseStat | null>(null);
  if (!d) return null;
  const { plans, live } = d;
  const next = nextPlan(plans, acts);
  const stats = exerciseStats(acts);
  const day = (x: string) => formatDateKey(x, settings.locale, { weekday: 'short', day: 'numeric', month: 'short' });
  const go = (id?: string) => {
    playSfx('start');
    void startWorkout(id).then((w) => w && navigate('/sports/gym'));
  };
  const hero = live ?? next;
  const did = live ? undefined : acts.find((a) => a.date === todayKey() && plans.some((p) => p.id === a.planId));
  return (
    <div className="flex flex-col gap-6">
      {hero ? (
        <section className="flex flex-col gap-4 on-grid rounded-3xl p-5 text-white" style={{ backgroundColor: '#0D6B4B' }}>
          <div>
            {did && (
              <p className="mb-3 flex items-center gap-2 font-semibold">
                <CircleCheck className="h-5 w-5 shrink-0" aria-hidden />
                {t('gym.didToday', { name: did.title || plans.find((p) => p.id === did.planId)!.name })}
              </p>
            )}
            <p className="text-sm font-semibold">{t(live ? 'gym.going' : did ? 'gym.next' : 'gym.today')}</p>
            <h2 className="text-2xl font-bold leading-tight">{hero.name}</h2>
          </div>
          <ul className="flex flex-col gap-1.5 rounded-2xl bg-black/20 p-4">
            {(live ? live.items.map((e) => ({ name: e.name, text: setsText(e.sets, settings.locale) })) : next!.exercises.map((e) => {
              const last = stats.find((s) => s.name.toLowerCase() === e.name.toLowerCase())?.days.at(-1)?.sets;
              return { name: e.name, text: last ? setsText(last, settings.locale) : setsText(Array.from({ length: e.sets }, () => e), settings.locale) };
            })).map((e, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span className="min-w-0 font-semibold">{e.name}</span>
                <span className="shrink-0 text-right tabular">{e.text}</span>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => go(live ? undefined : next!.id)} className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-white text-lg font-bold text-[#0D6B4B] transition active:scale-95">
            <Play className="h-5 w-5 fill-current" aria-hidden />
            {t(live ? 'gym.resume' : did ? 'gym.startNow' : 'gym.start')}
          </button>
          {!live && !did && <OnToday tone="white" className="w-full justify-center" thing={{ title: t('onToday.workout', { name: next!.name }), module: 'sports' }} />}
        </section>
      ) : (
        <section className="flex flex-col gap-3 on-grid rounded-3xl p-5 text-white" style={{ backgroundColor: '#0D6B4B' }}>
          <Dumbbell className="h-8 w-8" aria-hidden />
          <h2 className="text-2xl font-bold">{t('gym.setupTitle')}</h2>
          <p>{t('gym.setup')}</p>
          <button type="button" onClick={() => (playSfx('added'), void takeTemplate())} className="h-14 rounded-2xl bg-white text-lg font-bold text-[#0D6B4B] active:scale-95">
            {t('gym.template')}
          </button>
          <button type="button" onClick={() => setEditing('new')} className="h-14 rounded-2xl bg-black/25 text-lg font-bold active:scale-95">
            {t('gym.mine')}
          </button>
          <p className="text-sm">{t('gym.templateNote')}</p>
        </section>
      )}

      <Weeks acts={acts} color={sport.color} />

      {plans.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold text-fg">{t('gym.plans')}</h2>
          <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {plans.map((p) => {
              const last = acts.find((a) => a.planId === p.id);
              return (
                <li key={p.id} className="flex items-center gap-1 rounded-2xl bg-surface p-2 pl-4 shadow-soft ring-1 ring-line/70">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-fg">{p.name}</span>
                    <span className="block text-sm text-muted">{[t('gym.exercises', { count: p.exercises.length }), last ? t('gym.lastDone', { date: day(last.date) }) : t('gym.neverDone')].join(' · ')}</span>
                  </span>
                  <button type="button" aria-label={`${t('gym.editPlan')}: ${p.name}`} onClick={() => setEditing(p)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted active:scale-90">
                    <PenLine className="h-5 w-5" aria-hidden />
                  </button>
                  <button type="button" aria-label={`${t('gym.start')}: ${p.name}`} onClick={() => go(p.id)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent active:scale-90">
                    <Play className="h-5 w-5 fill-current" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
          <Button variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setEditing('new')}>
            {t('gym.newPlan')}
          </Button>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-fg">{t('gym.loads')}</h2>
        {stats.length === 0 ? (
          <p className="rounded-2xl bg-surface-2 p-4 text-sm text-muted">{t('gym.loadsEmpty')}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {stats.map((s) => (
              <li key={s.key}>
                <button type="button" onClick={() => setStat(s)} className="flex w-full items-center gap-3 rounded-2xl bg-surface p-4 text-left shadow-soft ring-1 ring-line/70 transition active:scale-[0.98]">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-fg">{s.name}</span>
                    <span className="flex items-center gap-1 text-sm text-muted">
                      <Trophy className="h-4 w-4 shrink-0 text-warning" aria-hidden />
                      {top(s, settings.locale, t)}
                    </span>
                  </span>
                  <Bars stat={s} color={sport.color} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {acts.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold text-fg">{t('gym.recent')}</h2>
          <ul className="flex flex-col gap-2.5">
            {acts.slice(0, 5).map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => onOpen(a)} className="flex w-full flex-col gap-1 rounded-2xl bg-surface p-4 text-left shadow-soft ring-1 ring-line/70 active:scale-[0.98]">
                  <span className="flex w-full items-baseline gap-2">
                    <span className="min-w-0 flex-1 font-semibold text-fg">{a.title || t('sports.types.training')}</span>
                    <span className="shrink-0 text-sm text-muted">{[day(a.date), a.durationMin ? `${a.durationMin} min` : ''].filter(Boolean).join(' · ')}</span>
                  </span>
                  {setLines(a.sets ?? [], settings.locale).map((l) => (
                    <span key={l} className="text-sm text-muted">{l}</span>
                  ))}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {editing && <PlanDialog plan={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {stat && (
        <Dialog open onClose={() => setStat(null)} closeLabel={t('common.close')} title={stat.name}>
          <div className="flex flex-col gap-5">
            <p className="flex items-center gap-2 rounded-2xl bg-warning/10 p-4 text-lg font-bold text-fg">
              <Trophy className="h-6 w-6 text-warning" aria-hidden />
              <span className="flex-1">{top(stat, settings.locale, t)}</span>
              <span className="text-sm font-semibold text-muted">{day(stat.best.date)}</span>
            </p>
            {stat.days.length > 1 && <Bars stat={stat} color={sport.color} big />}
            <ul className="flex flex-col divide-y divide-line">
              {[...stat.days].reverse().slice(0, 12).map((x, i) => (
                <li key={i} className="flex justify-between gap-3 py-2.5">
                  <span className="text-muted">{day(x.date)}</span>
                  <span className="text-right font-semibold tabular text-fg">{setsText(x.sets, settings.locale)}</span>
                </li>
              ))}
            </ul>
          </div>
        </Dialog>
      )}
    </div>
  );
}

const top = (s: ExerciseStat, locale: string, t: ReturnType<typeof useSettings>['t']) => [s.best.kg ? `${formatKg(s.best.kg, locale)} kg` : '', s.best.unit ? repsText(s.best, locale) : t('gym.reps', { count: s.best.reps })].filter(Boolean).join(' × ');

/** Uma barra por treino: a melhor carga (ou as repetições, quando não tem carga). O recorde fica cheio. */
function Bars({ stat, color, big }: { stat: ExerciseStat; color: string; big?: boolean }) {
  const { t, settings } = useSettings();
  const days = stat.days.slice(-(big ? 10 : 7));
  const heavy = days.some((d) => d.top.kg);
  const of = (d: (typeof days)[number]) => (heavy ? (d.top.kg ?? 0) : d.top.reps);
  const max = Math.max(1, ...days.map(of));
  const best = days.map(of).lastIndexOf(max);
  return (
    <span role="img" aria-label={t('gym.chart', { name: stat.name, count: days.length })} className={big ? 'flex h-40 items-end gap-2' : 'flex h-11 shrink-0 items-end gap-0.5'}>
      {days.map((d, i) => (
        <span key={i} className={big ? 'flex h-full min-w-0 max-w-14 flex-1 flex-col items-center justify-end gap-1' : 'flex h-full items-end'}>
          {big && <span className="text-xs font-semibold tabular text-fg">{formatKg(of(d), settings.locale)}</span>}
          <span className={big ? 'w-full rounded-t' : 'w-2 rounded-t-sm'} style={{ height: `${Math.max(8, (of(d) / max) * (big ? 72 : 100))}%`, background: color, opacity: i === best ? 1 : 0.45 }} />
          {big && <span className="w-full truncate text-center text-[0.6875rem] text-muted">{formatDateKey(d.date, settings.locale, { day: 'numeric', month: 'numeric' })}</span>}
        </span>
      ))}
    </span>
  );
}

/** A ficha se escreve como no papel: um exercício por linha. */
function PlanDialog({ plan, onClose }: { plan: GymPlan | null; onClose: () => void }) {
  const { t, settings } = useSettings();
  const [busy, lock] = useLock();
  const toast = useToast();
  const [name, setName] = useState(plan?.name ?? '');
  const [text, setText] = useState(() => plan?.exercises.map((e) => exerciseLine(e, settings.locale)).join('\n') ?? '');
  const list = parsePlan(text);
  const missed = planMissed(text);
  const save = lock(async () => {
    const letter = String.fromCharCode(65 + (await loadPlans()).length);
    const p = newPlan(name.trim() || plan?.name || letter, list);
    await savePlan(plan ? { ...p, id: plan.id } : p);
    playSfx('added');
    onClose();
  });
  const remove = lock(async () => {
    const all = await loadPlans();
    await savePlans(all.filter((p) => p.id !== plan!.id));
    toast.show(t('gym.removed'), 'success', { label: t('notes.undo'), run: () => void savePlans(all) });
    onClose();
  });
  return (
    <Dialog
      open
      form
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t(plan ? 'gym.editPlan' : 'gym.newPlan')}
      footer={
        <Button loading={busy} variant="primary" disabled={!list.length} onClick={() => void save()}>
          {t('gym.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t('gym.planName')}>{(id) => <Input id={id} value={name} maxLength={60} placeholder={t('gym.planNamePh')} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label={t('gym.planText')} hint={t('gym.planHint')}>{(id, d) => <Textarea id={id} aria-describedby={d} rows={8} value={text} maxLength={3000} placeholder={t('gym.planTextPh')} onChange={(e) => setText(e.target.value)} />}</Field>
        {list.length > 0 && (
          <div className="flex flex-col gap-1 rounded-2xl bg-surface-2 p-4 text-sm">
            <p className="font-semibold text-success">{t('gym.read', { count: list.length })}</p>
            {list.map((e, i) => (
              <p key={i} className="flex justify-between gap-3">
                <span className="text-fg">{e.name}</span>
                <span className="shrink-0 tabular text-muted">{setsText(Array.from({ length: e.sets }, () => e), settings.locale)}</span>
              </p>
            ))}
          </div>
        )}
        {missed.length > 0 && (
          <div role="status" className="flex flex-col gap-1 rounded-2xl bg-surface-2 p-4 text-sm">
            <p className="font-semibold text-danger">{t('gym.missed')}</p>
            {missed.map((l, i) => (
              <p key={i} className="text-fg">{l}</p>
            ))}
          </div>
        )}
        {plan && (
          <Button loading={busy} variant="ghost" className="w-fit text-danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => void remove()}>
            {t('gym.remove')}
          </Button>
        )}
      </div>
    </Dialog>
  );
}
