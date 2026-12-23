import { useState } from 'react';
import { Eraser, Moon, PenLine, Sun, Trash2 } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { addLine } from '@/data/journalRepo';
import { eraseDay, eraseThing } from '@/data/eraseRepo';
import { todayKey, type DateKey } from '@/domain/dates';
import { fromMinutes, toMinutes } from '@/domain/events';
import { hoursText, type JournalLine, type JournalThing } from '@/domain/journal';
import { useEventEditor } from '@/features/calendar/EventEditor';
import { useQuickAdd } from '@/features/quick/QuickAdd';
import { shortName } from '@/domain/route';
import { lookFor } from '@/features/today/routeLook';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Field, Input } from '@/ui/Field';
import { failKey } from '@/ui/failKey';
import { useToast } from '@/ui/toast';
import { Label } from './pages';

/** A rotina do dia, em ordem de hora. O que a pessoa contou se corrige com um toque. */
export function DayLines({ date, things, habits, empty, woke, slept, onSleep }: { date: DateKey; things: JournalThing[]; habits: number; empty: string; woke: number | null; slept: number | null; onSleep: () => void }) {
  const { t } = useSettings();
  const quick = useQuickAdd();
  const events = useEventEditor();
  const [edit, setEdit] = useState<JournalThing | null>(null);
  const [clearing, setClearing] = useState(false);
  const toast = useToast();
  // Apaga e oferece desfazer: nada aqui se perde num toque errado.
  const erase = (run: Promise<() => Promise<void>>, text: string) => {
    setEdit(null);
    setClearing(false);
    void run.then(
      (undo) => toast.show(text, 'success', { label: t('today.undo'), run: () => void undo() }),
      (e: unknown) => toast.show(t(failKey(e)), 'error'),
    );
  };
  const done = things.filter((x) => x.done);
  const open = things.filter((x) => !x.done);
  // Hoje, o que já passou da hora não "ainda vem".
  const clock = date === todayKey() ? new Date().getHours() * 60 + new Date().getMinutes() : 1440;
  const gone = (x: JournalThing) => date < todayKey() || (!!x.time && toMinutes(x.time) + x.minutes <= clock);
  const late = open.filter(gone);
  const next = open.filter((x) => !gone(x));
  const list = (all: JournalThing[]) => (
    <ul className="px-4 pt-1">
      {all.map((x) => {
        const { icon: Icon, from } = lookFor(x.title, x.icon);
        const row = (
          <>
            <span className="w-14 shrink-0 text-base tabular-nums text-[var(--jsoft)]">{x.time ? `${x.approx ? '≈' : ''}${x.time}` : ''}</span>
            <Icon className="mt-1 h-5 w-5 shrink-0" style={{ color: from }} aria-hidden />
            <span className="min-w-0 flex-1">{shortName(x.title)}</span>
            {x.minutes > 0 && x.done && <span className="shrink-0 text-base text-[var(--jsoft)]">{hoursText(x.minutes / 60)}</span>}
          </>
        );
        const look = 'flex w-full items-start gap-2 py-2 text-left text-lg leading-snug';
        return (
          <li key={x.key}>
            {x.line || x.event || x.from ? (
              <button type="button" onClick={() => (x.event ? events.openEvent(x.event, date) : setEdit(x))} className={`${look} min-h-11`}>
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
      {woke !== null && (
        <button type="button" onClick={onSleep} className="flex min-h-11 w-full items-start gap-2 px-4 pb-1 pt-3 text-left text-lg leading-snug">
          <span className="w-14 shrink-0 text-base tabular-nums text-[var(--jsoft)]">{fromMinutes(woke)}</span>
          <Sun className="mt-1 h-5 w-5 shrink-0 text-[#e79a12]" aria-hidden />
          {t('journal.woke')}
        </button>
      )}
      {done.length ? list(done) : woke !== null || slept !== null ? null : <p className="px-4 pt-1 text-lg leading-snug text-[var(--jsoft)]">{empty}</p>}
      {slept !== null && (
        <p className="flex items-start gap-2 px-4 py-2 text-lg leading-snug">
          <span className="w-14 shrink-0 text-base tabular-nums text-[var(--jsoft)]">{fromMinutes(slept)}</span>
          <Moon className="mt-1 h-5 w-5 shrink-0 text-[#7c6cf5]" aria-hidden />
          {t('journal.wentToBed')}
        </p>
      )}
      <div className="mt-2 px-4">
        <button type="button" onClick={() => quick.openOn(date)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--jsoft)] px-3 text-lg text-[var(--jsoft)] transition active:scale-[0.98]">
          <PenLine className="h-5 w-5" aria-hidden />
          {t('dayTalk.tell')}
        </button>
      </div>
      {late.length > 0 && (
        <>
          <Label>{t('journal.wasPlanned')}</Label>
          {list(late)}
        </>
      )}
      {next.length > 0 && (
        <>
          <Label>{t('journal.stillToday')}</Label>
          {list(next)}
        </>
      )}
      {done.length + habits > 1 && (
        <button type="button" onClick={() => setClearing(true)} className="mx-4 mt-1 flex min-h-11 items-center gap-2 text-base text-[var(--jsoft)] transition active:scale-[0.98]">
          <Eraser className="h-5 w-5" aria-hidden />
          {t('journal.wipe')}
        </button>
      )}
      {edit?.line && <LineDialog date={date} line={edit.line} onClose={() => setEdit(null)} onErase={() => erase(eraseThing(date, edit), t('journal.erased', { title: edit.title }))} />}
      {edit && !edit.line && (
        <Dialog open onClose={() => setEdit(null)} closeLabel={t('common.close')} title={edit.title} description={t('journal.eraseHint')} size="sm">
          <Button variant="danger" size="lg" className="mb-4 w-full" icon={<Trash2 className="h-5 w-5" />} onClick={() => erase(eraseThing(date, edit), t('journal.erased', { title: edit.title }))}>
            {t('journal.erase')}
          </Button>
        </Dialog>
      )}
      {clearing && (
        <Dialog open onClose={() => setClearing(false)} closeLabel={t('common.close')} title={t('journal.wipe')} description={`${t('journal.wipeCount', { count: done.length + habits })} ${t('journal.wipeHint')}`} size="sm">
          <Button variant="danger" size="lg" className="mb-4 w-full" icon={<Eraser className="h-5 w-5" />} onClick={() => erase(eraseDay(date), t('journal.wiped'))}>
            {t('journal.wipeDo')}
          </Button>
        </Dialog>
      )}
    </>
  );
}

function LineDialog({ date, line, onClose, onErase }: { date: DateKey; line: JournalLine; onClose: () => void; onErase: () => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const [text, setText] = useState(line.text);
  const [time, setTime] = useState(line.at === null ? '' : fromMinutes(line.at));
  const [end, setEnd] = useState(line.at === null || !line.minutes ? '' : fromMinutes((line.at + line.minutes) % 1440));
  const minutes = time && end ? (toMinutes(end) - toMinutes(time) + 1440) % 1440 : time ? 0 : line.minutes;
  const run = (p: Promise<unknown>) => void p.then(onClose, (e: unknown) => toast.show(t(failKey(e)), 'error'));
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
        <Button variant="ghost" icon={<Trash2 className="h-4 w-4" />} onClick={onErase}>
          {t('dayTalk.erase')}
        </Button>
      </div>
    </Dialog>
  );
}
