import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, List, Loader2, Play, Plus, RotateCw, Star, Trash2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { saveFact } from '@/data/dayTalkRepo';
import { loadExams } from '@/data/routeRepo';
import { loadMisses } from '@/data/missRepo';
import { addTopic, ensureTopic, finishTopic, getTopic, loadTopics, patchTopic, putTopics, removeTopic, restoreTopic, setLesson, studyStreak } from '@/data/topicRepo';
import { languageOf } from '@/domain/areaTalk';
import { COURSE_KEYS, courseOf, loadCourse } from '@/domain/course';
import type { Course, Unit } from '@/domain/course/parse';
import { doneUnits, inExam, knownTopic, knownUnits, nextUp, placement, unitAsks, unitId, unitTopic } from '@/domain/course/pick';
import { diffDays, formatDateKey, todayKey, type DateKey } from '@/domain/dates';
import { finished, GAPS, ownAsks, queueFor, stateOf, subjectsOf, type Subject, type Topic } from '@/domain/lesson';
import { missesFor, type Miss } from '@/domain/misses';
import type { TheoryAsk } from '@/domain/theory';
import { canSpeak } from '@/features/languages/vocabUtils';
import { plain } from '@/domain/routeIcons';
import { teach, tutorReady } from '@/services/tutor';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { Dialog } from '@/ui/Dialog';
import { Field, Input, Textarea } from '@/ui/Field';
import { useToast } from '@/ui/toast';
import { Cube, LessonPlayer } from './LessonPlayer';
import { missAsk, Misses, saveMisses } from './Misses';

