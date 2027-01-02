import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { readParkContext } from '@/features/park/parkContext';
import { AutoSync } from '@/app/AutoSync';
import { Monitor, Moon, Pause, Plus, Search, Sun, Timer, WifiOff } from 'lucide-react';
import { rememberControlPath } from '@/app/experience';
import { ExperienceSwitch } from './ExperienceSwitch';
import { useSettings } from '@/app/SettingsProvider';
import type { ThemeSetting } from '@/domain/settings';
import { Logo } from '@/brand/Logo';
import { IconButton } from '@/ui/IconButton';
import { cn } from '@/ui/cn';
import { useToast } from '@/ui/toast';
import { forgetKept } from '@/ui/useKept';
import { Sidebar } from './Sidebar';
import { CommandPalette } from './CommandPalette';
import { TaskEditorProvider } from '@/features/tasks/TaskEditor';
import { EventEditorProvider } from '@/features/calendar/EventEditor';
import { AppBadge } from '@/app/AppBadge';
import { TapSound } from '@/app/TapSound';
import { BottomNav } from './BottomNav';
import { QuickAddProvider, useQuickAdd } from '@/features/quick/QuickAdd';
import { runAutoBackupIfDue } from '@/data/backupRepo';
import { useActiveStop } from '@/features/focus/activeStop';
import { FocusEnd } from '@/features/focus/FocusEnd';
import { FocusProvider, useFocus, useFocusNow } from '@/features/focus/FocusProvider';
import { NotificationsProvider } from '@/features/notifications/NotificationsProvider';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { usePhone } from '@/ui/useMedia';
import { ModuleTip, tipModuleFor } from '@/features/help/ModuleTip';
import { ModuleNow } from '@/features/now/ModuleNow';
import { HeaderCompact } from '@/ui/PageHeader';
import { QuickPrivacyButton, QuickPrivacyProvider } from '@/features/security/QuickPrivacy';
import { formatClock, phaseElapsed, phaseRemaining } from '@/domain/focus';

const NEXT_THEME: Record<ThemeSetting, ThemeSetting> = { auto: 'light', light: 'dark', dark: 'auto' };

/** Editores e serviços que podem ser abertos de qualquer tela (também de dentro do parque). */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <TaskEditorProvider>
      <EventEditorProvider>
        <FocusProvider>
          <NotificationsProvider>
            <QuickPrivacyProvider>
              <AutoSync />
              <TapSound />
              <AppBadge />
              <AutoBackup />
              <QuickAddProvider>
                {children}
                <FocusEnd />
              </QuickAddProvider>
            </QuickPrivacyProvider>
          </NotificationsProvider>
        </FocusProvider>
      </EventEditorProvider>
    </TaskEditorProvider>
  );
}

/** Cópia interna diária (Parte 25.2): alguns segundos depois de abrir o app, sem travar a tela. */
function AutoBackup() {
  const { t } = useSettings();
  const toast = useToast();
  useEffect(() => {
    const id = window.setTimeout(() => void runAutoBackupIfDue().catch(() => toast.show(t('backup.autoFailed'), 'error')), 4000);
    return () => window.clearTimeout(id);
  }, []);
  return null;
}

/** Control Room: as telas 2D dos módulos (os serviços vêm de AppProviders, montado uma vez em App.tsx). */
export function AppShell() {
  return <Shell />;
}

