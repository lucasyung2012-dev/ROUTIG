import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Dumbbell, Minus, Plus, Trophy, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { ensureGym, finishWorkout, gymActs, loadLive, saveLive, type Finished } from '@/data/gymRepo';
import { doneSets, exerciseStats, exKey, formatKg, parseExercise, repsText, volume, type LiveWorkout } from '@/domain/gym';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { Input } from '@/ui/Field';
import { EmptyState, LoadingState } from '@/ui/States';
import { Surface } from '@/ui/Surface';
import { cn } from '@/ui/cn';
import { useToast } from '@/ui/toast';
import { setsText, Stepper } from './gymUi';

const REST = 90;
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/** Modo treino: um exercício por vez, cada série num toque. Tudo vai sendo guardado; fechar o app não perde nada. */
export function WorkoutPage() {
  const { t, settings } = useSettings();
  const toast = useToast();
  const navigate = useNavigate();
  const [live, setLive] = useState<LiveWorkout | null | undefined>(undefined);
  const [open, setOpen] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [more, setMore] = useState('');
  const [over, setOver] = useState<Finished | null>(null);
  const busy = useRef(false);
  const acts = useLiveQuery(gymActs, []);
  useEffect(() => {
    void loadLive().then(setLive);
    const i = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(i);
  }, []);
  // O descanso acabou sozinho: toca e treme. Pular ou sair não toca.
  const resting = useRef<number | null>(null);
  const until = live?.restUntil ?? null;
  useEffect(() => {
    if (!until) resting.current = null;
    else if (until > now) resting.current = until;
    else if (resting.current === until) {
      resting.current = null;
      playSfx('finish');
      navigator.vibrate?.([200, 100, 200]);
    }
  }, [until, now]);
  const back = async () => navigate(`/sports/${(await ensureGym()).id}`, { replace: true });

  if (live === undefined || !acts) return <LoadingState label={t('common.loading')} lines={5} />;
  if (over) return <Summary done={over} onClose={() => void back()} />;
  if (!live) return <EmptyState icon={<Dumbbell className="h-6 w-6" />} title={t('gym.none')} action={<Button variant="primary" onClick={() => void back()}>{t('modules.sports')}</Button>} />;

  const put = (w: LiveWorkout) => {
    setLive(w);
    void saveLive(w);
  };
  const edit = (i: number, sets: LiveWorkout['items'][number]['sets']) => put({ ...live, items: live.items.map((e, k) => (k === i ? { ...e, sets } : e)) });
  const total = live.items.reduce((n, e) => n + e.sets.length, 0);
  const done = doneSets(live).length;
  const auto = live.items.findIndex((e) => e.sets.some((s) => !s.done));
  const at = open ?? (auto < 0 ? live.items.length - 1 : auto);
  const stats = new Map(exerciseStats(acts).map((e) => [e.key, e]));
  const rest = live.restUntil ? Math.ceil((live.restUntil - now) / 1000) : 0;

  const mark = (i: number, k: number) => {
    const ex = live.items[i]!;
    const on = !ex.sets[k]!.done;
    const sets = ex.sets.map((s, n) => (n === k ? { ...s, done: on } : s));
    const items = live.items.map((e, n) => (n === i ? { ...e, sets } : e));
    playSfx(on ? 'done' : 'tap');
    // Acabou o exercício: passa para o próximo que falta.
    if (on && sets.every((s) => s.done)) setOpen(null);
    put({ ...live, items, restUntil: on && items.some((e) => e.sets.some((s) => !s.done)) ? Date.now() + REST * 1000 : null });
  };
  const change = (i: number, k: number, patch: { reps?: number; kg?: number | null }) =>
    // A carga nova vale também para as próximas séries.
    edit(i, live.items[i]!.sets.map((s, n) => (n === k || (n > k && !s.done && 'kg' in patch) ? { ...s, ...patch } : s)));
  const add = () => {
    const e = parseExercise(more, true);
    if (!e) return;
    put({ ...live, items: [...live.items, { name: e.name, ...(e.unit ? { unit: e.unit } : {}), ...(e.max || e.fail ? { aim: repsText(e, settings.locale) } : {}), sets: Array.from({ length: e.sets }, () => ({ reps: e.reps, kg: e.kg ?? stats.get(exKey(e.name))?.days.at(-1)?.top.kg ?? null, done: false })) }] });
    setOpen(live.items.length);
    setMore('');
  };
  const finish = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const f = await finishWorkout(live);
      if (f) {
        playSfx('finish');
        setOver(f);
      }
    } catch {
      toast.show(t('sports.errors.invalid'), 'error');
    } finally {
      busy.current = false;
    }
  };
  const leave = () => {
    void saveLive(null);
    toast.show(t('gym.left'), 'success', { label: t('notes.undo'), run: () => void saveLive(live).then(() => navigate('/sports/gym')) });
    void back();
  };

  return (
    <div className={cn('mx-auto flex w-full max-w-xl flex-col gap-4', rest > 0 && 'pb-24')}>
      <header className="flex flex-col gap-3 on-grid rounded-3xl p-5 text-white" style={{ backgroundColor: '#0D6B4B' }}>
        <div className="flex items-start gap-3">
          <h1 className="min-w-0 flex-1 text-2xl font-bold leading-tight">{live.name}</h1>
          <span className="tabular text-xl font-bold" role="timer">{clock(Math.max(0, Math.floor((now - new Date(live.startedAt).getTime()) / 1000)))}</span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-black/25" aria-hidden>
          <div className="h-full rounded-full bg-white transition-all duration-500" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
        </div>
        <p className="text-sm font-semibold">{t('gym.progress', { done, total })}</p>
      </header>

      <ol className="flex flex-col gap-3">
        {live.items.map((e, i) => {
          const all = e.sets.every((s) => s.done);
          const last = stats.get(exKey(e.name))?.days.at(-1)?.sets;
          if (i !== at)
            return (
              <li key={i}>
                <button type="button" onClick={() => setOpen(i)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-surface px-4 py-2 text-left shadow-soft ring-1 ring-line/70 transition active:scale-[0.98]">
                  <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold', all ? 'bg-success text-white' : 'bg-surface-3 text-fg')}>{all ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden /> : i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-fg">{e.name}</span>
                    <span className="block text-sm text-muted">{setsText(e.sets.map((s) => ({ ...s, unit: e.unit })), settings.locale)}</span>
                  </span>
                </button>
              </li>
            );
          return (
            <li key={i}>
              <Surface className="flex flex-col gap-3 ring-2 ring-accent">
                <div>
                  <h2 className="text-xl font-bold text-fg">{e.name}</h2>
                  <p className="text-sm text-muted">{last ? t('gym.last', { sets: setsText(last, settings.locale) }) : t('gym.first')}</p>
                  {e.aim && <p className="text-sm font-semibold text-fg">{t('gym.aim', { aim: e.aim })}</p>}
                </div>
                <ul className="flex flex-col gap-2">
                  {e.sets.map((s, k) => (
                    <li key={k} className={cn('flex items-center gap-2', s.done && 'opacity-80')}>
                      <Stepper label={t('gym.kg', { n: k + 1 })} unit="kg" step={2.5} value={s.kg} onChange={(kg) => change(i, k, { kg })} />
                      <Stepper label={t(e.unit ? 'gym.timeOf' : 'gym.repsOf', { n: k + 1 })} step={e.unit === 's' ? 5 : 1} suffix={e.unit ?? 'reps'} value={s.reps} onChange={(r) => change(i, k, { reps: r ?? 1 })} />
                      <button type="button" aria-pressed={s.done} aria-label={t('gym.setDone', { n: k + 1 })} onClick={() => mark(i, k)} className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition active:scale-90', s.done ? 'bg-success text-white' : 'bg-surface text-muted ring-2 ring-line')}>
                        <Check className="h-6 w-6" strokeWidth={3} aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" icon={<Plus className="h-4 w-4" />} disabled={e.sets.length >= 12} onClick={() => edit(i, [...e.sets, { ...(e.sets.at(-1) ?? { reps: 10, kg: null }), done: false }])}>
                    {t('gym.addSet')}
                  </Button>
                  {e.sets.length > 1 && (
                    <button type="button" aria-label={t('gym.dropSet')} onClick={() => edit(i, e.sets.slice(0, -1))} className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-2 text-muted active:scale-90">
                      <Minus className="h-4 w-4" aria-hidden />
                    </button>
                  )}
                  {live.items.length > 1 && !e.sets.some((s) => s.done) && (
                    <button type="button" aria-label={t('gym.skip')} onClick={() => (setOpen(null), put({ ...live, items: live.items.filter((_, n) => n !== i) }))} className="ml-auto flex h-11 w-11 items-center justify-center rounded-full bg-surface-2 text-muted active:scale-90">
                      <X className="h-4 w-4" aria-hidden />
                    </button>
                  )}
                </div>
              </Surface>
            </li>
          );
        })}
      </ol>

      <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), add())}>
        <Input aria-label={t('gym.addExercise')} value={more} maxLength={80} placeholder={t('gym.addExercisePh')} onChange={(e) => setMore(e.target.value)} />
        <Button type="submit" variant="secondary" disabled={!parseExercise(more, true)} icon={<Plus className="h-4 w-4" />}>
          {t('gym.add')}
        </Button>
      </form>

      <Button variant="primary" size="lg" disabled={!done} onClick={() => void finish()}>
        {done ? t('gym.finish') : t('gym.nothing')}
      </Button>
      <Button variant="ghost" onClick={leave}>
        {t('gym.leave')}
      </Button>

      {rest > 0 && createPortal(
        <div role="status" className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-xl items-center gap-2 rounded-3xl bg-[#4B2FB5] md:bottom-4 p-3 pl-5 text-white shadow-lift">
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold text-white/80">{t('gym.rest')}</span>
            <span className="block text-2xl font-bold leading-none tabular">{clock(rest)}</span>
          </span>
          <button type="button" onClick={() => put({ ...live, restUntil: live.restUntil! + 30_000 })} className="h-11 rounded-full bg-white/15 px-4 font-semibold active:scale-95">
            {t('gym.restMore')}
          </button>
          <button type="button" onClick={() => put({ ...live, restUntil: null })} className="h-11 rounded-full bg-white px-4 font-semibold text-[#211D2A] active:scale-95">
            {t('gym.restSkip')}
          </button>
        </div>,
        document.body,
      )}
    </div>
  );
}

function Summary({ done, onClose }: { done: Finished; onClose: () => void }) {
  const { t, settings } = useSettings();
  const { activity: a, records } = done;
  const kg = volume(a.sets ?? []);
  const facts = [a.durationMin ? t('today.minutes', { count: a.durationMin }) : '', t('gym.sets', { count: a.sets?.length ?? 0 }), kg ? t('gym.lifted', { kg: formatKg(kg, settings.locale) }) : ''].filter(Boolean);
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 on-grid rounded-3xl p-6 text-center text-white" style={{ backgroundColor: '#0D6B4B' }}>
      <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-white text-[#0D6B4B] motion-safe:animate-pop" aria-hidden>
        {records.length ? <Trophy className="h-10 w-10" /> : <Dumbbell className="h-10 w-10" />}
      </span>
      <h1 className="text-3xl font-bold">{t('gym.doneTitle')}</h1>
      <p className="font-semibold">{a.title}</p>
      <ul className="flex flex-wrap justify-center gap-2">
        {facts.map((f) => (
          <li key={f} className="rounded-full bg-black/25 px-4 py-2 text-sm font-bold">{f}</li>
        ))}
      </ul>
      {records.length > 0 && (
        <div className="flex flex-col gap-2 rounded-2xl bg-black/25 p-4 text-left">
          <h2 className="font-bold">{t('gym.records')}</h2>
          {records.map((r) => (
            <p key={r.ex} className="flex justify-between gap-3">
              <span>{r.ex}</span>
              <span className="shrink-0 font-bold tabular">{setsText([r], settings.locale).replace(/^1 × /, '')}</span>
            </p>
          ))}
        </div>
      )}
      <button type="button" onClick={onClose} className="h-14 rounded-2xl bg-white text-lg font-bold text-[#0D6B4B] active:scale-95">
        {t('gym.close')}
      </button>
    </div>
  );
}
