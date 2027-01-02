import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '@/App';
import { SettingsProvider } from '@/app/SettingsProvider';
import * as contentRepo from '@/data/academyContentRepo';
import * as academyRepo from '@/data/academyRepo';
import * as dayTalkRepo from '@/data/dayTalkRepo';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import * as eventsRepo from '@/data/eventsRepo';
import * as learnRepo from '@/data/financeLearnRepo';
import * as planRepo from '@/data/financePlanRepo';
import * as financeRepo from '@/data/financeRepo';
import * as cardsRepo from '@/data/flashcardsRepo';
import * as examRepo from '@/data/examPrepRepo';
import * as focusRepo from '@/data/focusRepo';
import * as goalsRepo from '@/data/goalsRepo';
import * as grammarRepo from '@/data/grammarRepo';
import * as habitsRepo from '@/data/habitsRepo';
import * as interestsRepo from '@/data/interestsRepo';
import * as languagesRepo from '@/data/languagesRepo';
import * as libraryRepo from '@/data/libraryRepo';
import * as bookRepo from '@/data/bookRepo';
import * as musicRepo from '@/data/musicRepo';
import * as notesRepo from '@/data/notesRepo';
import * as projectsRepo from '@/data/projectsRepo';
import { loadSettings, saveSettings } from '@/data/settingsRepo';
import * as sportsRepo from '@/data/sportsRepo';
import * as studyPlanRepo from '@/data/studyPlanRepo';
import * as tasksRepo from '@/data/tasksRepo';
import { emptyAssessmentInput } from '@/domain/academy';
import { addDays, todayKey } from '@/domain/dates';
import { emptyAssetInput } from '@/domain/finance';
import { emptyEventInput } from '@/domain/events';
import { emptyGoalInput } from '@/domain/goals';
import { emptyHabitInput } from '@/domain/habits';
import { LANGUAGE_PRESETS } from '@/domain/languages';
import { emptyProjectInput } from '@/domain/projects';
import { SPORT_PRESETS } from '@/domain/sports';
import { emptyTaskInput } from '@/domain/tasks';
import { AssessmentDialog, SubjectDialog, TeachersDialog, YearDialog } from '@/features/academy/dialogs';
import { DeckPage, DecksPanel } from '@/features/academy/flashcards';
import { ExamPage } from '@/features/academy/ExamPage';
import { StudyPlanPage } from '@/features/academy/StudyPlanPage';
import { ContentsTab, DoubtsTab, LessonsTab, MaterialsTab, WorkTab } from '@/features/academy/subjectTabs';
import { useAcademyData } from '@/features/academy/useAcademyData';
import { useSubjectExtras } from '@/features/academy/useSubjectExtras';
import { EventEditorProvider } from '@/features/calendar/EventEditor';
import { Seasons } from '@/features/calendar/Seasons';
import { FinanceAcademy } from '@/features/finance/FinanceAcademy';
import { JournalArea } from '@/features/finance/JournalArea';
import { MarketArea } from '@/features/finance/MarketArea';
import { MonthArea, PlanningArea, SetupArea } from '@/features/finance/PlanningArea';
import { AssetDialog, QuoteDialog, TxDialog } from '@/features/finance/financeUi';
import { FocusPage } from '@/features/focus/FocusPage';
import { FocusProvider } from '@/features/focus/FocusProvider';
import { GoalPage } from '@/features/goals/GoalPage';
import { HabitPage } from '@/features/habits/HabitPage';
import { GrammarTab } from '@/features/languages/GrammarTab';
import { LanguagePage } from '@/features/languages/LanguagePage';
import { MaterialsTab as LangMaterials } from '@/features/languages/PronunciationTab';
import { LanguagesPage } from '@/features/languages/LanguagesPage';
import { VocabTab } from '@/features/languages/VocabTab';
import { BookPage } from '@/features/library/BookPage';
import { ItemDialog as BookDialog } from '@/features/library/libraryUi';
import { MusicPage } from '@/features/music/MusicPage';
import { ItemDialog, PracticeDialog, SongDialog } from '@/features/music/musicUi';
import { NotesPage } from '@/features/notes/NotesPage';
import { DrawingBlock } from '@/features/notes/DrawingBlock';
import { NotificationsProvider, useNotifications } from '@/features/notifications/NotificationsProvider';
import { TasksStations } from '@/features/park/panels/east/TasksStations';
import { HistoryTab, InterestsTab } from '@/features/profile/ProfilePage';
import { ProjectPage } from '@/features/projects/ProjectPage';
import { ProjectsPage } from '@/features/projects/ProjectsPage';
import { SportsPage } from '@/features/sports/SportsPage';
import { ActivityDialog, SportItemDialog } from '@/features/sports/sportsUi';
import { TaskEditorProvider } from '@/features/tasks/TaskEditor';
import { TasksConfigDialog } from '@/features/tasks/TasksDialogs';
import { useTasksData } from '@/features/tasks/useTasksData';
import { pt } from '@/i18n/pt';
import { forgetPen } from '@/ui/penSeen';
import { ToastProvider } from '@/ui/toast';