function Shell() {
  const { settings, update, t } = useSettings();
  // Lido depois da montagem: o parque grava o lugar ao desmontar, e isso acontece depois deste render.
  const [fromPark, setFromPark] = useState(() => !!readParkContext());
  useEffect(() => setFromPark(!!readParkContext()), []);
  const phone = usePhone();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const location = useLocation();
  // Dentro de uma parte do módulo (?view=…), o cartão e a dica dele saem da frente.
  const view = new URLSearchParams(location.search).get('view');
  const inner = view !== null;
  const nav = useNavigationType();
  useKeepPlace(`${location.pathname}?${view ?? ''}`, nav === 'PUSH' && !(location.state as { back?: boolean } | null)?.back, nav !== 'REPLACE');
  useEffect(() => forgetKept(location.pathname), [location.pathname]);

  // O Home e o seletor continuam o Control Room de onde a pessoa estava.
  useEffect(() => rememberControlPath(location.pathname), [location.pathname]);


  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  const themeIcon = settings.theme === 'auto' ? <Monitor className="h-[18px] w-[18px]" /> : settings.theme === 'light' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />;
  const initial = (settings.profile.displayName.trim()[0] ?? 'R').toUpperCase();

  return (
    <div className="ambient flex h-full">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">
        {t('app.skipToContent')}
      </a>

      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex safe-h-16 shrink-0 items-center gap-2 bg-bg/60 px-3 backdrop-blur-xl safe-top sm:px-6">
          <Link to="/" className="flex items-center gap-2 px-1 md:hidden" aria-label={t('home.nav.home')}>
            <Logo size={32} className="h-8 w-8" animated />
          </Link>
          {/* Só para quem veio do Campus: volta ao mesmo lugar. O 3D mora em Módulos → Mundo 3D. */}
          {fromPark && <ExperienceSwitch current="control" />}

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label={t('search.open')}
            className="ml-auto flex h-11 w-11 shrink-0 items-center justify-center gap-3 rounded-xl bg-surface-2/80 text-sm sm:w-auto sm:min-w-0 sm:shrink sm:justify-start sm:px-3.5 text-subtle ring-1 ring-inset ring-line transition hover:text-fg md:ml-0 md:w-80"
          >
            <Search className="h-4 w-4 shrink-0" aria-hidden />
            <span className="hidden truncate sm:inline">{t('search.placeholder')}</span>
            <kbd className="ml-auto hidden rounded-md bg-surface px-1.5 py-0.5 text-[0.7rem] ring-1 ring-line md:block [@media(pointer:coarse)]:!hidden">{t('search.hint')}</kbd>
          </button>

          <div className="flex items-center gap-1 sm:ml-auto">
            <AddButton />
            <FocusPill />
            <NotificationBell />
            <QuickPrivacyButton />

            {!online && (
              <span className="inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-full bg-warning/15 text-xs font-medium text-warning sm:mr-1 sm:h-auto sm:w-auto sm:px-3 sm:py-1" role="status">
                <WifiOff className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden />
                <span className="sr-only sm:not-sr-only">{t('pwa.offline')}</span>
              </span>
            )}
            <IconButton
              label={`${t('settings.appearance.theme')}: ${t(`theme.${settings.theme}`)}`}
              icon={themeIcon}
              onClick={() => void update((s) => ({ ...s, theme: NEXT_THEME[s.theme] }))}
              className="hidden sm:inline-flex"
            />
            <Link
              to="/profile"
              aria-label={t('modules.profile')}
              className="relative ml-1 flex h-9 w-9 items-center justify-center rounded-full bg-brand after:absolute after:-inset-1 text-sm font-semibold text-white shadow-glow"
            >
              {initial}
            </Link>
          </div>
        </header>

        <main id="main" tabIndex={-1} className="flex-1 overflow-y-auto overscroll-contain focus:outline-none">
          <div key={location.pathname} className="mx-auto w-full max-w-6xl animate-fade-up px-4 pb-16 pt-6 sm:px-8 sm:pt-8">
            {!inner && <ModuleTip key={location.pathname} pathname={location.pathname} />}
            {!inner && <ModuleNow pathname={location.pathname} />}
            <HeaderCompact.Provider value={phone && tipModuleFor(location.pathname) !== null}>
              <Outlet />
            </HeaderCompact.Provider>
          </div>
        </main>
        <BottomNav />
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}

/** Tela nova começa do topo; voltar mantém o lugar. Quem rola é o #main, e não a página. */
function useKeepPlace(place: string, fresh: boolean, restore: boolean) {
  const places = useRef(new Map<string, number>());
  const here = useRef(place);
  useLayoutEffect(() => {
    here.current = place;
    const main = document.getElementById('main');
    if (!main) return;
    if (fresh) {
      places.current.delete(place);
      main.scrollTo?.({ top: 0 });
      return;
    }
    if (!restore) return;
    const top = places.current.get(place) ?? 0;
    // A lista chega do banco aos poucos: tenta até caber, e larga assim que a pessoa mexe.
    let frame = 0;
    const until = performance.now() + 1500;
    const go = () => {
      main.scrollTop = top;
      if (Math.abs(main.scrollTop - top) > 2 && performance.now() < until) frame = requestAnimationFrame(go);
      else places.current.set(place, main.scrollTop);
    };
    const stop = () => cancelAnimationFrame(frame);
    go();
    main.addEventListener('pointerdown', stop);
    main.addEventListener('wheel', stop, { passive: true });
    return () => {
      stop();
      main.removeEventListener('pointerdown', stop);
      main.removeEventListener('wheel', stop);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place]);
  useEffect(() => {
    const main = document.getElementById('main');
    const see = () => places.current.set(here.current, main!.scrollTop);
    main?.addEventListener('scroll', see, { passive: true });
    return () => main?.removeEventListener('scroll', see);
  }, []);
}

/** "+" do computador e do tablet (no celular ele fica na barra de baixo). */
function AddButton() {
  const { t } = useSettings();
  const quick = useQuickAdd();
  return (
    <button type="button" onClick={() => quick.open()} className="mr-1 hidden h-10 items-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-semibold text-white transition hover:brightness-110 active:scale-95 md:inline-flex">
      <Plus className="h-4 w-4" aria-hidden />
      {t('quickAdd.open')}
    </button>
  );
}

/** Timer do Focus visível em qualquer tela, enquanto há uma sessão (leva de volta ao Focus). */
function FocusPill() {
  const { t } = useSettings();
  const { timer } = useFocus();
  const now = useFocusNow();
  const active = useActiveStop();
  const location = useLocation();
  if (!timer || location.pathname === '/focus' || (location.pathname === '/' && active)) return null;
  const remaining = phaseRemaining(timer, now);
  const clock = formatClock(timer.waiting ? (timer.phaseMs ?? 0) : (remaining ?? phaseElapsed(timer, now)));
  const paused = timer.runningSince === null;
  return (
    <Link
      to="/focus"
      aria-label={`${t('modules.focus')}: ${t(`focus.phases.${timer.phase}`)} ${clock}`}
      className={cn(
        'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-sm font-semibold tabular ring-1 ring-inset transition sm:mr-1 sm:px-3',
        paused ? 'bg-surface-2 text-muted ring-line' : 'bg-accent/15 text-accent ring-accent/30 hover:bg-accent/25',
      )}
    >
      {/* No celular só o tempo, para o topo caber; pausado fica cinza. */}
      {paused ? <Pause className="hidden h-3.5 w-3.5 sm:block" aria-hidden /> : <Timer className="hidden h-3.5 w-3.5 sm:block" aria-hidden />}
      {clock}
    </Link>
  );
}
