import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarCheck, CalendarPlus, MonitorPlay, Plus, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { applyPlan, loadPlanInput } from '@/data/planRepo';
import { loadPlan, loadPlanPrefs, savePlanPrefs } from '@/data/planStore';
import type { DateKey } from '@/domain/dates';
import { fromMinutes, toMinutes } from '@/domain/events';
import { planDay } from '@/domain/planDay';
import { longTime, type Stop } from '@/domain/route';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { Dialog } from '@/ui/Dialog';
import { useToast } from '@/ui/toast';
import { wipe } from '@/ui/inFlight';
import { KnownAsk, withText, type Draft } from '@/features/plan/KnownAsk';
import { saveKnown } from '@/data/knownDayRepo';
import { TimeBox } from '@/features/quick/DayFacts';
import { lookFor, paint } from './routeLook';

const TREATS = [0, 30, 60] as const;
const timeBox = 'h-11 w-[4.5rem] shrink-0 rounded-xl px-2 text-center text-base font-bold tabular text-fg';

const unsaved = new Map<DateKey, { drafts: Draft[]; text: string }>();

/** O dia pronto para conferir: mudar uma hora ou tirar uma coisa refaz o resto na hora. Só vale quando a pessoa confirma. */
export function PlanSheet({ date, today, titleOf, onClose }: { date: DateKey; today: DateKey; titleOf: (s: Stop) => string; onClose: () => void }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  // Uma fotografia do dia: enquanto a folha está aberta, nada se mexe sozinho.
  const input = useLiveQuery(() => loadPlanInput(date, settings.weekStartsOn), [date]);
  const prefs = useLiveQuery(loadPlanPrefs, []);
  const [pins, setPins] = useState<Record<string, number>>({});
  const [forced, setForced] = useState<string[]>([]);
  const [out, setOut] = useState<string[]>([]);
  const [until, setUntil] = useState<number | null>(null);
  const [treat, setTreat] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<boolean | null>(null);
  // Quem já montou este dia vai direto ao plano.
  const made = useLiveQuery(async () => !!(await loadPlan(date)), [date]);
  const [drafts, setDrafts] = useState<Draft[]>(() => unsaved.get(date)?.drafts ?? []);
  const [text, setText] = useState(() => unsaved.get(date)?.text ?? '');
  useEffect(() => void unsaved.delete(date), [date]);
  const closed = useRef(false);
  useEffect(() => {
    closed.current = false;
    return () => void (closed.current = true);
  }, []);
  useEffect(() => {
    if (!prefs) return;
    setUntil((x) => x ?? prefs.until);
    setTreat((x) => x ?? prefs.treat);
  }, [prefs]);
  const end = until ?? input?.until ?? 22 * 60;
  const tv = treat ?? 0;
  const plan = useMemo(() => {
    if (!input) return null;
    const things = input.things.filter((x) => !out.includes(x.key)).map((x) => ({ ...x, at: pins[x.key] ?? x.at, weight: x.weight + (forced.includes(x.key) ? 100 : 0) }));
    return planDay(things, { from: input.from, until: end, treat: tv });
  }, [input, pins, forced, out, end, tv]);
  if (!input || !plan || !prefs || made === undefined) return null;

  if (asking ?? !made) {
    const told = drafts.length > 0 || !!text.trim();
    const next = async () => {
      if (busy) return;
      setBusy(true);
      try {
        const undo = told ? await saveKnown(withText(drafts, text, date)) : null;
        if (undo) toast.show(t('knownDay.saved'), 'success', { label: t('today.undo'), run: () => void undo().catch(() => toast.show(t('today.failed'), 'error')) });
        wipe(setDrafts, drafts, []);
        wipe(setText, text);
        setAsking(false);
      } catch {
        if (closed.current) unsaved.set(date, { drafts, text });
        toast.show(t('today.failed'), 'error');
      } finally {
        setBusy(false);
      }
    };
    return (
      <Dialog
        open
        onClose={() => {
          // Fechou sem guardar: o que foi dito volta quando a folha abrir de novo.
          // No meio de guardar, não: voltaria o que já entrou.
          if (told && !busy) unsaved.set(date, { drafts, text });
          onClose();
        }}
        closeLabel={t('common.close')}
        title={t('knownDay.title')} description={t('knownDay.lead')} brand>
        <div className="flex flex-col gap-5 pb-4">
          <KnownAsk dates={[date]} drafts={drafts} onDrafts={setDrafts} text={text} onText={setText} />
          <Button variant="primary" size="lg" className="w-full" disabled={busy} icon={<CalendarCheck className="h-5 w-5" aria-hidden />} onClick={() => void next()}>
            {t(told || input.things.some((x) => x.source === 'event') ? 'knownDay.go' : 'knownDay.goNone')}
          </Button>
        </div>
      </Dialog>
    );
  }

  const of = new Map(input.things.map((x) => [x.key, x]));
  const rows = [
    ...plan.blocks.map((b) => ({ ...b, set: false })),
    ...input.things.filter((x) => !out.includes(x.key) && (pins[x.key] ?? x.at) !== null).map((x) => ({ key: x.key, at: (pins[x.key] ?? x.at)!, minutes: x.minutes, set: pins[x.key] === undefined })),
    ...(plan.treat ? [{ key: 'treat', ...plan.treat, set: false }] : []),
  ].sort((a, b) => a.at - b.at);
  const left = [...plan.left, ...out].map((k) => of.get(k)!);
  // O estudo da prova e a rotina voltam sozinhos: ficam na rota, sem hora.
  const stay = (s: Stop) => s.source === 'study' || s.source === 'habit' || s.source === 'event';
  const tomorrow = date > today;

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const at = Object.fromEntries([...plan.blocks.map((b) => [b.key, b.at] as const), ...Object.entries(pins).filter(([k]) => !out.includes(k))]);
      const undo = await applyPlan(date, { at, treat: plan.treat }, left.map((x) => x.stop).filter((s) => !stay(s)));
      await savePlanPrefs({ until: until ?? prefs.until, treat: tv });
      playSfx('added');
      toast.show(t('plan.done'), 'success', { label: t('today.undo'), run: () => void undo().catch(() => toast.show(t('today.failed'), 'error')) });
      onClose();
    } catch {
      toast.show(t('today.failed'), 'error');
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t(tomorrow ? 'plan.titleTomorrow' : 'plan.title')} description={rows.length ? t('plan.lead') : undefined} brand>
      <div className="flex flex-col gap-5 pb-4">
        <Button className="w-full" icon={<CalendarPlus className="h-5 w-5" aria-hidden />} onClick={() => setAsking(true)}>
          {t('knownDay.more')}
        </Button>
        {!input.things.length ? (
          <div className="py-8 text-center">
            <p className="text-xl font-bold text-fg">{t('plan.empty')}</p>
            <p className="mt-1 text-muted">{t('plan.emptySub')}</p>
          </div>
        ) : (
          <>
            <ul className="divide-y divide-line/60">
              {rows.map((r) => {
                if (r.key === 'treat')
                  return (
                    <li key="treat" className="flex min-h-14 items-center gap-3 py-2">
                      <span className={cn(timeBox, 'flex items-center justify-center')}>{fromMinutes(r.at)}</span>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-3 text-fg">
                        <MonitorPlay className="h-4 w-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1 font-medium text-muted">{t('plan.treat')}</span>
                      <span className="pr-3 text-sm tabular text-muted">{longTime(r.minutes)}</span>
                    </li>
                  );
                const x = of.get(r.key)!;
                const title = titleOf(x.stop);
                const look = lookFor(x.title, x.stop.icon);
                const Icon = look.icon;
                return (
                  <li key={r.key} className="flex min-h-14 items-center gap-3 py-2">
                    {r.set ? (
                      <span className={cn(timeBox, 'flex items-center justify-center')}>{fromMinutes(r.at % 1440)}</span>
                    ) : (
                      <TimeBox big label={t('plan.timeOf', { title })} value={fromMinutes(r.at)} onChange={(v) => setPins((p) => ({ ...p, [r.key]: toMinutes(v) }))} />
                    )}
                    <span style={paint(look)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white">
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 font-semibold leading-snug text-fg">{title}</span>
                      {!x.sleep && <span className="text-sm tabular text-muted">{longTime(r.minutes)}</span>}
                    </span>
                    {!r.set && (
                      <button type="button" onClick={() => setOut((o) => [...o, r.key])} aria-label={t('plan.remove', { title })} className="flex h-11 w-9 shrink-0 items-center justify-center text-muted transition active:scale-90">
                        <X className="h-5 w-5" aria-hidden />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            {plan.slack >= 15 && <p className="-mt-2 text-sm text-muted">{t('plan.slack', { time: longTime(plan.slack) })}</p>}

            {left.length > 0 && (
              <section aria-label={t(tomorrow ? 'plan.leftTomorrow' : 'plan.leftToday')} className="rounded-3xl bg-surface-2 p-4">
                <h3 className="text-lg font-bold text-fg">{t(tomorrow ? 'plan.leftTomorrow' : 'plan.leftToday')}</h3>
                <p className="text-sm text-muted">{t(left.every((x) => stay(x.stop)) ? 'plan.leftStay' : 'plan.leftSub')}</p>
                <ul className="mt-2">
                  {left.map((x) => (
                    <li key={x.key} className="flex min-h-12 items-center gap-3">
                      <span className="min-w-0 flex-1 font-medium text-fg">
                        {titleOf(x.stop)} <span className="text-sm text-muted">{longTime(x.minutes)}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setOut((o) => o.filter((k) => k !== x.key));
                          setForced((f) => [...f, x.key]);
                        }}
                        aria-label={`${t('plan.force')}: ${titleOf(x.stop)}`}
                        className="flex h-11 items-center gap-1 rounded-full px-3 text-sm font-bold text-accent transition active:scale-95"
                      >
                        <Plus className="h-4 w-4" aria-hidden />
                        {t('plan.force')}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold text-fg">{t('plan.until')}</span>
              <TimeBox big label={t('plan.until')} value={fromMinutes(end % 1440)} onChange={(v) => setUntil(toMinutes(v) || 1440)} />
            </div>
            <div>
              <p className="font-semibold text-fg">{t('plan.treatAsk')}</p>
              <p className="text-sm text-muted">{t(tv && !plan.treat ? 'plan.treatNoRoom' : 'plan.treatSub')}</p>
              <div role="group" aria-label={t('plan.treatAsk')} className="mt-2 grid grid-cols-3 gap-2">
                {TREATS.map((n) => (
                  <button key={n} type="button" aria-pressed={tv === n} onClick={() => setTreat(n)} className={cn('min-h-11 rounded-xl font-semibold transition active:scale-95', tv === n ? 'bg-accent text-white' : 'bg-surface-2 text-fg')}>
                    {n ? longTime(n) : t('plan.treatNone')}
                  </button>
                ))}
              </div>
            </div>
            <Button variant="primary" size="lg" className="w-full" disabled={busy} icon={<CalendarCheck className="h-5 w-5" aria-hidden />} onClick={() => void save()}>
              {t(tomorrow ? 'plan.okTomorrow' : 'plan.ok')}
            </Button>
          </>
        )}
      </div>
    </Dialog>
  );
}