const LONG = 60_000;
beforeEach(async () => {
  localStorage.clear();
  forgetPen();
  Element.prototype.scrollIntoView = () => undefined;
  setDbForTests(new RoutigDB(`t-fix3-${Math.random()}`));
  const s = await loadSettings();
  await saveSettings({ ...s, onboarding: { ...s.onboarding, completed: true } });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});
const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)));
/** O texto em português de uma chave. */
const T = (key: string) => key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], pt) as string;
const shell = (el: ReactElement, at: string | { pathname: string; state: unknown } = '/', path = '*') =>
  render(
    <MemoryRouter initialEntries={[at]}>
      <SettingsProvider>
        <ToastProvider closeLabel="Fechar recado">
          <FocusProvider>
            <TaskEditorProvider>
              <EventEditorProvider>
                <Routes>
                  <Route path={path} element={el} />
                  {path !== '*' && <Route path="*" element={null} />}
                </Routes>
              </EventEditorProvider>
            </TaskEditorProvider>
          </FocusProvider>
        </ToastProvider>
      </SettingsProvider>
    </MemoryRouter>,
  );

const none = () => undefined;
const year = () => academyRepo.createYear({ label: '2030', institution: 'Escola', grade: '9' });
const subject = async () => academyRepo.createSubject({ yearId: (await year()).id, name: 'Física', kind: 'regular' as never, color: '#123456', teacherId: null });
function School({ run }: { run: (data: ReturnType<typeof useAcademyData>) => ReactElement }) {
  const data = useAcademyData();
  return data.subjects.length || data.year ? run(data) : null;
}
function Extras({ run }: { run: (s: ReturnType<typeof useAcademyData>['subjects'][number], data: ReturnType<typeof useAcademyData>, x: ReturnType<typeof useSubjectExtras>) => ReactElement }) {
  const data = useAcademyData();
  const s = data.subjects[0];
  const x = useSubjectExtras(s ? [s.id] : [], []);
  return s ? run(s, data, x) : null;
}
function Tasks() {
  const data = useTasksData();
  return <TasksConfigDialog open onClose={none} data={data} />;
}
const english = () => languagesRepo.createLanguage(LANGUAGE_PRESETS.find((p) => !p.native)!);
const guitar = () => musicRepo.createInstrument({ name: 'Violão', kind: 'other', color: '#123456', tuning: '', strings: 6, startedOn: null, notes: '' } as never);
const sport = () => sportsRepo.createSport({ name: 'Tênis', kind: SPORT_PRESETS[0]!.kind, color: '#123456', notes: '' });
const asset = () => financeRepo.createAsset({ ...emptyAssetInput(), name: 'Tesouro' });
const goal = () => goalsRepo.createGoal({ ...emptyGoalInput(), name: 'Ler mais', type: 'stages' } as never);

