import { useState } from 'react';
import { PenLine, Trash2 } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { addLine, removeLine } from '@/data/journalRepo';
import { todayKey, type DateKey } from '@/domain/dates';
import { fromMinutes, toMinutes } from '@/domain/events';
import { hoursText, type JournalLine, type JournalThing } from '@/domain/journal';
import { useEventEditor } from '@/features/calendar/EventEditor';
import { useQuickAdd } from '@/features/quick/QuickAdd';
import { lookFor } from '@/features/today/routeLook';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Field, Input } from '@/ui/Field';
import { useToast } from '@/ui/toast';
import { Label } from './pages';

/** A rotina do dia, em ordem de hora. O que a pessoa contou se corrige com um toque. */
export function DayLines({ date, things, empty }: { date: DateKey; things: JournalThing[]; empty: string }) {
  const { t } = useSettings();
  const quick = useQuickAdd();
  const events = useEventEditor();
  const [edit, setEdit] = useState<JournalLine | null>(null);
  const done = things.filter((x) => x.done);
  const next = things.filter((x) => !x.done);
  const list = (all: JournalThing[]) => (
    <ul className="px-4 pt-1">
      {all.map((x) => {
        const { icon: Icon, from } = lookFor(x.title, x.icon);
        const row = (
          <>
            <span className="w-14 shrink-0 text-base tabular-nums text-[var(--jsoft)]">{x.time ? `${x.approx ? '≈' : ''}${x.time}` : ''}</span>
            <Icon className="mt-1 h-5 w-5 shrink-0" style={{ color: from }} aria-hidden />
            <span className="min-w-0 flex-1">{x.title}</span>
            {x.minutes > 0 && x.done && <span className="shrink-0 text-base text-[var(--jsoft)]">{hoursText(x.minutes / 60)}</span>}
          </>
        );
        const look = 'flex w-full items-start gap-2 py-2 text-left text-lg leading-snug';
        return (
          <li key={x.key}>
            {x.line || x.event ? (
              <button type="button" onClick={() => (x.line ? setEdit(x.line) : events.openEvent(x.event!, date))} className={`${look} min-h-11`}>
                {row}
              </button>
            ) : (
              <span className={look}>{row}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
  return (
    <>
      {done.length ? list(done) : <p className="px-4 pt-1 text-lg leading-snug text-[var(--jsoft)]">{empty}</p>}
      <div className="mt-2 px-4">
        <button type="button" onClick={() => quick.openOn(date)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--jsoft)] px-3 text-lg text-[var(--jsoft)] transition active:scale-[0.98]">
          <PenLine className="h-5 w-5" aria-hidden />
          {t('dayTalk.tell')}
        </button>
      </div>
      {next.length > 0 && (
        <>
          <Label>{t(date === todayKey() ? 'journal.stillToday' : 'journal.wasPlanned')}</Label>
          {list(next)}
        </>
      )}
      {edit && <LineDialog date={date} line={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function LineDialog({ date, line, onClose }: { date: DateKey; line: JournalLine; onClose: () => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const [text, setText] = useState(line.text);
  const [time, setTime] = useState(line.at === null ? '' : fromMinutes(line.at));
  const [end, setEnd] = useState(line.at === null || !line.minutes ? '' : fromMinutes((line.at + line.minutes) % 1440));
  const minutes = time && end ? (toMinutes(end) - toMinutes(time) + 1440) % 1440 : time ? 0 : line.minutes;
  const run = (p: Promise<unknown>) => void p.then(onClose, () => toast.show(t('errors.saveFailed'), 'error'));
  return (
    <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t('dayTalk.fix')} size="sm">
      <div className="flex flex-col gap-4 pb-4">
        <Field label={t('dayTalk.what')}>{(id) => <Input id={id} value={text} maxLength={160} onChange={(e) => setText(e.target.value)} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('dayTalk.from')}>{(id) => <Input id={id} type="time" value={time} onChange={(e) => setTime(e.target.value)} />}</Field>
          <Field label={t('dayTalk.to')}>{(id) => <Input id={id} type="time" value={end} disabled={!time} onChange={(e) => setEnd(e.target.value)} />}</Field>
        </div>
        <Button variant="primary" size="lg" disabled={!text.trim()} onClick={() => run(addLine(date, { ...line, text: text.trim(), at: time ? toMinutes(time) : null, minutes, approx: line.approx && !!time && toMinutes(time) === line.at }))}>
          {t('common.save')}
        </Button>
        <Button variant="ghost" icon={<Trash2 className="h-4 w-4" />} onClick={() => run(removeLine(date, line.id))}>
          {t('dayTalk.erase')}
        </Button>
      </div>
    </Dialog>
  );
}
