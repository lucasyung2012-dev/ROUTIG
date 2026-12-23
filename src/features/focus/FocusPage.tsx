import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Coffee, Link2, Maximize2, Minimize2, Pause, Play, Plus, Settings2, Shapes, SkipForward, Timer, Trash2, Volume2, X } from 'lucide-react';
import { SquareTabs } from '@/ui/SquareTabs';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { restoreFocusSession, saveFocusSession, softDeleteFocusSession, updateFocusSession } from '@/data/focusRepo';
import { addDays, formatDateKey, todayKey } from '@/domain/dates';
import {
  ENVIRONMENT_SOUND,
  FOCUS_ENVIRONMENTS,
  FOCUS_KINDS,
  FOCUS_MODES,
  FOCUS_SOUNDS,
  formatClock,
  phaseElapsed,
  phaseRemaining,
  totalFocusMs,
  type FocusConfig,
  type FocusEnvironment,
  type FocusKind,
  type FocusMode,
  type FocusSession,
  type FocusSound,
} from '@/domain/focus';
import type { EntityRef } from '@/domain/entity';
import { isClosedKind, statusKind } from '@/domain/tasks';
import { useTasksData } from '@/features/tasks/useTasksData';
import { Button } from '@/ui/Button';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { Dialog } from '@/ui/Dialog';
import { Field, Input, Select, Textarea } from '@/ui/Field';
import { IconButton } from '@/ui/IconButton';
import { PageHeader } from '@/ui/PageHeader';
import { Segmented } from '@/ui/Segmented';
import { LoadingState } from '@/ui/States';
import { Surface } from '@/ui/Surface';
import { Switch } from '@/ui/Switch';
import { useToast } from '@/ui/toast';
import { cn } from '@/ui/cn';
import { WeekBars } from '@/ui/WeekBars';
import { MODULE_COLORS } from '@/app/moduleColors';
import { bestPart, minutesByThing } from '@/domain/focusFacts';
import { longTime } from '@/domain/route';
import { perDay } from '@/domain/songs';
import { endFocus } from './FocusEnd';
import { dropLink, loadSetup, saveSetup } from './setup';
import { useFocus } from './FocusProvider';
import { ENVIRONMENT_LOOK, FOCUS_REF_TYPES, KIND_REF, parseRefKey, REF_PATH, refKeyOf, useFocusRefOptions, type FocusRefType } from './focusUi';
import { playSfx } from '@/services/sfx';
import { sound } from './sound';

/** Focus (Parte 13): um lugar para se concentrar, com timer, ambientes e registro das sessões. */
export function FocusPage() {
  const { t } = useSettings();
  const focus = useFocus();
  const [immersive, setImmersive] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [manual, setManual] = useState(false);

  useEffect(() => {
    if (!focus.timer) setImmersive(false);
  }, [focus.timer]);

  if (!focus.ready) return <LoadingState label={t('common.loading')} lines={4} />;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={t('modules.focus')}
        title={t('modules.focus')}
        description={t('moduleSummary.focus')}
        icon={<Timer className="h-7 w-7" aria-hidden />}
        actions={
          <>
            <Button variant="secondary" size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setManual(true)}>
              {t('focus.logManual')}
            </Button>
            <IconButton label={t('focus.settings')} icon={<Settings2 className="h-4 w-4" />} onClick={() => setSettingsOpen(true)} />
          </>
        }
      />

      <div className="flex flex-col gap-6 min-[1080px]:grid min-[1080px]:grid-cols-2 min-[1080px]:items-start">
        <div className="flex min-w-0 flex-col gap-6">{focus.timer ? <ActiveSession onImmersive={() => setImmersive(true)} onFinish={endFocus} /> : <Setup />}</div>
        <div className="flex min-w-0 flex-col gap-8">
          <Records />
        </div>
      </div>

      {immersive && focus.timer && <Immersive onClose={() => setImmersive(false)} onFinish={endFocus} />}
      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
      {manual && <ManualDialog onClose={() => setManual(false)} />}
    </div>
  );
}

