import type { AreaSaid } from '@/domain/areaTalk';
import type { DateKey } from '@/domain/dates';
import type { DayFact } from '@/domain/dayTalk';
import type { GymSet } from '@/domain/gym';
import { emptyHabitInput } from '@/domain/habits';
import { newId } from '@/domain/ids';
import { emptyVocabInput, LANGUAGE_PRESETS } from '@/domain/languages';
import { itemMetaSchema } from '@/domain/library';
import { plain, type RouteIcon } from '@/domain/routeIcons';
import { shelfBook } from '@/domain/shelf';
import { activityInputOf, emptyActivityInput } from '@/domain/sports';
import { findBooks } from '@/services/bookSearch';
import { getDb } from './db';
import { saveFact } from './dayTalkRepo';
import { loadSongNow, saySong } from './guitarRepo';
import { addSongEntry } from './songNoteRepo';
import { ensureGym, gymActs } from './gymRepo';
import { createHabit, softDeleteHabit } from './habitsRepo';
import { createLanguage, createVocab, softDeleteVocab } from './languagesRepo';
import { createItem, patchBook, softDeleteItem } from './libraryRepo';
import { createSport, saveActivity, softDeleteActivity } from './sportsRepo';
import { addTopic } from './topicRepo';

type Undo = () => Promise<unknown>;
const all = (list: Undo[]): Undo => async () => {
  for (const u of [...list].reverse()) await u();
};
/** Além da área, o que aconteceu fica no caderno e marca o objetivo ou o hábito do mesmo assunto. */
const told = (title: string, icon: RouteIcon, date: DateKey, today: DateKey, minutes = 0, at: number | null = null): Promise<Undo> =>
  saveFact({ type: 'did', date, title, icon, at, approx: false, minutes, chapters: null, upTo: null } satisfies DayFact, { sleep: [0, 0], category: '', today });

/** Procura autor, capa e páginas sem segurar a pessoa: o livro entra na hora, e o resto chega depois. */
export async function dressBook(id: string, said: string): Promise<boolean> {
  const [hit] = await findBooks(said);
  const cur = hit && (await getDb().libraryItems.get(id));
  if (!hit || !cur || cur.deletedAt) return false;
  await patchBook(id, { ...(cur.author ? {} : { author: hit.author }), ...(cur.coverId || cur.coverUrl || !hit.coverUrl ? {} : { coverUrl: hit.coverUrl }), ...(cur.pages || !hit.pages ? {} : { pages: hit.pages }) });
  return true;
}

