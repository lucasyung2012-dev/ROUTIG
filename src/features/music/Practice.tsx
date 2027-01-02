import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, ExternalLink, Mic, Minus, Play, Plus, Square } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { endPractice, ensureGuitar, loadSongNow, loadTheory, openSongs, saveTheory } from '@/data/guitarRepo';
import { createSong, patchSong } from '@/data/musicRepo';
import { diffDays, formatDateKey, todayKey, type DateKey } from '@/domain/dates';
import { isOpenGoal } from '@/domain/goals';
import { lastTip } from '@/data/songNoteRepo';
import { halfDone, isGuitar, partAt, songToday } from '@/domain/guitarPath';
import { emptySongInput, type Song } from '@/domain/music';
import { parseSong } from '@/domain/songs';
import { FIRST_BPM, INTERVAL_EN, INTERVAL_PT, nextBpm, THEORY_SKILLS, theoryRound, type TheoryAsk, type TheorySkill } from '@/domain/theory';
import { ListenRow, RhythmCheck, SongRun, Tuner } from './Listen';
import { useFocus } from '@/features/focus/FocusProvider';
import { LessonPlayer } from '@/features/study/LessonPlayer';
import { Metronome, youtubeSearch } from '@/services/notes';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { Dialog } from '@/ui/Dialog';
import { Input } from '@/ui/Field';
import { useLock, wipe } from '@/ui/inFlight';

/** Quanto da música já sai: as partes marcadas ou, sem partes, o andamento dito. */
const share = (s: Song) => (s.status === 'mastered' ? 1 : s.parts?.length ? s.parts.reduce((n, p) => n + p.level, 0) / (s.parts.length * 2) : (s.progress ?? 0) / 100);
const WAVE = [5, 9, 14, 8, 12, 16, 7, 11] as const;
function Wave({ part }: { part: number }) {
  const on = Math.round(part * WAVE.length);
  return (
    <span className="flex h-9 shrink-0 items-center gap-1" aria-hidden>
      {WAVE.map((h, i) => (
        <i key={i} className={cn('w-1.5 rounded-full', i < on ? 'bg-[#E9588F]' : 'bg-surface-3')} style={{ height: h * 2 }} />
      ))}
    </span>
  );
}
/** A pauta com o trecho que travou em amarelo. */
function Staff({ hot }: { hot: boolean }) {
  const notes = [78, 60, 40, 49, 32, 60, 68, 40];
  return (
    <svg viewBox="0 0 320 100" className="mt-3 h-24 w-full" preserveAspectRatio="none" aria-hidden>
      {[22, 38, 54, 70, 86].map((y) => (
        <path key={y} d={`M0 ${y}H320`} stroke="#fff" strokeOpacity=".45" strokeWidth="1.4" />
      ))}
      {notes.map((y, i) => {
        const x = 22 + i * 39;
        const c = hot && i > 1 && i < 5 ? '#FFD45C' : '#fff';
        return (
          <g key={i} fill={c} stroke={c}>
            <ellipse cx={x} cy={y} rx="7.5" ry="5.5" transform={`rotate(-18 ${x} ${y})`} />
            <path d={`M${x + 6.5} ${y - 2}v-32`} strokeWidth="2.6" fill="none" />
          </g>
        );
      })}
    </svg>
  );
}

