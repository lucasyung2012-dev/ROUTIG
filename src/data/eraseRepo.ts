import type { Table } from 'dexie';
import { softDeleteFocusSession } from './focusRepo';
import { getDb } from './db';
import { loadJournalDay, removeLine } from './journalRepo';
import { loadHistory } from './historyRepo';
import { softDeleteHabitLog } from './habitsRepo';
import { softDeleteLanguageSession } from './languagesRepo';
import { softDeletePractice } from './musicRepo';
import { uncheckStop } from './routeRepo';
import { softDeleteActivity } from './sportsRepo';
import { softDeleteSession } from './studyPlanRepo';
import type { DateKey } from '@/domain/dates';
import { toDateKey } from '@/domain/dates';
import type { DoneFrom } from '@/domain/history';
import { nowIso } from '@/domain/ids';
import type { JournalThing } from '@/domain/journal';
import type { Stop } from '@/domain/route';
import { toggleDone } from './tasksRepo';

type Undo = () => Promise<void>;
type Row = { id: string; rev: number; updatedAt: string; deletedAt: string | null };

/** Roda uma mudança e devolve como voltar tudo ao que era, em qualquer módulo que ela tenha tocado. */
async function undoable(run: () => Promise<void>): Promise<Undo> {
  const db = getDb();
  const tables = [db.routeLogs, db.habitLogs, db.goals, db.tasks, db.practiceSessions, db.sportActivities, db.languageSessions, db.studySessions, db.journalDays, db.focusSessions] as unknown as Array<Table<Row, string>>;
  const before = await Promise.all(tables.map((t) => t.toArray()));
  await run();
  const after = await Promise.all(tables.map((t) => t.toArray()));
  const back = tables.map((_, i) => {
    const old = new Map(before[i]!.map((r) => [r.id, r]));
    return after[i]!.flatMap((r) => (r.rev !== old.get(r.id)?.rev || r.updatedAt !== old.get(r.id)?.updatedAt ? [old.get(r.id) ?? { ...r, deletedAt: nowIso() }] : []));
  });
  return async () => {
    await db.transaction('rw', tables, async () => {
      for (const [i, rows] of back.entries())
        for (const r of rows) {
          const cur = await tables[i]!.get(r.id);
          await tables[i]!.put({ ...r, rev: (cur?.rev ?? r.rev) + 1, updatedAt: nowIso() });
        }
    });
  };
}

/** A prática, o treino ou o estudo que nasceu junto com a parada. */
async function dropSession(id: string): Promise<void> {
  const db = getDb();
  if (await db.practiceSessions.get(id)) await softDeletePractice(id);
  else if (await db.sportActivities.get(id)) await softDeleteActivity(id);
  else if (await db.languageSessions.get(id)) await softDeleteLanguageSession(id);
  else if (await db.studySessions.get(id)) await softDeleteSession(id);
  else if (await db.focusSessions.get(id)) await softDeleteFocusSession(id);
}

async function drop(from: DoneFrom, date: DateKey): Promise<void> {
  const db = getDb();
  if (from.table === 'routeLogs') {
    const l = await db.routeLogs.get(from.id);
    if (!l || l.deletedAt) return;
    if (l.session) await dropSession(l.session);
    await uncheckStop({ key: l.id, source: l.source ?? 'goal', refId: l.refId ?? '', title: l.title, from: '', icon: l.icon, minutes: l.minutes, at: null, approx: false, done: true, short: false } as Stop, l.date);
  } else if (from.table === 'habitLogs') await softDeleteHabitLog(from.id);
  else if (from.table === 'tasks') {
    const t = await db.tasks.get(from.id);
    if (!t) return;
    // Tarefa que se repete: sai só a vez daquele dia. As outras voltam a ficar por fazer.
    const kept = (t.occurrences ?? []).filter((o) => !(o.kind === 'done' && toDateKey(new Date(o.completedAt)) === date));
    if (kept.length !== (t.occurrences ?? []).length) await db.tasks.put({ ...t, occurrences: kept, rev: t.rev + 1, updatedAt: nowIso() });
    if (t.completedAt && toDateKey(new Date(t.completedAt)) === date) await toggleDone(t.id);
  } else {
    // Apagada a sessão, a parada que ela marcou também sai.
    for (const l of await db.routeLogs.where('date').equals(date).filter((x) => x.session === from.id && !x.deletedAt).toArray()) await drop({ table: 'routeLogs', id: l.id }, date);
    await dropSession(from.id);
  }
}

/** Apaga uma coisa feita, de onde quer que ela tenha vindo. A linha contada leva junto o que ela marcou. */
export const eraseThing = (date: DateKey, x: Pick<JournalThing, 'line' | 'from' | 'more'> & { also?: JournalThing[] }): Promise<Undo> =>
  undoable(async () => {
    for (const y of [x, ...(x.also ?? [])]) {
      if (y.line) await removeLine(date, y.line.id);
      for (const f of [...(y.from ? [y.from] : []), ...(y.more ?? [])]) await drop(f, date);
    }
  });

/** Limpa tudo o que foi feito no dia. O sono, o humor, a frase e o que estava marcado ficam. */
export const eraseDay = (date: DateKey): Promise<Undo> =>
  undoable(async () => {
    for (const l of (await loadJournalDay(date))?.lines ?? []) await removeLine(date, l.id);
    // Uma volta desfaz a outra (o objetivo leva o hábito): lê de novo até não sobrar nada.
    for (let i = 0; i < 3; i++) {
      const left = (await loadHistory(true)).filter((d) => d.date === date && d.from);
      if (!left.length) break;
      for (const d of left) await drop(d.from!, date);
    }
  });

