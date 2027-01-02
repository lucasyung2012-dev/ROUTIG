import { useState } from 'react';
import { Check, ChevronRight, Clock, Eraser, Moon, PenLine, Sun, Trash2 } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { fixThing, saveJournalDay } from '@/data/journalRepo';
import { completeStop, loadRouteDay, skipStop } from '@/data/routeRepo';
import { eraseDay, eraseThing } from '@/data/eraseRepo';
import { addDays, todayKey, type DateKey } from '@/domain/dates';
import { fromMinutes, toMinutes } from '@/domain/events';
import { dayRows, didTitle, type DayRow } from '@/domain/dayRows';
import { hoursText, type JournalThing } from '@/domain/journal';
import { ClockStep } from '@/ui/ClockStep';
import { useEventEditor } from '@/features/calendar/EventEditor';
import { useQuickAdd } from '@/features/quick/QuickAdd';
import { shortName } from '@/domain/route';
import { lookFor, visible } from '@/features/today/routeLook';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Field, Input } from '@/ui/Field';
import { failKey } from '@/ui/failKey';
import { useToast } from '@/ui/toast';
import { once } from '@/ui/inFlight';
import { useLock } from '@/ui/inFlight';
import { Label } from './pages';

/** A rotina do dia, em ordem de hora. O que a pessoa contou se corrige com um toque. */
export function DayLines({ date, things, habits, empty, woke, slept, onSleep }: { date: DateKey; things: JournalThing[]; habits: number; empty: string; woke: number | null; slept: number | null; onSleep: () => void }) {
  const { t, settings } = useSettings();
  const quick = useQuickAdd();
  const events = useEventEditor();
  const [edit, setEdit] = useState<DayRow | null>(null);
  const [bed, setBed] = useState(false);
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
  const rows = dayRows(done, { wake: woke, bed: slept });
  // O que estava marcado e já passou: a pessoa diz se aconteceu, e a parada da rota leva junto o objetivo dela.
  const settle = (x: JournalThing, did: boolean) => once(`event:${x.event}`, async () => {
    try {
      const stop = (await loadRouteDay(date, todayKey(), settings.weekStartsOn)).stops.find((s) => !s.done && s.source === 'event' && s.refId.startsWith(`${x.event}:`));
      if (!stop) return;
      const undo = did ? await completeStop(stop, date) : await skipStop(stop, date);
      toast.show(t(did ? 'today.done' : 'today.missed', { title: shortName(x.title) }), 'success', { label: t('today.undo'), run: () => void undo() });
    } catch (e) {
      toast.show(t(failKey(e)), 'error');
    }
  });
  const list = (all: Array<JournalThing | DayRow>, ask = false) => (
    <ul className="px-4 pt-1">
      {all.map((x) => {
        const { icon: Icon, from } = lookFor(x.title, x.icon);
        return (
          <li key={x.key} className={'inner' in x && x.inner ? 'ml-6 border-l-2 border-[var(--jsoft)] pl-2' : undefined}>
            <button type="button" onClick={() => (x.event ? events.openEvent(x.event, date) : setEdit({ also: [], ...x }))} className="flex min-h-11 w-full items-start gap-2 py-2 text-left text-lg leading-snug">
              <span className="w-14 shrink-0 text-base tabular-nums text-[var(--jsoft)]">{x.time ? `${x.approx ? '≈' : ''}${x.time}` : x.done && <Clock className="mt-1 h-5 w-5 opacity-60" aria-label={t('journal.addTime')} />}{'next' in x && x.next && <small className="block text-xs leading-none">{t('journal.afterMidnight', { day: Number(addDays(date, 1).slice(8)) })}</small>}</span>
              <Icon className="mt-1 h-5 w-5 shrink-0" style={{ color: visible(from) }} aria-hidden />
              <span className="min-w-0 flex-1">{shortName(x.title)}</span>
              {x.minutes > 0 && x.done && <span className="shrink-0 text-base text-[var(--jsoft)]">{hoursText(x.minutes / 60)}</span>}
            </button>
            {ask && x.event && (
              <div className="flex gap-2 pb-2 pl-16">
                <button type="button" onClick={() => void settle(x, true)} aria-label={`${t('today.already')}: ${x.title}`} className="flex min-h-11 items-center gap-1.5 rounded-xl border-2 border-[var(--jsoft)] px-4 text-base transition active:scale-95">
                  <Check className="h-5 w-5 text-success" strokeWidth={3} aria-hidden />
                  {t('today.already')}
                </button>
                <button type="button" onClick={() => void settle(x, false)} aria-label={`${t('today.missedIt')}: ${x.title}`} className="min-h-11 px-3 text-base text-[var(--jsoft)] transition active:scale-95">
                  {t('today.missedIt')}
                </button>
              </div>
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
      {rows.timed.length > 0 && list(rows.timed)}
      {done.length ? null : woke !== null || slept !== null ? null : <p className="px-4 pt-1 text-lg leading-snug text-[var(--jsoft)]">{empty}</p>}
      {slept !== null && (
        <button type="button" onClick={() => setBed(true)} className="flex min-h-11 w-full items-start gap-2 px-4 py-2 text-left text-lg leading-snug">
          <span className="w-14 shrink-0 text-base tabular-nums text-[var(--jsoft)]">{fromMinutes(slept)}{slept < 720 && <small className="block text-xs leading-none">{t('journal.afterMidnight', { day: Number(addDays(date, 1).slice(8)) })}</small>}</span>
          <Moon className="mt-1 h-5 w-5 shrink-0 text-[#7c6cf5]" aria-hidden />
          {t('journal.wentToBed')}
        </button>
      )}
      {rows.loose.length > 0 && (
        <>
          {(rows.timed.length > 0 || woke !== null || slept !== null) && <Label>{t('journal.loose')}</Label>}
          {list(rows.loose)}
        </>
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
          {list(late, true)}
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
      {edit && <RowDialog key={edit.key} date={date} row={edit} after={edit.near ?? lastEnd(rows.timed.filter((x) => !x.inner && x.time))} outers={rows.timed.filter((x) => !x.inner && x.line && x.key !== edit.key)} hasInner={[...rows.timed, ...rows.loose].some((x) => x.inner && x.line?.of === edit.line?.id)} onOpen={(x) => setEdit({ ...x, also: [] })} onClose={() => setEdit(null)} onErase={() => erase(eraseThing(date, edit), t('journal.erased', { title: edit.title }))} />}
      {bed && slept !== null && (
        <Dialog open onClose={() => setBed(false)} closeLabel={t('common.close')} title={t('journal.wentToBed')} size="sm">
          <div className="flex flex-col gap-3 pb-4">
            <ClockStep label={t('journal.bedAt')} value={slept} onChange={(v) => void saveJournalDay(addDays(date, 1), { bed: v }).catch((e: unknown) => toast.show(t(failKey(e)), 'error'))} />
            <Button variant="primary" size="lg" onClick={() => setBed(false)}>
              {t('common.done')}
            </Button>
          </div>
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

const lastEnd = (l: DayRow[]) => (l.length ? Math.min(1435, toMinutes(l.at(-1)!.time!) + l.at(-1)!.minutes) : 12 * 60);

/** Corrigir uma coisa do dia: nome, começo e fim. As anotações repetidas aparecem embaixo. */
function RowDialog({ date, row, after, outers, hasInner, onOpen, onClose, onErase }: { date: DateKey; row: DayRow; after: number; /** As outras linhas do dia, dentro das quais isto pode ter sido. */ outers: DayRow[]; hasInner: boolean; onOpen: (x: JournalThing) => void; onClose: () => void; onErase: () => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const [text, setText] = useState(row.title);
  const [at, setAt] = useState(row.time ? toMinutes(row.time) : null);
  const [minutes, setMinutes] = useState(row.minutes);
  const [exact, setExact] = useState(!row.approx);
  const guess = row.stamp !== undefined ? Math.max(0, row.stamp - row.minutes) : after;
  const [of, setOf] = useState(row.line?.of ?? null);
  // Só o que estava acontecendo nessa hora, ou logo antes: poucos botões.
  const before = at === null ? [] : outers.filter((x) => x.time && toMinutes(x.time) <= at);
  const around = [...new Set([...outers.filter((x) => x.line!.id === row.line?.of), ...before.filter((x) => toMinutes(x.time!) + x.minutes >= at!).slice(-2), ...before.slice(-1)])];
  const [busy, lock] = useLock();
  const save = lock(() => fixThing(date, row, { of, text: text.trim(), at, minutes, approx: at !== null && !exact }).then(onClose, (e: unknown) => toast.show(t(failKey(e)), 'error')));
  return (
    <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t('dayTalk.fix')} size="sm">
      <div className="flex flex-col gap-4 pb-4">
        <Field label={t('dayTalk.what')}>{(id) => <Input id={id} value={text} maxLength={160} onChange={(e) => setText(e.target.value)} />}</Field>
        {at === null ? (
          <Button variant="secondary" size="lg" icon={<Clock className="h-5 w-5" />} onClick={() => (setAt(guess), setExact(row.stamp === undefined), setMinutes(minutes || 30))}>
            {t('journal.addTime')}
          </Button>
        ) : (
          <div className="flex flex-col gap-2">
            {/* Mudar o começo leva o fim junto. */}
            <ClockStep label={t('dayTalk.from')} value={at} onChange={(v) => (setAt(v), setExact(true))} />
            <ClockStep label={t('dayTalk.to')} value={(at + minutes) % 1440} onChange={(v) => (setMinutes((v - at + 1440) % 1440), setExact(true))} />
            <p className="flex min-h-11 items-center justify-between gap-3 text-sm text-muted">
              {minutes > 0 ? hoursText(minutes / 60) : ''}
              <button type="button" onClick={() => setAt(null)} className="ml-auto min-h-11 font-semibold text-accent">
                {t('journal.noTime')}
              </button>
            </p>
          </div>
        )}
        {!hasInner && around.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted">{t('journal.insideOf')}</p>
            {around.map((x) => (
              <Button key={x.key} variant={of === x.line!.id ? 'primary' : 'secondary'} aria-pressed={of === x.line!.id} onClick={() => setOf(of === x.line!.id ? null : x.line!.id)}>
                {shortName(x.title)}
              </Button>
            ))}
          </div>
        )}
        {row.also.length > 0 && (
          <div>
            <p className="text-sm text-muted">{t('journal.joined')}</p>
            <ul>
              {row.also.map((x) => (
                <li key={x.key}>
                  <button type="button" onClick={() => onOpen(x)} className="flex min-h-11 w-full items-center gap-3 text-left text-fg">
                    <span className="min-w-0 flex-1">{didTitle(x.title)}</span>
                    {x.time && <span className="text-sm text-muted">{x.time}</span>}
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <Button variant="primary" size="lg" loading={busy} disabled={!text.trim()} onClick={() => void save()}>
          {t('common.save')}
        </Button>
        <Button variant="ghost" icon={<Trash2 className="h-4 w-4" />} onClick={onErase}>
          {t('dayTalk.erase')}
        </Button>
        {[row, ...row.also].some((x) => x.from) && <p className="-mt-2 text-center text-sm text-muted">{t('journal.eraseHint')}</p>}
      </div>
    </Dialog>
  );
}