interface Kind {
  name: string;
  /** Onde grava. */
  repo: object;
  fn: string;
  show: () => Promise<unknown>;
  /** As abas até chegar lá. */
  tabs?: string[];
  /** O botão que abre o formulário, quando há. */
  open?: string;
  /** O botão que guarda. */
  save: string;
  /** Só este campo, pelo nome. */
  field?: string;
  rows: () => Promise<number>;
}
const count = (table: string) => () => getDb().table(table).count();
const KINDS: Kind[] = [
  { name: 'finanças: gasto', repo: planRepo, fn: 'saveBudgetEntry', show: async () => { const c = await planRepo.saveBudgetCategory(null, 'Casa', 'expense', 0); await planRepo.saveBudgetEntry(null, todayKey(), c.id, 5, 'pão', todayKey()); shell(<MonthArea hide={false} onToggleHide={none} />); }, open: 'finance.plan.newEntry', save: 'common.save', rows: count('budgetEntries') },
  { name: 'finanças: categoria', repo: planRepo, fn: 'saveBudgetCategory', show: async () => shell(<SetupArea />), open: 'finance.plan.newCategory', save: 'common.save', rows: count('budgetCategories') },
  { name: 'finanças: ativo', repo: financeRepo, fn: 'createAsset', show: async () => shell(<AssetDialog onClose={none} />), save: 'common.save', rows: count('finAssets') },
  { name: 'finanças: compra', repo: financeRepo, fn: 'saveTransaction', show: async () => { const a = await asset(); shell(<TxDialog asset={a} onClose={none} />); }, save: 'common.save', rows: count('finTransactions') },
  { name: 'finanças: valor atual', repo: financeRepo, fn: 'saveQuote', show: async () => { const a = await asset(); shell(<QuoteDialog asset={a} onClose={none} />); }, save: 'common.save', rows: count('finQuotes') },
  { name: 'finanças: diário', repo: planRepo, fn: 'saveJournal', show: async () => shell(<JournalArea assets={[]} />), open: 'finance.journal.new', save: 'common.save', rows: count('finJournal') },
  { name: 'finanças: mercado', repo: learnRepo, fn: 'saveMarket', show: async () => shell(<MarketArea />), open: 'finance.market.new', save: 'common.save', rows: count('marketEntries') },
  { name: 'finanças: aprendizado', repo: learnRepo, fn: 'saveLearning', show: async () => shell(<FinanceAcademy />), open: 'finance.academy.new.course', save: 'common.save', rows: count('finLearning') },
  { name: 'escola: ano', repo: academyRepo, fn: 'createYear', show: async () => shell(<YearDialog year={null} onClose={none} />), save: 'academy.year.create', rows: count('academicYears') },
  { name: 'escola: matéria', repo: academyRepo, fn: 'createSubject', show: async () => (await year(), shell(<School run={(d) => <SubjectDialog data={d} subject={null} onClose={none} />} />)), save: 'academy.subject.create', rows: count('subjects') },
  { name: 'escola: professor', repo: academyRepo, fn: 'createTeacher', show: async () => (await year(), shell(<School run={(d) => <TeachersDialog data={d} onClose={none} />} />)), save: 'academy.teachers.add', rows: count('teachers') },
  { name: 'escola: prova', repo: academyRepo, fn: 'createAssessment', show: async () => (await subject(), shell(<School run={(d) => (d.subjects[0] ? <AssessmentDialog data={d} assessment={null} subjectId={d.subjects[0].id} periodId={null} onClose={none} /> : <i />)} />)), save: 'academy.assessment.create', rows: count('assessments') },
  { name: 'escola: conteúdo', repo: contentRepo, fn: 'createContent', show: async () => (await subject(), shell(<Extras run={(s, d, x) => <ContentsTab subject={s} data={d} extras={x} />} />)), field: 'academy.contents.new', save: 'academy.contents.add', rows: count('contents') },
  { name: 'escola: aula', repo: contentRepo, fn: 'saveLesson', show: async () => (await subject(), shell(<Extras run={(s, d, x) => <LessonsTab subject={s} data={d} extras={x} />} />)), open: 'academy.lessons.new', save: 'common.save', rows: count('lessons') },
  { name: 'escola: dúvida', repo: contentRepo, fn: 'createDoubt', show: async () => (await subject(), shell(<Extras run={(s, _, x) => <DoubtsTab subject={s} extras={x} />} />)), save: 'academy.doubts.add', rows: count('doubts') },
  { name: 'escola: atividade', repo: tasksRepo, fn: 'createTask', show: async () => (await subject(), shell(<Extras run={(s, _, x) => <WorkTab subject={s} extras={x} />} />)), field: 'academy.work.newActivity', save: 'academy.work.newActivity', rows: count('tasks') },
  { name: 'escola: nota da matéria', repo: notesRepo, fn: 'createNote', show: async () => (await subject(), shell(<Extras run={(s, _, x) => <MaterialsTab subject={s} extras={x} />} />)), save: 'academy.materials.newNote', rows: count('notes') },
  { name: 'escola: sessão de estudo', repo: studyPlanRepo, fn: 'createSession', show: async () => (await subject(), shell(<StudyPlanPage />)), open: 'academy.plan.new', save: 'common.save', rows: count('studySessions') },
  { name: 'escola: baralho', repo: cardsRepo, fn: 'createDeck', show: async () => shell(<DecksPanel onStart={none} />), open: 'academy.review.newDeck', save: 'common.save', rows: count('decks') },
  { name: 'escola: cartão', repo: cardsRepo, fn: 'createCard', show: async () => { const d = await cardsRepo.createDeck({ name: 'Datas', category: '', subjectId: null, color: '#123456', tags: [] } as never); shell(<DeckPage />, `/d/${d.id}`, '/d/:id'); }, open: 'academy.review.newCard', save: 'common.save', rows: count('cards') },
  { name: 'música: instrumento', repo: musicRepo, fn: 'createInstrument', show: async () => shell(<MusicPage />), open: 'music.addOther', save: 'common.save', rows: count('instruments') },
  { name: 'música: item', repo: musicRepo, fn: 'createItem', show: async () => { const i = await guitar(); shell(<ItemDialog instrument={i} category={'technique' as never} onClose={none} />); }, save: 'common.save', rows: count('musicItems') },
  { name: 'música: música', repo: musicRepo, fn: 'createSong', show: async () => { const i = await guitar(); shell(<SongDialog instrument={i} onClose={none} />); }, save: 'common.save', rows: count('songs') },
  { name: 'música: treino', repo: musicRepo, fn: 'savePractice', show: async () => { const i = await guitar(); shell(<PracticeDialog instrument={i} songs={[]} items={[]} onClose={none} />); }, save: 'common.save', rows: count('practiceSessions') },
  { name: 'idiomas: idioma', repo: languagesRepo, fn: 'createLanguage', show: async () => shell(<LanguagesPage />), open: 'languages.addOther', save: 'languages.create', rows: count('languages') },
  { name: 'idiomas: palavra', repo: languagesRepo, fn: 'createVocab', show: async () => { const l = await english(); shell(<VocabTab lang={l} />); }, open: 'languages.vocab.new', save: 'common.save', rows: count('vocab') },
  { name: 'idiomas: gramática', repo: grammarRepo, fn: 'createGrammar', show: async () => { const l = await english(); shell(<GrammarTab lang={l} />); }, open: 'languages.grammar.new', save: 'common.save', rows: count('grammarRules') },
  { name: 'idiomas: nota', repo: notesRepo, fn: 'createNote', show: async () => { const l = await english(); shell(<LangMaterials lang={l} />); }, save: 'languages.materials.newNote', rows: count('notes') },
  { name: 'idiomas: sessão', repo: languagesRepo, fn: 'saveLanguageSession', show: async () => { const l = await english(); shell(<LanguagePage />, `/l/${l.id}`, '/l/:id'); }, tabs: ['tabGroups.practice', 'languages.tabs.sessions'], open: 'languages.newSession', save: 'common.save', rows: count('languageSessions') },
  { name: 'esporte: esporte', repo: sportsRepo, fn: 'createSport', show: async () => shell(<SportsPage />), open: 'sports.addOther', save: 'common.save', rows: count('sports') },
  { name: 'esporte: treino', repo: sportsRepo, fn: 'saveActivity', show: async () => { const s = await sport(); shell(<ActivityDialog sport={s} items={[]} onClose={none} />); }, save: 'common.save', rows: count('sportActivities') },
  { name: 'esporte: item', repo: sportsRepo, fn: 'saveSportItem', show: async () => { const s = await sport(); shell(<SportItemDialog sport={s} category={'technique' as never} onClose={none} />); }, save: 'common.save', rows: count('sportItems') },
  { name: 'objetivo: registro', repo: goalsRepo, fn: 'addCheckin', show: async () => { const g = await goal(); shell(<GoalPage />, `/g/${g.id}`, '/g/:id'); }, field: 'goals.checkinTitle', save: 'common.save', rows: count('goalCheckins') },
  { name: 'objetivo: etapa', repo: goalsRepo, fn: 'addMilestone', show: async () => { const g = await goal(); shell(<GoalPage />, `/g/${g.id}`, '/g/:id'); }, field: 'goals.newStage', save: 'goals.addMilestone', rows: async () => (await getDb().goals.toArray())[0]!.milestones.length },
  { name: 'hábito: pausa', repo: habitsRepo, fn: 'pauseHabit', show: async () => { const h = await habitsRepo.createHabit(emptyHabitInput(todayKey(), { name: 'Ler' })); shell(<HabitPage />, `/h/${h.id}`, '/h/:id'); }, open: 'habits.pause', save: 'habits.pause', rows: async () => (await getDb().habits.toArray())[0]!.pauses.length },
  { name: 'foco: sessão à mão', repo: focusRepo, fn: 'saveFocusSession', show: async () => shell(<FocusPage />), open: 'focus.logManual', save: 'common.save', rows: count('focusSessions') },
  { name: 'projeto', repo: projectsRepo, fn: 'createProject', show: async () => shell(<ProjectsPage />, { pathname: '/', state: { create: true } }), save: 'projects.create', rows: count('projects') },
  { name: 'projeto: nota', repo: notesRepo, fn: 'createNote', show: async () => { const p = await projectsRepo.createProject(emptyProjectInput({ name: 'Robô' })); shell(<ProjectPage />, `/p/${p.id}`, '/p/:id'); }, tabs: ['tabGroups.keep'], save: 'projects.newNote', rows: count('notes') },
  { name: 'biblioteca: item', repo: libraryRepo, fn: 'createItem', show: async () => shell(<BookDialog collections={[]} onClose={none} />), save: 'common.save', rows: count('libraryItems') },
  { name: 'livro: diário', repo: bookRepo, fn: 'addThought', show: async () => { const b = await libraryRepo.createItem({ kind: 'book', title: 'Duna', author: '', url: '', folder: '', category: '', tags: [], collectionIds: [], favorite: false, readStatus: 'reading', notes: '' }); shell(<BookPage />, `/b/${b.id}`, '/b/:id'); }, field: 'bookPage.diary', save: 'common.save', rows: async () => ((await getDb().libraryItems.toArray())[0]!.thoughts ?? []).length },
  { name: 'notas: caderno', repo: notesRepo, fn: 'createNotebook', show: async () => shell(<NotesPage />), open: 'notes.addNotebook', save: 'common.save', rows: count('notebooks') },
  { name: 'calendário: época', repo: eventsRepo, fn: 'createEvent', show: async () => shell(<Seasons events={[]} />), open: 'seasons.emptyTitle', save: 'seasons.save', rows: count('events') },
  { name: 'perfil: história', repo: interestsRepo, fn: 'addHistoryEntry', show: async () => shell(<HistoryTab />), save: 'profile.history.add', rows: count('historyEntries') },
  { name: 'perfil: interesse', repo: interestsRepo, fn: 'createInterest', show: async () => shell(<InterestsTab />), open: 'profile.interests.new', save: 'profile.interests.create', rows: count('interests') },
  { name: 'tarefas: lista', repo: tasksRepo, fn: 'createList', show: async () => shell(<Tasks />), field: 'tasks.config.listName', save: 'tasks.config.addList', rows: count('taskLists') },
];

