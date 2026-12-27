import { NavLink } from 'react-router-dom';
import { CalendarDays, LayoutGrid, NotebookText, Plus, Route, type LucideIcon } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { useQuickAdd } from '@/features/quick/QuickAdd';
import { cn } from '@/ui/cn';

/** Celular: as quatro telas do dia a dia e o "+" no meio. */
export function BottomNav() {
  const { t } = useSettings();
  const quick = useQuickAdd();
  return (
    <nav aria-label={t('hub.nav')} className="relative z-30 grid shrink-0 grid-cols-5 items-end bg-surface/90 shadow-[0_-10px_30px_-18px_rgb(var(--shadow)/0.4)] px-1 pb-[max(0.375rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-xl md:hidden">
      <Tab to="/" end icon={Route} label={t('today.title')} />
      <Tab to="/calendar" icon={CalendarDays} label={t('modules.calendar')} />
      <button type="button" onClick={() => quick.open()} aria-label={t('quickAdd.open')} className="group mx-auto -mt-6 flex h-[60px] w-[60px] items-center justify-center rounded-full bg-logo text-white ring-[5px] ring-surface transition active:scale-90">
        <Plus className="h-8 w-8 transition-transform duration-300 group-active:rotate-90" strokeWidth={2.6} aria-hidden />
      </button>
      <Tab to="/journal" icon={NotebookText} label={t('journal.title')} />
      <Tab to="/modules" icon={LayoutGrid} label={t('hub.title')} />
    </nav>
  );
}

function Tab({ to, end, icon: Icon, label }: { to: string; end?: boolean; icon: LucideIcon; label: string }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => cn('flex h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl text-[0.7rem] font-semibold transition active:scale-90', isActive ? 'text-accent' : 'text-muted')}>
      {({ isActive }) => (
        <>
          <span key={String(isActive)} className={cn('flex h-7 w-12 items-center justify-center rounded-full', isActive && 'animate-hop bg-accent/15')}>
            <Icon className="h-[22px] w-[22px]" aria-hidden />
          </span>
          <span className="max-w-full truncate">{label}</span>
        </>
      )}
    </NavLink>
  );
}
