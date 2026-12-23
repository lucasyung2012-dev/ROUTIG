import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { RotateCcw, Trash2 } from 'lucide-react';
import { MODULE_COLORS } from '@/app/moduleColors';
import { MODULES } from '@/app/modules';
import { useSettings } from '@/app/SettingsProvider';
import { loadTrash, purgeForever, restoreFromTrash, type TrashEntry } from '@/data/trashRepo';
import { HoldButton } from '@/features/settings/StartOver';
import { formatDateKey } from '@/domain/dates';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { cn } from '@/ui/cn';
import { LoadingState } from '@/ui/States';
import { failKey } from '@/ui/failKey';
import { useToast } from '@/ui/toast';

/** O que é cada registro que não tem nome próprio. */
const KIND: Record<string, 'log' | 'study' | 'practice' | 'workout' | 'focus' | 'money' | 'grade' | 'lesson' | 'card'> = {
  habitLogs: 'log', goalCheckins: 'log', historyEntries: 'log', studySessions: 'study', languageSessions: 'study', practiceSessions: 'practice', sportActivities: 'workout', focusSessions: 'focus',
  finTransactions: 'money', finQuotes: 'money', budgetEntries: 'money', assessments: 'grade', periodResults: 'grade', lessons: 'lesson', cards: 'card',
};

const keyOf = (e: TrashEntry) => `${e.table}:${e.id}`;

/** A Lixeira de todos os módulos num lugar só: tocar escolhe, e em baixo dá para restaurar ou apagar de vez. */
export function TrashSection() {
  const { t, settings } = useSettings();
  const toast = useToast();
  const list = useLiveQuery(() => loadTrash(), []);
  const [picked, setPicked] = useState<string[]>([]);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!list) return <LoadingState label={t('common.loading')} lines={4} />;
  const nameOf = (e: TrashEntry) => {
    if (e.label) return e.label;
    if (e.locked) return t('trash.locked');
    const kind = t(`trash.kinds.${e.table in KIND ? KIND[e.table]! : 'other'}`);
    const day = e.day && formatDateKey(e.day, settings.locale, { day: 'numeric', month: 'short' });
    return [e.owner ? `${kind}: ${e.owner}` : kind, day].filter(Boolean).join(', ');
  };
  const chosen = list.filter((e) => picked.includes(keyOf(e)));

  const run = async (what: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await what();
      playSfx('done');
      toast.show(done, 'success');
    } catch (e) {
      toast.show(t(failKey(e)), 'error');
    } finally {
      setPicked([]);
      setBusy(false);
    }
  };

  if (!list.length)
    return (
      <div className="flex animate-fade-up flex-col items-center py-10 text-center">
        <span className="flex h-24 w-24 animate-float items-center justify-center rounded-full bg-success/15 text-success">
          <Trash2 className="h-11 w-11" aria-hidden />
        </span>
        <h2 className="mt-5 text-2xl font-bold tracking-tight text-fg">{t('trash.empty')}</h2>
        <p className="mt-1 max-w-xs text-muted">{t('trash.emptyBody')}</p>
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted">{t(chosen.length ? 'trash.picked' : 'trash.hint', { count: chosen.length || list.length })}</p>
      <ul className="flex flex-col gap-2">
        {list.map((e) => {
          const m = MODULES[e.module];
          const Icon = m.icon;
          const on = picked.includes(keyOf(e));
          return (
            <li key={keyOf(e)}>
              <button type="button" aria-pressed={on} disabled={busy} onClick={() => setPicked((p) => (on ? p.filter((x) => x !== keyOf(e)) : [...p, keyOf(e)]))} className={cn('flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-2 ring-inset transition active:scale-[0.98]', on ? 'bg-accent/10 ring-accent' : 'bg-surface ring-line/70')}>
                <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', on ? 'animate-pop bg-accent text-white' : 'text-white')} style={on ? undefined : { backgroundColor: e.module in MODULE_COLORS ? MODULE_COLORS[e.module as keyof typeof MODULE_COLORS][1] : '#5A6385' }}>
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-semibold leading-snug text-fg">{nameOf(e)}</span>
                  <span className="block text-sm text-muted">
                    {t(`modules.${e.module}`)} · {new Intl.DateTimeFormat(settings.locale, { day: 'numeric', month: 'short' }).format(new Date(e.deletedAt))}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {chosen.length > 0 ? (
        <div className="sticky bottom-24 z-10 grid grid-cols-2 gap-2 rounded-3xl bg-surface p-3 shadow-lift ring-1 ring-line lg:bottom-4">
          <Button size="lg" disabled={busy} icon={<RotateCcw className="h-5 w-5" aria-hidden />} onClick={() => void run(async () => { for (const e of chosen) await restoreFromTrash(e); }, t('trash.restored'))}>
            {t('trash.restore')}
          </Button>
          <Button size="lg" variant="danger" disabled={busy} icon={<Trash2 className="h-5 w-5" aria-hidden />} onClick={() => setAsking(true)}>
            {t('trash.purge')}
          </Button>
        </div>
      ) : (
        <HoldButton label={t('trash.holdAll')} busy={busy} onDone={() => void run(() => purgeForever(list), t('trash.purgedAll'))} />
      )}
      <ConfirmDialog
        open={asking}
        danger
        title={t('trash.ask', { count: chosen.length })}
        body={t('trash.askBody')}
        confirmLabel={t('trash.purge')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          void run(() => purgeForever(chosen), t('trash.purged'));
        }}
      />
    </div>
  );
}