/** Números e histórico: só aparecem depois da primeira sessão. */
function Records() {
  const { t } = useSettings();
  const any = useLiveQuery(() => getDb().focusSessions.filter((s) => !s.deletedAt).count(), []);
  if (!any) return null;
  return (
    <>
      <Stats />
      <section>
        <h2 className="text-xl font-bold tracking-tight text-fg">{t('focus.history')}</h2>
        <div className="mt-3">
          <History />
        </div>
      </section>
    </>
  );
}

/* ---------- Preparar ---------- */

function RefSelect({ value, onChange, kind }: { value: EntityRef | null; onChange: (r: EntityRef | null) => void; kind: FocusKind }) {
  const { t } = useSettings();
  const options = useFocusRefOptions();
  const first = KIND_REF[kind];
  const order: FocusRefType[] = first ? [first, ...FOCUS_REF_TYPES.filter((x) => x !== first)] : [...FOCUS_REF_TYPES];
  return (
    <Field label={t('focus.fields.ref')} optionalLabel={t('common.optional')}>
      {(id) => (
        <Select id={id} value={refKeyOf(value)} onChange={(e) => onChange(parseRefKey(e.target.value))}>
          <option value="">{t('focus.noRef')}</option>
          {order.map((type) =>
            options?.[type]?.length ? (
              <optgroup key={type} label={t(`focus.refTypes.${type}`)}>
                {options[type].map((o) => (
                  <option key={o.id} value={`${type}:${o.id}`}>
                    {o.name}
                  </option>
                ))}
              </optgroup>
            ) : null,
          )}
        </Select>
      )}
    </Field>
  );
}

