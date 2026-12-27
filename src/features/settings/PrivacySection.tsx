import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { BarChart3, BellRing, ChevronRight, Eye, EyeOff, LayoutDashboard, Wallet } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { MODULE_COLORS } from '@/app/moduleColors';
import { MODULES, type NavModuleId } from '@/app/modules';
import { loadPrivacy, savePrivacy } from '@/data/privacyRepo';
import { PLACE_MODULES, PRIVACY_PLACES, QUICK_TARGETS, isShown, setShown, type PrivacyPlace, type PrivacyPrefs } from '@/domain/privacy';
import { useNotifications } from '@/features/notifications/NotificationsProvider';
import { useQuickPrivacy } from '@/features/security/QuickPrivacy';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';
import { Switch } from '@/ui/Switch';

const QUICK_ICON = { dashboard: LayoutDashboard, finance: Wallet, notifications: BellRing, insights: BarChart3 } as const;
const moduleOf = (m: string): NavModuleId => (m === 'events' ? 'calendar' : (m as NavModuleId));

/** Privacidade (Parte 26.1, 26.4 e 26.5): o que aparece em cada lugar, e a privacidade rápida. */
export function PrivacySection() {
  const { t } = useSettings();
  const qp = useQuickPrivacy();
  const n = useNotifications();
  const prefs = useLiveQuery(() => loadPrivacy(), []);
  const [place, setPlace] = useState<PrivacyPlace>('search');
  if (!prefs) return null;
  const save = (p: PrivacyPrefs) => {
    playSfx('tap');
    void savePrivacy(p);
  };
  return (
    <div className="flex flex-col gap-8">
      <section className="on-grid rounded-3xl p-5 text-white" style={{ backgroundColor: qp.on ? '#0C7D63' : '#5A6385' }} aria-labelledby="pv-quick">
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-black/20">{qp.on ? <EyeOff className="h-7 w-7" aria-hidden /> : <Eye className="h-7 w-7" aria-hidden />}</span>
          <div className="min-w-0">
            <h3 id="pv-quick" className="font-display text-2xl font-bold tracking-tight">{t('privacy.quick.title')}</h3>
            <p className="leading-snug">{t(qp.on ? 'privacy.quick.isOn' : 'privacy.quick.isOff')}</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2" role="group" aria-labelledby="pv-quick">
          {QUICK_TARGETS.filter((q) => q !== 'dashboard').map((q) => {
            const Icon = QUICK_ICON[q];
            const on = prefs.quick.includes(q);
            return (
              <button key={q} type="button" aria-pressed={on} onClick={() => save({ ...prefs, quick: on ? prefs.quick.filter((x) => x !== q) : [...prefs.quick, q] })} className={cn('flex min-h-14 items-center gap-2.5 rounded-2xl px-3 py-2 text-left text-sm font-semibold leading-tight transition active:scale-95', on ? 'bg-white text-[#14121C]' : 'bg-black/20')}>
                <Icon className="h-5 w-5 shrink-0" aria-hidden />
                {t(`privacy.quick.targets.${q}`)}
              </button>
            );
          })}
        </div>
        <button type="button" onClick={qp.toggle} className="mt-3 min-h-12 w-full rounded-xl bg-black/25 px-5 font-semibold transition active:scale-95">
          {t(qp.on ? 'privacy.quick.turnOff' : 'privacy.quick.turnOn')}
        </button>
      </section>

      <section aria-labelledby="pv-where">
        <h3 id="pv-where" className="text-xl font-bold tracking-tight text-fg">{t('privacy.where.title')}</h3>
        <p className="text-muted">{t('privacy.where.hint')}</p>
        <div className="mt-3 grid grid-cols-2 gap-1.5" role="group" aria-labelledby="pv-where">
          {PRIVACY_PLACES.filter((p) => p !== 'dashboard').map((p) => (
            <button key={p} type="button" aria-pressed={place === p} onClick={() => setPlace(p)} className={cn('min-h-11 rounded-xl font-semibold transition active:scale-95', place === p ? 'bg-accent text-white' : 'bg-surface-2 text-fg')}>
              {t(`privacy.places.${p}`)}
            </button>
          ))}
        </div>
        <ul key={place} className="mt-3 grid animate-fade-up grid-cols-3 gap-2 sm:grid-cols-5">
          {PLACE_MODULES[place].map((m) => {
            const id = moduleOf(m);
            const Icon = MODULES[id].icon;
            const on = isShown(prefs, place, m);
            return (
              <li key={m}>
                <button type="button" aria-pressed={on} aria-label={t(`search.groups.${m}`)} onClick={() => save(setShown(prefs, place, m, !on))} className={cn('relative flex h-24 w-full flex-col justify-between rounded-2xl p-3 text-left text-sm font-semibold leading-tight transition active:scale-95', on ? 'text-white' : 'bg-surface-2 text-muted')} style={on ? { backgroundColor: MODULE_COLORS[id][1] } : undefined}>
                  <span className="flex items-center justify-between">
                    <Icon className="h-6 w-6" aria-hidden />
                    {on ? <Eye className="h-4 w-4" aria-hidden /> : <EyeOff className="h-4 w-4" aria-hidden />}
                  </span>
                  <span className={cn('hyphens-auto break-words', !on && 'line-through')}>{t(`search.groups.${m}`)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-sm text-muted">{t('privacy.where.financeNote')}</p>
      </section>

      <section aria-labelledby="pv-notif">
        <h3 id="pv-notif" className="mb-1 text-xl font-bold tracking-tight text-fg">{t('privacy.notif.title')}</h3>
        <Switch checked={n.config.hideContent} onChange={(v) => void n.setConfig({ ...n.config, hideContent: v })} label={t('notif.cfg.hideContent')} hint={t('notif.cfg.hideContentHint')} />
        <Link to="/settings/notifications" className="mt-1 flex min-h-11 items-center gap-1 font-semibold text-accent">
          {t('privacy.notif.more')}
          <ChevronRight className="h-4 w-4" aria-hidden />
        </Link>
      </section>

      <section aria-labelledby="pv-exp">
        <h3 id="pv-exp" className="text-xl font-bold tracking-tight text-fg">{t('privacy.exports.title')}</h3>
        <p className="mt-1 leading-relaxed text-muted">{t('privacy.exports.report')}</p>
        <p className="mt-1 leading-relaxed text-muted">{t('privacy.exports.backup')}</p>
      </section>
    </div>
  );
}