/** O violão de hoje: a música da aula ou a que travou, as que ficaram pela metade, ritmo, teoria e ouvido. */
export function PracticeHome() {
  const { t, settings } = useSettings();
  const [, lock] = useLock();
  const navigate = useNavigate();
  const focus = useFocus();
  const today = todayKey();
  const songs = useLiveQuery(openSongs, []);
  const log = useLiveQuery(loadTheory, []);
  const goal = useLiveQuery(async () => (await getDb().goals.filter((g) => !g.deletedAt && isOpenGoal(g) && isGuitar(g.name)).toArray()).sort((a, b) => a.name.length - b.name.length)[0] ?? null, []);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [round, setRound] = useState<{ skill: TheorySkill; asks: TheoryAsk[] } | null>(null);
  const [ear, setEar] = useState<'tuner' | 'song' | null>(null);
  const now = songToday(songs ?? []);
  const tip = useLiveQuery(async () => (now ? lastTip(now.id, t('songNotes.teacher')) : null), [now?.id, t]);
  if (!songs || !log || goal === undefined) return null;
  const rest = halfDone(songs, now?.id);
  const asked = now?.askedOn && diffDays(today, now.askedOn) <= 14 ? now.askedOn : null;
  const begin = () => {
    if (goal) return navigate(`/?begin=${goal.id}`);
    focus.start({ mode: 'custom', kind: 'music', taskId: null, ref: null, environment: 'nature', sound: 'none', customMin: 25 });
    navigate('/focus');
  };
  const add = lock(async () => {
    if (!name.trim()) return;
    const q = parseSong(name) ?? { name: name.trim() };
    const s = await createSong({ ...emptySongInput((await ensureGuitar()).id), ...q, status: 'learning' });
    await patchSong(s.id, { pickedOn: today });
    wipe(setName, name);
    setAdding(false);
  });
  const train = (skill: TheorySkill) =>
    setRound({
      skill,
      asks: theoryRound(skill, log[skill]?.level ?? 1, {
        field: (key, degree) => t('practice.askField', { key, degree }),
        fieldWhy: (key, list) => t('practice.fieldWhy', { key, list }),
        notes: (chord) => t('practice.askNotes', { chord }),
        which: (a, b) => `${a} ${b}`,
        what: (chord, note) => t('practice.askWhat', { chord, note }),
        major: t('practice.major'),
        minor: t('practice.minor'),
        interval: settings.locale === 'en' ? INTERVAL_EN : INTERVAL_PT,
        up: (interval, semis) => t('practice.semis', { interval, count: semis }),
        play: { note: (note) => t('listen.askNote', { note }), from: (interval, note) => t('listen.askFrom', { interval: interval.toLowerCase(), note }), chord: (chord) => t('listen.askChord', { chord }), find: t('listen.askFind') },
      }),
    });
  return (
    <section aria-label={t('practice.title')} className="flex flex-col gap-6">
      <div className="rounded-[2rem] bg-[#A32A60] p-5 text-white">
        <p className="font-semibold text-white/90">{now?.stuck ? t('practice.fromStuck') : asked ? t('practice.asked', { date: formatDateKey(asked, settings.locale) }) : t('practice.today')}</p>
        <h2 className="font-display text-3xl font-bold leading-tight">{now ? (
            <Link to={`/music/${now.instrumentId}/songs/${now.id}`} className="flex min-h-11 items-center gap-1.5">
              {now.name}
              <ChevronRight className="h-7 w-7 shrink-0 text-white/80" aria-hidden />
            </Link>
          ) : (
            t('practice.noSong')
          )}
        </h2>
        {now?.stuck?.part && <p className="mt-0.5 text-lg font-semibold text-[#FFD45C]">{now.stuck.part}</p>}
        {tip && now && (
          <Link to={`/music/${now.instrumentId}/songs/${now.id}`} className="mt-2 block rounded-2xl bg-black/20 px-3.5 py-2.5 leading-snug">
            <span className="block text-sm font-semibold text-white/85">{t('songNotes.teacher')}</span>
            <span className="line-clamp-3">{tip}</span>
          </Link>
        )}
        <Staff hot={!!now?.stuck} />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={begin} className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-white text-lg font-bold text-[#7A1F45] transition active:scale-[0.98]">
            <Play className="h-5 w-5 fill-current" aria-hidden />
            {t('practice.play')}
          </button>
          <a href={youtubeSearch([now?.stuck?.part, now?.name, t('practice.guitarWord')].filter(Boolean).join(' '))} target="_blank" rel="noreferrer" className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-black/25 text-lg font-bold transition active:scale-[0.98]">
            <ExternalLink className="h-5 w-5" aria-hidden />
            {t('practice.video')}
          </a>
        </div>
      </div>

      <ListenRow onTune={() => setEar('tuner')} onSong={now ? () => setEar('song') : null} />
      {ear === 'tuner' && <Tuner onClose={() => setEar(null)} />}
      {ear === 'song' && now && <SongRun song={now} onClose={() => setEar(null)} />}

      <Beat key={now?.id ?? 'none'} song={now} />

      <div>
        <h2 className="font-display text-xl font-bold text-fg">{t('practice.half')}</h2>
        {rest.length ? (
          <ul className="divide-y divide-line/70">
            {rest.slice(0, 8).map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-2">
                <Link to={`/music/${s.instrumentId}/songs/${s.id}`} className="min-w-0 flex-1 py-1">
                  <span className="block truncate text-lg font-semibold text-fg">{s.name}</span>
                  <span className="block truncate text-sm text-muted">{s.stuck?.part ? t('practice.stoppedAt', { part: s.stuck.part }) : t('practice.stopped', { count: Math.max(1, diffDays(today, s.updatedAt.slice(0, 10))) })}</span>
                </Link>
                <Wave part={share(s)} />
                <Button size="sm" onClick={() => void patchSong(s.id, { pickedOn: today })}>
                  {t('practice.pick')}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-muted">{t('practice.noHalf')}</p>
        )}
        {adding ? (
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
          >
            <Input autoFocus aria-label={t('practice.songName')} placeholder={t('practice.songName')} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
            <Button type="submit" variant="primary" disabled={!name.trim()}>
              {t('common.save')}
            </Button>
          </form>
        ) : (
          <Button className="mt-2" icon={<Plus className="h-4 w-4" aria-hidden />} onClick={() => setAdding(true)}>
            {t('practice.addSong')}
          </Button>
        )}
      </div>

      <div>
        <h2 className="font-display text-xl font-bold text-fg">{t('practice.theory')}</h2>
        <p className="text-sm text-muted">{t('practice.theoryBody')}</p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {THEORY_SKILLS.map((k) => (
            <button key={k} type="button" onClick={() => train(k)} className="flex min-h-28 flex-col justify-between gap-2 rounded-3xl bg-surface-2 p-4 text-left transition active:scale-[0.98]">
              <Art skill={k} />
              <span>
                <span className="block font-bold leading-tight text-fg">{t(`practice.skills.${k}`)}</span>
                <span className="block text-sm text-muted">{log[k] ? (log[k].last === today ? t('practice.doneToday') : t('practice.best', { n: log[k].best })) : t('practice.never')}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
      {round && (
        <LessonPlayer
          title={t(`practice.skills.${round.skill}`)}
          color="#A32A60"
          asks={round.asks}
          after={(r) => t(r.right === 5 ? 'practice.harder' : r.right <= 1 ? 'practice.easier' : 'practice.same')}
          onDone={(r) => saveTheory(round.skill, r.right, today)}
          onClose={() => setRound(null)}
        />
      )}
    </section>
  );
}

function Art({ skill }: { skill: TheorySkill }) {
  const c = '#E9588F';
  if (skill === 'field')
    return (
      <span className="flex gap-1" aria-hidden>
        {['C', 'Dm', '?', 'F'].map((x) => (
          <span key={x} className={cn('flex h-8 min-w-8 items-center justify-center rounded-lg px-1 text-sm font-bold', x === '?' ? 'bg-[#E9588F] text-white' : 'bg-surface-3 text-fg')}>
            {x}
          </span>
        ))}
      </span>
    );
  if (skill === 'ear')
    return (
      <svg viewBox="0 0 90 36" className="h-9 w-24" aria-hidden>
        <path d="M3 18q6-16 12 0t12 0 12 0 12 0 12 0 12 0 12 0" fill="none" stroke={c} strokeWidth="4" strokeLinecap="round" />
      </svg>
    );
  if (skill === 'find' || skill === 'neck')
    return (
      <svg viewBox="0 0 90 36" className="h-9 w-24" aria-hidden>
        {[6, 14, 22, 30].map((y) => (
          <path key={y} d={`M2 ${y}H88`} stroke={c} strokeOpacity=".45" strokeWidth="2" />
        ))}
        {[24, 46, 68].map((x) => (
          <path key={x} d={`M${x} 4V32`} stroke={c} strokeOpacity=".45" strokeWidth="2" />
        ))}
        {skill === 'neck' ? [[35, 14], [57, 22], [57, 6]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="6" fill={c} />) : <circle cx="57" cy="14" r="8" fill="none" stroke={c} strokeWidth="4" />}
      </svg>
    );
  const n = skill === 'triads' ? 3 : 4;
  return (
    <svg viewBox="0 0 90 36" className="h-9 w-24" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <ellipse key={i} cx={16 + (i % 2) * 3} cy={32 - i * 8.5} rx="9" ry="4.6" fill={c} opacity={1 - i * 0.15} />
      ))}
      <path d="M36 32V4" stroke={c} strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Ritmo: começa devagar e só acelera quando sai limpo. A velocidade fica guardada na música. */
function Beat({ song }: { song: Song | null }) {
  const { t } = useSettings();
  const [bpm, setBpm] = useState(song?.bpm ?? FIRST_BPM);
  const [beat, setBeat] = useState(-1);
  const [on, setOn] = useState(false);
  const [check, setCheck] = useState(false);
  const m = useRef<Metronome | null>(null);
  useEffect(() => () => m.current?.stop(), []);
  const change = (v: number, keep = false) => {
    const x = Math.min(200, Math.max(40, v));
    setBpm(x);
    if (m.current) m.current.bpm = x;
    if (keep && song) void patchSong(song.id, { bpm: x });
  };
  const toggle = () => {
    m.current ??= new Metronome(setBeat);
    m.current.bpm = bpm;
    if (on) m.current.stop();
    else if (!m.current.start()) return;
    setOn(!on);
    setBeat(-1);
  };
  const round = 'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-surface-3 text-fg active:scale-90';
  return (
    <div className="rounded-[2rem] bg-surface-2 p-5">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-bold text-fg">{t('practice.beat')}</h2>
          <p className="text-sm leading-snug text-muted">{t('practice.beatBody')}</p>
        </div>
        <button type="button" onClick={toggle} aria-label={t(on ? 'practice.beatStop' : 'practice.beatStart')} className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#A32A60] text-white active:scale-90">
          {on ? <Square className="h-6 w-6 fill-current" aria-hidden /> : <Play className="ml-1 h-7 w-7 fill-current" aria-hidden />}
        </button>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button type="button" aria-label={t('practice.slower')} onClick={() => change(bpm - 2)} className={round}>
          <Minus className="h-5 w-5" aria-hidden />
        </button>
        <p className="flex-1 text-center font-display text-4xl font-bold tabular text-fg">
          {bpm} <span className="text-base font-semibold text-muted">bpm</span>
        </p>
        <button type="button" aria-label={t('practice.faster')} onClick={() => change(bpm + 2)} className={round}>
          <Plus className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="mt-4 grid grid-cols-4 gap-2" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <i key={i} className={cn('h-3 rounded-full transition-colors duration-75', beat === i && on ? (i ? 'bg-[#E9588F]' : 'bg-[#FFD45C]') : 'bg-surface-3')} />
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button onClick={() => change(nextBpm(bpm, false), true)}>{t('practice.dirty')}</Button>
        <Button onClick={() => change(nextBpm(bpm, true), true)}>{t('practice.clean')}</Button>
      </div>
      <Button
        className="mt-2 w-full"
        icon={<Mic className="h-5 w-5" aria-hidden />}
        onClick={() => {
          if (on) toggle();
          setCheck(true);
        }}
      >
        {t('listen.rhythm')}
      </Button>
      {check && <RhythmCheck bpm={bpm} onBpm={(v) => change(v, true)} onClose={() => setCheck(false)} />}
    </div>
  );
}

/** Durante o foco: o que fazer agora. Muda sozinho conforme o tempo anda. */
export function TrainNow({ minute, total }: { minute: number; total: number }) {
  const { t } = useSettings();
  const song = useLiveQuery(loadSongNow, []);
  if (song === undefined) return null;
  const part = partAt(minute, total);
  const name = song?.name ?? t('practice.yourSong');
  const text = part === 'warm' ? t('practice.warm') : part === 'spot' ? (song?.stuck?.part ? t('practice.spot', { part: song.stuck.part, name }) : t('practice.spotAny', { name })) : t('practice.whole', { name });
  return (
    <div key={part} className="mx-auto mt-4 max-w-sm animate-fade-up rounded-2xl bg-[#0B1030]/70 px-4 py-3 text-left" aria-live="polite">
      <p className="font-bold">{t(`practice.parts.${part}`)}</p>
      <p className="leading-snug">{text}</p>
    </div>
  );
}

/** Terminou de tocar: onde travou? O próximo treino começa ali. */
export function TrainDone({ date, onClose }: { date: DateKey; onClose: () => void }) {
  const { t } = useSettings();
  const [busy, setBusy] = useState(false);
  const song = useLiveQuery(loadSongNow, []);
  useEffect(() => {
    if (song === null) onClose();
  }, [song, onClose]);
  if (!song) return null;
  const spots = song.parts?.length ? song.parts.map((p) => p.name) : (['intro', 'verse', 'chorus', 'end'] as const).map((k) => t(`practice.spots.${k}`));
  const list = [...new Set([...spots, ...(['rhythm', 'change', 'barre'] as const).map((k) => t(`practice.spots.${k}`))])].slice(0, 10);
  const answer = async (part: string | null) => {
    if (busy) return;
    setBusy(true);
    await endPractice(song.id, part, date);
    onClose();
  };
  return (
    <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t('practice.ask')} size="sm">
      <p className="text-muted">{t('practice.askBody', { name: song.name })}</p>
      <div className="flex flex-wrap gap-2 pt-4">
        {list.map((p) => (
          <button key={p} type="button" disabled={busy} onClick={() => void answer(p)} className="min-h-12 rounded-2xl bg-surface-2 px-4 font-semibold text-fg active:scale-95">
            {p}
          </button>
        ))}
      </div>
      <Button size="lg" variant="primary" className="mb-4 mt-5 w-full" disabled={busy} onClick={() => void answer(null)}>
        {t('practice.fine')}
      </Button>
    </Dialog>
  );
}
