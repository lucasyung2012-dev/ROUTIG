import { useState, type ReactNode } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { BookOpenCheck, CalendarRange, ChevronLeft, CircleHelp, FileUp, GraduationCap, Layers, NotebookPen, PenLine, Plus, Settings2, Users, type LucideIcon } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { setCurrentYear } from '@/data/academyRepo';
import { addDays, formatDateKey, todayKey } from '@/domain/dates';
import { partialGrade, contentProgress, masteryLevelsOf, type AcademicYear, type Assessment } from '@/domain/academy';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { PageHeader } from '@/ui/PageHeader';
import { EmptyState, LoadingState } from '@/ui/States';
import { Surface } from '@/ui/Surface';
import { cn } from '@/ui/cn';
import { GradeBadge } from './academyUi';
import { AssessmentDialog, SubjectDialog, TeachersDialog, YearDialog } from './dialogs';
import { GradeCompare } from './GradeCompare';
import { formatGrade, useAcademyData, type AcademyData } from './useAcademyData';
import { useSubjectExtras } from './useSubjectExtras';
import { ImportDialog } from './ImportDialog';
import { compareTasks, isClosedKind, statusKind } from '@/domain/tasks';
import { TaskRow } from '@/features/tasks/TaskRow';
import { useTaskEditor } from '@/features/tasks/TaskEditor';
import { useTaskActions } from '@/features/tasks/useTaskActions';
import { useTasksData } from '@/features/tasks/useTasksData';

/** Período "de agora": o que contém hoje pelas datas; senão, o primeiro. */
export function currentPeriodId(year: AcademicYear | null): string | null {
  if (!year) return null;
  const today = todayKey();
  return year.periods.find((p) => p.start && p.end && today >= p.start && today <= p.end)?.id ?? year.periods[0]?.id ?? null;
}

/** O período que abre: o de hoje; sem datas, o último que já tem nota. */
export function openPeriodId(year: AcademicYear, assessments: Assessment[]): string | null {
  const today = todayKey();
  if (year.periods.some((p) => p.start && p.end && today >= p.start && today <= p.end)) return currentPeriodId(year);
  return [...year.periods].reverse().find((p) => assessments.some((a) => a.periodId === p.id && a.score !== null))?.id ?? currentPeriodId(year);
}

const VIEWS = ['progress', 'years'] as const;

