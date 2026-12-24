import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Loader2, Play, Plus, RotateCw, Star, Trash2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { saveFact } from '@/data/dayTalkRepo';
import { loadExams } from '@/data/routeRepo';
import { addTopic, finishTopic, getTopic, loadTopics, patchTopic, removeTopic, restoreTopic, setLesson, studyStreak } from '@/data/topicRepo';
import { languageOf } from '@/domain/areaTalk';
import { diffDays, formatDateKey, todayKey } from '@/domain/dates';
import { finished, GAPS, nextTopic, ownAsks, queueFor, stateOf, subjectsOf, type Topic } from '@/domain/lesson';
import { plain } from '@/domain/routeIcons';
import { teach, tutorReady } from '@/services/tutor';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { Dialog } from '@/ui/Dialog';
import { Field, Input, Textarea } from '@/ui/Field';
import { useToast } from '@/ui/toast';
import { Cube, LessonPlayer } from './LessonPlayer';

const BLOCK = {
  new: ['#FFD45C', '#D99B1C', '#B77D0E'],
  due: ['#B9C267', '#8A5A34', '#6D4526'],
  kept: ['#7CC860', '#8A5A34', '#6D4526'],
  gem: ['#8BEFE6', '#3DB9B4', '#2A928F'],
  ghost: ['#4B4070', '#3A3060', '#322855'],
} as const;
const SPOT = [38, 62, 78, 60, 34, 20] as const;
const SHOW = 7;