// Conteúdo, dúvida, atividade e história esvaziam o campo antes de gravar: passam mesmo sem a trava.
describe('dois toques em Salvar guardam uma vez', () => {
  const button = (root: HTMLElement, name: string) => within(root).findAllByRole<HTMLButtonElement>('button', { name: (n) => n.trim() === T(name) || n.trim().startsWith(T(name)) }, { timeout: 15_000 });
  it.each(KINDS)('$name', async (k) => {
    await k.show();
    for (const x of k.tabs ?? []) fireEvent.click(await screen.findByRole('tab', { name: T(x) }, { timeout: 15_000 }));
    if (k.open) fireEvent.click((await button(document.body, k.open))[0]!);
    const root = (k.open ? await screen.findByRole('dialog', {}, { timeout: 15_000 }) : screen.queryByRole('dialog')) ?? document.body;
    if (k.field) await screen.findByRole('textbox', { name: T(k.field) }, { timeout: 15_000 });
    else if (!k.open) await button(document.body, k.save);
    const box = screen.queryByRole('dialog') ?? root;
    if (k.field) fireEvent.change(within(box).getByRole('textbox', { name: T(k.field) }), { target: { value: 'Teste' } });
    else
      for (const el of box.querySelectorAll<HTMLInputElement>('input:not([type]), input[type=text], input[type=number], textarea'))
        if (!el.value) fireEvent.change(el, { target: { value: el.type === 'number' || /decimal|numeric/.test(el.inputMode || el.getAttribute('inputmode') || '') ? '10' : 'Teste' } });
    const before = await k.rows();
    let free!: () => void;
    const gate = new Promise<void>((ok) => (free = ok));
    const repo = k.repo as Record<string, (...a: unknown[]) => Promise<unknown>>;
    const real = repo[k.fn]!;
    const spy = vi.spyOn(repo, k.fn).mockImplementation(async (...a) => (await gate, real(...a)));
    const save = (await button(box, k.save)).at(-1)!;
    fireEvent.click(save);
    fireEvent.click(save);
    await wait(20);
    fireEvent.click(save);
    expect(spy).toHaveBeenCalledTimes(1);
    free();
    await waitFor(async () => expect(await k.rows()).toBe(before + 1), { timeout: 10_000 });
    await wait(60);
    expect(await k.rows()).toBe(before + 1);
  }, LONG);
});