export async function saveArea(a: AreaSaid, today: DateKey, text: { stuckLine: (name: string) => string; learnedLine: (topic: string, subject: string) => string; gymLine: string; matchLine: (sport: string) => string; hardTitle: string; teacher?: string }): Promise<Undo> {
  const undo: Undo[] = [];
  const db = getDb();
  switch (a.k) {
    case 'lesson': {
      const title = a.topic || text.hardTitle;
      undo.push((await addTopic({ subject: a.subject, title, date: a.date, hard: a.hard })).undo);
      if (!a.hard) undo.push(await told(text.learnedLine(title, a.subject), 'study', a.date, today));
      break;
    }
    case 'song': {
      const r = await saySong(a);
      if (!r) throw new Error('no_song');
      undo.push(r.undo);
      // O professor passar a música não quer dizer que já tocou.
      if (a.is !== 'again' && a.is !== 'new') undo.push(await told(text.stuckLine(r.song.name), 'music', a.date, today));
      break;
    }
    case 'tip': {
      const song = await loadSongNow();
      if (!song) throw new Error('no_song');
      undo.push(await addSongEntry(song, 'teacher', a.text, a.date, text.teacher ?? 'Professor'));
      break;
    }
    case 'gym': {
      const sport = await ensureGym();
      const title = a.moves.map((m) => m.name).join(', ').slice(0, 120);
      const sets: GymSet[] = a.moves.flatMap((m) => (m.minutes ? [{ ex: m.name, reps: Math.min(300, m.minutes), kg: null, unit: 'min' as const }] : []));
      const total = a.moves.reduce((n, m) => n + (m.minutes ?? 0), 0);
      const cur = (await gymActs()).find((x) => x.date === a.date && x.type === 'training');
      if (cur) {
        const before = activityInputOf(cur);
        const names = [...new Set([...cur.title.split(', '), ...a.moves.map((m) => m.name)].filter(Boolean))];
        await saveActivity(cur.id, { ...before, title: names.join(', ').slice(0, 120), sets: [...(cur.sets ?? []), ...sets] }, today);
        undo.push(() => saveActivity(cur.id, { ...before, sets: cur.sets ?? [] }, today));
      } else {
        const act = await saveActivity(null, { ...emptyActivityInput(sport.id, 'training', a.date), title, durationMin: a.moves.every((m) => m.minutes) ? total : null, ...(sets.length ? { sets } : {}) }, today);
        undo.push(() => softDeleteActivity(act.id));
      }
      if (!cur) undo.push(await told(text.gymLine, 'sport', a.date, today, a.moves.every((m) => m.minutes) ? total : 0, a.at));
      break;
    }
    case 'match': {
      const sport = (await db.sports.filter((s) => !s.deletedAt && plain(s.name) === plain(a.sport)).first()) ?? (await createSport({ name: a.sport, kind: a.sport === 'Futebol' ? 'football' : a.sport === 'Tênis' ? 'tennis' : 'other', color: '#1C7A4B', notes: '' }));
      const act = await saveActivity(null, { ...emptyActivityInput(sport.id, 'match', a.date), score: a.score, outcome: a.outcome, durationMin: a.minutes }, today);
      undo.push(() => softDeleteActivity(act.id), await told(`${text.matchLine(a.sport)}${a.score ? ` (${a.score.replace(/ /g, '')})` : ''}`, 'sport', a.date, today, a.minutes ?? 0));
      break;
    }
    case 'book': {
      const items = await db.libraryItems.toArray();
      const same = items.find((i) => !i.deletedAt && plain(i.title) === plain(a.title)) ?? shelfBook(items, `Ler ${a.title}`, 'book');
      if (same) {
        const was = same.readStatus;
        if (a.status === 'reading') await patchBook(same.id, { readStatus: 'reading' });
        undo.push(() => patchBook(same.id, { readStatus: was }));
      } else {
        const book = await createItem(itemMetaSchema.parse({ kind: 'book', title: a.title, author: '', url: '', folder: '', category: '', tags: [], collectionIds: [], favorite: false, readStatus: a.status, notes: '' }));
        undo.push(() => softDeleteItem(book.id));
        void dressBook(book.id, a.title).catch(() => undefined);
      }
      if (a.status === 'reading') undo.push(await told(`Comecei a ler ${a.title}`, 'book', a.date, today));
      break;
    }
    case 'word': {
      const preset = LANGUAGE_PRESETS.find((p) => plain(p.name) === plain(a.lang));
      const lang = (await db.languages.filter((l) => !l.deletedAt && (plain(l.name) === plain(a.lang) || (!!preset && l.code === preset.code))).first()) ?? (await createLanguage(preset ?? { name: a.lang, code: '', color: '#12A594' }));
      const art = lang.profile === 'german' ? /^(der|die|das) (.+)$/i.exec(a.word) : null;
      const empty = emptyVocabInput(lang.id, lang.profile);
      const v = await createVocab({ ...empty, term: art ? art[2]! : a.word, translation: a.meaning, ...(art && empty.german ? { german: { ...empty.german, article: art[1]!.toLowerCase() as 'der' } } : {}) });
      undo.push(() => softDeleteVocab(v.id));
      break;
    }
    case 'routine': {
      const h = await createHabit(emptyHabitInput(today, { name: a.title, steps: a.steps.map((s) => ({ id: newId('stp'), text: s })) }));
      undo.push(() => softDeleteHabit(h.id));
    }
  }
  return all(undo);
}
