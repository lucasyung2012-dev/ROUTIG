import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, ChevronLeft, Copy, FileText, FlaskConical, Share2 } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { loadHistory, loadWeekPlan, saveWeekPlan } from '@/data/historyRepo';
import { saveReportPrefs } from '@/data/weeklyReportRepo';
import { addDays, formatDateKey, startOfWeek, todayKey } from '@/domain/dates';
import { isOpenGoal } from '@/domain/goals';
import { buildFilm } from '@/domain/history';
import { routeOf } from '@/domain/route';
import { COMMENT_MAX, reportWeek } from '@/domain/weeklyReport';
import { useReport } from '@/features/insights/useReport';
import { reportToText } from '@/features/insights/weeklyReport';
import { Confetti } from '@/features/today/Celebrate';
import { lookFor, paint } from '@/features/today/routeLook';
import { useQuickAdd } from '@/features/quick/QuickAdd';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { Field, Textarea } from '@/ui/Field';
import { IconButton } from '@/ui/IconButton';
import { LoadingState } from '@/ui/States';
import { useToast } from '@/ui/toast';
import { cn } from '@/ui/cn';
import { dropKept, useKept } from '@/ui/useKept';
import { wipe } from '@/ui/inFlight';
import { weekFacts, weekRoom } from '@/data/planRepo';
import { saveKnown } from '@/data/knownDayRepo';
import { KnownAsk, withText, type Draft } from '@/features/plan/KnownAsk';
import { spreadWeek } from '@/domain/planDay';
import { chooseTry, factOf, weekDays } from '@/domain/weekTry';
import { TryText } from './WeekTryCard';
import { Face } from '../journal/ink';

const MOODS = ['awful', 'ok', 'good', 'great'] as const;
const STEPS = 5;

