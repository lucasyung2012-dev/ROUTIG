import Dexie, { type DBCoreMutateRequest, type EntityTable, type IndexableType, type Table, type Transaction } from 'dexie';
import { nowIso } from '@/domain/ids';
import { LOCAL_ONLY_KV, LOCAL_ONLY_TABLES } from '@/domain/sync';
import type { ChangeEntry, Link } from '@/domain/entity';
import type { Task, TaskList } from '@/domain/tasks';
import type { CalendarEvent } from '@/domain/events';
import type { InboxItem, StoredFile } from '@/domain/inbox';
import type { Note, NoteCollection, Notebook, NoteTemplate, NoteVersion } from '@/domain/notes';
import type { Project } from '@/domain/projects';
import type { HistoryEntry, Interest } from '@/domain/interests';
import type { AcademicYear, Assessment, Card, CardReview, Content, Deck, Doubt, ExamPrep, Lesson, PeriodResult, StudySession, Subject, Teacher } from '@/domain/academy';
import type { GrammarRule, Language, LanguageSession, VocabEntry } from '@/domain/languages';
import type { Habit, HabitLog } from '@/domain/habits';
import type { Goal, GoalCheckin } from '@/domain/goals';
import type { RouteLog } from '@/domain/route';
import type { JournalDay } from '@/domain/journal';
import type { FocusSession } from '@/domain/focus';
import type { Instrument, MusicItem, PracticeSession, Song } from '@/domain/music';
import type { Sport, SportActivity, SportItem } from '@/domain/sports';
import type { LibraryCollection, LibraryItem } from '@/domain/library';
import type { BudgetCategory, BudgetEntry, FinAsset, FinLearning, FinQuote, FinTerm, FinTransaction, JournalEntry, MarketEntry } from '@/domain/finance';

/** Registro chave-valor (configurações, estado do onboarding, metadados). */
export interface KvRecord {
  key: string;
  value: unknown;
  updatedAt: string;
  /** Voltou de um backup em todos os aparelhos: a hora da versão trocada (domain/sync.ts). Some na próxima gravação. */
  restored?: string;
}

/**
 * Banco local do ROUTIG (IndexedDB via Dexie).
 *
 * Cada nova versão do esquema entra como um novo `this.version(n)` abaixo,
 * com o `upgrade` que converte os dados antigos. Nunca altere uma versão já
 * publicada: acrescente a próxima.
 */
