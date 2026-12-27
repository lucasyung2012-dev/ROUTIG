import { Link } from 'react-router-dom';
import { CircleHelp, Settings, Trash2, UserRound } from 'lucide-react';
import { MODULE_COLORS } from '@/app/moduleColors';
import { MODULES } from '@/app/modules';
import { useSettings } from '@/app/SettingsProvider';
import { useLiveQuery } from 'dexie-react-hooks';
import { loadAreaFacts, type AreaFact } from '@/data/areaFacts';
import { todayKey } from '@/domain/dates';
import { AreaArt } from './AreaArt';
import { visibleModules } from '@/domain/settings';

/** Todos os módulos numa tela só, com Configurações, perfil e ajuda no topo. */
export function ModulesPage() {
  const { t, settings } = useSettings();
  const today = todayKey();
  const facts = useLiveQuery(() => loadAreaFacts(today, settings.weekStartsOn), [today, settings.weekStartsOn]);
  const say = (f: AreaFact): string => {
    if (f.k === 'next') return t(f.day === 'today' ? 'hub.facts.nextToday' : 'hub.facts.nextTomorrow', { title: f.title, time: f.time });
    if (f.k === 'exam') return f.n === 0 ? t('hub.facts.examToday', { title: f.title }) : t('hub.facts.exam', { title: f.title, count: f.n });
    if (f.k === 'sport') return f.n === 0 ? t('hub.facts.sportToday', { title: f.title }) : t('hub.facts.sport', { title: f.title, count: f.n });
    if (f.k === 'song' || f.k === 'read' || f.k === 'note') return f.title;
    if (f.k === 'habits') return t('hub.facts.habits', { done: f.n, total: f.of ?? f.n });
    if (f.k === 'clear') return t('hub.facts.clear');
    return 'n' in f ? t(`hub.facts.${f.k}`, { count: f.n ?? 0 }) : '';
  };
  const account = [
    { to: '/settings', label: t('hub.settings'), icon: Settings, spin: true },
    { to: '/profile', label: t('hub.profile'), icon: UserRound, spin: false },
    { to: '/settings/trash', label: t('settings.sections.trash'), icon: Trash2, spin: false },
    { to: '/help', label: t('hub.help'), icon: CircleHelp, spin: false },
  ];
  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-fg">{t('hub.title')}</h1>
        <p className="mt-1 text-muted">{t('hub.hint')}</p>
      </header>
      <section aria-labelledby="hub-you">
        <h2 id="hub-you" className="sr-only">
          {t('hub.you')}
        </h2>
        <ul className="grid grid-cols-[1.3fr_1fr_1fr_1fr] gap-2 sm:gap-3">
          {account.map(({ to, label, icon: Icon, spin }) => (
            <li key={to}>
              <Link to={to} className="group flex h-[4.75rem] flex-col items-center justify-center gap-1.5 rounded-2xl bg-surface px-1 shadow-soft text-center text-[0.72rem] font-semibold text-fg min-[380px]:text-xs sm:text-sm transition active:scale-95">
                <Icon className={spin ? 'h-6 w-6 text-accent transition-transform duration-500 group-hover:rotate-90 group-active:rotate-180' : 'h-6 w-6 text-accent transition-transform group-active:scale-125'} aria-hidden />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {visibleModules(settings).map((id, i) => {
          const fact = facts?.[id];
          const [, b] = MODULE_COLORS[id];
          return (
            <li key={id} className="animate-pop max-sm:last:odd:col-span-2" style={{ animationDelay: `${i * 32}ms` }}>
              <Link to={MODULES[id].path} className="on-grid group relative flex h-44 flex-col justify-end overflow-hidden rounded-3xl p-4 text-white transition duration-200 hover:-translate-y-0.5 active:scale-95" style={{ backgroundColor: b }}>
                <AreaArt id={id} className="absolute right-0 top-1 h-[6.25rem] w-auto transition duration-300 group-hover:scale-105 group-active:scale-110" />
                <span className="relative text-lg font-bold leading-tight">{t(`modules.${id}`)}</span>
                <span className="relative line-clamp-2 min-h-[2.2rem] text-sm font-medium leading-tight text-white/90">{fact ? say(fact) : t(`hub.lines.${id}`)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