/** O caminho de cada matéria: um bloco por assunto visto em aula. Grama é o que está vivo na memória; diamante, o que já não sai mais. */
export function StudyPath({ only }: { /** Só idiomas, na página de Idiomas. */ only?: 'language' }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const today = todayKey();
  const topics = useLiveQuery(loadTopics, []);
  const exams = useLiveQuery(() => loadExams(today), [today]);
  const known = useLiveQuery(async () => {
    const db = getDb();
    const langs = (await db.languages.filter((l) => !l.deletedAt && !l.native).toArray()).map((l) => l.name);
    if (only) return langs;
    const year = (await db.academicYears.filter((y) => !y.deletedAt && y.current).first())?.id;
    return [...(await db.subjects.filter((s) => !s.deletedAt && s.yearId === year).toArray()).map((s) => s.name), ...langs];
  }, [only]);
  const [picked, setPicked] = useState<string | null>(params.get('subject'));
  const [chosen, setChosen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [telling, setTelling] = useState<Topic | null>(null);
  const [playing, setPlaying] = useState<Topic | null>(null);
  const [busy, setBusy] = useState(false);
  const [ai, setAi] = useState<boolean | null>(null);
  useEffect(() => void tutorReady().then(setAi), []);

  const mine = (topics ?? []).filter((x) => !only || languageOf(x.subject));
  const list = subjectsOf(mine, today, exams ?? [], known ?? []);
  const subject = list.find((s) => picked && plain(s.name) === plain(picked)) ?? list[0];
  const next = subject && nextTopic(subject, today);
  const topic = subject?.topics.find((x) => x.id === chosen) ?? next ?? subject?.topics.at(-1) ?? null;

  const start = async (x: Topic) => {
    const own = x.lesson?.by === 'own';
    if (x.lesson && !(own && ai)) return setPlaying(x);
    if (!ai) return setTelling(x);
    setBusy(true);
    try {
      const l = await teach(x, settings.locale);
      if (l) return setPlaying(await setLesson(x.id, l));
      toast.show(t('study.aiBad'), 'error');
    } catch {
      toast.show(t('study.aiOff'), 'error');
    } finally {
      setBusy(false);
    }
    if (x.lesson) setPlaying(x);
    else setTelling(x);
  };
  // "Fazer a lição" tocado no Hoje abre direto aqui.
  const wanted = params.get('lesson');
  useEffect(() => {
    if (!wanted || ai === null) return;
    setParams({}, { replace: true });
    void getTopic(wanted).then((x) => {
      if (!x) return;
      setPicked(x.subject);
      setChosen(x.id);
      void start(x);
    });
    // Uma vez só, quando a página abre com o pedido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, ai]);
  if (!topics || !known || !exams) return null;

  const days = studyStreak(topics, today);
  const shown = subject?.topics.slice(-SHOW) ?? [];
  const ghosts = Math.max(1, 3 - shown.length);
  const rows = [...shown.map((x) => ({ x })), ...Array.from({ length: ghosts }, () => ({ x: null }))].reverse();
  const from = subject ? subject.topics.length - shown.length : 0;
  const words = { what: (x: string) => t('study.what', { x }), fill: t('study.fill'), explain: (x: string) => t('study.explain', { x }), example: (x: string) => t('study.giveExample', { x }) };
  const state = topic && stateOf(topic, today);

  return (
    <section aria-label={t('study.title')} className="overflow-hidden rounded-[2rem] bg-[#2B1D57] text-white">
      {list.length > 1 && (
        <div role="tablist" aria-label={t('study.subjects')} className="flex gap-2 overflow-x-auto px-4 pt-4 [scrollbar-width:none]">
          {list.map((s) => (
            <button key={s.name} type="button" role="tab" aria-selected={s === subject} onClick={() => (setPicked(s.name), setChosen(null))} className={cn('flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-4 font-semibold transition active:scale-95', s === subject ? 'bg-white text-[#2B1D57]' : 'bg-white/10')}>
              {s.name}
              {s.due > 0 && <span className={cn('min-w-6 rounded-md px-1.5 text-center text-sm font-bold tabular', s === subject ? 'bg-[#2B1D57] text-white' : 'bg-[#FFD45C] text-[#2B1D57]')}>{s.due}</span>}
            </button>
          ))}
        </div>
      )}
      <div className="px-5 pt-5">
        <h2 className="font-display text-3xl font-bold leading-tight">{subject?.name ?? t('study.title')}</h2>
        <p className="text-white/85">
          {[subject?.exam && (diffDays(subject.exam.date, today) === 0 ? t('study.examToday') : t('study.exam', { count: diffDays(subject.exam.date, today) })), days > 1 && t('study.streak', { count: days })].filter(Boolean).join(' · ') || (subject?.topics.length ? t('study.count', { count: subject.topics.length }) : t('study.none'))}
        </p>
      </div>

      <ol aria-label={t('study.path')} className="relative mx-auto mt-3 max-w-sm" style={{ height: rows.length * 56 + 70 }}>
        {rows.map(({ x }, i) => {
          const n = rows.length - 1 - i;
          const look = !x ? BLOCK.ghost : stateOf(x, today) === 'new' ? BLOCK.new : stateOf(x, today) === 'due' ? BLOCK.due : x.step >= 4 ? BLOCK.gem : BLOCK.kept;
          const on = x && x.id === topic?.id;
          const cube = (
            <svg viewBox="0 0 92 88" className={cn('h-[5.5rem] w-24 transition-transform', on && '-translate-y-1.5')}>
              <Cube x={46} y={24} s={42} top={look[0]} left={look[1]} right={look[2]} />
              {on && <path d="M46 3l42 21-42 21L4 24z" fill="none" stroke="#fff" strokeWidth="3" strokeLinejoin="round" />}
            </svg>
          );
          return (
            <li key={x?.id ?? `g${i}`} className="absolute -translate-x-1/2" style={{ left: `${SPOT[(from + n) % SPOT.length]}%`, top: i * 56, zIndex: i }}>
              {x ? (
                <button type="button" aria-pressed={!!on} aria-label={`${x.title}. ${t(`study.state.${stateOf(x, today)}`)}`} onClick={() => setChosen(x.id)} className="relative block active:scale-95">
                  {cube}
                  <span className="absolute inset-x-0 top-[0.7rem] flex justify-center">
                    {stateOf(x, today) === 'new' ? <Star className="h-6 w-6 fill-[#6B4700] text-[#6B4700]" aria-hidden /> : stateOf(x, today) === 'due' ? <RotateCw className="h-6 w-6 text-[#2F3A0A]" strokeWidth={3} aria-hidden /> : <Check className="h-6 w-6 text-[#123B12]" strokeWidth={4} aria-hidden />}
                  </span>
                </button>
              ) : (
                <span aria-hidden>{cube}</span>
              )}
            </li>
          );
        })}
      </ol>

      <div className="relative z-10 m-3 mt-0 rounded-3xl bg-white p-4 text-[#1D1830]">
        {topic ? (
          <>
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-xl font-bold leading-tight">{topic.title}</h3>
                <p className="mt-0.5 leading-snug text-[#5A5470]">
                  {state === 'new' ? t(topic.hard ? 'study.hardNext' : 'study.newNext') : state === 'due' ? (topic.wrong.length ? t('study.dueWrong', { count: topic.wrong.length }) : t('study.dueNext')) : topic.step < 1 ? t('study.keptSoon') : t('study.keptUntil', { date: formatDateKey(topic.due, settings.locale) })}
                </p>
              </div>
              <button
                type="button"
                aria-label={t('study.remove', { x: topic.title })}
                onClick={() => void removeTopic(topic.id).then(() => toast.show(t('study.removed'), 'success', { label: t('notes.undo'), run: () => void restoreTopic(topic.id) }))}
                className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#6A6480] active:scale-90"
              >
                <Trash2 className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <button type="button" disabled={busy} onClick={() => void start(topic)} className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#6A35D4] text-lg font-bold text-white transition active:scale-[0.98] disabled:opacity-80">
              {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Play className="h-5 w-5 fill-current" aria-hidden />}
              <span role="status">{t(busy ? 'study.building' : state === 'new' ? 'study.start' : state === 'due' ? 'study.review' : 'study.anyway')}</span>
            </button>
          </>
        ) : (
          <p className="leading-snug text-[#5A5470]">{t('study.empty')}</p>
        )}
        <button type="button" onClick={() => setAdding(true)} className={cn('flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl font-bold transition active:scale-[0.98]', topic ? 'mt-1 text-[#4A2A9C]' : 'mt-3 h-14 bg-[#6A35D4] text-lg text-white')}>
          <Plus className="h-5 w-5" aria-hidden />
          {t(topic ? 'study.add' : 'study.addFirst')}
        </button>
      </div>

      {adding && (
        <AddTopic
          subjects={list.map((s) => s.name)}
          first={subject?.name ?? ''}
          ai={!!ai}
          onClose={() => setAdding(false)}
          onAdd={async (x) => {
            const { topic: made } = await addTopic({ ...x, date: today });
            await saveFact({ type: 'did', date: today, title: t('area.learned', { topic: x.title, subject: x.subject }), icon: 'study', at: null, approx: false, minutes: 0, chapters: null, upTo: null }, { sleep: [0, 0], category: '', today });
            setAdding(false);
            setPicked(made.subject);
            setChosen(made.id);
            if (ai) void start(made);
            else if (made.said) setPlaying(await setLesson(made.id, { explain: [made.said], example: '', asks: ownAsks(made.said, made.title, words), by: 'own' }));
          }}
        />
      )}
      {telling && (
        <Tell
          topic={telling}
          onClose={() => setTelling(null)}
          onSave={async (said) => {
            await patchTopic(telling.id, { said });
            const x = await setLesson(telling.id, { explain: [said], example: '', asks: ownAsks(said, telling.title, words), by: 'own' });
            setTelling(null);
            setPlaying(x);
          }}
        />
      )}
      {playing?.lesson && (
        <LessonPlayer
          title={playing.title}
          color="#6A35D4"
          explain={playing.runs.length ? [] : playing.lesson.explain}
          example={playing.runs.length ? '' : playing.lesson.example}
          asks={queueFor(playing)}
          after={(r) => {
            const x = finished(playing, today, r.right, r.total, r.wrong);
            const n = diffDays(x.due, today);
            return n <= 1 ? t('study.backTomorrow') : n >= GAPS[4] ? t('study.backFar', { count: n }) : t('study.back', { count: n });
          }}
          onBad={(id) => void patchTopic(playing.id, (x) => (x.lesson ? { ...x, lesson: { ...x.lesson, asks: x.lesson.asks.filter((a) => a.id !== id) } } : x))}
          onDone={async (r) => {
            await finishTopic(playing.id, today, r.right, r.total, r.wrong);
            if (r.mine) await patchTopic(playing.id, { mine: r.mine });
            await saveFact({ type: 'did', date: today, title: t('study.didLine', { subject: playing.subject, topic: playing.title }), icon: languageOf(playing.subject) ? 'language' : 'study', at: null, approx: false, minutes: r.minutes, chapters: null, upTo: null }, { sleep: [0, 0], category: '', today });
          }}
          onClose={() => setPlaying(null)}
        />
      )}
    </section>
  );
}

const SCHOOL = ['Matemática', 'Português', 'História', 'Geografia', 'Física', 'Química', 'Biologia', 'Inglês', 'Alemão'];
function AddTopic({ subjects, first, ai, onClose, onAdd }: { subjects: string[]; first: string; ai: boolean; onClose: () => void; onAdd: (x: { subject: string; title: string; said: string; hard: boolean }) => Promise<void> }) {
  const { t } = useSettings();
  const all = subjects.length ? subjects : SCHOOL;
  const [subject, setSubject] = useState(first || all[0]!);
  const [title, setTitle] = useState('');
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t('study.addTitle')}
      footer={
        <Button
          size="lg"
          variant="primary"
          className="w-full"
          disabled={!title.trim() || busy}
          onClick={() => {
            setBusy(true);
            void onAdd({ subject, title: title.trim(), said: said.trim(), hard: false }).finally(() => setBusy(false));
          }}
        >
          {t('study.make')}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <div role="radiogroup" aria-label={t('study.subjects')} className="flex flex-wrap gap-2">
          {all.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={s === subject} onClick={() => setSubject(s)} className={cn('min-h-11 rounded-xl px-4 font-semibold active:scale-95', s === subject ? 'bg-accent text-white' : 'bg-surface-2 text-fg')}>
              {s}
            </button>
          ))}
        </div>
        <Field label={t('study.topicField')}>{(id) => <Input id={id} value={title} maxLength={160} placeholder={t('study.topicPlaceholder')} onChange={(e) => setTitle(e.target.value)} />}</Field>
        <Field label={t('study.saidField')} optionalLabel={ai ? t('common.optional') : undefined} hint={t('study.saidHint')}>
          {(id, d) => <Textarea id={id} aria-describedby={d} value={said} rows={6} maxLength={6000} placeholder={t('study.saidPlaceholder')} onChange={(e) => setSaid(e.target.value)} />}
        </Field>
      </div>
    </Dialog>
  );
}
function Tell({ topic, onClose, onSave }: { topic: Topic; onClose: () => void; onSave: (said: string) => Promise<void> }) {
  const { t } = useSettings();
  const [said, setSaid] = useState(topic.said);
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={topic.title}
      footer={
        <Button size="lg" variant="primary" className="w-full" disabled={said.trim().length < 12} onClick={() => void onSave(said.trim())}>
          {t('study.start')}
        </Button>
      }
    >
      <Field label={t('study.saidField')} hint={t('study.saidHint')}>
        {(id, d) => <Textarea id={id} aria-describedby={d} value={said} rows={8} maxLength={6000} placeholder={t('study.saidPlaceholder')} onChange={(e) => setSaid(e.target.value)} />}
      </Field>
    </Dialog>
  );
}
/** Quantas lições esperam hoje e por qual começar. Prova perto passa na frente. */
export async function studyToday(today = todayKey()): Promise<{ topic: Topic; count: number; exam: number | null } | null> {
  const subjects = subjectsOf(await loadTopics(), today, await loadExams(today));
  const first = subjects.map((s) => ({ s, topic: nextTopic(s, today) })).find((x) => x.topic);
  return first ? { topic: first.topic!, count: subjects.reduce((n, s) => n + s.due, 0), exam: first.s.exam ? diffDays(first.s.exam.date, today) : null } : null;
}