export class RoutigDB extends Dexie {
  kv!: EntityTable<KvRecord, 'key'>;
  changelog!: EntityTable<ChangeEntry, 'seq'>;
  links!: EntityTable<Link, 'id'>;
  tasks!: EntityTable<Task, 'id'>;
  taskLists!: EntityTable<TaskList, 'id'>;
  events!: EntityTable<CalendarEvent, 'id'>;
  inbox!: EntityTable<InboxItem, 'id'>;
  files!: EntityTable<StoredFile, 'id'>;
  notes!: EntityTable<Note, 'id'>;
  noteVersions!: EntityTable<NoteVersion, 'id'>;
  notebooks!: EntityTable<Notebook, 'id'>;
  noteCollections!: EntityTable<NoteCollection, 'id'>;
  noteTemplates!: EntityTable<NoteTemplate, 'id'>;
  projects!: EntityTable<Project, 'id'>;
  interests!: EntityTable<Interest, 'id'>;
  historyEntries!: EntityTable<HistoryEntry, 'id'>;
  academicYears!: EntityTable<AcademicYear, 'id'>;
  subjects!: EntityTable<Subject, 'id'>;
  teachers!: EntityTable<Teacher, 'id'>;
  assessments!: EntityTable<Assessment, 'id'>;
  periodResults!: EntityTable<PeriodResult, 'id'>;
  contents!: EntityTable<Content, 'id'>;
  lessons!: EntityTable<Lesson, 'id'>;
  doubts!: EntityTable<Doubt, 'id'>;
  decks!: EntityTable<Deck, 'id'>;
  cards!: EntityTable<Card, 'id'>;
  cardReviews!: EntityTable<CardReview, 'id'>;
  studySessions!: EntityTable<StudySession, 'id'>;
  examPreps!: EntityTable<ExamPrep, 'id'>;
  languages!: EntityTable<Language, 'id'>;
  languageSessions!: EntityTable<LanguageSession, 'id'>;
  vocab!: EntityTable<VocabEntry, 'id'>;
  grammarRules!: EntityTable<GrammarRule, 'id'>;
  habits!: EntityTable<Habit, 'id'>;
  habitLogs!: EntityTable<HabitLog, 'id'>;
  goals!: EntityTable<Goal, 'id'>;
  goalCheckins!: EntityTable<GoalCheckin, 'id'>;
  routeLogs!: EntityTable<RouteLog, 'id'>;
  journalDays!: EntityTable<JournalDay, 'id'>;
  focusSessions!: EntityTable<FocusSession, 'id'>;
  instruments!: EntityTable<Instrument, 'id'>;
  musicItems!: EntityTable<MusicItem, 'id'>;
  songs!: EntityTable<Song, 'id'>;
  practiceSessions!: EntityTable<PracticeSession, 'id'>;
  sports!: EntityTable<Sport, 'id'>;
  sportActivities!: EntityTable<SportActivity, 'id'>;
  sportItems!: EntityTable<SportItem, 'id'>;
  finAssets!: EntityTable<FinAsset, 'id'>;
  finTransactions!: EntityTable<FinTransaction, 'id'>;
  finQuotes!: EntityTable<FinQuote, 'id'>;
  finLearning!: EntityTable<FinLearning, 'id'>;
  finTerms!: EntityTable<FinTerm, 'id'>;
  marketEntries!: EntityTable<MarketEntry, 'id'>;
  finJournal!: EntityTable<JournalEntry, 'id'>;
  budgetCategories!: EntityTable<BudgetCategory, 'id'>;
  budgetEntries!: EntityTable<BudgetEntry, 'id'>;
  libraryItems!: EntityTable<LibraryItem, 'id'>;
  libraryCollections!: EntityTable<LibraryCollection, 'id'>;

