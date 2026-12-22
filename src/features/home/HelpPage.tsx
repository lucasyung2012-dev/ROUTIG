import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Flag, MessageCircle, Play } from 'lucide-react';
import { MODULE_COLORS } from '@/app/moduleColors';
import { MODULES } from '@/app/modules';
import { useSettings } from '@/app/SettingsProvider';
import { visibleModules } from '@/domain/settings';
import { ModuleGuide } from '@/features/help/ModuleGuide';
import { SectionBody } from '@/features/settings/SettingsPage';
import { Scenery } from '@/features/today/Scenery';
import { Dialog } from '@/ui/Dialog';
import type { NavModuleId } from '@/app/modules';
import { usePeriod } from './period';

const START = [
  { id: 'tell', icon: MessageCircle, bg: 'linear-gradient(145deg,#8B7BFF,#5B3FE0)' },
  { id: 'go', icon: Play, bg: 'linear-gradient(145deg,#FB923C,#E5484D)' },
  { id: 'arrive', icon: Flag, bg: 'linear-gradient(145deg,#2DD4BF,#0E8F83)' },
] as const;
const QUESTIONS = ['miss', 'busy', 'holiday', 'smart', 'alerts', 'devices', 'erase', 'offline'] as const;
const LINKS: Partial<Record<(typeof QUESTIONS)[number], { to: string; label: 'settings.sections.notifications' | 'settings.sections.account' | 'hub.settings' }>> = {
  alerts: { to: '/settings/notifications', label: 'settings.sections.notifications' },
  devices: { to: '/settings/account', label: 'settings.sections.account' },
  erase: { to: '/settings', label: 'hub.settings' },
};

/** Ajuda: como o app funciona em três passos, cada módulo por dentro e as dúvidas mais comuns. */
export function HelpPage() {
  const { t, settings } = useSettings();
  const period = usePeriod();
  const [guide, setGuide] = useState<NavModuleId | null>(null);
  return (
    <div className="flex flex-col gap-8">
      <header className="relative overflow-hidden rounded-[2rem]">
        <Scenery period={period} className="h-52 w-full sm:h-60" />
        <div className="absolute inset-x-0 top-0 p-5 text-white">
          <h1 className="text-3xl font-bold tracking-tight">{t('home.nav.help')}</h1>
          <p className="mt-1 max-w-[16rem] text-white/95">{t('guide.lead')}</p>
        </div>
      </header>

      <section aria-label={t('guide.start')}>
        <ol className="grid gap-3 sm:grid-cols-3">
          {START.map(({ id, icon: Icon, bg }, i) => (
            <li key={id} className="flex animate-pop items-center gap-4 rounded-3xl bg-surface p-4 shadow-soft ring-1 ring-line/70 sm:flex-col sm:items-start" style={{ animationDelay: `${i * 90}ms` }}>
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-white" style={{ backgroundImage: bg }}>
                <Icon className="h-7 w-7" aria-hidden />
              </span>
              <span>
                <span className="block font-bold text-fg">{t(`guide.steps.${id}.title`)}</span>
                <span className="mt-0.5 block text-sm leading-snug text-muted">{t(`guide.steps.${id}.body`)}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h2 className="text-xl font-bold tracking-tight text-fg">{t('guide.modules')}</h2>
        <p className="mt-0.5 text-sm text-muted">{t('guide.modulesHint')}</p>
        <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
          {visibleModules(settings).map((id) => {
            const Icon = MODULES[id].icon;
            const [a, b] = MODULE_COLORS[id];
            return (
              <li key={id}>
                <button type="button" onClick={() => setGuide(id)} className="flex h-24 w-full flex-col items-center justify-center gap-2 rounded-2xl bg-surface-2 px-1 text-sm font-semibold text-fg transition active:scale-95">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl text-white" style={{ backgroundImage: `linear-gradient(145deg, ${a}, ${b})` }}>
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  {t(`modules.${id}`)}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2 className="text-xl font-bold tracking-tight text-fg">{t('guide.questions')}</h2>
        <div className="mt-3 flex flex-col gap-2">
          {QUESTIONS.map((q) => {
            const link = LINKS[q];
            return (
              <details key={q} className="group rounded-2xl bg-surface shadow-soft ring-1 ring-line/70">
                <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 font-semibold text-fg [&::-webkit-details-marker]:hidden">
                  <span className="flex-1">{t(`guide.faq.${q}.q`)}</span>
                  <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform duration-300 group-open:rotate-180" aria-hidden />
                </summary>
                <div className="animate-fade-up px-4 pb-4 leading-relaxed text-muted">
                  <p>{t(`guide.faq.${q}.a`)}</p>
                  {link && (
                    <Link to={link.to} className="mt-3 inline-flex h-11 items-center rounded-xl bg-accent/10 px-4 font-semibold text-accent">
                      {t('guide.open', { name: t(link.label) })}
                    </Link>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      </section>

      <details className="group">
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-muted">{t('guide.extra')}</summary>
        <div className="mt-3">
          <SectionBody id="help" />
        </div>
      </details>

      {guide && (
        <Dialog open onClose={() => setGuide(null)} closeLabel={t('common.close')} title={t(`modules.${guide}`)} size="sm">
          <div className="pb-5">
            <ModuleGuide id={guide} />
            <Link to={MODULES[guide].path} className="mt-4 flex h-12 items-center justify-center rounded-2xl bg-brand font-bold text-white transition active:scale-95">
              {t('guide.open', { name: t(`modules.${guide}`) })}
            </Link>
          </div>
        </Dialog>
      )}
    </div>
  );
}
