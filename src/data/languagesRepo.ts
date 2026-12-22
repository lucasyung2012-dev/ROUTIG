import { getDb, touchById } from './db';
import { linkSession, unlinkSession } from './routeRepo';
import { newId, nowIso } from '@/domain/ids';
import type { ChangeEntry } from '@/domain/entity';
import {
  emptySkills,
  languageInputOf,
  languageInputSchema,
  languageSessionInputSchema,
  profileForCode,
  type Language,
  type LanguageInput,
  type LanguagePreset,
  type LanguageSession,
  type LanguageSessionInput,
  type VocabEntry,
  type VocabInput,
  vocabInputSchema,
} from '@/domain/languages';
import { todayKey } from '@/domain/dates';
import { newSrsState, review, type Rating } from '@/domain/srs';

export class LanguageRuleError extends Error {
  constructor(public code: 'invalid' | 'not_found' | 'duplicate') {
    super(code);
  }
}

async function log(entry: Omit<ChangeEntry, 'at' | 'seq'>): Promise<void> {
  await getDb().changelog.add({ at: nowIso(), ...entry });
}

const base = () => {
  const at = nowIso();
  return { createdAt: at, updatedAt: at, deletedAt: null, rev: 1 };
};

function clean(input: LanguageInput): LanguageInput {
  const parsed = languageInputSchema.safeParse({ ...input, goals: input.goals.map((g) => g.trim()).filter(Boolean) });
  if (!parsed.success) throw new LanguageRuleError('invalid');
  return parsed.data;
}

/* ---------- Idiomas ---------- */

/** Cria um idioma. Mesmo nome não se repete. */
export async function createLanguage(preset: LanguagePreset): Promise<Language> {
  const db = getDb();
  return db.transaction('rw', db.languages, db.changelog, async () => {
    const all = await db.languages.filter((l) => !l.deletedAt).toArray();
    if (all.some((l) => l.name.trim().toLowerCase() === preset.name.trim().toLowerCase())) throw new LanguageRuleError('duplicate');
    const data = clean({ name: preset.name, code: preset.code, profile: profileForCode(preset.code), color: preset.color, native: !!preset.native, level: null, goals: [], skills: emptySkills(), notes: '' });
    const lang: Language = { ...data, id: newId('lng'), order: all.reduce((m, l) => Math.max(m, l.order), 0) + 1, ...base() };
    await db.languages.add(lang);
    await log({ entityType: 'language', entityId: lang.id, action: 'create' });
    return lang;
  });
}

/** Cria vários (os cinco iniciais); pula os que já existem. Devolve quantos criou. */
export async function createLanguages(presets: LanguagePreset[]): Promise<number> {
  let n = 0;
  for (const p of presets) {
    try {
      await createLanguage(p);
      n++;
    } catch (e) {
      if (!(e instanceof LanguageRuleError && e.code === 'duplicate')) throw e;
    }
  }
  return n;
}

/** Salva o idioma. Mudança de nível ou de habilidade entra no histórico com o valor (Parte 10.2: histórico). */
export async function updateLanguage(id: string, input: LanguageInput): Promise<Language> {
  const data = clean(input);
  const db = getDb();
  return db.transaction('rw', db.languages, db.changelog, async () => {
    const cur = await db.languages.get(id);
    if (!cur) throw new LanguageRuleError('not_found');
    if (data.name.toLowerCase() !== cur.name.toLowerCase()) {
      const same = await db.languages.filter((l) => l.id !== id && !l.deletedAt && l.name.toLowerCase() === data.name.toLowerCase()).first();
      if (same) throw new LanguageRuleError('duplicate');
    }
    const before = languageInputOf(cur);
    const fields = (Object.keys(data) as (keyof LanguageInput)[]).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(data[k]));
    if (!fields.length) return cur;
    const next: Language = { ...cur, ...data, updatedAt: nowIso(), rev: cur.rev + 1 };
    await db.languages.put(next);
    // Guarda a evolução: nível geral e níveis/confiança de cada habilidade.
    const parts: string[] = [];
    if (fields.includes('level')) parts.push(`level:${data.level ?? '-'}`);
    if (fields.includes('skills')) for (const k of Object.keys(data.skills) as (keyof LanguageInput['skills'])[]) {
      const a = before.skills[k];
      const b = data.skills[k];
      if (a.level !== b.level || a.confidence !== b.confidence) parts.push(`${k}:${b.level ?? '-'}/${b.confidence ?? '-'}`);
    }
    await log({ entityType: 'language', entityId: id, action: 'update', fields, note: parts.length ? parts.join(' ') : undefined });
    return next;
  });
}

async function setDeleted(id: string, deletedAt: string | null, action: 'delete' | 'restore') {
  const db = getDb();
  await db.transaction('rw', db.languages, db.changelog, async () => {
    await touchById(db.languages, id, { deletedAt });
    await log({ entityType: 'language', entityId: id, action });
  });
}
export const softDeleteLanguage = (id: string) => setDeleted(id, nowIso(), 'delete');
export const restoreLanguage = (id: string) => setDeleted(id, null, 'restore');

export async function moveLanguage(id: string, delta: -1 | 1): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.languages, async () => {
    const list = (await db.languages.filter((l) => !l.deletedAt).toArray()).sort((a, b) => a.order - b.order);
    const i = list.findIndex((l) => l.id === id);
    const other = list[i + delta];
    const me = list[i];
    if (!other || !me) return;
    await touchById(db.languages, me.id, { order: other.order });
    await touchById(db.languages, other.id, { order: me.order === other.order ? other.order + delta : me.order });
  });
}

export async function languageHistory(id: string): Promise<ChangeEntry[]> {
  return getDb().changelog.where('[entityType+entityId]').equals(['language', id]).reverse().sortBy('seq');
}