  constructor(name = 'routig') {
    super(name);
    this.version(1).stores({
      kv: 'key',
      changelog: '++seq, at, entityType, entityId, [entityType+entityId]',
      links: 'id, from, to, relation, [from+to]',
    });
    // Etapa 1: Tasks. Só acrescenta tabelas; nada da versão 1 muda.
    this.version(2).stores({
      tasks: 'id, statusId, listId, dueDate, parentId, projectId, goalId, updatedAt, *tags',
      taskLists: 'id, order',
    });
    // Etapa 1: Calendar.
    this.version(3).stores({
      events: 'id, start, endDate, categoryId, seriesOf, updatedAt',
    });
    // Etapa 1: Inbox. Arquivos ficam numa tabela própria, separados dos dados (Parte 24.1).
    this.version(4).stores({
      inbox: 'id, status, snoozedUntil, createdAt',
      files: 'id, hash, createdAt',
    });
    // Etapa 1: Notes.
    this.version(5).stores({
      notes: 'id, notebookId, updatedAt, favorite, *tags, *collectionIds',
      noteVersions: 'id, noteId, at',
      notebooks: 'id, order',
      noteCollections: 'id',
      noteTemplates: 'id',
    });
    // Etapa 1: Projects.
    this.version(6).stores({
      projects: 'id, status, due, updatedAt',
    });
    // Etapa 1: Profile (interesses e Minha história).
    this.version(7).stores({
      interests: 'id, status, categoryId, updatedAt',
      historyEntries: 'id, date',
    });
    // Etapa 2: Academy (anos letivos, disciplinas, professores, avaliações, recuperação e bônus).
    this.version(8).stores({
      academicYears: 'id, current',
      subjects: 'id, yearId',
      teachers: 'id',
      assessments: 'id, subjectId, date',
      periodResults: 'id, subjectId',
    });
    // Etapa 2: Academy parte 2 (conteúdo programático, aulas e dúvidas).
    this.version(9).stores({
      contents: 'id, subjectId, parentId',
      lessons: 'id, subjectId, date',
      doubts: 'id, subjectId, status',
    });
    // Etapa 2: flashcards com repetição espaçada (Academy e, depois, Idiomas).
    this.version(10).stores({
      decks: 'id, subjectId',
      cards: 'id, deckId, srs.due',
      cardReviews: 'id, cardId, at',
    });
    // Etapa 2: planejamento de estudos (sessões, revisões antes das provas).
    this.version(11).stores({
      studySessions: 'id, subjectId, date, status, assessmentId',
    });
    // Etapa 2: preparação para provas e pós-avaliação (uma por avaliação).
    this.version(12).stores({
      examPreps: 'id',
    });
    // Etapa 2: Idiomas (idiomas, habilidades e sessões de estudo).
    this.version(13).stores({
      languages: 'id, order',
      languageSessions: 'id, languageId, date',
    });
    // Etapa 2: vocabulário dos idiomas (com repetição espaçada).
    this.version(14).stores({
      vocab: 'id, languageId, srs.due',
    });
    // Etapa 2: gramática dos idiomas (também entra na revisão espaçada).
    this.version(15).stores({
      grammarRules: 'id, languageId, srs.due',
    });
    // Etapa 3: Habits (hábitos e um registro por hábito por dia).
    this.version(16).stores({
      habits: 'id, order',
      habitLogs: 'id, habitId, date, [habitId+date]',
    });
    // Etapa 3: Goals (objetivos e o acompanhamento de cada um).
    this.version(17).stores({
      goals: 'id, status, deadline',
      goalCheckins: 'id, goalId, date',
    });
    // Etapa 3: Focus (sessões de concentração).
    this.version(18).stores({
      focusSessions: 'id, date, taskId, kind',
    });
    // Etapa 3: Música (instrumentos, repertório, técnicas e prática).
    this.version(19).stores({
      instruments: 'id, order',
      musicItems: 'id, instrumentId, category',
      songs: 'id, instrumentId, status',
      practiceSessions: 'id, instrumentId, date',
    });
    // Etapa 3: Esportes (tênis, futebol e outros: atividades, técnicas, fundamentos, posições).
    this.version(20).stores({
      sports: 'id, order',
      sportActivities: 'id, sportId, date, type',
      sportItems: 'id, sportId, category',
    });
    // Etapa 4: Finanças (investimentos registrados por você, sem operar nada).
    this.version(21).stores({
      finAssets: 'id, category',
      finTransactions: 'id, assetId, date',
      finQuotes: 'id, assetId, date',
    });
    // Etapa 4: Finanças parte 2 (Academia Financeira, glossário com revisão e Mercado).
    this.version(22).stores({
      finLearning: 'id, kind, courseId',
      finTerms: 'id, srs.due',
      marketEntries: 'id, kind, date',
    });
    // Etapa 4: Finanças parte 3 (diário de investimentos e orçamento opcional).
    this.version(23).stores({
      finJournal: 'id, date, assetId',
      budgetCategories: 'id',
      budgetEntries: 'id, date, categoryId',
    });
    // Etapa 4: Library (materiais; os arquivos ficam em `files`, sem cópia).
    this.version(24).stores({
      libraryItems: 'id, kind, fileId, *tags, *collectionIds',
      libraryCollections: 'id',
    });
    // V3: rota do dia (paradas concluídas e ajustes do dia).
    this.version(25).stores({ routeLogs: 'id, date' });
    // V3: caderno (o que a pessoa escreve em cada dia).
    this.version(26).stores({ journalDays: 'id, date' });
    // Só o formato dos registros mudou: hora por parte no caderno (`when`), dia da série e semana de segunda
    // na repetição (`anchor`, `turn`, `monday`), id fixo no hábito do dia e mais bilhetes de "apagado de vez".
    // Nada é regravado. O número novo faz o aparelho com o app antigo esperar atualizar antes de juntar
    // (data/syncRepo.ts): juntando sem entender estes campos, ele perdia edições e trazia apagados de volta.
    this.version(27).stores({});
    // Toda gravação em tabela que viaja marca "há o que enviar", venha de que tela vier (ver localMark).
    this.use({
      stack: 'dbcore',
      name: 'routig-local-mark',
      create: (down) => ({
        ...down,
        table: (table) => {
          const core = down.table(table);
          if (LOCAL_ONLY_TABLES.has(table)) return core;
          return {
            ...core,
            mutate: (req) => {
              if (!cloudWrites.has(req.trans) && (table !== 'kv' || travels(req))) markLocal(this.name);
              return core.mutate(req);
            },
          };
        },
      }),
    });
  }
}