describe('o "+" fechado duas vezes seguidas', () => {
  const plus = async () => {
    fireEvent.click((await screen.findAllByRole('button', { name: 'Adicionar' }, { timeout: 20_000 }))[0]!);
    return (await screen.findByRole('dialog')).querySelector('textarea')!;
  };
  const shut = async () => {
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  };
  it.each(['antes', 'depois'])('o primeiro falha %s de fechar o segundo: voltam os dois', async (when) => {
    location.hash = '#/tasks';
    render(<App />);
    fireEvent.change(await plus(), { target: { value: 'lavar o carro amanhã às 10' } });
    let fail!: () => void;
    const gate = new Promise<void>((ok) => (fail = ok));
    const spy = vi.spyOn(dayTalkRepo, 'savePlan').mockImplementation(async () => {
      await gate;
      throw new Error('cheio');
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Colocar na rota' }));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    await shut();
    fireEvent.change(await plus(), { target: { value: 'ligar para a oficina' } });
    if (when === 'antes') (fail(), await wait(200));
    await shut();
    if (when === 'depois') (fail(), await wait(200));
    const lines = (await plus()).value.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines.join()).toMatch(/lavar o carro/i);
    expect(lines.join()).toMatch(/ligar para a oficina/);
    // Abrir e fechar de novo não repete nada.
    await shut();
    expect((await plus()).value.split('\n')).toHaveLength(2);
  }, LONG);
});

describe('nota: o lugar do botão da caneta', () => {
  const stroke = (svg: Element) => {
    for (const type of ['pointerdown', 'pointermove', 'pointerup']) fireEvent(svg, Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 50, clientY: 50, button: 0 }), { pointerType: 'pen', pointerId: 1, pressure: 0.5 }));
  };
  it('já está guardado antes do primeiro traço, e só vira botão depois', async () => {
    (SVGElement.prototype as unknown as { getScreenCTM: () => null }).getScreenCTM = () => null;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 1000, height: 600, right: 1000, bottom: 600, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: /min-width/.test(q), media: q, addEventListener: none, removeEventListener: none, addListener: none, removeListener: none }));
    const { container } = shell(<DrawingBlock strokes={[]} height={600} background="blank" imageFileId={null} onPatch={none} />);
    const svg = await screen.findByRole('img', { name: /./ });
    const chip = () => [...container.querySelectorAll('button')].find((b) => b.textContent?.includes(T('penRule.finger')));
    const size = (b?: Element) => [...(b?.classList ?? [])].filter((c) => /^(h-|px-|gap-|shrink)/.test(c)).join(' ');
    const before = size(chip());
    expect(before).toContain('h-11');
    expect([chip()!.classList.contains('invisible'), chip()!.getAttribute('aria-hidden'), chip()!.tabIndex]).toEqual([true, 'true', -1]);
    stroke(svg);
    await waitFor(() => expect(chip()!.classList.contains('invisible')).toBe(false));
    expect(size(chip())).toBe(before);
    vi.unstubAllGlobals();
  }, LONG);
});

