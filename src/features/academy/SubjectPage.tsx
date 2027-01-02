import { OnToday } from '@/features/now/OnToday';
import { BackLink as BackTo } from '@/ui/BackLink';
import { StartFocus } from '@/features/focus/StartFocus';
import { useState, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { History, PenLine, Plus, Trash2 } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { gradeHistory, restoreSubject, setPeriodResult, softDeleteSubject, updateAssessment } from '@/data/academyRepo';
import { getDb } from '@/data/db';
import { formatDateKey, todayKey } from '@/domain/dates';
import { neededGrade, partialGrade, type AcademicPeriod, type Assessment, type Subject } from '@/domain/academy';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Field } from '@/ui/Field';
import { IconButton } from '@/ui/IconButton';
import { LoadingState } from '@/ui/States';
import { TabGrid } from '@/ui/TabGrid';
import { Surface } from '@/ui/Surface';
import { cn } from '@/ui/cn';
import { useKept } from '@/ui/useKept';
import { failKey } from '@/ui/failKey';
import { useToast } from '@/ui/toast';
import { AssessmentRow, openPeriodId } from './AcademyPage';
import { DecimalInput, GradeBadge, GradeExplanation } from './academyUi';
import { AssessmentDialog, SubjectDialog } from './dialogs';
import { formatGrade, useAcademyData, type AcademyData } from './useAcademyData';
import { ContentsTab, DoubtsTab, LessonsTab, MaterialsTab, WorkTab } from './subjectTabs';
import { DecksPanel, ReviewSession } from './flashcards';
import { GradeEvolution } from './GradeEvolution';
import { useSubjectExtras } from './useSubjectExtras';
import { LinkedGoals } from '@/features/goals/goalsUi';

/** Ambiente da disciplina (Parte 9.3). */
const TABS = ['grades', 'lessons', 'review', 'work', 'materials'] as const;
type Tab = (typeof TABS)[number];

export function SubjectPage() {
  const { id } = useParams();
  const { t } = useSettings();
  const subject = useLiveQuery(() => (id ? getDb().subjects.get(id) : undefined), [id], null);
  const data = useAcademyData(subject?.yearId ?? null);
  if (subject === null || data.loading) return <LoadingState label={t('common.loading')} lines={5} />;
  if (!subject || subject.deletedAt)
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <p className="text-muted">{t('academy.subject.notFound')}</p>
      </div>
    );
  return <SubjectDetail key={subject.id} subject={subject} data={data} />;
}

function BackLink() {
  const { t } = useSettings();
  return (
    <BackTo to="/academy">{t('academy.subject.back')}</BackTo>
  );
}

