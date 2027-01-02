import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { loadActiveTimer, loadFocusConfig, saveActiveTimer, saveFocusConfig, saveFocusSession } from '@/data/focusRepo';
import { addExit } from '@/data/exitsRepo';
import { todayKey } from '@/domain/dates';
import {
  DEFAULT_FOCUS_CONFIG,
  isPhaseOver,
  nextPhase,
  pauseTimer,
  resizeTimer, resumeTimer,
  sessionFromTimer,
  startTimer,
  startWaitingPhase,
  type FocusConfig,
  type FocusEnvironment,
  type FocusSession,
  type FocusSound,
  type FocusTimer,
} from '@/domain/focus';
import { loadSfxPrefs, playSfx } from '@/services/sfx';
import { sound } from './sound';
import { useSettings } from '@/app/SettingsProvider';
import { loadNotifConfig, showDeviceNotification } from '@/data/notificationsRepo';
import { inQuietHours } from '@/domain/notifications';

type StartOptions = Parameters<typeof startTimer>[0];

export interface FocusApi {
  ready: boolean;
  timer: FocusTimer | null;
  config: FocusConfig;
  /** Sessão de tempo definido ou contínua que terminou e espera ser salva. */
  ended: boolean;
  start: (opts: StartOptions) => void;
  pause: () => void;
  resume: () => void;
  /** Pula a fase atual (no Pomodoro) ou encerra a de tempo definido. */
  skip: () => void;
  startNext: () => void;
  /** Muda quanto dura o foco já começado, sem perder o que correu. */
  resize: (minutes: number) => void;
  finish: (notes: string, countGoal?: boolean) => Promise<FocusSession>;
  discard: () => void;
  /** Devolve um foco descartado (Desfazer). Responde se deu: com outro foco correndo, não. */
  restore: (t: FocusTimer) => boolean;
  setSound: (s: FocusSound) => void;
  setEnvironment: (e: FocusEnvironment) => void;
  setConfig: (c: FocusConfig) => Promise<void>;
}

const Ctx = createContext<FocusApi | null>(null);
/** O relógio fica separado: só quem mostra o tempo se redesenha enquanto ele corre. */
const ClockCtx = createContext(0);

