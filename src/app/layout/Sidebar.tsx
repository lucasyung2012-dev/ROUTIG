import { NavLink } from 'react-router-dom';
import { CalendarDays, NotebookText, PanelLeftClose, PanelLeftOpen, Route, Settings, type LucideIcon } from 'lucide-react';
import { MODULE_COLORS } from '@/app/moduleColors';
import { MODULES, type NavModuleId } from '@/app/modules';
import { useSettings } from '@/app/SettingsProvider';
import { visibleModules } from '@/domain/settings';
import { Logo } from '@/brand/Logo';
import { IconButton } from '@/ui/IconButton';
import { useMedia } from '@/ui/useMedia';
import { cn } from '@/ui/cn';

/** Tablet e computador. No celular, a barra de baixo e a tela Módulos fazem esse papel. */
export function Sidebar() {
  const { settings, update, t } = useSettings();
  // iPad em pé: só os desenhos, para o conteúdo ter espaço.
  const narrow = useMedia('(max-width: 999px)');
  const compact = settings.nav.collapsed || narrow;
  // O Calendário já está lá em cima.
  const modules = visibleModules(settings).filter((id) => id !== 'calendar');
  const favorites = modules.filter((id) => settings.nav.favorites.includes(id));
  const groups = [
    { name: t('nav.favorites'), list: favorites },
    { name: t('nav.modules'), list: modules.filter((id) => !favorites.includes(id)) },
  ].filter((g) => g.list.length);

  return (
    <aside className={cn('relative z-40 hidden shrink-0 p-3 transition-[width] duration-300 md:block', compact ? 'w-[100px]' : 'w-[288px]')}>
      <div className="safe-top flex h-full flex-col overflow-hidden rounded-3xl bg-surface/80 shadow-lift">
        <NavLink to="/" end aria-label={t('home.nav.home')} className={cn('flex h-[4.5rem] shrink-0 items-center gap-3', compact ? 'justify-center' : 'px-5')}>
          <Logo size={38} className="h-[38px] w-[38px]" />
          {!compact && <span className="font-display text-2xl font-bold tracking-tight text-fg">{t('app.name')}</span>}
        </NavLink>

        <nav aria-label={t('nav.main')} className="flex-1 overflow-y-auto overflow-x-hidden px-3 pb-4">
          <div className="flex flex-col gap-1">
            <Main to="/" icon={Route} label={t('today.title')} compact={compact} />
            <Main to="/calendar" icon={CalendarDays} label={t('modules.calendar')} compact={compact} />
            <Main to="/journal" icon={NotebookText} label={t('journal.title')} compact={compact} />
          </div>
          {groups.map((g) => (
            <div key={g.name}>
              {compact ? <div className="mx-auto my-3 h-px w-8 bg-line" aria-hidden /> : <h2 className="mb-1 mt-5 px-2 font-display text-lg font-bold tracking-tight text-fg">{g.name}</h2>}
              <ul className={cn('grid', compact ? 'gap-2' : 'grid-cols-3 gap-x-1 gap-y-1')}>
                {g.list.map((id) => (
                  <Tile key={id} id={id as NavModuleId} compact={compact} />
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-line/60 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <Main to="/settings" icon={Settings} label={t('hub.settings')} compact={compact} />
        </div>
      </div>
      {!narrow && (
        <IconButton
          label={compact ? t('nav.expand') : t('nav.collapse')}
          icon={compact ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          size="sm"
          onClick={() => update((s) => ({ ...s, nav: { ...s.nav, collapsed: !s.nav.collapsed } }))}
          className="absolute -right-4 top-[calc(env(safe-area-inset-top)+1.25rem)] z-10 h-8 w-8 rounded-full bg-surface shadow-soft ring-1 ring-line"
        />
      )}
    </aside>
  );
}

/** Módulo: o mesmo quadradinho colorido da tela Módulos do celular. */
function Tile({ id, compact }: { id: NavModuleId; compact: boolean }) {
  const { t } = useSettings();
  const { icon: Icon, path } = MODULES[id];
  const label = t(`modules.${id}`);
  return (
    <li className="min-w-0">
      <NavLink
        to={path}
        aria-label={compact ? label : undefined}
        title={compact ? label : undefined}
        className={({ isActive }) => cn('flex flex-col items-center gap-1.5 rounded-2xl px-0.5 transition active:scale-95', compact ? 'py-1' : 'py-2', isActive ? 'bg-accent/15' : 'hover:bg-surface-2')}
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-xl text-white" style={{ backgroundColor: MODULE_COLORS[id][1] }}>
          <Icon className="h-[22px] w-[22px]" aria-hidden />
        </span>
        {!compact && <span className="line-clamp-2 w-full text-center text-xs font-medium leading-tight text-fg">{label}</span>}
      </NavLink>
    </li>
  );
}

function Main({ to, icon: Icon, label, compact }: { to: string; icon: LucideIcon; label: string; compact: boolean }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      aria-label={compact ? label : undefined}
      title={compact ? label : undefined}
      className={({ isActive }) => cn('flex h-12 items-center gap-3 rounded-2xl font-semibold transition active:scale-[0.97]', compact ? 'justify-center' : 'px-3.5', isActive ? 'bg-accent text-white' : 'text-fg hover:bg-surface-2')}
    >
      <Icon className="h-[22px] w-[22px] shrink-0" aria-hidden />
      {!compact && <span className="truncate">{label}</span>}
    </NavLink>
  );
}