function TaskSelect({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const { t } = useSettings();
  const tasks = useTasksData();
  const open = tasks.active.filter((x) => x.id === value || !isClosedKind(statusKind(tasks.config, x.statusId))).sort((a, b) => a.title.localeCompare(b.title));
  return (
    <Field label={t('focus.fields.task')} optionalLabel={t('common.optional')} hint={value ? t('focus.taskHint') : undefined}>
      {(id, d) => (
        <Select id={id} aria-describedby={d} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
          <option value="">{t('focus.noTask')}</option>
          {open.map((x) => (
            <option key={x.id} value={x.id}>
              {x.title}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

/** Só números de 0 a 1440: "-30" não vira 1 minuto escondido. */
const minutesOf = (v: string) => Math.min(1440, Math.max(0, Math.round(Number(v.replace(/[^\d.-]/g, '')) || 0)));

function Setup() {
  const { t } = useSettings();
  const focus = useFocus();
  const [params, setParams] = useSearchParams();
  const [mode, setMode] = useState<FocusMode>('pomodoro');
  const [kind, setKind] = useState<FocusKind>(() => loadSetup().kind);
  const [customMin, setCustomMin] = useState(45);
  const [taskId, setTaskId] = useState<string | null>(() => params.get('task'));
  const [ref, setRef] = useState<EntityRef | null>(null);
  const [environment, setEnvironment] = useState<FocusEnvironment>(() => loadSetup().environment);
  const [snd, setSnd] = useState<FocusSound>(() => loadSetup().sound);
  const task = useLiveQuery(() => (taskId ? getDb().tasks.get(taskId) : undefined), [taskId]);

  // Vindo de uma tarefa (Parte 13.6): já liga a tarefa e o projeto ou a disciplina dela.
  useEffect(() => {
    if (!task || ref) return;
    if (task.subjectId) setRef({ type: 'subject', id: task.subjectId });
    else if (task.projectId) setRef({ type: 'project', id: task.projectId });
    else if (task.goalId) setRef({ type: 'goal', id: task.goalId });
  }, [task, ref]);

  useEffect(() => saveSetup({ kind, taskId, ref, environment, sound: snd }), [kind, taskId, ref, environment, snd]);
  useEffect(() => dropLink, []);

  const start = () => {
    focus.start({ mode, kind, taskId, ref, environment, sound: snd, customMin });
    if (params.has('task')) setParams({}, { replace: true });
  };

  // O cartão de cima já começa com um toque. Aqui, só para quem quer escolher tudo.
  return (
    <section className="rounded-3xl bg-surface shadow-soft ring-1 ring-line/70">
      <div className="flex min-h-[4.5rem] items-center gap-3 px-5">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
          <Settings2 className="h-5 w-5" aria-hidden />
        </span>
        <span className="flex-1">
          <span className="block font-semibold text-fg">{t('focus.customize')}</span>
          <span className="block text-sm text-muted">{t('focus.customizeHint')}</span>
        </span>
      </div>
      <div className="flex flex-col gap-5 px-5 pb-5">
      <SquareTabs
        label={t('forms.parts')}
        tabs={[
          { id: 'time', label: t('focus.parts.time'), icon: Timer, body: (
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-fg">{t('focus.fields.mode')}</h2>
        <Segmented<FocusMode> fill label={t('focus.fields.mode')} value={mode} onChange={setMode} options={FOCUS_MODES.map((m) => ({ value: m, label: t(`focus.modes.${m}`) }))} />
        <p className="text-xs text-muted">{mode === 'pomodoro' ? t('focus.modeHints.pomodoro', { focus: focus.config.focusMin, short: focus.config.shortBreakMin, long: focus.config.longBreakMin, cycles: focus.config.cyclesBeforeLong }) : t(`focus.modeHints.${mode}`)}</p>
        {mode === 'custom' && (
          <div className="flex flex-wrap items-center gap-2">
            {[15, 30, 45, 60, 90].map((m) => (
              <Button key={m} size="sm" variant={customMin === m ? 'primary' : 'secondary'} onClick={() => setCustomMin(m)}>
                {t('focus.min', { min: m })}
              </Button>
            ))}
            <Input aria-label={t('focus.fields.minutes')} type="number" inputMode="numeric" min={1} max={480} value={customMin} onChange={(e) => setCustomMin(Math.max(1, Math.min(480, Math.round(Number(e.target.value) || 1))))} className="h-9 w-24" />
          </div>
        )}
      </section>
          ) },
          { id: 'kind', label: t('focus.fields.kind'), icon: Shapes, body: (
        <Field label={t('focus.fields.kind')}>
          {(id) => (
            <Select id={id} value={kind} onChange={(e) => setKind(e.target.value as FocusKind)}>
              {FOCUS_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`focus.kinds.${k}`)}
                </option>
              ))}
            </Select>
          )}
        </Field>
          ) },
          { id: 'link', label: t('focus.parts.link'), icon: Link2, filled: !!(taskId || ref), body: (
            <>
              <TaskSelect value={taskId} onChange={setTaskId} />
              <RefSelect value={ref} onChange={setRef} kind={kind} />
            </>
          ) },
          { id: 'place', label: t('focus.fields.environment'), icon: Volume2, filled: snd !== 'none', body: (
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-fg">{t('focus.fields.environment')}</h2>
        <Places
          value={environment}
          onChange={(env) => {
            setEnvironment(env);
            setSnd(ENVIRONMENT_SOUND[env]);
          }}
        />
        <SoundPicker value={snd} onChange={setSnd} />
      </section>
          ) },
        ]}
      />

      <Button variant="primary" size="lg" icon={<Play className="h-5 w-5" />} onClick={start} className="w-full sm:w-fit">
        {t('focus.start')}
      </Button>
      </div>
    </section>
  );
}

/** Os cenários da tela cheia, cada um com a cara dele. */
function Places({ value, onChange }: { value: FocusEnvironment; onChange: (e: FocusEnvironment) => void }) {
  const { t } = useSettings();
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {FOCUS_ENVIRONMENTS.map((env) => {
        const look = ENVIRONMENT_LOOK[env];
        return (
          <button key={env} type="button" aria-pressed={value === env} onClick={() => onChange(env)} className={cn('relative h-20 overflow-hidden rounded-2xl text-left ring-2 transition active:scale-95', value === env ? 'ring-accent' : 'ring-transparent hover:ring-line')} style={look.style}>
            <span className="absolute inset-0 origin-top-left scale-[0.6]" aria-hidden>
              {look.decor}
            </span>
            <span className={"absolute bottom-2 left-3 text-sm font-semibold text-white drop-shadow"}>{t(`focus.environments.${env}`)}</span>
            {value === env && (
              <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-accent text-white">
                <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function SoundPicker({ value, onChange }: { value: FocusSound; onChange: (s: FocusSound) => void }) {
  const { t } = useSettings();
  return (
    <div>
      <h2 className="mb-2 font-bold text-fg">{t('focus.fields.sound')}</h2>
      <Select aria-label={t('focus.fields.sound')} value={value} onChange={(e) => onChange(e.target.value as FocusSound)}>
        {FOCUS_SOUNDS.map((s) => (
          <option key={s} value={s}>
            {t(`focus.sounds.${s}`)}
          </option>
        ))}
      </Select>
      {!sound.available && <p className="mt-2 text-sm text-muted">{t('focus.noAudio')}</p>}
    </div>
  );
}

/* ---------- Sessão em andamento ---------- */

function useClock() {
  const { timer, now } = useFocus();
  if (!timer) return null;
  const remaining = phaseRemaining(timer, now);
  const elapsed = phaseElapsed(timer, now);
  const progress = timer.phaseMs ? Math.min(1, elapsed / timer.phaseMs) : null;
  return { timer, clock: formatClock(timer.waiting ? (timer.phaseMs ?? 0) : (remaining ?? elapsed)), progress, focusMin: Math.floor(totalFocusMs(timer, now) / 60_000) };
}

function Ring({ progress, size = 240, children, light = false }: { progress: number | null; size?: number; children: ReactNode; light?: boolean }) {
  const r = size / 2 - 10;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={8} className={light ? 'stroke-white/15' : 'stroke-surface-3'} />
        {progress !== null && <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={8} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - progress)} className={light ? 'stroke-white/80' : 'stroke-accent'} style={{ transition: 'stroke-dashoffset 0.3s linear' }} />}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

/** Os botões da sessão, sempre sobre cor. O do meio é o que mais se usa. */
function Controls({ onFinish }: { onFinish: () => void }) {
  const { t } = useSettings();
  const focus = useFocus();
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const timer = focus.timer;
  if (!timer) return null;
  const waiting = timer.waiting && timer.mode === 'pomodoro';
  const stopped = waiting || timer.runningSince === null;
  const main = waiting ? t(timer.phase === 'focus' ? 'focus.startFocus' : 'focus.startBreak') : t(stopped ? 'focus.resume' : 'focus.pause');
  const side = 'flex w-24 flex-col items-center gap-1.5 text-sm font-semibold transition active:scale-95 [&>span:first-child]:flex [&>span:first-child]:h-14 [&>span:first-child]:w-14 [&>span:first-child]:items-center [&>span:first-child]:justify-center [&>span:first-child]:rounded-full [&>span:first-child]:bg-black/25';
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-start justify-center gap-2">
        {timer.mode === 'pomodoro' && !timer.waiting ? (
          <button type="button" onClick={focus.skip} className={side}>
            <span>{timer.phase === 'focus' ? <Coffee className="h-6 w-6" aria-hidden /> : <SkipForward className="h-6 w-6" aria-hidden />}</span>
            {timer.phase === 'focus' ? t('focus.breakNow') : t('focus.skipBreak')}
          </button>
        ) : (
          <button type="button" onClick={() => setConfirmDiscard(true)} className={side}>
            <span>
              <X className="h-6 w-6" strokeWidth={3} aria-hidden />
            </span>
            {t('focus.dropShort')}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            playSfx(stopped ? 'start' : 'pause');
            if (waiting) focus.startNext();
            else if (stopped) focus.resume();
            else focus.pause();
          }}
          className="flex w-28 flex-col items-center gap-1.5 text-center text-base font-bold transition active:scale-95"
        >
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white text-[#33208F]">{stopped ? <Play className="ml-1 h-9 w-9 fill-current" aria-hidden /> : <Pause className="h-9 w-9 fill-current" aria-hidden />}</span>
          {main}
        </button>
        <button type="button" onClick={onFinish} className={side}>
          <span>
            <Check className="h-6 w-6" strokeWidth={3} aria-hidden />
          </span>
          {t('focus.finish')}
        </button>
      </div>
      {timer.mode === 'pomodoro' && !timer.waiting && (
        <button type="button" onClick={() => setConfirmDiscard(true)} className="min-h-11 px-3 text-sm font-semibold underline decoration-white/40 underline-offset-4">
          {t('focus.dropShort')}
        </button>
      )}
      <ConfirmDialog open={confirmDiscard} title={t('focus.discardTitle')} body={t('focus.discardBody')} confirmLabel={t('focus.discard')} cancelLabel={t('common.cancel')} danger onCancel={() => setConfirmDiscard(false)} onConfirm={() => (setConfirmDiscard(false), focus.discard())} />
    </div>
  );
}

function PhaseLabel() {
  const { t } = useSettings();
  const { timer } = useFocus();
  if (!timer) return null;
  return <span className="text-center text-lg font-semibold">{timer.waiting ? (timer.phase === 'focus' ? t('focus.nextFocus') : t('focus.nextBreak')) : timer.runningSince === null ? t('focus.paused') : t(`focus.phases.${timer.phase}`)}</span>;
}

/** Em quê: o nome da coisa. O tipo ("Música") só aparece quando não há nome. */
function SessionName() {
  const { t } = useSettings();
  const { timer } = useFocus();
  const task = useLiveQuery(() => (timer?.taskId ? getDb().tasks.get(timer.taskId) : undefined), [timer?.taskId]);
  const options = useFocusRefOptions();
  if (!timer) return null;
  const refType = timer.ref?.type as FocusRefType | undefined;
  const refName = refType && options?.[refType]?.find((o) => o.id === timer.ref?.id)?.name;
  const name = task?.title ?? refName ?? (timer.kind === 'free' ? '' : t(`focus.kinds.${timer.kind}`));
  if (!name) return null;
  return (
    <h2 className="line-clamp-2 text-balance text-center text-2xl font-bold tracking-tight">
      {refType && refName && !task ? (
        <Link to={`${REF_PATH[refType]}${timer.ref!.id}`} className="underline decoration-white/40 underline-offset-4">
          {name}
        </Link>
      ) : (
        name
      )}
    </h2>
  );
}

function ActiveSession({ onImmersive, onFinish }: { onImmersive: () => void; onFinish: () => void }) {
  const { t } = useSettings();
  const focus = useFocus();
  const c = useClock();
  if (!c) return null;
  const { timer } = c;
  const per = focus.config.cyclesBeforeLong;
  const done = timer.cycles === 0 ? 0 : timer.cycles % per || (timer.phase === 'focus' ? 0 : per);
  return (
    <>
      <section aria-label={t('focus.phases.focus')} className="on-grid flex flex-col items-center gap-5 rounded-3xl px-4 py-7 text-white" style={{ backgroundColor: MODULE_COLORS.focus[1] }}>
        <div className="flex flex-col items-center gap-1">
          <SessionName />
          <PhaseLabel />
        </div>
        <Ring progress={c.progress} size={250} light>
          <span className="font-display text-6xl font-bold tabular tracking-tight">{c.clock}</span>
          {timer.mode === 'pomodoro' ? (
            <span className="mt-3 flex gap-2" role="img" aria-label={t('focus.cycles', { count: timer.cycles })}>
              {Array.from({ length: per }, (_, i) => (
                <span key={i} className={cn('h-3 w-3 rounded-full border-2 border-white', i < done && 'bg-white')} />
              ))}
            </span>
          ) : (
            <span className="mt-1">{timer.mode === 'continuous' ? t('focus.continuous') : t('focus.of', { min: timer.plannedMin ?? 0 })}</span>
          )}
        </Ring>
        <Controls onFinish={onFinish} />
      </section>
      <section className="flex flex-col gap-4">
        <SoundPicker value={timer.sound} onChange={focus.setSound} />
        <div>
          <h2 className="mb-2 font-bold text-fg">{t('focus.fields.environment')}</h2>
          <Places value={timer.environment} onChange={focus.setEnvironment} />
        </div>
        <Button variant="secondary" icon={<Maximize2 className="h-5 w-5" />} onClick={onImmersive}>
          {t('focus.immersiveMode')}
        </Button>
      </section>
    </>
  );
}

/* ---------- Imersivo e minimalista (Parte 13.1) ---------- */

function Immersive({ onClose, onFinish }: { onClose: () => void; onFinish: () => void }) {
  const { t } = useSettings();
  const c = useClock();
  useEffect(() => {
    const el = document.documentElement;
    if (el.requestFullscreen && !document.fullscreenElement) void el.requestFullscreen().catch(() => undefined);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, [onClose]);
  if (!c) return null;
  const look = ENVIRONMENT_LOOK[c.timer.environment];
  // Portal no <body>: a animação da página criaria um contêiner e a tela cheia não cobriria o menu.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t(`focus.environments.${c.timer.environment}`)} className={cn('fixed inset-0 z-40 flex flex-col items-center justify-center gap-6 overflow-hidden p-6', look.text)} style={look.style}>
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {look.decor}
      </div>
      <button type="button" onClick={onClose} aria-label={t('focus.exitImmersive')} className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full text-white/70 ring-1 ring-white/20 transition hover:bg-white/10 hover:text-white safe-top">
        <Minimize2 className="h-5 w-5" />
      </button>
      <div className="relative flex flex-col items-center gap-6">
        <PhaseLabel />
        {c.timer.environment === 'minimal' ? (
          <span className="text-[min(28vw,12rem)] font-light leading-none tabular tracking-tight">{c.clock}</span>
        ) : (
          <Ring progress={c.progress} size={300} light>
            <span className="text-7xl font-light tabular tracking-tight">{c.clock}</span>
          </Ring>
        )}
        <Controls onFinish={onFinish} />
      </div>
    </div>
,
    document.body,
  );
}

/* ---------- Encerrar e registrar (Parte 13.4) ---------- */

function ManualDialog({ onClose }: { onClose: () => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const today = todayKey();
  const [date, setDate] = useState(today);
  const [kind, setKind] = useState<FocusKind>('study');
  const [min, setMin] = useState(30);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [ref, setRef] = useState<EntityRef | null>(null);
  const [notes, setNotes] = useState('');
  const save = async () => {
    try {
      const at = new Date(`${date}T12:00`).toISOString();
      await saveFocusSession({ date, startedAt: at, endedAt: at, kind, mode: 'custom', plannedMin: min, actualMin: min, breakMin: 0, cycles: 0, completed: true, taskId, ref, environment: 'minimal', notes, manual: true }, true);
      toast.show(t('focus.saved', { min }));
      onClose();
    } catch {
      toast.show(t('focus.errors.invalid'), 'error');
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t('focus.logManual')}
      description={t('focus.manualHint')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" onClick={() => void save()}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={t('focus.fields.date')}>{(id) => <Input id={id} type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />}</Field>
        <Field label={t('focus.fields.minutes')}>{(id) => <Input id={id} type="number" inputMode="numeric" min={1} max={1440} value={min || ''} onChange={(e) => setMin(minutesOf(e.target.value))} />}</Field>
        <Field label={t('focus.fields.kind')}>
          {(id) => (
            <Select id={id} value={kind} onChange={(e) => setKind(e.target.value as FocusKind)}>
              {FOCUS_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`focus.kinds.${k}`)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <TaskSelect value={taskId} onChange={setTaskId} />
        <RefSelect value={ref} onChange={setRef} kind={kind} />
        <div className="sm:col-span-2">
          <Field label={t('focus.fields.notes')} optionalLabel={t('common.optional')}>
            {(id) => <Textarea id={id} rows={3} maxLength={4000} value={notes} onChange={(e) => setNotes(e.target.value)} />}
          </Field>
        </div>
      </div>
    </Dialog>
  );
}

function SettingsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const focus = useFocus();
  const [cfg, setCfg] = useState<FocusConfig>(focus.config);
  const num = (k: keyof FocusConfig, label: string, max: number) => (
    <Field label={label}>{(id) => <Input id={id} type="number" inputMode="numeric" min={1} max={max} value={cfg[k] as number} onChange={(e) => setCfg({ ...cfg, [k]: Math.max(1, Math.min(max, Math.round(Number(e.target.value) || 1))) })} />}</Field>
  );
  const save = async () => {
    try {
      await focus.setConfig(cfg);
      toast.show(t('focus.settingsSaved'));
      onClose();
    } catch {
      toast.show(t('focus.errors.invalid'), 'error');
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t('focus.settings')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" onClick={() => void save()}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {num('focusMin', t('focus.cfg.focusMin'), 240)}
          {num('shortBreakMin', t('focus.cfg.shortBreakMin'), 60)}
          {num('longBreakMin', t('focus.cfg.longBreakMin'), 120)}
          {num('cyclesBeforeLong', t('focus.cfg.cyclesBeforeLong'), 12)}
        </div>
        <Switch checked={cfg.autoStartBreaks} onChange={(v) => setCfg({ ...cfg, autoStartBreaks: v })} label={t('focus.cfg.autoStartBreaks')} />
        <Switch checked={cfg.autoStartFocus} onChange={(v) => setCfg({ ...cfg, autoStartFocus: v })} label={t('focus.cfg.autoStartFocus')} />
        <Field label={t('focus.cfg.volume', { pct: Math.round(cfg.volume * 100) })}>
          {(id) => <input id={id} type="range" min={0} max={1} step={0.05} value={cfg.volume} onChange={(e) => setCfg({ ...cfg, volume: Number(e.target.value) })} className="w-full accent-[rgb(var(--accent))]" />}
        </Field>
      </div>
    </Dialog>
  );
}

/* ---------- Números e histórico ---------- */

function useSessions(days: number) {
  const from = addDays(todayKey(), -(days - 1));
  return useLiveQuery(async () => (await getDb().focusSessions.where('date').aboveOrEqual(from).toArray()).filter((s) => !s.deletedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt)), [from]);
}

function Stats() {
  const { t } = useSettings();
  const sessions = useSessions(30);
  const tasks = useTasksData();
  const options = useFocusRefOptions();
  const today = todayKey();
  if (!sessions) return null;
  const days = perDay(sessions.map((s) => ({ date: s.date, n: s.actualMin })), today);
  // Só um instrumento: "Música" sem ligação é ele.
  const lone = options?.instrument?.length === 1 ? options.instrument[0]!.name : undefined;
  const things = minutesByThing(sessions, (s) => (!s.ref && !s.taskId && s.kind === 'music' && lone) || ( options?.[s.ref?.type as FocusRefType]?.find((o) => o.id === s.ref?.id)?.name ?? (s.taskId && tasks.byId.get(s.taskId)?.title) ?? t(`focus.kinds.${s.kind}`))).slice(0, 6);
  const top = things[0]?.min ?? 1;
  const part = bestPart(sessions);
  const color = MODULE_COLORS.focus[0];
  return (
    <div className="flex flex-col gap-8">
      <section>
        <h2 className="text-xl font-bold text-fg">{t('focusMore.week', { time: longTime(days.reduce((n, d) => n + d.n, 0)) })}</h2>
        <p className="text-muted">{[days.at(-1)!.n > 0 ? t('focusMore.today', { time: longTime(days.at(-1)!.n) }) : t('focusMore.todayNone'), part && t(`focusMore.best.${part}`)].filter(Boolean).join('. ')}</p>
        <div className="mt-4">
          <WeekBars days={days} color={color} label={t('focusMore.perDay')} />
        </div>
      </section>
      {things.length > 0 && (
        <section>
          <h2 className="text-xl font-bold text-fg">{t('focusMore.where')}</h2>
          <p className="text-muted">{t('focusMore.month')}</p>
          <ul className="mt-3 flex flex-col gap-3">
            {things.map((x) => (
              <li key={x.name}>
                <span className="flex items-baseline justify-between gap-3 text-fg">
                  <span className="min-w-0 truncate font-semibold">{x.name}</span>
                  <span className="shrink-0 tabular">{longTime(x.min)}</span>
                </span>
                <span className="mt-1 block h-3 rounded" style={{ width: `${Math.max(2, (x.min / top) * 100)}%`, backgroundColor: color }} aria-hidden />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function History() {
  const { t, settings } = useSettings();
  const toast = useToast();
  const sessions = useSessions(60);
  const tasks = useTasksData();
  const options = useFocusRefOptions();
  const [editing, setEditing] = useState<FocusSession | null>(null);
  if (!sessions) return null;
  return (
    <Surface className="flex flex-col gap-2">
      {sessions.length === 0 ? (
        <p className="text-sm text-muted">{t('focus.noSessions')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line/60">
          {sessions.slice(0, 40).map((s) => {
            const task = s.taskId ? tasks.byId.get(s.taskId) : undefined;
            const refType = s.ref?.type as FocusRefType | undefined;
            const refName = refType ? options?.[refType]?.find((o) => o.id === s.ref?.id)?.name : undefined;
            return (
              <li key={s.id} className="flex items-start gap-3 py-2.5">
                <div className="w-24 shrink-0 text-sm text-muted">
                  {formatDateKey(s.date, settings.locale)}
                  {!s.manual && <span className="block text-xs">{new Intl.DateTimeFormat(settings.locale, { timeStyle: 'short' }).format(new Date(s.startedAt))}</span>}
                </div>
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setEditing(s)}>
                  <span className="block text-sm font-medium text-fg">
                    {t(`focus.kinds.${s.kind}`)} · {t('focus.min', { min: s.actualMin })}
                    {s.plannedMin !== null && !s.manual && <span className="font-normal text-muted"> {t('focus.planned', { min: s.plannedMin })}</span>}
                    {!s.completed && <span className="font-normal text-muted"> · {t('focus.stoppedEarly')}</span>}
                    {s.manual && <span className="font-normal text-muted"> · {t('focus.manual')}</span>}
                  </span>
                  {(task || refName) && <span className="block truncate text-xs text-muted">{[task?.title, refName].filter(Boolean).join(' · ')}</span>}
                  {s.notes && <span className="block whitespace-pre-wrap text-sm text-muted">{s.notes}</span>}
                </button>
                <IconButton
                  label={t('focus.removeSession')}
                  icon={<Trash2 className="h-4 w-4" />}
                  onClick={() => void softDeleteFocusSession(s.id).then(() => toast.show(t('focus.sessionRemoved'), 'success', { label: t('notes.undo'), run: () => void restoreFocusSession(s.id) }))}
                />
              </li>
            );
          })}
        </ul>
      )}
      {editing && <EditSessionDialog session={editing} onClose={() => setEditing(null)} />}
    </Surface>
  );
}

function EditSessionDialog({ session, onClose }: { session: FocusSession; onClose: () => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const [kind, setKind] = useState<FocusKind>(session.kind);
  const [notes, setNotes] = useState(session.notes);
  const [taskId, setTaskId] = useState<string | null>(session.taskId);
  const [ref, setRef] = useState<EntityRef | null>(session.ref);
  const [min, setMin] = useState(session.actualMin);
  const save = async () => {
    try {
      await updateFocusSession(session.id, { kind, notes: notes.trim(), taskId, ref, actualMin: min });
      toast.show(t('focus.sessionSaved'));
      onClose();
    } catch {
      toast.show(t('focus.errors.invalid'), 'error');
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t('focus.editSession')}
      description={session.manual ? t('focus.manual') : t('focus.measuredHint', { min: session.actualMin })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" onClick={() => void save()}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={t('focus.fields.kind')}>
          {(id) => (
            <Select id={id} value={kind} onChange={(e) => setKind(e.target.value as FocusKind)}>
              {FOCUS_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`focus.kinds.${k}`)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {session.manual && <Field label={t('focus.fields.minutes')}>{(id) => <Input id={id} type="number" inputMode="numeric" min={1} max={1440} value={min || ''} onChange={(e) => setMin(minutesOf(e.target.value))} />}</Field>}
        <TaskSelect value={taskId} onChange={setTaskId} />
        <RefSelect value={ref} onChange={setRef} kind={kind} />
        <div className="sm:col-span-2">
          <Field label={t('focus.fields.notes')} optionalLabel={t('common.optional')}>
            {(id) => <Textarea id={id} rows={3} maxLength={4000} value={notes} onChange={(e) => setNotes(e.target.value)} />}
          </Field>
        </div>
      </div>
    </Dialog>
  );
}
