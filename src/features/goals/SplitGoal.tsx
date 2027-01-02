import { useEffect, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { createGoal, softDeleteGoal } from '@/data/goalsRepo';
import { setGoalRoute } from '@/data/routeRepo';
import { capitalizeFirst, addDays, diffDays, formatDateKey, todayKey } from '@/domain/dates';
import { emptyGoalInput } from '@/domain/goals';
import { spread } from '@/domain/routineRun';
import { iconFor } from '@/domain/routeIcons';
import { stepsFrom } from '@/features/projects/Steps';
import { AutoTextarea } from '@/features/notes/BlockEditor';
import { splitGoal, tutorReady } from '@/services/tutor';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Field, Input } from '@/ui/Field';
import { useToast } from '@/ui/toast';
import { useLock } from '@/ui/inFlight';

/** Um objetivo grande vira passos com dia. No dia de cada um, ele entra no Hoje. */
export function SplitGoal({ onClose }: { onClose: () => void }) {
  const { t, settings } = useSettings();
  const [locked, lock] = useLock();
  const toast = useToast();
  const today = todayKey();
  const [name, setName] = useState('');
  const [until, setUntil] = useState(addDays(today, 30));
  const [text, setText] = useState('');
  const [ai, setAi] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    void tutorReady().then((x) => on && setAi(x));
    return () => {
      on = false;
    };
  }, []);
  const made = stepsFrom(text, today);
  const days = spread(made.length, today, until);
  const steps = made.map((s, i) => ({ ...s, date: s.date ?? days[i]! }));
  const ok = !!name.trim() && steps.length > 0 && until >= today;
  const suggest = async () => {
    setBusy(true);
    const l = await splitGoal(name.trim(), until, settings.locale);
    setBusy(false);
    if (l.length) setText(l.join('\n'));
    else toast.show(t('splitGoal.failed'), 'error');
  };
  const save = lock(async () => {
    try {
      const g = await createGoal(emptyGoalInput({ name: name.trim(), type: 'stages', status: 'active', deadline: until, milestones: steps.map((s) => ({ ...s, title: capitalizeFirst(s.title) })) }));
      const perWeek = Math.min(7, Math.max(1, Math.ceil((steps.length * 7) / Math.max(1, diffDays(until, today)))));
      await setGoalRoute(g.id, { icon: iconFor(name, 'star'), kind: 'steps', minutes: 45, perWeek, books: [], byDate: true });
      playSfx('added');
      toast.show(t('now.saved', { title: g.name }), 'success', { label: t('today.undo'), run: () => void softDeleteGoal(g.id) });
      onClose();
    } catch {
      toast.show(t('today.failed'), 'error');
    }
  });
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t('splitGoal.title')}
      module="goals"
      footer={
        <Button loading={locked} variant="primary" size="lg" className="w-full" disabled={!ok} onClick={() => void save()}>
          {t('splitGoal.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <Field label={t('splitGoal.name')}>{(id) => <Input id={id} autoFocus value={name} maxLength={160} placeholder={t('splitGoal.namePh')} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label={t('splitGoal.until')}>{(id) => <Input id={id} type="date" min={today} value={until} onChange={(e) => e.target.value && setUntil(e.target.value)} />}</Field>
        <Field label={t('splitGoal.steps')} hint={t('splitGoal.stepsHint')}>
          {(id, d) => <AutoTextarea id={id} aria-describedby={d} value={text} maxLength={3000} placeholder={t('splitGoal.stepsPh')} onChange={(e) => setText(e.target.value)} className="min-h-28 w-full rounded-2xl bg-surface-2 px-4 py-3 text-fg ring-1 ring-inset ring-line placeholder:text-subtle" />}
        </Field>
        {ai && (
          <Button disabled={!name.trim() || busy} icon={busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Sparkles className="h-5 w-5" aria-hidden />} onClick={() => void suggest()}>
            {t('splitGoal.suggest')}
          </Button>
        )}
        {steps.length > 0 && (
          <ol className="flex flex-col divide-y divide-line/60">
            {steps.map((s, i) => (
              <li key={i} className="flex items-baseline gap-3 py-2">
                <span className="w-24 shrink-0 text-sm font-bold text-accent">{formatDateKey(s.date, settings.locale, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                <span className="min-w-0 flex-1 text-fg">{s.title}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Dialog>
  );
}