/* ---------- Sessões ---------- */

export async function saveLanguageSession(id: string | null, input: LanguageSessionInput): Promise<LanguageSession> {
  const parsed = languageSessionInputSchema.safeParse({ ...input, noteIds: [...new Set(input.noteIds)] });
  if (!parsed.success) throw new LanguageRuleError('invalid');
  const data = parsed.data;
  const db = getDb();
  const saved = await db.transaction('rw', db.languageSessions, db.changelog, async () => {
    if (id) {
      const cur = await db.languageSessions.get(id);
      if (!cur) throw new LanguageRuleError('not_found');
      const next: LanguageSession = { ...cur, ...data, updatedAt: nowIso(), rev: cur.rev + 1 };
      await db.languageSessions.put(next);
      await log({ entityType: 'languageSession', entityId: id, action: 'update' });
      return next;
    }
    const s: LanguageSession = { ...data, id: newId('lss'), ...base() };
    await db.languageSessions.add(s);
    await log({ entityType: 'languageSession', entityId: s.id, action: 'create' });
    return s;
  });
  if (!id) await linkLanguage(saved);
  return saved;
}

async function setSessionDeleted(id: string, deletedAt: string | null, action: 'delete' | 'restore') {
  const db = getDb();
  await db.transaction('rw', db.languageSessions, db.changelog, async () => {
    await touchById(db.languageSessions, id, { deletedAt });
    await log({ entityType: 'languageSession', entityId: id, action });
  });
}
const linkLanguage = async (s: LanguageSession) => linkSession(s.id, (await getDb().languages.get(s.languageId))?.name ?? '', 'language', s.date, s.durationMin ?? 0);
export const softDeleteLanguageSession = async (id: string) => {
  await setSessionDeleted(id, nowIso(), 'delete');
  await unlinkSession(id);
};
export const restoreLanguageSession = async (id: string) => {
  await setSessionDeleted(id, null, 'restore');
  const s = await getDb().languageSessions.get(id);
  if (s) await linkLanguage(s);
};

/* ---------- Vocabulário (Parte 10.3) ---------- */

function cleanVocab(input: VocabInput): VocabInput {
  const parsed = vocabInputSchema.safeParse({ ...input, tags: input.tags.map((x) => x.trim().toLowerCase()).filter(Boolean) });
  if (!parsed.success) throw new LanguageRuleError('invalid');
  return parsed.data;
}

/** Mesmo termo no mesmo idioma (sem diferenciar maiúsculas) é a mesma palavra: não duplica. */
async function findSameTerm(languageId: string, term: string, exceptId?: string) {
  const key = term.trim().toLowerCase();
  return getDb()
    .vocab.where('languageId')
    .equals(languageId)
    .filter((v) => v.id !== exceptId && !v.deletedAt && v.term.trim().toLowerCase() === key)
    .first();
}

export async function createVocab(input: VocabInput): Promise<VocabEntry> {
  const data = cleanVocab(input);
  const db = getDb();
  return db.transaction('rw', db.vocab, db.changelog, async () => {
    if (await findSameTerm(data.languageId, data.term)) throw new LanguageRuleError('duplicate');
    const v: VocabEntry = { ...data, id: newId('voc'), srs: newSrsState(), ...base() };
    await db.vocab.add(v);
    await log({ entityType: 'vocab', entityId: v.id, action: 'create' });
    return v;
  });
}

export async function updateVocab(id: string, input: VocabInput): Promise<VocabEntry> {
  const data = cleanVocab(input);
  const db = getDb();
  return db.transaction('rw', db.vocab, db.changelog, async () => {
    const cur = await db.vocab.get(id);
    if (!cur) throw new LanguageRuleError('not_found');
    if (await findSameTerm(data.languageId, data.term, id)) throw new LanguageRuleError('duplicate');
    const next: VocabEntry = { ...cur, ...data, updatedAt: nowIso(), rev: cur.rev + 1 };
    await db.vocab.put(next);
    await log({ entityType: 'vocab', entityId: id, action: 'update' });
    return next;
  });
}

async function setVocabDeleted(id: string, deletedAt: string | null, action: 'delete' | 'restore') {
  const db = getDb();
  await db.transaction('rw', db.vocab, db.changelog, async () => {
    await touchById(db.vocab, id, { deletedAt });
    await log({ entityType: 'vocab', entityId: id, action });
  });
}
export const softDeleteVocab = (id: string) => setVocabDeleted(id, nowIso(), 'delete');
export const restoreVocab = (id: string) => setVocabDeleted(id, null, 'restore');

/** Recomeça o aprendizado da palavra (o histórico de revisões fica guardado). */
export async function resetVocab(id: string): Promise<void> {
  await touchById(getDb().vocab, id, { srs: newSrsState() });
}

/** Resposta numa revisão de vocabulário (mesmo motor e mesmo histórico dos flashcards). */
export async function answerVocab(id: string, rating: Rating, manual = false, today = todayKey()): Promise<VocabEntry> {
  const db = getDb();
  return db.transaction('rw', db.vocab, db.cardReviews, async () => {
    const v = await db.vocab.get(id);
    if (!v) throw new LanguageRuleError('not_found');
    const at = nowIso();
    const next = manual ? v.srs : review(v.srs, rating, today, at);
    await db.cardReviews.add({ id: newId('rev'), cardId: id, at, rating, intervalBefore: v.srs.interval, intervalAfter: next.interval, manual });
    const out: VocabEntry = { ...v, srs: next, updatedAt: at, rev: v.rev + 1 };
    await db.vocab.put(out);
    return out;
  });
}

export async function vocabReviews(id: string) {
  return (await getDb().cardReviews.where('cardId').equals(id).toArray()).sort((a, b) => b.at.localeCompare(a.at));
}