describe('reserva: valor que não dá para guardar', () => {
  it('diz embaixo do campo, mantém o último e não grava', async () => {
    const prefs = await planRepo.loadPlanPrefs();
    await planRepo.savePlanPrefs({ ...prefs, reserve: { ...prefs.reserve, monthlyCost: 1500, saved: 0 } });
    shell(<PlanningArea />);
    fireEvent.click(await screen.findByRole('tab', { name: T('finance.plan.tabReserve') }, { timeout: 15_000 }));
    const cost = await screen.findByLabelText<HTMLInputElement>(/^Custo por mês/);
    const kept = async () => (await planRepo.loadPlanPrefs()).reserve;
    for (const bad of ['-300', 'mil e tal']) {
      fireEvent.change(cost, { target: { value: bad } });
      fireEvent.blur(cost);
      expect(screen.getByRole('alert').textContent).toMatch(/^Não foi guardado\. Continua valendo R\$\s1\.500,00\.$/);
      await wait(50);
      expect((await kept()).monthlyCost).toBe(1500);
    }
    fireEvent.change(cost, { target: { value: '2.000' } });
    fireEvent.blur(cost);
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(async () => expect((await kept()).monthlyCost).toBe(2000));
    const saved = screen.getByLabelText<HTMLInputElement>(/^Já guardado/);
    fireEvent.change(saved, { target: { value: '-5' } });
    fireEvent.blur(saved);
    expect(screen.getByRole('alert').textContent).toBe(T('finance.plan.badValue'));
  }, LONG);
});