/** Academy (Parte 9): o que vem e as disciplinas; o resto em quadradinhos, cada um na sua tela. */
export function AcademyPage() {
  const { t } = useSettings();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const data = useAcademyData(params.get('year'));
  const [yearDialog, setYearDialog] = useState<'new' | 'edit' | null>(null);
  const [subjectDialog, setSubjectDialog] = useState(false);
  const [teachersOpen, setTeachersOpen] = useState(false);
  const [newAssessment, setNewAssessment] = useState(false);
  const [importing, setImporting] = useState(false);

  if (data.loading) return <LoadingState label={t('common.loading')} lines={5} />;

  const year = data.year;
  const view = year ? VIEWS.find((v) => v === params.get('view')) : undefined;
  const go = (v: (typeof VIEWS)[number] | null) => {
    const next = new URLSearchParams(params);
    if (v) next.set('view', v);
    else next.delete('view');
    setParams(next);
  };
  const tiles: Array<{ label: string; icon: LucideIcon; color: string; run: () => void; off?: boolean }> = [
    { label: t('academy.plan.title'), icon: CalendarRange, color: '#0E8F83', run: () => navigate('/academy/plan') },
    { label: t('academy.review.title'), icon: Layers, color: '#7340F5', run: () => navigate('/academy/review') },
    { label: t('academy.dash.tabProgress'), icon: BookOpenCheck, color: '#2F6FCC', run: () => go('progress') },
    { label: t('academy.teachers.title'), icon: Users, color: '#C93D6E', run: () => setTeachersOpen(true) },
    { label: t('academy.import.open'), icon: FileUp, color: '#D2600F', run: () => setImporting(true), off: data.subjects.length === 0 },
    { label: t('academy.year.settings'), icon: Settings2, color: '#5B6478', run: () => go('years') },
  ];
  return (
    <div className="flex flex-col gap-6">
      {view && (
        <Button variant="secondary" size="sm" className="-mb-2 w-fit" icon={<ChevronLeft className="h-4 w-4" />} onClick={() => go(null)}>
          {t('modules.academy')}
        </Button>
      )}
      <PageHeader
        eyebrow={t('modules.academy')}
        title={view ? t(view === 'progress' ? 'academy.dash.tabProgress' : 'academy.year.settings') : year ? `${year.label}${year.grade ? ` · ${year.grade}` : ''}` : t('modules.academy')}
        description={year?.institution || t('moduleSummary.academy')}
        icon={<GraduationCap className="h-7 w-7" aria-hidden />}
        actions={
          year && !view && (
            <Button variant="primary" size="sm" icon={<Plus className="h-4 w-4" />} disabled={data.subjects.length === 0} onClick={() => setNewAssessment(true)}>
              {t('academy.assessment.new')}
            </Button>
          )
        }
      />

      {!year ? (
        <Surface tone="flat">
          <EmptyState
            icon={<GraduationCap className="h-6 w-6" />}
            title={t('academy.empty.title')}
            body={t('academy.empty.body')}
            action={
              <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={() => setYearDialog('new')}>
                {t('academy.year.new')}
              </Button>
            }
          />
        </Surface>
      ) : view ? (
        <>
          {view === 'progress' ? (
            <>
              <GradeCompare year={year} />
              <LearningPanels data={data} />
            </>
          ) : (
            <YearsPanel
              data={data}
              onEdit={() => setYearDialog('edit')}
              onNew={() => setYearDialog('new')}
              onPick={(id) => setParams({ year: id })}
              onCurrent={(id) => void setCurrentYear(id)}
            />
          )}
        </>
      ) : (
        <>
          <Dashboard
            data={data}
            onNewSubject={() => setSubjectDialog(true)}
            more={
          <nav aria-label={t('academy.dash.more')}>
            <h2 className="text-lg font-bold tracking-tight text-fg">{t('academy.dash.more')}</h2>
            <ul className="mt-3 grid grid-cols-3 gap-2.5 ">
              {tiles.map(({ label, icon: Icon, color, run, off }) => (
                <li key={label}>
                  <button type="button" disabled={off} onClick={run} className="flex h-full min-h-[5.5rem] w-full flex-col justify-between gap-2 rounded-2xl bg-surface p-3 text-left text-sm font-semibold leading-tight text-fg shadow-soft ring-1 ring-line/70 transition active:scale-95 disabled:opacity-45">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl text-white" style={{ background: color }}>
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
            }
          />
        </>
      )}

      {yearDialog && <YearDialog year={yearDialog === 'edit' ? year : null} onClose={() => setYearDialog(null)} />}
      {subjectDialog && <SubjectDialog data={data} subject={null} onClose={() => setSubjectDialog(false)} />}
      {teachersOpen && <TeachersDialog data={data} onClose={() => setTeachersOpen(false)} />}
      {importing && <ImportDialog data={data} onClose={() => setImporting(false)} />}
      {newAssessment && data.subjects[0] && <AssessmentDialog data={data} assessment={null} subjectId={data.subjects[0].id} periodId={year ? openPeriodId(year, data.assessments) : null} onClose={() => setNewAssessment(false)} />}
    </div>
  );
}

/** Os anos letivos: trocar, ajustar o atual ou começar outro. */
function YearsPanel({ data, onEdit, onNew, onPick, onCurrent }: { data: AcademyData; onEdit: () => void; onNew: () => void; onPick: (id: string) => void; onCurrent: (id: string) => void }) {
  const { t } = useSettings();
  return (
    <div className="flex flex-col gap-3">
      {data.years.map((y) => {
        const on = y.id === data.year?.id;
        return (
          <button key={y.id} type="button" aria-pressed={on} onClick={() => (on ? onEdit() : onPick(y.id))} className={cn('flex items-center gap-3 rounded-2xl bg-surface p-4 text-left shadow-soft transition active:scale-[0.98]', on ? 'ring-2 ring-accent' : 'ring-1 ring-line/70')}>
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-bold text-fg">
                {y.label}
                {y.current && <span className="ml-2 text-sm font-semibold text-accent">{t('academy.year.now')}</span>}
              </span>
              <span className="block truncate text-sm text-muted">{[y.grade, y.institution].filter(Boolean).join(' · ') || '—'}</span>
            </span>
            <span className="text-sm font-semibold text-accent">{t(on ? 'academy.dash.adjust' : 'common.open')}</span>
          </button>
        );
      })}
      {data.year && !data.year.current && (
        <Button variant="secondary" onClick={() => onCurrent(data.year!.id)}>
          {t('academy.year.makeCurrent', { label: data.year.label })}
        </Button>
      )}
      <Button variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={onNew}>
        {t('academy.year.new')}
      </Button>
    </div>
  );
}

function Dashboard({ data, onNewSubject, more }: { data: AcademyData; onNewSubject: () => void; more: ReactNode }) {
  const { t, settings } = useSettings();
  const year = data.year!;
  const [periodId, setPeriodId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Assessment | null>(null);
  const period = year.periods.find((p) => p.id === (periodId ?? openPeriodId(year, data.assessments))) ?? year.periods[0] ?? null;
  const today = todayKey();
  const grades = data.subjects.map((s) => {
    const g = period ? data.gradeOf(s, period.id) : null;
    return { s, g, partial: partialGrade(data.modelOf(s), g) };
  });
  const fmtDay = (d: string) => (d === today ? t('tasks.due.today') : formatDateKey(d, settings.locale, { weekday: 'short', day: 'numeric', month: 'short' }));

  if (!data.subjects.length)
    return (
      <Surface tone="flat">
        <EmptyState title={t('academy.dash.noSubjectsTitle')} body={t('academy.dash.noSubjects')} action={<Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={onNewSubject}>{t('academy.subject.new')}</Button>} />
      </Surface>
    );
  return (
    <div className="flex flex-col gap-6 min-[1080px]:grid min-[1080px]:grid-cols-2 min-[1080px]:items-start">
      <div className="contents min-[1080px]:order-2 min-[1080px]:flex min-[1080px]:flex-col min-[1080px]:gap-6">
        <ComingUp data={data} fmtDay={fmtDay} onOpen={setEditing} />
        <div className="max-[1079px]:order-3">{more}</div>
      </div>

      <section className="flex flex-col gap-3 max-[1079px]:order-2">
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 flex-1 text-lg font-bold tracking-tight text-fg">{t('academy.dash.subjects')}</h2>
          <IconButton label={t('academy.subject.new')} icon={<Plus className="h-5 w-5" />} onClick={onNewSubject} />
        </div>
        {year.periods.length > 1 && (
          <div role="group" aria-label={t('academy.assessment.period')} className="flex gap-1 rounded-2xl bg-surface-2 p-1">
            {year.periods.map((p) => (
              <button key={p.id} type="button" aria-pressed={p.id === period?.id} onClick={() => setPeriodId(p.id)} className={cn('min-h-11 min-w-0 flex-1 rounded-xl px-1 text-sm font-semibold leading-tight transition', p.id === period?.id ? 'bg-surface text-fg shadow-soft' : 'text-muted')}>
                {p.name}
              </button>
            ))}
          </div>
        )}
        {(() => {
          // Disciplina com outra nota máxima entra na mesma escala.
          const ok = grades.flatMap(({ s, g }) => (g?.status === 'ok' ? [{ passing: g.passing, value: (g.value / data.modelOf(s).scale) * year.model.scale }] : []));
          return (
            ok.length > 1 && (
              <p className="flex items-center gap-3 rounded-2xl bg-surface-2 px-4 py-3 text-sm text-muted">
                <span className="text-2xl font-bold tabular text-fg">{formatGrade(ok.reduce((s, g) => s + g.value, 0) / ok.length, settings.locale)}</span>
                {t('academy.dash.mean', { ok: ok.filter((g) => g.passing).length, count: grades.length })}
              </p>
            )
          );
        })()}
        <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 min-[1080px]:grid-cols-1">
          {grades.map(({ s, g, partial }) => (
            <li key={s.id}>
              <Link to={`/academy/subjects/${s.id}${period ? `?period=${period.id}` : ''}`} className="flex h-full items-center gap-3 rounded-2xl bg-surface p-3 shadow-soft ring-1 ring-line/70 transition hover:shadow-lift active:scale-[0.98]">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-lg font-bold text-white" style={{ background: s.color }} aria-hidden>
                  {g?.status === 'ok' ? formatGrade(g.value, settings.locale) : partial !== null ? formatGrade(partial.value, settings.locale) : s.name.trim()[0]?.toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-fg">{s.name}</span>
                  {s.teacherId && data.teacherById.get(s.teacherId) && <span className="block truncate text-xs text-muted">{data.teacherById.get(s.teacherId)!.name}</span>}
                </span>
                {g?.status === 'pending' && partial !== null ? <span className="shrink-0 text-sm text-muted">{partial.missing.length ? t('academy.dash.partialMissing', { list: partial.missing.join(', ') }) : t('academy.dash.partial')}</span> : g && !(g.status === 'ok' && g.passing) && <GradeBadge result={g} locale={settings.locale} />}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {editing && <AssessmentDialog data={data} assessment={editing} subjectId={editing.subjectId} periodId={editing.periodId} onClose={() => setEditing(null)} />}
    </div>
  );
}

/** Uma lista só: notas que faltam lançar, provas que vêm e atividades abertas. */
function ComingUp({ data, fmtDay, onOpen }: { data: AcademyData; fmtDay: (d: string) => string; onOpen: (a: Assessment) => void }) {
  const { t } = useSettings();
  const tasks = useTasksData();
  const editor = useTaskEditor();
  const actions = useTaskActions(tasks);
  const [all, setAll] = useState(false);
  const today = todayKey();
  const toGrade = data.assessments.filter((a) => a.date && a.date < today && a.score === null);
  const upcoming = data.assessments.filter((a) => a.date && a.date >= today && a.date <= addDays(today, 30));
  const ids = new Set(data.subjects.map((s) => s.id));
  const open = tasks.active.filter((x) => x.subjectId && ids.has(x.subjectId) && !isClosedKind(statusKind(tasks.config, x.statusId))).sort(compareTasks(tasks.config));
  const rows = [
    ...toGrade.map((a) => <AssessmentRow key={a.id} a={a} data={data} label={t('academy.dash.noGradeYet')} onOpen={() => onOpen(a)} warn />),
    ...upcoming.map((a) => <AssessmentRow key={a.id} a={a} data={data} label={fmtDay(a.date!)} onOpen={() => onOpen(a)} />),
    ...open.map((task) => (
      <li key={task.id}>
        <TaskRow task={task} data={tasks} onOpen={editor.openTask} onToggle={actions.toggle} compact />
      </li>
    )),
  ];
  if (tasks.loading) return null;
  return (
    <Surface className="flex flex-col gap-2">
      <h2 className="text-lg font-bold tracking-tight text-fg">{t('academy.dash.coming')}</h2>
      {rows.length === 0 ? <p className="text-sm text-muted">{t('academy.dash.comingEmpty')}</p> : <ul className="flex flex-col gap-1">{all ? rows : rows.slice(0, 4)}</ul>}
      {rows.length > 4 && (
        <Button size="sm" variant="ghost" className="w-fit" onClick={() => setAll((v) => !v)}>
          {t(all ? 'finance.month.less' : 'finance.month.all', { count: rows.length })}
        </Button>
      )}
      {actions.dialogs}
    </Surface>
  );
}

export function AssessmentRow({ a, data, label, onOpen, warn = false }: { a: Assessment; data: AcademyData; label: string; onOpen: () => void; warn?: boolean }) {
  const { t, settings } = useSettings();
  const s = data.subjectById.get(a.subjectId);
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-surface-2/70">
        <span className="h-9 w-1 shrink-0 rounded-full ring-1 ring-line/60" style={{ background: s?.color }} aria-hidden />
        {label !== '—' && <span className={cn('w-20 shrink-0 text-xs font-medium inline-block first-letter:uppercase', warn ? 'text-warning' : 'text-muted')}>{label}</span>}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-fg">{a.name}</span>
          <span className="block truncate text-xs text-muted">
            {s?.name} · {t(`academy.assessment.types.${a.type}`)}
          </span>
        </span>
        {a.score !== null ? (
          <span className="text-sm tabular text-fg">
            {formatGrade(a.score, settings.locale)}/{formatGrade(a.maxScore, settings.locale)}
          </span>
        ) : (
          <PenLine className="h-4 w-4 text-subtle" aria-label={t('academy.assessment.noScore')} />
        )}
      </button>
    </li>
  );
}

/** Progresso de aprendizagem, conteúdos recentes, dúvidas e materiais de todas as disciplinas do ano (Parte 9.2). */
function LearningPanels({ data }: { data: AcademyData }) {
  const { t } = useSettings();
  const extras = useSubjectExtras(
    data.subjects.map((s) => s.id),
    data.assessments.flatMap((a) => a.noteIds),
  );
  const levels = masteryLevelsOf(data.year);
  const p = contentProgress(extras.contents, levels.length);
  const recent = [...extras.contents].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6);
  const doubts = extras.doubts.filter((d) => d.status === 'open').slice(0, 6);
  const notes = extras.notes.slice(0, 6);
  const subjectName = (id: string) => data.subjectById.get(id)?.name ?? '';
  if (extras.loading) return null;
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Surface className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-fg">
          <BookOpenCheck className="h-5 w-5 text-teal" aria-hidden />
          {t('academy.dash.progress')}
        </h2>
        {p.total === 0 ? (
          <p className="text-sm text-muted">{t('academy.dash.progressEmpty')}</p>
        ) : (
          <>
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between text-sm text-muted">
                <span>{t('academy.dash.studiedOf', { studied: p.studied, total: p.total })}</span>
                <span>{t('academy.dash.masteredOf', { mastered: p.mastered, total: p.total })}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                <div className="h-full rounded-full bg-teal" style={{ width: `${(p.studied / p.total) * 100}%` }} />
              </div>
            </div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-subtle">{t('academy.dash.recentContents')}</h3>
            <ul className="flex flex-col gap-1">
              {recent.map((c) => (
                <li key={c.id}>
                  <Link to={`/academy/subjects/${c.subjectId}`} className="flex items-baseline gap-2 rounded-xl px-2 py-1.5 text-sm hover:bg-surface-2/70">
                    <span className="min-w-0 flex-1 truncate text-fg">{c.title}</span>
                    <span className="shrink-0 text-xs text-muted">
                      {subjectName(c.subjectId)} · {t(`academy.contents.statuses.${c.status}`)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Surface>
      <Surface className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-fg">
          <CircleHelp className="h-5 w-5 text-amber" aria-hidden />
          {t('academy.dash.doubts')}
        </h2>
        {doubts.length === 0 ? (
          <p className="text-sm text-muted">{t('academy.dash.doubtsEmpty')}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {doubts.map((d) => (
              <li key={d.id}>
                <Link to={`/academy/subjects/${d.subjectId}`} className="block rounded-xl px-2 py-1.5 hover:bg-surface-2/70">
                  <span className="block truncate text-sm text-fg">{d.question}</span>
                  <span className="block text-xs text-muted">{subjectName(d.subjectId)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <h3 className="mt-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-subtle">
          <NotebookPen className="h-4 w-4" aria-hidden />
          {t('academy.dash.materials')}
        </h3>
        {notes.length === 0 ? (
          <p className="text-sm text-muted">{t('academy.dash.materialsEmpty')}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {notes.map((n) => (
              <li key={n.id}>
                <Link to={`/notes/${n.id}`} className="block truncate rounded-xl px-2 py-1.5 text-sm text-fg hover:bg-surface-2/70">
                  {n.title || t('notes.untitled')}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Surface>
    </div>
  );
}