/** Mantém o timer vivo no app inteiro: dá para trocar de tela sem perder a sessão (Parte 13.2). */
export function FocusProvider({ children }: { children: ReactNode }) {
  const [timer, setTimerState] = useState<FocusTimer | null>(null);
  const [config, setConfigState] = useState<FocusConfig>(DEFAULT_FOCUS_CONFIG);
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const timerRef = useRef<FocusTimer | null>(null);
  const configRef = useRef(config);
  configRef.current = config;
  const { t: tr } = useSettings();
  const textRef = useRef({ focusDone: '', breakDone: '' });
  textRef.current = { focusDone: tr('notif.focusDone'), breakDone: tr('notif.breakDone') };

  const setTimer = useCallback((t: FocusTimer | null) => {
    timerRef.current = t;
    setTimerState(t);
    void saveActiveTimer(t).catch(() => undefined);
  }, []);

  useEffect(() => {
    // Saiu da tela antes de o banco responder (troca rápida de tela, fim de teste): não mexe mais.
    let alive = true;
    void Promise.all([loadActiveTimer(), loadFocusConfig()])
      .then(([t, c]) => {
        if (!alive) return;
        timerRef.current = t;
        setTimerState(t);
        setConfigState(c);
      })
      .catch(() => undefined)
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);

  const running = !!timer && timer.runningSince !== null;

  // Relógio: só corre com o timer correndo. As contas usam o horário, então nada atrasa se a aba dormir.
  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const n = Date.now();
      setNow(n);
      const t = timerRef.current;
      if (t && isPhaseOver(t, n)) {
        // Com os sons do app desligados, o fim do tempo ainda vibra, sem barulho.
        sound.chime(playSfx('finish') || !loadSfxPrefs().on);
        const next = nextPhase(t, configRef.current, n).timer;
        setTimer(next);
        // Com o app em segundo plano, o fim da fase também vira aviso do aparelho (se permitido).
        if (document.hidden) void notifyPhaseEnd(t.phase === 'focus' ? textRef.current.focusDone : textRef.current.breakDone);
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [running, setTimer]);

  // Saiu do app no meio do foco: conta, sem parar nada. Uma olhada de 3 segundos não vale.
  const focusing = running && timer?.phase === 'focus' && !timer.waiting;
  useEffect(() => {
    if (!focusing) return;
    let left = 0;
    const see = () => {
      if (document.hidden) left = Date.now();
      else if (left) {
        if (Date.now() - left > 3000) void addExit(todayKey()).catch(() => undefined);
        left = 0;
      }
    };
    document.addEventListener('visibilitychange', see);
    return () => document.removeEventListener('visibilitychange', see);
  }, [focusing]);

  // Som só durante o foco correndo.
  useEffect(() => {
    if (timer && timer.runningSince !== null && timer.phase === 'focus' && !timer.waiting) sound.play(timer.sound, config.volume);
    else sound.stop();
  }, [timer, config.volume]);
  // Ligação, Siri ou app reaberto: o som volta quando a pessoa volta (ou no primeiro toque, se o iPhone exigir).
  const sounding = focusing && timer?.sound !== 'none';
  useEffect(() => {
    if (!sounding) return;
    const back = () => !document.hidden && sound.unlock();
    document.addEventListener('visibilitychange', back);
    document.addEventListener('pointerup', back);
    return () => {
      document.removeEventListener('visibilitychange', back);
      document.removeEventListener('pointerup', back);
    };
  }, [sounding]);
  useEffect(() => () => sound.stop(), []);

  // Tela acesa durante a sessão (quando o aparelho permite).
  useEffect(() => {
    if (!running || !('wakeLock' in navigator)) return;
    let lock: { release: () => Promise<void> } | null = null;
    let cancelled = false;
    // Trocar de app solta a tela: na volta, pede de novo.
    const hold = () => {
      if (document.hidden) return;
      void (navigator as unknown as { wakeLock: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock
        .request('screen')
        .then((l) => {
          if (cancelled) void l.release();
          else lock = l;
        })
        .catch(() => undefined);
    };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', hold);
      void lock?.release().catch(() => undefined);
    };
  }, [running]);

  const api = useMemo<FocusApi>(() => {
    const ended = !!timer && timer.mode !== 'pomodoro' && timer.waiting;
    return {
      ready,
      timer,
      config,
      ended,
      start: (opts) => {
        sound.unlock();
        const n = Date.now();
        setNow(n);
        setTimer(startTimer(opts, configRef.current, n, todayKey()));
      },
      pause: () => timerRef.current && setTimer(pauseTimer(timerRef.current, Date.now())),
      resume: () => {
        sound.unlock();
        if (timerRef.current) setTimer(resumeTimer(timerRef.current, Date.now()));
      },
      skip: () => {
        const t = timerRef.current;
        if (t) setTimer(nextPhase(t, configRef.current, Date.now(), true).timer);
      },
      startNext: () => {
        sound.unlock();
        if (timerRef.current) setTimer(startWaitingPhase(timerRef.current, Date.now()));
      },
      resize: (minutes) => timerRef.current && setTimer(resizeTimer(timerRef.current, minutes, Date.now())),
      finish: async (notes, countGoal) => {
        const t = timerRef.current;
        if (!t) throw new Error('no_timer');
        const saved = await saveFocusSession(sessionFromTimer(t, Date.now(), notes), countGoal);
        setTimer(null);
        return saved;
      },
      discard: () => setTimer(null),
      restore: (t) => {
        if (timerRef.current) return false;
        setTimer(t);
        return true;
      },
      setSound: (s) => {
        sound.unlock();
        if (timerRef.current) setTimer({ ...timerRef.current, sound: s });
      },
      setEnvironment: (e) => timerRef.current && setTimer({ ...timerRef.current, environment: e }),
      setConfig: async (c) => {
        await saveFocusConfig(c);
        setConfigState(c);
      },
    };
  }, [ready, timer, config, setTimer]);

  return (
    <Ctx.Provider value={api}>
      <ClockCtx.Provider value={now}>{children}</ClockCtx.Provider>
    </Ctx.Provider>
  );
}

/** Relógio atual (atualiza 4× por segundo enquanto o foco corre). Só para quem mostra o tempo. */
export const useFocusNow = () => useContext(ClockCtx);


export function useFocus(): FocusApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useFocus fora do FocusProvider');
  return v;
}

async function notifyPhaseEnd(body: string): Promise<void> {
  const cfg = await loadNotifConfig();
  const now = new Date();
  if (!cfg.system || !cfg.enabled.focus || inQuietHours(cfg, now) || (cfg.muteUntil && new Date(cfg.muteUntil) > now)) return;
  await showDeviceNotification('ROUTIG · Focus', cfg.hideContent ? '' : body, `focus:${now.getTime()}`);
}
