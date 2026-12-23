import { useState } from 'react';
import { Check, Clock, Trash2 } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { formatDateKey, todayKey, type DateKey } from '@/domain/dates';
import { fromMinutes, toMinutes } from '@/domain/events';
import { clock } from '@/domain/journal';
import { FEEL_MAX, MOODS, type Feel, type MoodId } from '@/domain/moods';
import { TimeBox } from '@/features/quick/DayFacts';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { Dialog } from '@/ui/Dialog';
import { Face } from './ink';

/** Corrigir um humor já guardado: as carinhas e as palavras. O dia e a hora ficam os de quando a pessoa contou. */
export function FeelEditor({ date, feel, onSave, onRemove, onClose }: { date: DateKey; feel: Feel; onSave: (f: Feel) => void; onRemove?: () => void; onClose: () => void }) {
  const { t, settings } = useSettings();
  const [moods, setMoods] = useState<MoodId[]>(feel.moods);
  const [text, setText] = useState(feel.text);
  const [at, setAt] = useState(feel.at);
  const [sure, setSure] = useState(false);
  const same = moods.length === feel.moods.length && moods.every((m) => feel.moods.includes(m)) && text.trim() === feel.text && at === feel.at;
  const day = date === todayKey() ? t('quickAdd.today') : formatDateKey(date, settings.locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const flip = (m: MoodId) => {
    playSfx('tap');
    setMoods((l) => (l.includes(m) ? l.filter((x) => x !== m) : [...l, m]));
  };
  return (
    <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t('feelEdit.title')} size="sm" brand>
      <div className="flex flex-col gap-5 pb-4">
        <div className="flex min-h-20 items-center gap-4 rounded-3xl bg-surface-2 p-4">
          {moods.length > 0 && <Face moods={moods} className="h-14 w-14 shrink-0" />}
          <p className="min-w-0 flex-1 break-words text-lg font-bold leading-tight text-fg" aria-live="polite">
            {moods.length ? moods.map((m) => t(`journal.moods.${m}`)).join(' + ') : t('journal.feelPick')}
          </p>
        </div>
        <div role="group" aria-label={t('journal.faces')} className="grid grid-cols-5 gap-1.5">
          {MOODS.map((m) => {
            const on = moods.includes(m);
            return (
              <button key={m} type="button" aria-pressed={on} onClick={() => flip(m)} className={cn('flex min-w-0 flex-col items-center gap-1 rounded-2xl px-0.5 py-2 text-xs font-semibold leading-tight transition active:scale-90', on ? 'bg-accent/15 text-fg ring-2 ring-inset ring-accent' : 'text-muted')}>
                <Face moods={[m]} className="h-10 w-10" />
                {t(`journal.moods.${m}`)}
              </button>
            );
          })}
        </div>
        <label className="flex flex-col gap-2 font-semibold text-fg">
          {t('feelEdit.words')}
          <textarea value={text} rows={3} maxLength={FEEL_MAX} onChange={(e) => setText(e.target.value)} placeholder={t('journal.feelHint')} className="w-full resize-none rounded-2xl border-2 border-line bg-surface p-3 text-base font-normal text-fg outline-none focus:border-accent" />
        </label>
        <div className="flex min-h-14 items-center gap-3 rounded-3xl bg-surface-2 p-3 pl-4">
          <Clock className="h-5 w-5 shrink-0 text-accent" aria-hidden />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block font-semibold text-fg first-letter:uppercase">{day}</span>
            <span className="block text-sm text-muted">{at === feel.at ? t('feelEdit.keeps') : feel.at === null ? t('feelEdit.had') : t('feelEdit.was', { time: clock(feel.at) })}</span>
          </span>
          <TimeBox label={t('feelEdit.time')} value={at === null ? '' : fromMinutes(at)} empty={t('stop.noTime')} onChange={(v) => setAt(v ? toMinutes(v) : feel.at)} />
        </div>
        <Button variant="primary" size="lg" className="w-full" disabled={!moods.length || same} icon={<Check className="h-5 w-5" />} onClick={() => onSave({ ...feel, moods, text: text.trim(), at })}>
          {t('feelEdit.save')}
        </Button>
        {onRemove && (
          <button type="button" onClick={() => (sure ? onRemove() : setSure(true))} className={cn('flex min-h-12 items-center justify-center gap-2 rounded-2xl font-semibold transition active:scale-95', sure ? 'animate-pop bg-[#D6365A] text-white' : 'text-danger')}>
            <Trash2 className="h-5 w-5" aria-hidden />
            {t(sure ? 'feelEdit.sure' : 'journal.feelDrop')}
          </button>
        )}
      </div>
    </Dialog>
  );
}