const BLOCK = {
  new: ['#FFD45C', '#D99B1C', '#B77D0E'],
  due: ['#B9C267', '#8A5A34', '#6D4526'],
  kept: ['#7CC860', '#8A5A34', '#6D4526'],
  gem: ['#8BEFE6', '#3DB9B4', '#2A928F'],
  ghost: ['#4B4070', '#3A3060', '#322855'],
  ahead: ['#A08FDC', '#6F5DAE', '#5B4A96'],
} as const;
const SPOT = [38, 62, 78, 60, 34, 20] as const;
const SHOW = 7;
/** Quantas lições do curso aparecem para a frente. */
const AHEAD = 4;
/** Foi mal da última vez: ainda não ganhou o visto, mesmo que só volte amanhã. */
const shaky = (x: Topic) => stateOf(x, todayKey()) === 'due' || (x.runs.length > 0 && x.step === 0);
const NAMES: Record<(typeof COURSE_KEYS)[number], string> = { matematica: 'Matemática', fisica: 'Física', quimica: 'Química', biologia: 'Biologia', historia: 'História', geografia: 'Geografia', portugues: 'Português', ingles: 'Inglês', alemao: 'Alemão' };
/** As matérias com curso que ainda não estão na lista da pessoa. */
const missing = (known: readonly string[], language: boolean) => {
  const has = new Set(known.map(courseOf));
  return COURSE_KEYS.filter((k) => !has.has(k) && (!language || k === 'ingles' || k === 'alemao')).map((k) => NAMES[k]);
};
/** Uma lição do curso fica na matéria da pessoa, mesmo que ela tenha outro nome ("Mathe", "Deutsch"). Lição só aberta ainda não conta. */
function settle(topics: readonly Topic[], names: readonly string[]): Topic[] {
  return topics.filter((x) => !x.unit || x.runs.length).map((x) => {
    if (!x.unit) return x;
    const key = courseOf(x.subject);
    const own = names.find((n) => courseOf(n) === key);
    return own && own !== x.subject ? { ...x, subject: own } : x;
  });
}
/** "Prova de Mathe" também é a prova de Matemática. */
const examsFor = <E extends { title: string }>(exams: readonly E[], names: readonly string[]): E[] =>
  exams.map((e) => {
    const key = courseOf(e.title);
    const own = key && names.find((n) => courseOf(n) === key);
    return own ? { ...e, title: `${e.title} · ${own}` } : e;
  });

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
  const [listing, setListing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [course, setCourse] = useState<{ key: string; course: Course | null } | null>(null);
  const [mixed, setMixed] = useState<Miss[]>([]);
  const [ai, setAi] = useState<boolean | null>(null);
  useEffect(() => void tutorReady().then(setAi), []);

  const names = [...new Set([...(known ?? []), ...(topics ?? []).filter((x) => !x.unit).map((x) => x.subject)])];
  const all = [...(known ?? []), ...missing(names, !!only)];
  const mine = settle(topics ?? [], all).filter((x) => !only || languageOf(x.subject));
  const list = subjectsOf(mine, today, examsFor(exams ?? [], all), all);
  const subject = list.find((s) => picked && (plain(s.name) === plain(picked) || (courseOf(s.name) && courseOf(s.name) === courseOf(picked)))) ?? list[0];
  const key = subject ? courseOf(subject.name) : null;
  useEffect(() => {
    if (!key) return;
    let on = true;
    loadCourse(key).then(
      (c) => on && setCourse({ key, course: c }),
      () => on && setCourse({ key, course: null }),
    );
    return () => {
      on = false;
    };
  }, [key]);
  const c = key && course?.key === key ? course.course : null;
  const started = !!subject?.topics.some((x) => x.unit);
  // As próximas do curso entram no caminho depois do que já foi visto.
  const ahead = c && subject ? c.units.filter((u) => !subject.topics.some((x) => x.unit === u.id)) : [];
  const next = subject ? nextUp(subject, c, today) : null;
  const virtual = (u: Unit) => unitTopic(u, subject!.name, today);
  const topic = subject?.topics.find((x) => x.id === chosen) ?? (chosen && ahead.find((u) => unitId(u) === chosen) ? virtual(ahead.find((u) => unitId(u) === chosen)!) : null) ?? next ?? subject?.topics.at(-1) ?? null;
  const unit = topic?.unit ? c?.units.find((u) => u.id === topic.unit) : undefined;

  /** Um ou dois erros que esperam hoje entram no meio da lição da mesma matéria. */
  const play = async (x: Topic) => {
    const same = (await loadMisses()).filter((m) => plain(m.subject) === plain(x.subject) || (courseOf(m.subject) !== null && courseOf(m.subject) === courseOf(x.subject)));
    setMixed(missesFor(same, today, !!subject?.exam).slice(0, 2));
    setPlaying(x);
  };
  const start = async (x: Topic) => {
    // O que já estava guardado desta lição (perguntas tiradas, erros) continua valendo.
    if (x.unit) return play((await getTopic(x.id)) ?? x);
    const own = x.lesson?.by === 'own';
    if (x.lesson && !(own && ai)) return play(x);
    if (!ai) return setTelling(x);
    setBusy(true);
    try {
      const l = await teach(x, settings.locale);
      if (l) return play((await setLesson(x.id, l))!);
      toast.show(t('study.aiBad'), 'error');
    } catch {
      toast.show(t('study.aiOff'), 'error');
    } finally {
      setBusy(false);
    }
    if (x.lesson) void play(x);
    else setTelling(x);
  };
  // "Fazer a lição" tocado no Hoje abre direto aqui.
  const wanted = params.get('lesson');
  useEffect(() => {
    if (!wanted || ai === null || !topics) return;
    if (wanted.startsWith('u-')) {
      // Lição do curso: espera a matéria carregar.
      const u = c?.units.find((x) => unitId(x) === wanted);
      if (!u) return;
      setParams({}, { replace: true });
      setPicked(subject!.name);
      setChosen(wanted);
      return void start({ ...virtual(u), ...subject!.topics.find((x) => x.unit === u.id) });
    }
    setParams({}, { replace: true });
    void getTopic(wanted).then((x) => {
      if (!x) return;
      setPicked(x.subject);
      setChosen(x.id);
      void start(x);
    });
    // Uma vez só, quando a página abre com o pedido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, ai, c, !topics]);
  const lesson = useMemo((): { explain: string[]; example: string; asks: TheoryAsk[] } | null => {
    if (!playing) return null;
    const u = playing.unit ? c?.units.find((x) => x.id === playing.unit) : null;
    if (playing.unit ? !u : !playing.lesson) return null;
    // Foi mal da última vez, ou acertou só no teste: a explicação volta.
    const teachIt = u ? !playing.runs.length || playing.step === 0 : !playing.runs.length;
    const asks: TheoryAsk[] = u ? unitAsks(u, playing, { voice: canSpeak() }) : queueFor(playing);
    const again = mixed.map((m) => missAsk(m, t('miss.solve')));
    return { explain: teachIt ? (u?.explain ?? playing.lesson!.explain) : [], example: teachIt ? (u?.example ?? playing.lesson!.example) : '', asks: [...asks.slice(0, 3), ...again, ...asks.slice(3)] };
    // As perguntas não podem mudar no meio da lição.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);
  if (!topics || !known || !exams) return null;

  const days = studyStreak(topics, today);
  // Escolheu uma lição lá da frente: o caminho mostra as vizinhas dela.
  const skip = Math.max(0, Math.min(ahead.findIndex((u) => unitId(u) === topic?.id), ahead.length - AHEAD));
  const front = ahead.slice(skip, skip + AHEAD);
  const old = subject?.topics ?? [];
  const seen = front.length ? old.slice(-(SHOW - front.length)) : old.slice(-SHOW);
  // O que venceu lá atrás não pode ficar escondido quando é a vez dele.
  const shown = topic && old.some((x) => x.id === topic.id) && !seen.some((x) => x.id === topic.id) ? [topic, ...seen.slice(1)] : seen;
  const ghosts = front.length ? 0 : Math.max(1, 3 - shown.length);
  const rows = [...shown.map((x): { x: Topic | null } => ({ x })), ...front.map((u) => ({ x: virtual(u) })), ...Array.from({ length: ghosts }, () => ({ x: null }))].reverse();
  const from = old.length - shown.length + skip;
  const words = { what: (x: string) => t('study.what', { x }), fill: t('study.fill'), explain: (x: string) => t('study.explain', { x }), example: (x: string) => t('study.giveExample', { x }) };
  const state = topic && stateOf(topic, today);

  return (
    <>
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
          {[subject?.exam && (diffDays(subject.exam.date, today) === 0 ? t('study.examToday') : t('study.exam', { count: diffDays(subject.exam.date, today) })), days > 1 && t('study.streak', { count: days })].filter(Boolean).join(' · ') || (c ? t('study.course', { done: doneUnits(c, subject!.topics), total: c.units.length }) : subject?.topics.length ? t('study.count', { count: subject.topics.length }) : t('study.none'))}
        </p>
      </div>

      <ol aria-label={t('study.path')} className="relative mx-auto mt-3 max-w-sm" style={{ height: rows.length * 56 + 70 }}>
        {rows.map(({ x }, i) => {
          const n = rows.length - 1 - i;
          const later = !!x?.unit && !x.runs.length && x.id !== next?.id;
          const look = !x ? BLOCK.ghost : later ? BLOCK.ahead : stateOf(x, today) === 'new' ? BLOCK.new : shaky(x) ? BLOCK.due : x.step >= 4 ? BLOCK.gem : BLOCK.kept;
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
                <button type="button" aria-pressed={!!on} aria-label={`${x.title}. ${later ? t('study.ahead') : t(`study.state.${stateOf(x, today)}`)}`} onClick={() => setChosen(x.id)} className="relative block active:scale-95">
                  {cube}
                  <span className="absolute inset-x-0 top-[0.7rem] flex justify-center">
                    {later ? <span className="font-display text-lg font-bold leading-6 text-[#2B1D57]">{c!.units.findIndex((u) => u.id === x.unit) + 1}</span> : stateOf(x, today) === 'new' ? <Star className="h-6 w-6 fill-[#6B4700] text-[#6B4700]" aria-hidden /> : shaky(x) ? <RotateCw className="h-6 w-6 text-[#2F3A0A]" strokeWidth={3} aria-hidden /> : <Check className="h-6 w-6 text-[#123B12]" strokeWidth={4} aria-hidden />}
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
                {unit && <p className="text-sm font-semibold text-[#5A5470]">{t('study.lesson', { n: c!.units.indexOf(unit) + 1 })} · {t(`study.level.${unit.level as 9 | 1 | 2}`)}</p>}
                <h3 className="font-display text-xl font-bold leading-tight">{topic.title}</h3>
                <p className="mt-0.5 leading-snug text-[#5A5470]">
                  {state === 'new' && topic.unit ? t('study.unitNew') : state === 'new' ? t(topic.hard ? 'study.hardNext' : 'study.newNext') : state === 'due' ? (topic.wrong.length ? t('study.dueWrong', { count: topic.wrong.length }) : t('study.dueNext')) : topic.step < 1 ? t('study.keptSoon') : t('study.keptUntil', { date: formatDateKey(topic.due, settings.locale) })}
                </p>
              </div>
              {!topic.unit && <button
                type="button"
                aria-label={t('study.remove', { x: topic.title })}
                onClick={() => void removeTopic(topic.id).then(() => toast.show(t('study.removed'), 'success', { label: t('notes.undo'), run: () => void restoreTopic(topic.id) }))}
                className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#6A6480] active:scale-90"
              >
                <Trash2 className="h-5 w-5" aria-hidden />
              </button>}
            </div>
            <button type="button" disabled={busy} onClick={() => void start(topic)} className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#6A35D4] text-lg font-bold text-white transition active:scale-[0.98] disabled:opacity-80">
              {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Play className="h-5 w-5 fill-current" aria-hidden />}
              <span aria-live="polite">{t(busy ? 'study.building' : state === 'new' ? 'study.start' : state === 'due' ? 'study.review' : 'study.anyway')}</span>
            </button>
          </>
        ) : (
          <p className="leading-snug text-[#5A5470]">{t(key && course?.key === key && !c ? 'study.loadFail' : 'study.empty')}</p>
        )}
        {c && !started && (
          <button type="button" onClick={() => setTesting(true)} className="mt-2 flex h-14 w-full items-center justify-center rounded-2xl bg-[#EDE7FB] text-lg font-bold text-[#4A2A9C] active:scale-[0.98]">
            {t('study.test')}
          </button>
        )}
        {c && (
          <button type="button" onClick={() => setListing(true)} className="mt-1 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl font-bold text-[#4A2A9C] active:scale-[0.98]">
            <List className="h-5 w-5" aria-hidden />
            {t('study.all')}
          </button>
        )}
        <button type="button" onClick={() => setAdding(true)} className={cn('flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl font-bold transition active:scale-[0.98]', topic ? 'text-[#4A2A9C]' : 'mt-3 h-14 bg-[#6A35D4] text-lg text-white')}>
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
      {listing && c && subject && (
        <AllLessons
          course={c}
          subject={subject}
          today={today}
          onClose={() => setListing(false)}
          onPick={(u) => {
            setChosen(unitId(u));
            setListing(false);
          }}
        />
      )}
      {testing && c && subject && (
        <Placement
          course={c}
          subject={subject.name}
          onClose={() => {
            setTesting(false);
            setChosen(null);
          }}
          onDone={async (ids, minutes) => {
            const fresh = c.units.filter((u) => ids.includes(u.id) && !subject.topics.some((x) => x.unit === u.id));
            await putTopics(fresh.map((u, i) => knownTopic(u, subject.name, today, i)));
            await saveFact({ type: 'did', date: today, title: t('study.testLine', { subject: subject.name }), icon: languageOf(subject.name) ? 'language' : 'study', at: null, approx: false, minutes, chapters: null, upTo: null }, { sleep: [0, 0], category: '', today });
          }}
        />
      )}
      {playing && lesson && (
        <LessonPlayer
          title={playing.title}
          color="#6A35D4"
          explain={lesson.explain}
          example={lesson.example}
          asks={lesson.asks}
          after={(r) => {
            const own = ownScore(r);
            const x = finished(playing, today, own.right, own.total, own.wrong);
            const n = diffDays(x.due, today);
            return n <= 1 ? t('study.backTomorrow') : n >= GAPS[4] ? t('study.backFar', { count: n }) : t('study.back', { count: n });
          }}
          onBad={(id) => void (playing.unit ? ensureTopic(playing).then(() => patchTopic(playing.id, (x) => ({ ...x, bad: [...new Set([...(x.bad ?? []), id])] }))) : patchTopic(playing.id, (x) => (x.lesson ? { ...x, lesson: { ...x.lesson, asks: x.lesson.asks.filter((a) => a.id !== id) } } : x)))}
          onDone={async (r) => {
            const own = ownScore(r);
            if (playing.unit) await ensureTopic(playing);
            await finishTopic(playing.id, today, own.right, own.total, own.wrong);
            await saveMisses(mixed, r.wrong, today);
            if (r.mine) await patchTopic(playing.id, { mine: r.mine });
            await saveFact({ type: 'did', date: today, title: t('study.didLine', { subject: playing.subject, topic: playing.title }), icon: languageOf(playing.subject) ? 'language' : 'study', at: null, approx: false, minutes: r.minutes, chapters: null, upTo: null }, { sleep: [0, 0], category: '', today });
          }}
          onClose={() => {
            setPlaying(null);
            setChosen(null);
          }}
        />
      )}
    </section>
    <Misses subjects={list.map((s) => s.name)} first={subject?.name ?? ''} only={only} auto={params.get('misses') === '1'} />
    </>
  );
  /** O erro antigo refeito no meio não muda a nota da lição. */
  function ownScore(r: { right: number; total: number; wrong: string[] }) {
    const wrong = r.wrong.filter((id) => !id.startsWith('miss:'));
    return { right: r.right - (mixed.length - (r.wrong.length - wrong.length)), total: r.total - mixed.length, wrong };
  }
}

/** Todas as lições da matéria, para ir direto ao que a aula está vendo. */
function AllLessons({ course, subject, today, onClose, onPick }: { course: Course; subject: Subject; today: DateKey; onClose: () => void; onPick: (u: Unit) => void }) {
  const { t } = useSettings();
  const exam = subject.exam ? `${subject.exam.title} ${subject.exam.about ?? ''}` : '';
  return (
    <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t('study.all')}>
      {[...new Set(course.units.map((u) => u.level))].map((level) => (
        <section key={level} className="mb-5">
          <h3 className="font-display text-lg font-bold text-fg">{t(`study.level.${level as 9 | 1 | 2}`)}</h3>
          <ul className="divide-y divide-line/70">
            {course.units
              .filter((u) => u.level === level)
              .map((u) => {
                const row = subject.topics.find((x) => x.unit === u.id);
                const s = row ? (shaky(row) ? 'due' : stateOf(row, today)) : null;
                return (
                  <li key={u.id}>
                    <button type="button" onClick={() => onPick(u)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left active:opacity-70">
                      <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-bold tabular', s === 'kept' ? 'bg-[#7CC860] text-[#123B12]' : s ? 'bg-[#FFD45C] text-[#4A3300]' : 'bg-surface-3 text-fg')}>
                        {s === 'kept' ? <Check className="h-5 w-5" strokeWidth={3.5} aria-label={t('study.state.kept')} /> : s ? <RotateCw className="h-5 w-5" strokeWidth={3} aria-label={t('study.state.due')} /> : course.units.indexOf(u) + 1}
                      </span>
                      <span className="min-w-0 flex-1 font-semibold leading-snug text-fg">{u.title}</span>
                      {exam && inExam(u, exam) && <span className="shrink-0 rounded-lg bg-[#7A1E36] px-2 py-1 text-sm font-bold text-white">{t('study.inExam')}</span>}
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </Dialog>
  );
}
/** O teste do começo: o que já sabe não precisa ser visto de novo. */
function Placement({ course, subject, onClose, onDone }: { course: Course; subject: string; onClose: () => void; onDone: (units: string[], minutes: number) => Promise<void> }) {
  const { t } = useSettings();
  const [probes] = useState(() => placement(course, String(Date.now())));
  const [on, setOn] = useState(false);
  if (on)
    return (
      <LessonPlayer
        title={t('study.testTitle')}
        color="#6A35D4"
        once
        asks={probes.map((p) => p.ask)}
        after={(r) => {
          const n = knownUnits(course, probes, r.wrong).length;
          return n ? t('study.testAfter', { count: n }) : t('study.testNone');
        }}
        onDone={(r) => onDone(knownUnits(course, probes, r.wrong), r.minutes)}
        onClose={onClose}
      />
    );
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t('study.testTitle')}
      size="sm"
      footer={
        <Button size="lg" variant="primary" className="w-full" onClick={() => setOn(true)}>
          {t('study.testStart')}
        </Button>
      }
    >
      <p className="text-lg leading-snug text-fg">{t('study.testBody', { subject })}</p>
    </Dialog>
  );
}

/** Aula de idioma pede exemplo de idioma. */
const TONGUES = /^(alem|ingl|espan|mandar|franc|frances|italia|japon|chin)/i;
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
        <Field label={t('study.topicField')}>{(id) => <Input id={id} value={title} maxLength={160} placeholder={t(TONGUES.test(subject) ? 'study.topicPlaceholderLang' : 'study.topicPlaceholder')} onChange={(e) => setTitle(e.target.value)} />}</Field>
        <Field label={t('study.saidField')} optionalLabel={ai ? t('common.optional') : undefined} hint={t('study.saidHint')}>
          {(id, d) => <Textarea id={id} aria-describedby={d} value={said} rows={6} maxLength={6000} placeholder={t(TONGUES.test(subject) ? 'study.saidPlaceholderLang' : 'study.saidPlaceholder')} onChange={(e) => setSaid(e.target.value)} />}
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
export interface StudyNow {
  to: string;
  title: string;
  subject: string;
  kind: 'exam' | 'due' | 'new' | 'miss';
  count: number;
  exam: number | null;
}
/**
 * O estudo da vez, no Hoje. Prova perto passa na frente, depois o que venceu, depois os erros guardados. Quem já
 * começou um curso ganha uma lição nova por dia; quem não começou não é cobrado.
 */
export async function studyToday(today = todayKey()): Promise<StudyNow | null> {
  const [rows, exams, saved] = await Promise.all([loadTopics(), loadExams(today), loadMisses()]);
  const names = [...new Set(rows.map((x) => x.subject))];
  const subjects = subjectsOf(settle(rows, names), today, examsFor(exams, names));
  const count = subjects.reduce((n, s) => n + s.due, 0);
  const done = rows.some((x) => x.runs.some((r) => r.date === today) && !(x.known && x.runs.length === 1));
  const page = (s: string) => (languageOf(s) ? '/languages' : '/academy');
  const all: Array<{ s: Subject; topic: Topic | null }> = [];
  for (const s of subjects) {
    const key = courseOf(s.name);
    const c = key && s.topics.some((x) => x.unit) ? await loadCourse(key).catch(() => null) : null;
    all.push({ s, topic: nextUp(s, c, today) });
  }
  const pack = (x: { s: Subject; topic: Topic | null }, kind: StudyNow['kind']): StudyNow => ({ to: `${page(x.s.name)}?lesson=${x.topic!.id}&subject=${encodeURIComponent(x.s.name)}`, title: x.topic!.title, subject: x.s.name, kind, count, exam: x.s.exam ? diffDays(x.s.exam.date, today) : null });
  const isNew = (x: Topic) => !!x.unit && !x.runs.length;
  const exam = all.find((x) => x.s.exam && x.topic && !(isNew(x.topic) && x.s.topics.some((y) => y.runs.some((r) => r.date === today))));
  if (exam) return pack(exam, 'exam');
  const due = all.find((x) => x.topic && !isNew(x.topic));
  if (due) return pack(due, 'due');
  const misses = missesFor(saved, today);
  if (misses.length) return { to: `${page(misses[0]!.subject)}?misses=1`, title: '', subject: [...new Set(misses.map((m) => m.subject))].slice(0, 3).join(', '), kind: 'miss', count: misses.length, exam: null };
  // A matéria parada há mais tempo é a da vez: assim todas andam.
  const last = (s: Subject) => s.topics.flatMap((x) => x.runs.map((r) => r.date)).sort().at(-1) ?? '';
  const fresh = done ? undefined : all.filter((x) => x.topic).sort((a, b) => last(a.s).localeCompare(last(b.s)))[0];
  return fresh ? pack(fresh, 'new') : null;
}
