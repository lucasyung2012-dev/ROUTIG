import type { ModuleId } from '@/app/modules';

/* A Lixeira de tudo: de que módulo é cada tabela, o que vai junto e o que já foi apagado de vez. */

/** Módulo de cada tabela que tem lixeira. */
export const TRASH_HOME: Record<string, ModuleId> = {
  goals: 'goals', goalCheckins: 'goals',
  tasks: 'tasks', events: 'calendar', inbox: 'inbox', notes: 'notes', projects: 'projects', interests: 'profile', historyEntries: 'profile',
  subjects: 'academy', teachers: 'academy', assessments: 'academy', periodResults: 'academy', contents: 'academy', lessons: 'academy', doubts: 'academy', decks: 'academy', cards: 'academy', studySessions: 'academy',
  languages: 'languages', languageSessions: 'languages', vocab: 'languages', grammarRules: 'languages',
  habits: 'habits', habitLogs: 'habits', focusSessions: 'focus',
  instruments: 'music', musicItems: 'music', songs: 'music', practiceSessions: 'music',
  sports: 'sports', sportActivities: 'sports', sportItems: 'sports',
  finAssets: 'finance', finTransactions: 'finance', finQuotes: 'finance', finLearning: 'finance', finTerms: 'finance', marketEntries: 'finance', finJournal: 'finance', budgetCategories: 'finance', budgetEntries: 'finance',
  libraryItems: 'library',
};

/** O que só existe por causa de outra coisa e some junto: [tabela, campo que aponta para o dono]. */
export const FAMILY: Record<string, Array<[string, string]>> = {
  tasks: [['tasks', 'parentId']],
  notes: [['noteVersions', 'noteId']],
  goals: [['goalCheckins', 'goalId']],
  habits: [['habitLogs', 'habitId']],
  subjects: [['assessments', 'subjectId'], ['periodResults', 'subjectId'], ['contents', 'subjectId'], ['lessons', 'subjectId'], ['doubts', 'subjectId'], ['studySessions', 'subjectId']],
  assessments: [['examPreps', 'id']],
  contents: [['contents', 'parentId']],
  decks: [['cards', 'deckId']],
  cards: [['cardReviews', 'cardId']],
  languages: [['languageSessions', 'languageId'], ['vocab', 'languageId'], ['grammarRules', 'languageId']],
  instruments: [['musicItems', 'instrumentId'], ['songs', 'instrumentId'], ['practiceSessions', 'instrumentId']],
  sports: [['sportActivities', 'sportId'], ['sportItems', 'sportId']],
  finAssets: [['finTransactions', 'assetId'], ['finQuotes', 'assetId']],
};

type Row = Record<string, unknown>;

/** O nome para mostrar. Vazio quando o registro não tem nome (uma sessão, um lançamento). */
export function trashLabel(r: Row): string {
  for (const k of ['name', 'title', 'term', 'text', 'question', 'front', 'summary', 'notes', 'description'])
    if (typeof r[k] === 'string' && (r[k] as string).trim()) return (r[k] as string).trim().slice(0, 160);
  return '';
}

/* ---------- Apagado de vez ----------
 * Sincronizar junta o que cada aparelho tem, então algo apagado de vez aqui voltaria do outro.
 * Cada vez que se apaga, fica um bilhete em `kv` com os ids e a hora. Os bilhetes viajam e nunca se atropelam. */
export const PURGED_PREFIX = 'purged:';
export interface PurgedNote {
  at: string;
  /** "tabela:id" */
  ids: string[];
}

/** Junta os bilhetes: "tabela:id" → hora mais recente em que foi apagado. */
export function readPurged(kv: readonly unknown[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const row of kv as Row[]) {
    if (typeof row?.key !== 'string' || !row.key.startsWith(PURGED_PREFIX)) continue;
    const v = row.value as Partial<PurgedNote> | undefined;
    if (typeof v?.at !== 'string' || !Array.isArray(v.ids)) continue;
    for (const id of v.ids) if (typeof id === 'string' && (out.get(id) ?? '') < v.at) out.set(id, v.at);
  }
  return out;
}

/** Foi apagado de vez e ninguém mexeu nele depois (recuperar de um backup conta como mexer). */
export function isPurged(purged: ReadonlyMap<string, string>, table: string, row: Row): boolean {
  const at = purged.get(`${table}:${String(row.id)}`);
  return at !== undefined && (typeof row.updatedAt === 'string' ? row.updatedAt : '') <= at;
}
