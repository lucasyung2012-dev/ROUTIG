import { Link } from 'react-router-dom';
import { ChevronRight, CircleHelp, Settings, UserRound } from 'lucide-react';
import { WORLD_PATH } from '@/app/experience';
import { MODULE_COLORS } from '@/app/moduleColors';
import { MODULES } from '@/app/modules';
import { useSettings } from '@/app/SettingsProvider';
import { visibleModules } from '@/domain/settings';
import { Scenery } from '@/features/today/Scenery';
import { usePeriod } from '@/features/home/period';

/** Todos os módulos numa tela só, com a conta logo abaixo e o mundo 3D por último. */
export function ModulesPage() {
  const { t, settings } = useSettings();
  const period = usePeriod();
  const account = [
    { to: '/settings', label: t('hub.settings'), icon: Settings, spin: true },
    { to: '/profile', label: t('hub.profile'), icon: UserRound, spin: false },
    { to: '/help', label: t('hub.help'), icon: CircleHelp, spin: false },
  ];
  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-fg">{t('hub.title')}</h1>
        <p className="mt-1 text-muted">{t('hub.hint')}</p>
      </header>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {visibleModules(settings).map((id, i) => {
          const Icon = MODULES[id].icon;
          const [a, b] = MODULE_COLORS[id];
          return (
            <li key={id} className="animate-pop" style={{ animationDelay: `${i * 32}ms` }}>
              <Link to={MODULES[id].path} className="group relative flex h-32 flex-col justify-end overflow-hidden rounded-3xl p-4 text-white transition duration-200 hover:-translate-y-0.5 active:scale-95" style={{ backgroundImage: `linear-gradient(150deg, ${a}, ${b})` }}>
                <Icon className="absolute -right-4 -top-4 h-24 w-24 rotate-12 opacity-25 transition duration-300 group-hover:rotate-0 group-hover:scale-110 group-active:rotate-0" strokeWidth={1.6} aria-hidden />
                <span className="font-bold leading-tight">{t(`modules.${id}`)}</span>
                <span className="text-sm leading-tight text-white/90">{t(`hub.lines.${id}`)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <section aria-labelledby="hub-you">
        <h2 id="hub-you" className="mb-3 text-lg font-semibold text-fg">
          {t('hub.you')}
        </h2>
        <ul className="grid grid-cols-3 gap-3">
          {account.map(({ to, label, icon: Icon, spin }) => (
            <li key={to}>
              <Link to={to} className="group flex h-24 flex-col items-center justify-center gap-2 rounded-3xl bg-surface-2 px-1 text-center text-sm font-semibold text-fg transition active:scale-95">
                <Icon className={spin ? 'h-6 w-6 text-accent transition-transform duration-500 group-hover:rotate-90 group-active:rotate-180' : 'h-6 w-6 text-accent transition-transform group-active:scale-125'} aria-hidden />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <Link to={WORLD_PATH} className="group flex items-center gap-4 rounded-3xl bg-surface-2 p-3 transition active:scale-[0.98]">
        <Scenery period={period} className="h-16 w-24 shrink-0 rounded-2xl" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-fg">{t('hub.world')}</span>
          <span className="block text-sm text-muted">{t('hub.worldHint')}</span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted transition group-hover:translate-x-1" aria-hidden />
      </Link>
    </div>
  );
}