describe('notificação: o "falta X" segue o relógio', () => {
  it('muda em um minuto, sem esperar os 10', async () => {
    // Meio-dia fixo: o teste não depende da hora em que roda. 12:01 e 12:03 ficam na mesma dezena de minutos.
    const noon = new Date();
    noon.setHours(12, 1, 0, 0);
    vi.useFakeTimers({ toFake: ['Date'], now: noon });
    await eventsRepo.createEvent({ ...emptyEventInput({ title: 'Dentista', start: todayKey(), endDate: todayKey() }), allDay: false, startTime: '12:20', endTime: '13:00', reminders: [30] } as never);
    let texts: string[] = [];
    function Bell() {
      const n = useNotifications();
      texts = n.active.map((a) => Object.values(n.textOf(a)).join(' '));
      return null;
    }
    shell(<NotificationsProvider><Bell /></NotificationsProvider>);
    const left = () => texts.find((x) => /Dentista/i.test(x))?.match(/(\d+) min/)?.[1];
    await waitFor(() => expect(left()).toBe('19'), { timeout: 15_000 });
    vi.setSystemTime(new Date(noon.getTime() + 2 * 60_000));
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(left()).toBe('17'));
  }, LONG);
});

describe('tarefa que se repete: conta a vez que a tela mostrava', () => {
  it('concluir e pular mandam o dia', async () => {
    const task = await tasksRepo.createTask({ ...emptyTaskInput(), title: 'Pagar a conta', dueDate: addDays(todayKey(), 1), recurrence: { freq: 'monthly', interval: 1, weekdays: [], pauses: [], exceptions: [], until: null } as never });
    const done = vi.spyOn(tasksRepo, 'toggleDone');
    const skip = vi.spyOn(tasksRepo, 'skipOccurrence');
    location.hash = '#/tasks';
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Concluir: Pagar a conta' }, { timeout: 20_000 }));
    await waitFor(() => expect(done).toHaveBeenCalledWith(task.id, task.dueDate));
    const next = await waitFor(async () => {
      const x = (await getDb().tasks.get(task.id))!.dueDate!;
      expect(x).not.toBe(task.dueDate);
      return x;
    });
    await wait(100);
    fireEvent.click(screen.getByText('Pagar a conta'));
    const d = await screen.findByRole('dialog');
    const open = within(d).queryByRole('button', { name: new RegExp(T('forms.when')) });
    if (open && !within(d).queryByRole('button', { name: T('tasks.editor.skipNext') })) fireEvent.click(open);
    fireEvent.click(await within(d).findByRole('button', { name: T('tasks.editor.skipNext') }));
    await waitFor(() => expect(skip).toHaveBeenCalledWith(task.id, next));
  }, LONG);
});