/* ---------- Há o que enviar? ----------
 * Um número que muda a cada gravação feita neste aparelho, guardado fora do banco para valer em
 * qualquer transação. A sincronização compara com o último enviado. O que chega da nuvem não conta
 * (senão dois aparelhos ficariam enviando um para o outro) nem as chaves que são só deste aparelho.
 * Marcar sem precisar (gravação desfeita) só custa um envio a mais; por isso a marca vem antes. */

const cloudWrites = new WeakSet<object>();
/** As gravações desta transação vieram de outro aparelho: não são para enviar de volta. */
export const fromCloud = (tx: Transaction): void => void cloudWrites.add(tx.idbtrans);

const isLocalKey = (k: unknown) => typeof k === 'string' && LOCAL_ONLY_KV.has(k);
function travels(req: DBCoreMutateRequest): boolean {
  if (req.type === 'deleteRange') return !(req.range.lower === req.range.upper && isLocalKey(req.range.lower));
  return req.type === 'delete' ? req.keys.some((k) => !isLocalKey(k)) : req.values.some((v: KvRecord) => !isLocalKey(v.key));
}

const markKey = (name: string) => `routig.mark.${name}`;
const marks = new Map<string, number>();
const markListeners = new Set<() => void>();
/** Nunca zero: zero, em `sentSeq`, é "nada enviado ainda". */
function readMark(name: string): number {
  let saved = 0;
  try {
    saved = Number(localStorage.getItem(markKey(name))) || 0;
  } catch {
    /* sem armazenamento: vale o que está na memória */
  }
  return Math.max(1, saved, marks.get(name) ?? 0);
}
function markLocal(name: string): void {
  const next = Math.max(Date.now(), readMark(name) + 1);
  marks.set(name, next);
  try {
    localStorage.setItem(markKey(name), String(next));
  } catch {
    /* sem armazenamento: vale o que está na memória */
  }
  for (const f of markListeners) f();
}
/** A marca da última gravação feita neste aparelho. */
export const localMark = (): number => readMark(getDb().name);
/** Chama `f` a cada gravação feita neste aparelho. Devolve como parar. */
export function onLocalChange(f: () => void): () => void {
  markListeners.add(f);
  return () => void markListeners.delete(f);
}

export const DB_SCHEMA_VERSION = 27;

let instance: RoutigDB | null = null;

export function getDb(): RoutigDB {
  if (!instance) instance = new RoutigDB();
  return instance;
}

/** Só para testes: troca o banco por um novo, isolado. */
export function setDbForTests(db: RoutigDB | null): void {
  instance = db;
}

/** Campos que todo registro sincronizável tem (ver BaseEntity). */
interface Revisioned {
  rev: number;
  updatedAt: string;
}

/**
 * Grava `changes` no registro `id` marcando a alteração: `rev` + 1 e `updatedAt`. Toda escrita que
 * muda um registro (inclusive excluir, restaurar, arquivar e reordenar) passa por aqui ou soma `rev`
 * à mão, porque a sincronização fica com a versão de `rev` maior (src/domain/sync.ts). Devolve
 * quantos registros mudaram (0 se o id não existe), como `Table.update`.
 */
export async function touchById<T extends Revisioned, K extends IndexableType, I>(
  table: Table<T, K, I>,
  id: K,
  changes: NoInfer<Partial<T>>,
  at: string = nowIso(),
): Promise<number> {
  return table
    .where(':id')
    .equals(id)
    .modify((row: T) => {
      Object.assign(row, changes);
      touch(row, at);
    });
}

/** A hora `at`, ou logo depois de `was` se ela já passou de `at` (relógio que voltou, ou bilhete adiantado). */
export function later(at: string, was: unknown): string {
  const t = typeof was === 'string' && was >= at ? Date.parse(was) : NaN;
  return Number.isFinite(t) ? new Date(t + 1).toISOString() : at;
}

/** Marca a alteração de um registro dentro de `Collection.modify` (rev + 1 e updatedAt). */
export function touch(row: Partial<Revisioned>, at: string = nowIso()): void {
  row.updatedAt = later(at, row.updatedAt);
  row.rev = (typeof row.rev === 'number' ? row.rev : 0) + 1;
}
