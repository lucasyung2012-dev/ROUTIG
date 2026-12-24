import { Repeat } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { makeRoutine } from '@/data/routineRepo';
import { plain } from '@/domain/routeIcons';
import { playSfx } from '@/services/sfx';
import { useToast } from '@/ui/toast';

/** Uma tarefa com passos que se repete todo dia: um toque, e ela passa a morar em Hábitos. */
export function MakeRoutine({ taskId, title, onDone }: { taskId: string; title: string; onDone?: () => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const free = useLiveQuery(async () => {
    const task = await getDb().tasks.get(taskId);
    return !!task && !task.recurrence && !(await getDb().habits.filter((h) => !h.deletedAt && plain(h.name.trim()) === plain(title.trim())).count());
  }, [taskId, title]);
  if (!free) return null;
  const go = async () => {
    try {
      const { undo } = await makeRoutine(taskId);
      playSfx('added');
      onDone?.();
      toast.show(t('routine.made', { title }), 'success', { label: t('today.undo'), run: () => void undo().catch(() => toast.show(t('today.failed'), 'error')) });
    } catch {
      toast.show(t('today.failed'), 'error');
    }
  };
  return (
    <button type="button" onClick={() => void go()} className="flex w-full items-center gap-3 rounded-3xl bg-accent/10 p-4 text-left transition active:scale-[0.98]">
      <Repeat className="h-6 w-6 shrink-0 text-accent" aria-hidden />
      <span className="min-w-0">
        <span className="block font-bold text-fg">{t('routine.make')}</span>
        <span className="block text-sm text-muted">{t('routine.makeHint')}</span>
      </span>
    </button>
  );
}