/** A semana em 2 minutos: ver a semana, dizer como foi, escolher três coisas e mandar o relatório para a família. */
export function WeekPage() {
  const { t, settings } = useSettings();
  const toast = useToast();
  const navigate = useNavigate();
  const quick = useQuickAdd();
  const today = todayKey();
  // Saiu no meio: o que já foi respondido desta semana continua aqui.
  const draft = `week.${reportWeek(today).to}.`;
  const [at, setStep] = useKept(`${draft}step`, '/', () => 0);
  const [comment, setComment] = useKept(`${draft}comment`, '/', () => '');
  const [mood, setMood] = useKept<number | null>(`${draft}mood`, '/', () => null);
  const [picks, setPicks] = useKept<string[] | null>(`${draft}picks`, '/', () => null);
  const note = [mood ? t(`week.moods.m${mood as 1 | 2 | 3 | 4}`) : '', comment.trim()].filter(Boolean).join(' ');
  const report = useReport('week', 0, note || null);
  const plan = useLiveQuery(() => loadWeekPlan(), []);
  const history = useLiveQuery(() => loadHistory(), []);
  const goals = useLiveQuery(() => getDb().goals.filter((g) => !g.deletedAt && isOpenGoal(g) && !g.route?.off).toArray(), []);
  const shownWeek = report?.range.from ?? null;
  const targetWeek = report ? startOfWeek(addDays(report.range.to, 3), settings.weekStartsOn) : null;
  const facts = useLiveQuery(async () => (shownWeek ? weekFacts(shownWeek) : null), [shownWeek]);
  const room = useLiveQuery(async () => (targetWeek ? weekRoom(targetWeek, settings.weekStartsOn) : []), [targetWeek]);
  const [testing, setTesting] = useState(true);
  const [drafts, setDrafts] = useKept<Draft[]>(`${draft}drafts`, '/', () => []);
  const [told, setTold] = useKept(`${draft}told`, '/', () => '');
  const [saving, setSaving] = useState(false);
  const [closed, setClosed] = useState(false);
  const step = closed ? 4 : at;
  if (!report || !plan || !history || !goals) return <LoadingState label={t('common.loading')} lines={5} />;
  const { range, model, prefs } = report;
  // A mesma semana do relatório, de segunda a domingo.
  const shown = range.from;
  const film = buildFilm(history.filter((d) => d.date >= shown && d.date <= addDays(shown, 6)));
  const shortDay = (d: string) => formatDateKey(d, settings.locale, { day: 'numeric', month: 'long' });
  // As escolhas valem na semana que começa depois deste domingo.
  const target = startOfWeek(addDays(range.to, 3), settings.weekStartsOn);
  const chosen = picks ?? (plan.week === target ? plan.goalIds : []);
  const mine = chosen.flatMap((id) => goals.filter((g) => g.id === id));
  const spread = spreadWeek(mine.map((g) => ({ id: g.id, perWeek: Math.min(7, routeOf(g).perWeek), minutes: routeOf(g).minutes })), room ?? []);
  const was = plan.try && plan.try.week === startOfWeek(range.from, settings.weekStartsOn) ? plan.try : null;
  const did = was && facts ? factOf(was, facts) : 0;
  const tryNext = facts ? chooseTry(facts, target, chosen, was?.kind ?? null) : null;
  const text = reportToText(model, t);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  // Os compromissos entram antes de espalhar os objetivos: assim eles já contam no tempo de cada dia.
  const keep = async () => {
    setSaving(true);
    try {
      const items = withText(drafts, told, weekDays(target).find((d) => d >= today)!);
      if (items.length) {
        const undo = await saveKnown(items);
        toast.show(t('knownDay.saved'), 'success', { label: t('today.undo'), run: () => void undo().catch(() => toast.show(t('today.failed'), 'error')) });
      }
      wipe(setDrafts, drafts, []);
      wipe(setTold, told);
      setStep(3);
    } catch {
      toast.show(t('today.failed'), 'error');
    } finally {
      setSaving(false);
    }
  };
  const finish = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await saveWeekPlan({ ...plan, week: target, goalIds: chosen.filter((id) => goals.some((g) => g.id === id)), days: spread, try: testing ? tryNext : null, closed: range.to, moods: mood ? { ...plan.moods, [range.to]: mood } : plan.moods });
      if (note) await saveReportPrefs({ ...prefs, comment: note });
    } catch {
      toast.show(t('today.failed'), 'error');
      return;
    } finally {
      setSaving(false);
    }
    playSfx('streak');
    dropKept(draft);
    setClosed(true);
  };
  const sent = () => {
    if (range.to === reportWeek(today).to) void saveReportPrefs({ ...prefs, lastSentFor: range.to });
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.show(t('weeklyReport.send.copied'), 'success');
      sent();
    } catch {
      toast.show(t('weeklyReport.send.copyFailed'), 'error');
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: model.title, text });
      sent();
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) toast.show(t('weeklyReport.send.shareFailed'), 'error');
    }
  };

  const back = () => {
    if (step === 0) return navigate('/');
    if (closed) {
      // Rever depois de fechar: as respostas voltam a ficar lembradas, junto com o passo.
      setClosed(false);
      setComment(comment);
      setMood(mood);
      setPicks(picks);
    }
    setStep(step - 1);
  };

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6">
      <div className="flex items-center gap-3">
        <IconButton label={t('week.back')} icon={<ChevronLeft className="h-5 w-5" />} onClick={back} />
        <div role="progressbar" aria-label={t('week.step', { n: step + 1, total: STEPS })} aria-valuemin={1} aria-valuemax={STEPS} aria-valuenow={step + 1} className="flex flex-1 gap-1.5">
          {Array.from({ length: STEPS }, (_, i) => (
            <span key={i} className={cn('h-2 flex-1 rounded-full transition-colors duration-500', i <= step ? 'bg-brand' : 'bg-surface-3')} />
          ))}
        </div>
      </div>

      <div key={step} className="flex animate-fade-up flex-col gap-5">
        {step === 0 && (
          <>
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-fg">{t('week.title')}</h1>
              <p className="mt-1 text-muted">{t('seasons.range', { from: shortDay(shown), to: shortDay(addDays(shown, 6)) })}</p>
            </div>
            <div className="rounded-3xl on-grid bg-[#A045D8] p-6 text-center text-white">
              <p className="animate-pop text-6xl font-bold tracking-tight">{film.total}</p>
              <p className="mt-1 text-lg font-semibold">{t('week.done', { count: film.total })}</p>
              <ul className="mt-5 grid grid-cols-7 gap-1.5">
                {Array.from({ length: 7 }, (_, i) => addDays(shown, i)).map((d, i) => {
                  const n = film.perDay.get(d) ?? 0;
                  return (
                    <li key={d} className="flex flex-col items-center gap-1.5 text-xs font-medium" aria-label={`${formatDateKey(d, settings.locale, { weekday: 'long' })}: ${n}`}>
                      {formatDateKey(d, settings.locale, { weekday: 'narrow' })}
                      <span className={cn('flex h-9 w-9 animate-pop items-center justify-center rounded-full font-bold tabular', n ? 'bg-white text-[#4A22C4]' : 'bg-white/20 text-white')} style={{ animationDelay: `${150 + i * 70}ms` }}>
                        {n}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
            {film.top.length > 0 && (
              <ul className="flex flex-col gap-2">
                {film.top.slice(0, 4).map((x) => {
                  const look = lookFor(x.title, x.icon);
                  const Icon = look.icon;
                  return (
                    <li key={x.title} className="flex items-center gap-3 rounded-2xl bg-surface p-3 shadow-soft ring-1 ring-line/70">
                      <span style={paint(look)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white" aria-hidden>
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1 truncate font-semibold text-fg">{x.title}</span>
                      <span className="font-bold tabular text-fg">{x.count}×</span>
                    </li>
                  );
                })}
              </ul>
            )}
            {was && (
              <div className="flex items-center gap-4 rounded-3xl bg-surface-2 p-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-white">
                  <FlaskConical className="h-6 w-6" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="font-bold leading-tight text-fg">
                    <TryText x={was} />
                  </p>
                  <p className="text-sm text-muted">{t(did > was.was ? 'weekTry.worked' : did === was.was ? 'weekTry.same' : 'weekTry.worse', { was: was.was, now: did })}</p>
                </div>
              </div>
            )}
            <Button variant="primary" size="lg" onClick={() => setStep(1)}>
              {t('week.next')}
            </Button>
          </>
        )}
        {step === 1 && (
          <>
            <h1 className="text-3xl font-bold tracking-tight text-fg">{t('week.how')}</h1>
            <div role="radiogroup" aria-label={t('week.how')} className="grid grid-cols-4 gap-2">
              {MOODS.map((m, i) => (
                <button key={m} type="button" role="radio" aria-checked={mood === i + 1} onClick={() => setMood(i + 1)} className={cn('flex flex-col items-center gap-1 rounded-2xl py-4 text-xs font-semibold transition active:scale-90', mood === i + 1 ? 'animate-pop bg-accent/15 text-accent ring-2 ring-accent' : 'bg-surface-2 text-muted')}>
                  <Face moods={[m]} className="h-11 w-11" />
                  {t(`week.moodNames.m${(i + 1) as 1 | 2 | 3 | 4}`)}
                </button>
              ))}
            </div>
            <Field label={t('week.comment')} hint={t('week.commentHint')}>
              {(id, d) => <Textarea id={id} aria-describedby={d} rows={3} maxLength={COMMENT_MAX - 100} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t('week.commentPh')} />}
            </Field>
            <Button variant="primary" size="lg" onClick={() => setStep(2)}>
              {t('week.next')}
            </Button>
          </>
        )}
        {step === 2 && (
          <>
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-fg">{t('knownDay.title')}</h1>
              <p className="mt-1 text-muted">{t('knownDay.leadWeek')}</p>
            </div>
            <KnownAsk dates={weekDays(target).filter((d) => d >= today)} drafts={drafts} onDrafts={setDrafts} text={told} onText={setTold} />
            <Button variant="primary" size="lg" disabled={saving} onClick={() => void keep()}>
              {t('week.next')}
            </Button>
          </>
        )}
        {step === 3 && (
          <>
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-fg">{t('week.pick')}</h1>
              <p className="mt-1 text-muted">{t(goals.length ? 'week.pickHint' : 'week.noGoals')}</p>
            </div>
            <ul className="grid grid-cols-2 gap-2.5">
              {goals.map((g) => {
                const on = chosen.includes(g.id);
                const look = lookFor(g.name, routeOf(g).icon);
                const Icon = look.icon;
                return (
                  <li key={g.id}>
                    <button type="button" aria-pressed={on} disabled={!on && chosen.length >= 3} onClick={() => setPicks(on ? chosen.filter((x) => x !== g.id) : [...chosen, g.id])} style={on ? paint(look) : undefined} className={cn('flex min-h-20 w-full items-center gap-3 rounded-2xl p-3 text-left font-semibold leading-tight transition active:scale-95 disabled:opacity-45', on ? 'text-white' : 'bg-surface text-fg shadow-soft ring-1 ring-line/70')}>
                      <span style={on ? undefined : paint(look)} className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white', on && 'animate-pop bg-white/25')} aria-hidden>
                        {on ? <Check className="h-5 w-5" strokeWidth={3} /> : <Icon className="h-5 w-5" />}
                      </span>
                      <span className="line-clamp-3 min-w-0">{g.name}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {mine.length > 0 && !!room?.length && (
              <section aria-label={t('weekTry.spread')} className="rounded-3xl bg-surface-2 p-4">
                <h2 className="font-bold text-fg">{t('weekTry.spread')}</h2>
                <p className="text-sm text-muted">{t('weekTry.spreadSub')}</p>
                <ul className="mt-3 grid grid-cols-7 gap-1.5">
                  {room.map((d) => (
                    <li key={d.date} className="flex flex-col items-center gap-1.5 text-xs font-semibold text-muted" aria-label={`${formatDateKey(d.date, settings.locale, { weekday: 'long' })}: ${mine.filter((g) => spread[g.id]?.includes(d.date)).map((g) => g.name).join(', ') || t('weekTry.freeDay')}`}>
                      {formatDateKey(d.date, settings.locale, { weekday: 'narrow' })}
                      {mine.filter((g) => spread[g.id]?.includes(d.date)).map((g) => {
                        const look = lookFor(g.name, routeOf(g).icon);
                        const Icon = look.icon;
                        return (
                          <span key={g.id} style={paint(look)} className="flex h-9 w-9 animate-pop items-center justify-center rounded-xl text-white" aria-hidden>
                            <Icon className="h-4 w-4" />
                          </span>
                        );
                      })}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {tryNext && (
              <section aria-label={t('weekTry.offer')} className="rounded-3xl bg-surface-2 p-4">
                <h2 className="font-bold text-fg">{t('weekTry.offer')}</h2>
                <p className="mt-1 text-lg font-semibold leading-snug text-fg">
                  <TryText x={tryNext} />
                </p>
                <p className="text-sm text-muted">{t(`weekTry.why.${tryNext.kind}`, { n: tryNext.was, name: tryNext.name ?? '' })}</p>
                <div role="group" aria-label={t('weekTry.offer')} className="mt-3 grid grid-cols-2 gap-2">
                  {[true, false].map((v) => (
                    <button key={String(v)} type="button" aria-pressed={testing === v} onClick={() => setTesting(v)} className={cn('min-h-11 rounded-xl font-semibold transition active:scale-95', testing === v ? 'bg-accent text-white' : 'bg-surface-3 text-fg')}>
                      {t(v ? 'weekTry.yes' : 'weekTry.no')}
                    </button>
                  ))}
                </div>
              </section>
            )}
            {goals.length < 3 && <Button onClick={() => quick.open('goal')}>{t('now.goals.add')}</Button>}
            <Button variant="primary" size="lg" loading={saving} onClick={() => void finish()}>
              {t('week.finish')}
            </Button>
          </>
        )}
        {step === 4 && (
          <>
            <div className="flex flex-col items-center gap-4 pt-4 text-center">
              <span className="relative flex h-28 w-28 animate-pop items-center justify-center rounded-full bg-brand text-white">
                <Confetti count={36} reach={210} />
                <Check className="h-14 w-14" strokeWidth={3} aria-hidden />
              </span>
              <h1 className="text-3xl font-bold tracking-tight text-fg">{t('week.ready')}</h1>
              <p className="max-w-sm text-muted">{t(chosen.length ? 'week.readyBody' : 'week.readyFree')}</p>
            </div>
            <section className="flex flex-col gap-3 rounded-3xl bg-surface p-5 shadow-soft ring-1 ring-line/70">
              <h2 className="text-lg font-bold text-fg">{t('week.family')}</h2>
              <p className="text-sm text-muted">{t('week.familyHint')}</p>
              <p className="select-text max-h-56 overflow-y-auto whitespace-pre-wrap rounded-2xl bg-surface-2 px-4 py-3 text-sm text-fg">{text}</p>
              <div className="flex gap-2 [&>button]:flex-1">
                <Button variant={canShare ? 'secondary' : 'primary'} icon={<Copy className="h-4 w-4" />} onClick={() => void copy()}>
                  {t('weeklyReport.send.copy')}
                </Button>
                {canShare && (
                  <Button variant="primary" icon={<Share2 className="h-4 w-4" />} onClick={() => void share()}>
                    {t('weeklyReport.send.share')}
                  </Button>
                )}
              </div>
              <Button variant="ghost" icon={<FileText className="h-4 w-4" />} onClick={() => navigate('/insights/weekly')}>
                {t('week.options')}
              </Button>
            </section>
            <Button size="lg" onClick={() => navigate('/')}>
              {t('week.home')}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
