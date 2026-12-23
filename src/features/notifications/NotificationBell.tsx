import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, BellOff, ChevronRight, Settings2, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { Dialog } from '@/ui/Dialog';
import { IconButton } from '@/ui/IconButton';
import { NOTIF_GROUPS, NOTIF_LOOK } from './look';
import { useNotifications } from './NotificationsProvider';

/** O emoji do começo vira o desenho da linha; o resto é a frase. */
const split = (s: string): [string, string] => {
  const m = /^((?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic}[\u200d\ufe0f\p{Extended_Pictographic}]*))\s+(.*)$/su.exec(s);
  return m ? [m[1]!, m[2]!] : ['', s];
};

/** Central de avisos: os novos separados por assunto; tocar abre o assunto, o X tira. */
export function NotificationBell() {
  const { t, settings } = useSettings();
  const n = useNotifications();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const muted = !!n.config.muteUntil && new Date(n.config.muteUntil) > new Date();
  const count = n.unread.length;
  const go = (path: string) => {
    setOpen(false);
    navigate(path);
  };
  const groups = NOTIF_GROUPS.map((g) => ({ ...g, list: n.unread.filter((a) => g.categories.includes(a.category)).sort((a, b) => a.at.localeCompare(b.at)) })).filter((g) => g.list.length);
  const time = (iso: string) => new Intl.DateTimeFormat(settings.locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  return (
    <div className="relative">
      <IconButton label={count ? t('notif.bellCount', { count }) : t('notif.bell')} icon={muted ? <BellOff className="h-[18px] w-[18px]" /> : <Bell className="h-[18px] w-[18px]" />} onClick={() => setOpen(true)} aria-haspopup="dialog" />
      {count > 0 && <span className="pointer-events-none absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[0.625rem] font-bold text-white">{count > 9 ? '9+' : count}</span>}
      {open && (
        <Dialog open brand onClose={() => setOpen(false)} closeLabel={t('common.close')} title={t('notif.title')} description={count ? t('notif.newCount', { count }) : undefined}>
          <div className="flex flex-col gap-3 pb-4" data-private="notifications">
            {muted && <p className="rounded-2xl bg-surface-2 px-4 py-3 text-sm text-muted">{t('notif.mutedUntil', { time: new Intl.DateTimeFormat(settings.locale, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(n.config.muteUntil!)) })}</p>}
            {groups.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-center">
                <span className="flex h-20 w-20 animate-float items-center justify-center rounded-full bg-accent/10 text-accent">
                  <Bell className="h-9 w-9" aria-hidden />
                </span>
                <p className="mt-2 text-xl font-bold text-fg">{t('notif.emptyTitle')}</p>
                <p className="max-w-xs text-muted">{t('notif.emptyBody')}</p>
              </div>
            ) : (
              groups.map((g, k) => {
                const [Icon, bg] = NOTIF_LOOK[g.look];
                return (
                  <section key={g.id} aria-labelledby={`notif-${g.id}`} style={{ animationDelay: `${k * 60}ms` }} className="animate-fade-up">
                    <h3 id={`notif-${g.id}`} className="mb-2 mt-1 flex items-center gap-2.5 text-lg font-bold text-fg">
                      <span style={{ backgroundColor: bg }} className="flex h-8 w-8 items-center justify-center rounded-xl text-white">
                        <Icon className="h-[18px] w-[18px]" aria-hidden />
                      </span>
                      {t(`notif.groups.${g.id}`)}
                    </h3>
                    <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-surface-2">
                      {g.list.map((a) => {
                        const { title, body } = n.textOf(a);
                        const [emoji, about] = split(body || title);
                        return (
                          <li key={a.key} className="flex items-stretch">
                            <button
                              type="button"
                              className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-left transition active:bg-surface-3"
                              onClick={() => {
                                n.dismiss(a.key);
                                go(a.path);
                              }}
                            >
                              <span className="w-8 shrink-0 text-center text-2xl leading-none" aria-hidden>
                                {emoji}
                              </span>
                              <span className="min-w-0 flex-1 leading-snug">
                                <span className="block font-semibold text-fg">{body ? title : about}</span>
                                {body && <span className="block text-sm text-muted">{about}</span>}
                              </span>
                              <span className="shrink-0 text-xs tabular text-muted">{time(a.at)}</span>
                            </button>
                            <button type="button" aria-label={`${t('notif.dismiss')}: ${title}`} onClick={() => n.dismiss(a.key)} className="flex w-12 shrink-0 items-center justify-center text-muted transition active:scale-90">
                              <X className="h-5 w-5" aria-hidden />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })
            )}
            {count > 1 && (
              <Button variant="secondary" size="lg" onClick={n.dismissAll}>
                {t('notif.dismissAll')}
              </Button>
            )}
            <button type="button" onClick={() => go('/settings/notifications')} className={cn('flex min-h-12 items-center gap-3 rounded-2xl px-3 text-left font-semibold text-fg transition active:scale-[0.98]')}>
              <Settings2 className="h-5 w-5 text-accent" aria-hidden />
              <span className="flex-1">{t('notif.settings')}</span>
              <ChevronRight className="h-5 w-5 text-muted" aria-hidden />
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
