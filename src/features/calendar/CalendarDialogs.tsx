import { useState } from 'react';
import { purgeForever } from '@/data/trashRepo';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { addEventCategory, removeEventCategory, restoreEvent, updateEventCategory } from '@/data/eventsRepo';
import type { CalendarEvent, EventCategory, EventTone } from '@/domain/events';
import { formatDateKey } from '@/domain/dates';
import { Button } from '@/ui/Button';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { Dialog } from '@/ui/Dialog';
import { Input } from '@/ui/Field';
import { EmptyState } from '@/ui/States';
import { failKey } from '@/ui/failKey';
import { useToast } from '@/ui/toast';
import { useCategoryName, type CalendarData } from './useCalendarData';
import { ColorPicker } from '@/ui/ColorPicker';

export function CalendarTrashDialog({ open, onClose, cal }: { open: boolean; onClose: () => void; cal: CalendarData }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const [purging, setPurging] = useState<CalendarEvent | null>(null);
  return (
    <>
      <Dialog open={open} onClose={onClose} title={t('calendar.trash.title')} description={t('calendar.trash.body')} closeLabel={t('common.close')}>
        {cal.trash.length === 0 ? (
          <EmptyState icon={<Trash2 className="h-6 w-6" aria-hidden />} title={t('calendar.trash.empty')} />
        ) : (
          <ul className="flex flex-col divide-y divide-line/60">
            {cal.trash.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-2 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[0.9375rem] font-medium text-fg">{e.title}</div>
                  <div className="text-xs text-subtle">{formatDateKey(e.start, settings.locale, { dateStyle: 'medium' })}</div>
                </div>
                <Button size="sm" icon={<RotateCcw className="h-4 w-4" aria-hidden />} onClick={() => void restoreEvent(e.id).then(() => toast.show(t('calendar.trash.restored')))}>
                  {t('calendar.trash.restore')}
                </Button>
                <Button size="sm" variant="danger" onClick={() => setPurging(e)}>
                  {t('calendar.trash.purge')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Dialog>
      <ConfirmDialog
        open={!!purging}
        danger
        title={purging ? t('calendar.trash.purgeTitle', { title: purging.title }) : ''}
        body={t('calendar.trash.purgeBody')}
        confirmLabel={t('calendar.trash.purge')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setPurging(null)}
        onConfirm={() => {
          const target = purging;
          setPurging(null);
          if (target) void purgeForever([{ table: 'events', id: target.id }]).then(() => toast.show(t('calendar.trash.purged')));
        }}
      />
    </>
  );
}

/** Cada tom do tema, na paleta do app. */
const TONE_HEX: Record<EventTone, string> = { violet: '#7357F6', blue: '#438BEA', teal: '#16B8A6', amber: '#F59E0B', rose: '#EC6695', neutral: '#5B5F73' };
const colorOf = (c: Pick<EventCategory, 'tone' | 'color'>) => c.color ?? TONE_HEX[c.tone];

/** As categorias como etiquetas coloridas; tocar numa abre só o nome e a cor dela. */
export function CalendarConfigDialog({ open, onClose, cal }: { open: boolean; onClose: () => void; cal: CalendarData }) {
  const { t } = useSettings();
  const categoryName = useCategoryName();
  const [edit, setEdit] = useState<EventCategory | 'new' | null>(null);
  return (
    <>
      <Dialog open={open} onClose={onClose} title={t('calendar.config.title')} description={t('calendar.config.hint')} closeLabel={t('common.close')} footer={<Button variant="primary" onClick={onClose}>{t('common.done')}</Button>}>
        <ul className="flex flex-col gap-2">
          {cal.config.categories.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => setEdit(c)} aria-label={t('calendar.config.edit', { name: categoryName(c) })} className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-surface-2 px-3 py-2 text-left transition active:scale-[0.97]">
                <span className="h-9 w-9 shrink-0 rounded-full ring-1 ring-inset ring-fg/20" style={{ background: colorOf(c) }} aria-hidden />
                <span className="min-w-0 flex-1 break-words font-semibold leading-tight text-fg">{categoryName(c)}</span>
              </button>
            </li>
          ))}
          <li>
            <button type="button" onClick={() => setEdit('new')} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 border-dashed border-line px-3 py-2 text-left font-semibold leading-tight text-fg transition active:scale-[0.97]">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg">
                <Plus className="h-5 w-5" aria-hidden />
              </span>
              {t('calendar.config.new')}
            </button>
          </li>
        </ul>
      </Dialog>
      {edit && <CategorySheet category={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function CategorySheet({ category, onClose }: { category: EventCategory | null; onClose: () => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const categoryName = useCategoryName();
  const [name, setName] = useState(category ? categoryName(category) : '');
  const [color, setColor] = useState(category ? colorOf(category) : TONE_HEX.blue);
  const [removing, setRemoving] = useState(false);
  const run = (p: Promise<unknown>) => void p.then(onClose, (e: unknown) => toast.show(t(failKey(e)), 'error'));
  const save = () => {
    const v = name.trim();
    if (!category) return run(addEventCategory(v, 'blue', color));
    // Sem mexer na cor, ela continua seguindo o tema claro ou escuro.
    run(updateEventCategory(category.id, { ...(v !== categoryName(category) ? { name: v } : {}), ...(color !== colorOf(category) ? { color } : {}) }));
  };
  return (
    <>
      <Dialog open onClose={onClose} closeLabel={t('common.close')} title={category ? categoryName(category) : t('calendar.config.new')} size="sm">
        <div className="flex flex-col gap-5 pb-4">
          <div className="flex items-center gap-3">
            <span key={color} className="h-12 w-12 shrink-0 animate-pop rounded-full ring-1 ring-inset ring-fg/20" style={{ background: color }} aria-hidden />
            <Input aria-label={t('calendar.config.name')} placeholder={t('calendar.config.name')} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className="min-w-0 flex-1" />
          </div>
          <ColorPicker value={color} label={t('calendar.config.color')} onChange={setColor} />
          <Button variant="primary" size="lg" disabled={!name.trim()} onClick={save}>
            {t('common.save')}
          </Button>
          {category && !category.builtin && (
            <Button variant="danger" icon={<Trash2 className="h-4 w-4" aria-hidden />} onClick={() => setRemoving(true)}>
              {t('calendar.config.remove', { name: categoryName(category) })}
            </Button>
          )}
        </div>
      </Dialog>
      <ConfirmDialog
        open={removing}
        danger
        title={category ? t('calendar.config.removeTitle', { name: categoryName(category) }) : ''}
        body={t('calendar.config.removeBody')}
        confirmLabel={category ? t('calendar.config.remove', { name: categoryName(category) }) : ''}
        cancelLabel={t('common.cancel')}
        onCancel={() => setRemoving(false)}
        onConfirm={() => run(removeEventCategory(category!.id))}
      />
    </>
  );
}
