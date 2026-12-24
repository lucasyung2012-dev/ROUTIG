import { useState } from 'react';
import { BellRing, Check, Clock, Minus, MoonStar, Plus, Smartphone } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { badgeOn, badgeSupported, setBadgeOn } from '@/app/AppBadge';
import { pushSupported } from '@/data/pushRepo';
import { fromMinutes, toMinutes } from '@/domain/events';
import { DEFAULT_NOTIF_CONFIG, type NotifConfig } from '@/domain/notifications';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { SquareTabs } from '@/ui/SquareTabs';
import { Surface } from '@/ui/Surface';
import { Switch } from '@/ui/Switch';
import { useToast } from '@/ui/toast';
import { NOTIF_LOOK, NOTIF_ORDER } from './look';
import { useNotifications } from './NotificationsProvider';

/** Uma linha com − e +: a hora ou a antecedência muda num toque, sem abrir lista. */
function Step({ label, hint, value, onLess, onMore }: { label: string; hint?: string; value: string; onLess: (() => void) | null; onMore: (() => void) | null }) {
  const { t } = useSettings();
  const btn = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-3 text-fg transition active:scale-90 disabled:opacity-35';
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="min-w-0 flex-1 basis-24">
        <p className="font-semibold text-fg">{label}</p>
        {hint && <p className="text-sm text-muted">{hint}</p>}
      </div>
      <div className="flex items-center gap-1.5">
        <button type="button" className={btn} disabled={!onLess} onClick={() => onLess?.()} aria-label={`${t('notif.cfg.less')}: ${label}`}>
          <Minus className="h-5 w-5" aria-hidden />
        </button>
        <span aria-live="polite" className="min-w-[4rem] text-center text-lg font-bold tabular text-fg">
          {value}
        </span>
        <button type="button" className={btn} disabled={!onMore} onClick={() => onMore?.()} aria-label={`${t('notif.cfg.more')}: ${label}`}>
          <Plus className="h-5 w-5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

const DAY = 24 * 60;
function TimeStep({ label, hint, value, onChange }: { label: string; hint?: string; value: string; onChange: (v: string) => void }) {
  const move = (d: number) => () => onChange(fromMinutes((toMinutes(value) + d + DAY) % DAY));
  return <Step label={label} hint={hint} value={value} onLess={move(-30)} onMore={move(30)} />;
}
function ListStep({ label, hint, list, value, show, onChange }: { label: string; hint?: string; list: number[]; value: number; show: (n: number) => string; onChange: (v: number) => void }) {
  const less = [...list].reverse().find((x) => x < value);
  const more = list.find((x) => x > value);
  return <Step label={label} hint={hint} value={show(value)} onLess={less === undefined ? null : () => onChange(less)} onMore={more === undefined ? null : () => onChange(more)} />;
}

/** Settings → Notificações, em quatro partes: o que avisar, quando, silêncio e o aparelho. */
export function NotificationsSection() {
  const { t } = useSettings();
  const toast = useToast();
  const n = useNotifications();
  const c = n.config;
  const set = (p: Partial<NotifConfig>) => void n.setConfig({ ...c, ...p });
  const muteFor = (hours: number | null) => set({ muteUntil: hours === null ? null : new Date(Date.now() + hours * 3_600_000).toISOString() });
  const muted = !!c.muteUntil && new Date(c.muteUntil) > new Date();
  const days = (d: number) => (d === 0 ? t('notif.cfg.sameDay') : t('today.days', { count: d }));

  const what = (
    <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
      {NOTIF_ORDER.map((k) => {
        const on = !!c.enabled[k];
        const [Icon, bg] = NOTIF_LOOK[k];
        return (
          <li key={k}>
            <button type="button" aria-pressed={on} onClick={() => set({ enabled: { ...c.enabled, [k]: !on } })} className={cn('flex h-full min-h-[7rem] w-full flex-col items-start justify-between gap-3 rounded-3xl p-3.5 text-left ring-2 ring-inset transition active:scale-95', on ? 'bg-accent/10 ring-accent/50' : 'bg-surface-2 ring-transparent')}>
              <span className="flex w-full items-start justify-between">
                <span style={on ? { backgroundColor: bg } : undefined} className={cn('flex h-11 w-11 items-center justify-center rounded-2xl', on ? 'text-white' : 'bg-surface-3 text-muted')}>
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                {on && (
                  <span className="flex h-6 w-6 animate-pop items-center justify-center rounded-full bg-accent text-white">
                    <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
                  </span>
                )}
              </span>
              <span className={cn('text-sm font-semibold leading-tight', on ? 'text-fg' : 'text-muted')}>{t(`notif.categories.${k}`)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );

  const when = (
    <>
      <Surface className="flex flex-col gap-5">
        <TimeStep label={t('notif.cfg.dailyTime')} hint={t('notif.cfg.dailyTimeHint')} value={c.dailyTime} onChange={(v) => set({ dailyTime: v })} />
        <TimeStep label={t('notif.cfg.habitTime')} hint={t('notif.cfg.nightHint')} value={c.habitTime} onChange={(v) => set({ habitTime: v })} />
      </Surface>
      <Surface className="flex flex-col gap-5">
        <h2 className="text-lg font-bold text-fg">{t('notif.cfg.ahead')}</h2>
        <ListStep label={t('notif.cfg.eventsShort')} hint={t('notif.cfg.eventDefaultHint')} list={[0, 5, 10, 15, 30, 60, 120]} value={c.eventDefaultMin} show={(m) => (m === 0 ? t('notif.cfg.none') : `${m} min`)} onChange={(v) => set({ eventDefaultMin: v })} />
        <ListStep label={t('notif.cfg.assessmentDays')} list={[0, 1, 2, 3, 5, 7, 14]} value={c.assessmentDays} show={days} onChange={(v) => set({ assessmentDays: v })} />
        <ListStep label={t('notif.cfg.goalDays')} list={[0, 1, 3, 7, 14, 30]} value={c.goalDays} show={days} onChange={(v) => set({ goalDays: v })} />
      </Surface>
      {c.enabled.report && (
        <Surface className="flex flex-col gap-4">
          {(['dayReport', 'reportAfternoon', 'reportNight'] as const).map((k) => (
            <div key={k} className="flex flex-col gap-3">
              <Switch checked={!!c[k]} onChange={(v) => set({ [k]: v ? DEFAULT_NOTIF_CONFIG[k] : null })} label={t(`notif.cfg.${k}`)} />
              {c[k] && <TimeStep label={t('notif.cfg.hour')} value={c[k]} onChange={(v) => set({ [k]: v })} />}
            </div>
          ))}
        </Surface>
      )}
    </>
  );

  const quiet = (
    <>
      <Surface className="flex flex-col gap-3">
        <p className="font-semibold text-fg">{muted ? t('notif.cfg.mutedNow') : t('notif.cfg.muteFor')}</p>
        {muted ? (
          <Button size="lg" variant="primary" onClick={() => muteFor(null)}>
            {t('notif.cfg.unmute')}
          </Button>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {[1, 4, 12].map((h) => (
              <Button key={h} size="lg" variant="secondary" className="whitespace-nowrap px-2" onClick={() => muteFor(h)}>
                {t('notif.cfg.hours', { count: h })}
              </Button>
            ))}
          </div>
        )}
      </Surface>
      <Surface className="flex flex-col gap-4">
        <Switch checked={c.quiet.on} onChange={(v) => set({ quiet: { ...c.quiet, on: v } })} label={t('notif.cfg.quiet')} hint={t('notif.cfg.quietHint')} />
        {c.quiet.on && (
          <>
            <TimeStep label={t('notif.cfg.from')} value={c.quiet.from} onChange={(v) => set({ quiet: { ...c.quiet, from: v } })} />
            <TimeStep label={t('notif.cfg.to')} value={c.quiet.to} onChange={(v) => set({ quiet: { ...c.quiet, to: v } })} />
          </>
        )}
        <Switch checked={c.pauseDuringFocus} onChange={(v) => set({ pauseDuringFocus: v })} label={t('notif.cfg.focus')} hint={t('notif.cfg.focusHint')} />
      </Surface>
    </>
  );

  const device = (
    <Surface className="flex flex-col gap-4">
      {n.support === 'granted' ? (
        <>
          <Switch checked={c.system} onChange={(v) => set({ system: v })} label={t('notif.cfg.useDevice')} hint={t(pushSupported() ? 'notif.cfg.robotOn' : 'notif.cfg.limitsOpen')} />
          <Button variant="secondary" size="lg" onClick={() => void n.sendTest().then((ok) => toast.show(ok ? t('notif.cfg.testSent') : t('notif.cfg.testFailed'), ok ? 'success' : 'error'))}>
            {t('notif.cfg.test')}
          </Button>
        </>
      ) : (
        <>
          <p className="text-fg">{t(`notif.support.${n.support}`)}</p>
          {n.support === 'unsupported' && <p className="text-sm text-muted">{t('notif.cfg.limitsIos')}</p>}
          {n.support === 'default' && (
            <Button variant="primary" size="lg" onClick={() => void n.requestPermission().then((s) => s === 'granted' && set({ system: true }))}>
              {t('notif.cfg.allow')}
            </Button>
          )}
        </>
      )}
      {badgeSupported() && <BadgeSwitch />}
      <Switch checked={c.hideContent} onChange={(v) => set({ hideContent: v })} label={t('notif.cfg.hideContent')} hint={t('notif.cfg.hideContentHint')} />
      {pushSupported() && <p className="text-sm text-muted">{t('notif.cfg.robotPrivacy')}</p>}
    </Surface>
  );

  return (
    <SquareTabs
      label={t('notif.title')}
      tabs={[
        { id: 'what', label: t('notif.cfg.tabWhat'), icon: BellRing, body: what },
        { id: 'when', label: t('notif.cfg.tabWhen'), icon: Clock, body: when },
        { id: 'quiet', label: t('notif.cfg.tabQuiet'), icon: MoonStar, filled: muted || c.quiet.on, body: quiet },
        { id: 'device', label: t('notif.cfg.tabDevice'), icon: Smartphone, body: device },
      ]}
    />
  );
}

function BadgeSwitch() {
  const { t } = useSettings();
  const [on, setOn] = useState(badgeOn);
  return (
    <Switch
      checked={on}
      onChange={(v) => {
        setOn(v);
        setBadgeOn(v);
      }}
      label={t('notif.cfg.badge')}
      hint={t('notif.cfg.badgeHint')}
    />
  );
}