function SubjectDetail({ subject, data }: { subject: Subject; data: AcademyData }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useKept<Tab>(`academy.tab.${subject.id}`, '/academy', () => 'grades');
  const [editing, setEditing] = useState(false);
  const [assessment, setAssessment] = useState<Assessment | 'new' | null>(null);
  const [newPeriod, setNewPeriod] = useState<string | null>(null);
  const [session, setSession] = useState<{ deckIds: string[]; manual: boolean } | null>(null);
  const [history, setHistory] = useState(false);
  const periods = data.year?.periods ?? [];
  const [params] = useSearchParams();
  const [periodId, setPeriodId] = useState(() => params.get('period') ?? (data.year ? openPeriodId(data.year, data.assessments) : null));
  const period = periods.find((p) => p.id === periodId) ?? periods[0] ?? null;
  const loose = data.assessmentsOf(subject.id).filter((x) => !periods.some((p) => p.id === x.periodId));
  const model = data.modelOf(subject);
  const teacher = subject.teacherId ? data.teacherById.get(subject.teacherId) : null;
  const yg = data.yearGradeOf(subject);
  const extras = useSubjectExtras([subject.id], data.assessmentsOf(subject.id).flatMap((a) => a.noteIds));

  const trash = async () => {
    await softDeleteSubject(subject.id);
    toast.show(t('academy.subject.moved'), 'success', { label: t('notes.undo'), run: () => void restoreSubject(subject.id) });
    navigate('/academy');
  };

  return (
    <div className="flex flex-col gap-5">
      <BackLink />
      <div className="overflow-hidden rounded-3xl bg-surface shadow-soft ring-1 ring-line/70">
        <div className="h-2" style={{ background: subject.color }} aria-hidden />
        <div className="flex flex-wrap items-start gap-3 p-5 sm:p-6">
          <div className="min-w-0 flex-1 basis-56">
            <h1 className="break-words text-2xl font-semibold tracking-tight text-fg sm:text-3xl">{subject.name}</h1>
            <p className="mt-1 text-sm text-muted">
              {subject.kind !== 'subject' && `${t(`academy.subject.kinds.${subject.kind}`)} · `}
              {teacher && `${teacher.name} · `}
              {data.year?.label}
              {subject.model ? ` · ${t('academy.subject.ownModelShort')}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={yg.status === 'ok' ? (yg.passing ? 'success' : 'danger') : 'neutral'}>{t('academy.dash.yearGrade', { value: yg.status === 'ok' ? formatGrade(yg.value, settings.locale) : t('academy.grade.pending') })}</Badge>
            <IconButton label={t('academy.subject.edit')} icon={<PenLine className="h-4 w-4" />} onClick={() => setEditing(true)} />
            <IconButton label={t('academy.subject.moveToTrash')} icon={<Trash2 className="h-4 w-4" />} onClick={() => void trash()} />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <StartFocus refTo={{ type: 'subject', id: subject.id }} icon="study" />
        <OnToday thing={{ title: t('onToday.subject', { name: subject.name }), subjectId: subject.id, module: 'academy' }} />
      </div>

      <TabGrid label={subject.name} tabs={TABS} value={tab} onChange={setTab} name={(id) => t(`academy.subject.groups.${id}`)} />

      {tab === 'grades' && (
        <div className="duo flex flex-col gap-4">
          {periods.length === 0 && <p className="text-sm text-muted">{t('academy.subject.noPeriods')}</p>}
          {periods.length > 1 && (
            <div role="group" aria-label={t('academy.assessment.period')} className="flex gap-2">
              {periods.map((p) => {
                const g = data.gradeOf(subject, p.id);
                const partial = partialGrade(data.modelOf(subject), g);
                const on = p.id === period?.id;
                return (
                  <button key={p.id} type="button" aria-pressed={on} onClick={() => setPeriodId(p.id)} className={cn('flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center rounded-2xl bg-surface px-1 transition active:scale-95', on ? 'ring-2 ring-accent' : 'ring-1 ring-line/70')}>
                    <span className="text-xl font-bold text-fg">{g.status === 'ok' ? formatGrade(g.value, settings.locale) : partial !== null ? formatGrade(partial.value, settings.locale) : '—'}</span>
                    <span className="w-full truncate text-center text-xs text-muted">{p.name}</span>
                    {partial !== null && <span className="text-xs text-muted">{partial.missing.length ? t('academy.dash.partialMissing', { list: partial.missing.join(', ') }) : t('academy.dash.partial')}</span>}
                  </button>
                );
              })}
            </div>
          )}
          {period && <PeriodCard key={period.id} subject={subject} period={period} data={data} current={!!data.year?.current && todayKey() >= (period.start ?? '9999') && todayKey() <= (period.end ?? '0000')} onAdd={() => setNewPeriod(period.id)} onOpen={(x) => setAssessment(x)} />}
          <GradeEvolution list={data.assessmentsOf(subject.id)} model={model} color={subject.color} onOpen={(id) => setAssessment(data.assessments.find((a) => a.id === id) ?? null)} />
          {loose.length > 0 && (
            <Surface className="flex flex-col gap-2">
              <h2 className="font-semibold text-fg">{t('academy.assessment.noPeriod')}</h2>
              <ul className="flex flex-col">
                {loose.map((x) => (
                  <AssessmentRow key={x.id} a={x} data={data} label={x.date ? formatDateKey(x.date, settings.locale, { day: 'numeric', month: 'short' }) : '—'} onOpen={() => setAssessment(x)} />
                ))}
              </ul>
            </Surface>
          )}
          {subject.notes && (
            <Surface tone="flat" className="flex flex-col gap-1">
              <h2 className="text-sm font-semibold text-fg">{subject.kind === 'subject' ? t('academy.subject.notes') : t('academy.subject.pathNotes')}</h2>
              <p className="whitespace-pre-wrap text-sm text-muted">{subject.notes}</p>
            </Surface>
          )}
          <LinkedGoals refType="subject" refId={subject.id} preset={{ area: 'academic' }} />
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 text-xs text-subtle">{t('academy.subject.modelSummary', { method: t(`academy.model.methods.${model.method}`), passing: formatGrade(model.passing, settings.locale), scale: formatGrade(model.scale, settings.locale) })}</p>
            <Button size="sm" variant="ghost" icon={<History className="h-4 w-4" />} onClick={() => setHistory(true)}>
              {t('academy.subject.tabs.history')}
            </Button>
          </div>
        </div>
      )}
      {tab === 'lessons' && (
        <Pair first={t('academy.subject.tabs.contents')} second={t('academy.subject.tabs.lessons')} label={t('academy.subject.groups.lessons')}>
          <ContentsTab subject={subject} data={data} extras={extras} />
          <LessonsTab subject={subject} data={data} extras={extras} />
        </Pair>
      )}
      {tab === 'review' && (
        <Pair first={t('academy.subject.tabs.reviews')} second={t('academy.subject.tabs.doubts')} label={t('academy.subject.groups.review')}>
          <DecksPanel subject={subject} onStart={(deckIds, manual) => setSession({ deckIds, manual })} />
          <DoubtsTab subject={subject} extras={extras} />
        </Pair>
      )}
      {tab === 'work' && <WorkTab subject={subject} extras={extras} />}
      {tab === 'materials' && <MaterialsTab subject={subject} extras={extras} />}

      {history && (
        <Dialog open onClose={() => setHistory(false)} closeLabel={t('common.close')} title={t('academy.subject.tabs.history')}>
          <HistoryTab subject={subject} data={data} />
        </Dialog>
      )}
      {editing && <SubjectDialog data={data} subject={subject} onClose={() => setEditing(false)} />}
      {assessment && assessment !== 'new' && <AssessmentDialog data={data} assessment={assessment} subjectId={subject.id} periodId={assessment.periodId} onClose={() => setAssessment(null)} />}
      {session && <ReviewSession deckIds={session.deckIds} manual={session.manual} onClose={() => setSession(null)} />}
      {newPeriod !== null && <AssessmentDialog data={data} assessment={null} subjectId={subject.id} periodId={newPeriod || null} onClose={() => setNewPeriod(null)} />}
    </div>
  );
}

/** Duas partes irmãs na mesma aba, uma de cada vez. */
function Pair({ first, second, label, children }: { first: string; second: string; label: string; children: [ReactNode, ReactNode] }) {
  const [on, setOn] = useState(0);
  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label={label} className="flex gap-1 rounded-2xl bg-surface-2 p-1">
        {[first, second].map((name, i) => (
          <button key={name} type="button" aria-pressed={on === i} onClick={() => setOn(i)} className={cn('min-h-11 flex-1 rounded-xl px-2 text-sm font-semibold transition', on === i ? 'bg-surface text-fg shadow-soft' : 'text-muted')}>
            {name}
          </button>
        ))}
      </div>
      {children[on]}
    </div>
  );
}

/** Um período: nota, como foi calculada, recuperação e bônus. */
function PeriodCard({ subject, period, data, current, onAdd, onOpen }: { subject: Subject; period: AcademicPeriod; data: AcademyData; current: boolean; onAdd: () => void; onOpen: (a: Assessment) => void }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const model = data.modelOf(subject);
  const g = data.gradeOf(subject, period.id);
  const res = data.resultOf(subject.id, period.id);
  const list = data.assessmentsOf(subject.id, period.id);
  const fail = (e: unknown) => toast.show(t(failKey(e)), 'error');
  const need = neededGrade(model, g);
  const f = (n: number) => formatGrade(n, settings.locale);
  // Nota sem parte escolhida ficaria fora da conta: a pessoa diz aqui de qual é.
  const lost = model.method === 'sum' ? list.filter((a) => a.score !== null && !model.components.some((c) => c.id === a.componentId)) : [];
  // Recuperação só faz sentido abaixo da média; bônus só acima (regras do modelo).
  const showRecovery = model.recovery.enabled && (res?.recoveryScore != null || (g.status === 'ok' && g.original < model.passing));
  const showBonus = model.bonus.enabled && (res?.bonus != null || (g.status === 'ok' && g.original > model.bonus.above));

  return (
    <Surface className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 truncate font-semibold text-fg">
          {period.name}
          {current && <span className="ml-2 text-xs font-medium text-accent">{t('academy.subject.currentPeriod')}</span>}
        </h2>
        <GradeBadge result={g} locale={settings.locale} passing={model.passing} />
      </div>
      {need && (
        <p className={cn('rounded-2xl px-4 py-3 text-sm font-semibold', need.points > need.max ? 'bg-danger/10 text-danger' : need.points === 0 ? 'bg-success/10 text-success' : 'bg-accent/10 text-fg')}>
          {need.points === 0
            ? t('academy.need.done')
            : need.points > need.max
              ? t('academy.need.over', { points: f(need.points), max: f(need.max), list: need.codes.join(' + ') })
              : t('academy.need.left', { points: f(need.points), max: f(need.max), list: need.codes.join(' + '), passing: f(model.passing) })}
        </p>
      )}
      {lost.map((a) => (
        <div key={a.id} className="flex flex-col gap-2 rounded-2xl bg-warning/10 p-3">
          <p className="text-sm font-semibold text-fg">{t('academy.need.lost', { name: a.name })}</p>
          <div className="flex flex-wrap gap-2">
            {model.components.map((c) => (
              <button key={c.id} type="button" onClick={() => void updateAssessment(a.id, { ...a, componentId: c.id }).catch(fail)} className="min-h-11 rounded-full bg-surface px-4 text-sm font-semibold text-fg ring-1 ring-line/70 transition active:scale-95">
                {c.code}
              </button>
            ))}
          </div>
        </div>
      ))}
      <GradeExplanation result={g} />
      {(showRecovery || showBonus) && (
        <div className="grid grid-cols-1 gap-3 rounded-2xl bg-surface-2/50 p-3 sm:grid-cols-2">
          {showRecovery && (
            <Field label={t('academy.subject.recovery')} hint={t('academy.subject.recoveryHint', { cap: formatGrade(model.recovery.cap, settings.locale) })}>
              {(id) => <DecimalInput id={id} value={res?.recoveryScore ?? null} placeholder="—" onChange={(v) => void setPeriodResult(subject.id, period.id, { recoveryScore: v }).catch(fail)} />}
            </Field>
          )}
          {showBonus && (
            <Field label={t('academy.subject.bonus')} hint={t('academy.subject.bonusHint', { max: formatGrade(model.bonus.max, settings.locale) })}>
              {(id) => <DecimalInput id={id} value={res?.bonus ?? null} placeholder="—" onChange={(v) => void setPeriodResult(subject.id, period.id, { bonus: v }).catch(fail)} />}
            </Field>
          )}
        </div>
      )}
      <ul className="flex flex-col">
        {list.map((a) => (
          <AssessmentRow key={a.id} a={a} data={data} label={a.date ? formatDateKey(a.date, settings.locale, { day: 'numeric', month: 'short' }) : '—'} onOpen={() => onOpen(a)} />
        ))}
      </ul>
      <Button size="sm" variant="secondary" className="w-fit" icon={<Plus className="h-4 w-4" />} onClick={onAdd}>
        {t('academy.assessment.new')}
      </Button>
    </Surface>
  );
}

/** Histórico das notas, recuperações e bônus (Parte 9.6). */
function HistoryTab({ subject, data }: { subject: Subject; data: AcademyData }) {
  const { t, settings } = useSettings();
  const entries = useLiveQuery(() => gradeHistory(subject.id), [subject.id, data.assessments, data.resultOf]);
  const fmt = new Intl.DateTimeFormat(settings.locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  if (!entries) return <LoadingState label={t('common.loading')} lines={3} />;
  const nameOf = (id: string) => data.assessments.find((a) => a.id === id)?.name ?? data.assessmentsTrash.find((a) => a.id === id)?.name ?? t('dashboard.removed');
  const periodOf = (id: string) => data.year?.periods.find((p) => id.endsWith(`:${p.id}`))?.name ?? '';
  const describe = (e: (typeof entries)[number]) => {
    if (e.entityType === 'subject') return t(`dashboard.actions.${e.action}`) + ' ' + t('academy.history.subject');
    if (e.entityType === 'periodResult') {
      const [, rec, bonus] = /rec:([^ ]+) bonus:(.+)/.exec(e.note ?? '') ?? [];
      return t('academy.history.periodResult', { period: periodOf(e.entityId), recovery: rec ?? '—', bonus: bonus ?? '—' });
    }
    const score = e.note?.startsWith('score:') ? e.note.slice(6) : null;
    return score !== null ? t('academy.history.score', { name: nameOf(e.entityId), score }) : `${t(`dashboard.actions.${e.action}`)} ${t('academy.history.assessment')}: ${nameOf(e.entityId)}`;
  };
  return (
    <Surface>
      {entries.length === 0 ? (
        <p className="text-sm text-muted">{t('academy.history.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {entries.map((e) => (
            <li key={e.seq} className="flex items-baseline gap-3 text-sm">
              <span className="w-28 shrink-0 text-xs tabular text-subtle">{fmt.format(new Date(e.at))}</span>
              <span className="min-w-0 text-fg">{describe(e)}</span>
            </li>
          ))}
        </ul>
      )}
    </Surface>
  );
}