describe('revisão do glossário', () => {
  it.each([3, 5])('com %i termos, cada um aparece uma vez', async (n) => {
    const names = Array.from({ length: n }, (_, i) => `Termo ${i + 1}`);
    for (const x of names) await learnRepo.saveTerm(null, x, 'o que é', '');
    shell(<FinanceAcademy />);
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^${T('finance.academy.sections.glossary')}`) }, { timeout: 15_000 }));
    fireEvent.click(await screen.findByRole('button', { name: `Revisar (${n})` }, { timeout: 15_000 }));
    const d = await screen.findByRole('dialog');
    const seen: string[] = [];
    for (let i = 1; i <= n; i++) {
      await within(d).findByText(`${i} de ${n}`);
      seen.push(within(d).getByText(/^Termo \d$/).textContent!);
      fireEvent.click(within(d).getByRole('button', { name: T('finance.academy.showAnswer') }));
      fireEvent.click(within(d).getByRole('button', { name: new RegExp(`^${T('academy.review.ratings.good')}`) }));
      await wait(80);
    }
    await within(d).findByText(`Revisão concluída: ${n} termos.`);
    expect(seen.sort()).toEqual(names);
  }, LONG);
});

const openExam = async (tab: string) => {
  const s = await subject();
  const a = await academyRepo.createAssessment({ ...emptyAssessmentInput(s.id, null), name: 'Prova 1' });
  shell(<ExamPage />, `/a/${a.id}`, '/a/:id');
  fireEvent.click(await screen.findByRole('tab', { name: T(`academy.exam.tabs.${tab}`) }, { timeout: 15_000 }));
};

describe('prova: o banco falhou', () => {
  it.each([
    ['questions', 'academy.exam.question', 'academy.exam.addQuestion'],
    ['mocks', 'academy.assessment.notes', 'academy.exam.addMock'],
    ['errors', 'academy.exam.error', 'academy.exam.addError'],
  ])('%s: o texto fica, e depois guarda uma vez', async (tab, field, add) => {
    await openExam(tab);
    const box = await screen.findByRole<HTMLInputElement>('textbox', { name: T(field) });
    if (tab === 'mocks') {
      const score = screen.getByLabelText(T('academy.assessment.score'));
      fireEvent.change(score, { target: { value: '7' } });
      fireEvent.blur(score);
    }
    fireEvent.change(box, { target: { value: 'Por que o céu é azul?' } });
    const spy = vi.spyOn(examRepo, 'saveExamPrep').mockRejectedValue(new Error('cheio'));
    fireEvent.click(screen.getByRole('button', { name: T(add) }));
    await screen.findByText(T('academy.errors.invalid'));
    await wait(30);
    expect(box.value).toBe('Por que o céu é azul?');
    spy.mockRestore();
    fireEvent.click(screen.getByRole('button', { name: T(add) }));
    await waitFor(() => expect(box.value).toBe(''));
    const kept = (await getDb().examPreps.toArray())[0]! as unknown as Record<string, unknown[]>;
    expect(kept[tab]).toHaveLength(1);
  }, LONG);
});

describe('escrever outra coisa enquanto guarda', () => {
  const FORMS: { name: string; repo: object; fn: string; show: () => Promise<unknown>; field: string; save: string }[] = [
    { ...KINDS.find((k) => k.name === 'objetivo: etapa')!, field: 'goals.newStage' },
    { ...KINDS.find((k) => k.name === 'livro: diário')!, field: 'bookPage.diary' },
    { ...KINDS.find((k) => k.name === 'tarefas: lista')!, field: 'tasks.config.listName' },
    { name: 'prova: questão', repo: examRepo, fn: 'saveExamPrep', show: () => openExam('questions'), field: 'academy.exam.question', save: 'academy.exam.addQuestion' },
  ];
  it.each(FORMS)('$name: o segundo texto fica', async (k) => {
    await k.show();
    const box = await screen.findByRole<HTMLInputElement>('textbox', { name: T(k.field) }, { timeout: 15_000 });
    const type = (value: string) => fireEvent.change(box, { target: { value } });
    const repo = k.repo as Record<string, (...a: unknown[]) => Promise<unknown>>;
    const real = repo[k.fn]!;
    let free!: () => void;
    let gate = new Promise<void>((ok) => (free = ok));
    const spy = vi.spyOn(repo, k.fn).mockImplementation(async (...a) => (await gate, real(...a)));
    const save = () => fireEvent.click(screen.getAllByRole('button', { name: T(k.save) }).at(-1)!);
    type('Primeiro');
    save();
    type('Segundo');
    free();
    await wait(150);
    expect(box.value).toBe('Segundo');
    // Sem escrever por cima, o campo esvazia como antes.
    gate = Promise.resolve();
    save();
    await waitFor(() => expect(box.value).toBe(''));
    expect(spy).toHaveBeenCalledTimes(2);
  }, LONG);
});

describe('parque antigo: pular diz que pulou', () => {
  it.each([
    ['com próxima', null, /^Ocorrência de .* pulada\. Próxima: /],
    ['a última', 0, /^Ocorrência de .* pulada\. A série terminou\.$/],
  ] as const)('%s', async (_, until, said) => {
    const due = addDays(todayKey(), 1);
    await tasksRepo.createTask({ ...emptyTaskInput(), title: 'Pagar a conta', dueDate: due, recurrence: { freq: 'weekly', interval: 1, weekdays: [], pauses: [], exceptions: [], until: until === null ? null : due } as never });
    shell(<TasksStations id="recurrence" />);
    fireEvent.click((await screen.findAllByRole('button', { name: T('tasks.editor.skipNext') }, { timeout: 15_000 }))[0]!);
    await screen.findByText(said);
  }, LONG);
});
