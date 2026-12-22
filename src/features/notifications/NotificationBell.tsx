import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, BellOff, ChevronRight, Settings2, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { Dialog } from '@/ui/Dialog';
import { IconButton } from '@/ui/IconButton';
import { NOTIF_LOOK, NOTIF_ORDER } from './look';
import { useNotifications } from './NotificationsProvider';

/** Aqui o desenho do lado já faz o papel do emoji do aviso do aparelho. */
const bare = (s: string) => s.replace(/^[\p{Extended_Pictographic}\u200d\ufe0f\s]+|[\p{Extended_Pictographic}\u200d\ufe0f\s]+$/gu, '');

/** Central de avisos: uma janela com os novos em destaque; tocar abre o assunto, o X tira. */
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
  const list = [...n.unread].sort((a, b) => NOTIF_ORDER.indexOf(a.category) - NOTIF_ORDER.indexOf(b.category));
  const time = (iso: string) => new Intl.DateTimeFormat(settings.locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  return (
    <div className="relative">
      <IconButton label={count ? t('notif.bellCount', { count }) : t('notif.bell')} icon={muted ? <BellOff className="h-[18px] w-[18px]" /> : <Bell className="h-[18px] w-[18px]" />} onClick={() => setOpen(true)} aria-haspopup="dialog" />
      {count > 0 && <span className="pointer-events-none absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[0.625rem] font-bold text-white">{count > 9 ? '9+' : count}</span>}
      {open && (
        <Dialog open brand onClose={() => setOpen(false)} closeLabel={t('common.close')} title={t('notif.title')} description={count ? t('notif.newCount', { count }) : undefined}>
          <div className="flex flex-col gap-3 pb-4" data-private="notifications">
            {muted && <p className="rounded-2xl bg-surface-2 px-4 py-3 text-sm text-muted">{t('notif.mutedUntil', { time: new Intl.DateTimeFormat(settings.locale, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(n.config.muteUntil!)) })}</p>}
            {list.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-center">
                <span className="flex h-20 w-20 animate-float items-center justify-center rounded-full bg-accent/10 text-accent">
                  <Bell className="h-9 w-9" aria-hidden />
                </span>
                <p className="mt-2 text-xl font-bold text-fg">{t('notif.emptyTitle')}</p>
                <p className="max-w-xs text-muted">{t('notif.emptyBody')}</p>
              </div>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {list.map((a, i) => {
                  const { title, body } = n.textOf(a);
                  const [Icon, bg] = NOTIF_LOOK[a.category];
                  return (
                    <li key={a.key} style={{ animationDelay: `${i * 50}ms` }} className="flex animate-fade-up items-stretch rounded-3xl bg-surface-2">
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-center gap-3.5 rounded-3xl p-3.5 text-left transition active:scale-[0.98]"
                        onClick={() => {
                          n.dismiss(a.key);
                          go(a.path);
                        }}
                      >
                        <span style={{ backgroundImage: bg }} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white">
                          <Icon className="h-6 w-6" aria-hidden />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-bold leading-snug text-fg">{bare(title)}</span>
                          <span className="block text-sm leading-snug text-muted">{bare(body)}</span>
                          <span className="mt-1 block text-xs text-subtle">
                            {t(`notif.categories.${a.category}`)} · {time(a.at)}
                          </span>
                        </span>
                      </button>
                      <button type="button" aria-label={`${t('notif.dismiss')}: ${bare(title)}`} onClick={() => n.dismiss(a.key)} className="flex w-12 shrink-0 items-center justify-center rounded-3xl text-muted transition active:scale-90">
                        <X className="h-5 w-5" aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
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
