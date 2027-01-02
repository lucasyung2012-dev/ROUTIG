import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Gauge, Mic } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { endPractice } from '@/data/guitarRepo';
import { editParts, patchSong } from '@/data/musicRepo';
import { todayKey } from '@/domain/dates';
import { newId } from '@/domain/ids';
import { hearPitch, hzMidi, judgeTiming, nearString, PlayWatch, STRINGS, StrikeFinder, type Timing } from '@/domain/listen';
import type { Song } from '@/domain/music';
import { nextBpm, notePt, PITCH } from '@/domain/theory';
import { useMic, type Frame } from '@/services/mic';
import { countIn, playNotes } from '@/services/notes';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { Dialog } from '@/ui/Dialog';
import { Input } from '@/ui/Field';
import { wipe } from '@/ui/inFlight';

/** O botão que abre o microfone, com o motivo; depois de aberto, a tela que ouve. */
function Ear({ mic, children }: { mic: ReturnType<typeof useMic>; children: ReactNode }) {
  const { t } = useSettings();
  if (mic.state === 'on') return <>{children}</>;
  if (mic.state === 'denied') return <p className="rounded-2xl bg-surface-2 p-4 leading-snug text-fg">{t('listen.denied')}</p>;
  return (
    <div className="flex flex-col gap-3">
      <p className="leading-snug text-muted">{t('listen.why')}</p>
      <Button size="lg" variant="primary" className="w-full" loading={mic.state === 'asking'} icon={<Mic className="h-6 w-6" aria-hidden />} onClick={() => void mic.start()}>
        {t('listen.turnOn')}
      </Button>
    </div>
  );
}
const median = (l: readonly number[]) => [...l].sort((a, b) => a - b)[l.length >> 1] ?? 0;

/** Afinador: mostra a corda, para que lado girar e quando está boa. */
export function Tuner({ onClose }: { onClose: () => void }) {
  const { t } = useSettings();
  const [lock, setLock] = useState<number | null>(null);
  const [now, setNow] = useState<{ string: number; cents: number } | null>(null);
  const [good, setGood] = useState<ReadonlySet<number>>(new Set());
  const deaf = useRef(0);
  const recent = useRef<{ string: number; list: number[]; good: number; quiet: number }>({ string: -1, list: [], good: 0, quiet: 0 });
  const mic = useMic((f) => {
    if (performance.now() < deaf.current) return;
    const r = recent.current;
    const h = f.level > 0.004 ? hearPitch(f.view, f.rate, 60, 500) : null;
    if (!h || h.clear < 0.9) {
      // A última leitura fica na tela um pouco: dá tempo de olhar.
      if (++r.quiet > 60) setNow(null);
      return;
    }
    r.quiet = 0;
    const string = lock ?? nearString(h.midi);
    const cents = Math.round((hzMidi(h.hz) - STRINGS[string]!) * 100);
    if (r.string !== string) recent.current = { string, list: [cents], good: 0, quiet: 0 };
    else {
      r.list = [...r.list, cents].slice(-5);
      const c = median(r.list);
      r.good = Math.abs(c) <= 5 ? r.good + 1 : 0;
      if (r.good === 10) {
        playSfx('done');
        setGood((g) => new Set([...g, string]));
      }
      setNow({ string, cents: c });
    }
  });
  const at = now?.cents ?? 0;
  const side = !now ? 'idle' : Math.abs(at) <= 5 ? 'good' : at < 0 ? 'low' : 'high';
  const names = STRINGS.map((m) => notePt(PITCH[m % 12]!));
  const color = side === 'good' ? '#58B947' : side === 'idle' ? '#8A8496' : '#E9588F';
  return (
    <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t('listen.tuner')} size="sm">
      <Ear mic={mic}>
        <div className="flex flex-col items-center pb-2">
          <svg viewBox="0 0 280 150" className="w-full max-w-xs" aria-hidden>
            <path d="M24 136A116 116 0 0 1 256 136" fill="none" stroke="currentColor" strokeOpacity=".15" strokeWidth="16" strokeLinecap="round" />
            <path d="M128 21.500A116 116 0 0 1 152 21.500" fill="none" stroke="#58B947" strokeWidth="16" />
            <g style={{ transform: `rotate(${Math.max(-50, Math.min(50, at)) * 1.6}deg)`, transformOrigin: '140px 136px', transition: 'transform 120ms linear' }}>
              <path d="M140 136V38" stroke={color} strokeWidth="7" strokeLinecap="round" />
            </g>
            <circle cx="140" cy="136" r="12" fill={color} />
          </svg>
          <p className="mt-2 font-display text-5xl font-bold text-fg">{now ? names[now.string] : '–'}</p>
          <p role="status" className="mt-1 min-h-14 text-center text-lg font-semibold leading-snug text-fg">
            {t(`listen.tune.${side}`)}
          </p>
        </div>
        <div className="grid grid-cols-6 gap-2">
          {STRINGS.map((m, i) => (
            <button
              key={m}
              type="button"
              aria-pressed={lock === i}
              aria-label={t('listen.string', { n: 6 - i, note: names[i]! })}
              onClick={() => {
                setLock(lock === i ? null : i);
                recent.current = { string: -1, list: [], good: 0, quiet: 0 };
                setNow(null);
                if (lock === i) return;
                playNotes([m]);
                deaf.current = performance.now() + 1600;
              }}
              className={cn('flex h-16 flex-col items-center justify-center rounded-2xl font-bold active:scale-95', lock === i ? 'bg-[#A32A60] text-white' : 'bg-surface-2 text-fg')}
            >
              {good.has(i) ? <Check className={cn('h-5 w-5', lock === i ? 'text-white' : 'text-[#2E8B3D]')} strokeWidth={3.5} aria-hidden /> : <span className="text-sm font-semibold opacity-80">{6 - i}ª</span>}
              {names[i]}
            </button>
          ))}
        </div>
        <p className="mb-3 mt-3 text-center text-sm leading-snug text-muted">{t(good.size === 6 ? 'listen.allTuned' : 'listen.tapString')}</p>
      </Ear>
    </Dialog>
  );
}

const BEATS = 16;
/** Uma nota por batida: mostra onde adiantou, onde atrasou e se o andamento correu. */
export function RhythmCheck({ bpm, onBpm, onClose }: { bpm: number; onBpm: (v: number) => void; onClose: () => void }) {
  const { t } = useSettings();
  const [phase, setPhase] = useState<'ready' | 'count' | 'play' | 'done'>('ready');
  const [beat, setBeat] = useState(-1);
  const [out, setOut] = useState<Timing | null>(null);
  const run = useRef<{ start: number; hits: number[]; find: StrikeFinder; bpm: number } | null>(null);
  const mic = useMic((f: Frame) => {
    const r = run.current;
    if (!r) return;
    r.hits.push(...r.find.push(f.fresh, f.t0));
    const k = Math.floor(((f.now - r.start) * r.bpm) / 60);
    setBeat(k);
    if (k >= 0) setPhase('play');
    if (f.now > r.start + (BEATS * 60) / r.bpm + 0.25) {
      run.current = null;
      setOut(judgeTiming(r.hits.filter((h) => h > r.start - 0.3 * (60 / r.bpm)), r.start, r.bpm, BEATS));
      setPhase('done');
      setBeat(-1);
    }
  });
  const go = () => {
    const c = countIn(bpm);
    if (!c) return;
    run.current = { start: c.start, hits: [], find: new StrikeFinder(c.ctx.sampleRate), bpm };
    setOut(null);
    setPhase('count');
  };
  const again = (v: number) => {
    onBpm(v);
    setPhase('ready');
    setOut(null);
  };
  const busy = phase === 'count' || phase === 'play';
  const faster = nextBpm(bpm, true);
  const slower = nextBpm(bpm, false);
  return (
    <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t('listen.rhythm')} size="sm">
      <Ear mic={mic}>
        <p className="leading-snug text-muted">{t(phase === 'done' ? `listen.verdict.${out!.verdict}` : busy ? 'listen.onlyLight' : 'listen.rhythmBody', { from: bpm, to: out?.bpm ?? bpm, hits: out?.hits ?? 0, total: BEATS })}</p>
        {out && phase === 'done' ? (
          <>
            <svg viewBox="0 0 320 132" className="mt-4 w-full" role="img" aria-label={t('listen.chart')}>
              <path d="M0 66H320" stroke="currentColor" strokeOpacity=".3" strokeWidth="2" />
              {out.each.map((ms, i) => {
                const x = 6 + i * 19.6;
                if (ms === null) return <circle key={i} cx={x + 6} cy={66} r="4" fill="none" stroke="currentColor" strokeOpacity=".5" strokeWidth="2" />;
                const h = Math.max(4, Math.min(56, (Math.abs(ms) / 150) * 56));
                return <rect key={i} x={x} y={ms < 0 ? 66 - h : 66} width="12" height={h} rx="4" fill={Math.abs(ms) <= 35 ? '#58B947' : ms < 0 ? '#F0A53A' : '#E9588F'} />;
              })}
            </svg>
            <div className="mt-1 flex justify-between text-sm text-muted">
              <span>{t('listen.early')}</span>
              <span>{t('listen.late')}</span>
            </div>
          </>
        ) : (
          <div className="mt-5 grid grid-cols-4 gap-3" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <i key={i} className={cn('h-20 rounded-2xl', busy && ((beat % 4) + 4) % 4 === i ? (phase === 'count' ? 'bg-[#FFD45C]' : 'bg-[#E9588F]') : 'bg-surface-3')} />
            ))}
          </div>
        )}
        <p className="mt-4 text-center font-display text-3xl font-bold tabular text-fg">
          {bpm} <span className="text-base font-semibold text-muted">bpm</span>
        </p>
        <div className="mb-3 mt-4 flex flex-col gap-2">
          {phase === 'done' && out!.verdict === 'steady' && faster !== bpm && (
            <Button size="lg" variant="primary" onClick={() => again(faster)}>
              {t('listen.goFaster', { n: faster })}
            </Button>
          )}
          {phase === 'done' && (out!.verdict === 'loose' || out!.verdict === 'dragged' || out!.verdict === 'rushed') && slower !== bpm && (
            <Button size="lg" variant="primary" onClick={() => again(slower)}>
              {t('listen.goSlower', { n: slower })}
            </Button>
          )}
          <Button size="lg" variant={phase === 'ready' ? 'primary' : undefined} disabled={busy} onClick={go}>
            {t(busy ? 'listen.playing' : phase === 'done' ? 'listen.repeat' : 'listen.startRhythm')}
          </Button>
        </div>
      </Ear>
    </Dialog>
  );
}

const CLEAN = 3;
/** Toque a música: quando parar, diga onde. A parte que mais trava vira treino, até sair limpa três vezes. */
export function SongRun({ song, onClose }: { song: Song; onClose: () => void }) {
  const { t } = useSettings();
  const today = todayKey();
  const [part, setPart] = useState<string | null>(null);
  const [clean, setClean] = useState(0);
  const [asking, setAsking] = useState<number | null>(null);
  const [level, setLevel] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [name, setName] = useState('');
  const [end, setEnd] = useState<'whole' | 'part' | null>(null);
  const watch = useRef(new PlayWatch());
  const paused = asking !== null || end !== null;
  const mic = useMic((f) => {
    setLevel(Math.min(1, f.level * 9));
    if (paused) return;
    const stop = watch.current.push(f.level, f.now);
    setPlaying(watch.current.playing);
    if (stop) setAsking(Math.round(stop.to - stop.from));
  });
  useEffect(() => {
    if (mic.state === 'on') watch.current = new PlayWatch();
  }, [mic.state]);
  const parts = song.parts ?? [];
  const stops = song.stops ?? {};
  const worst = parts.filter((p) => p.level < 2 && (stops[p.id] ?? 0) > 0).sort((a, b) => stops[b.id]! - stops[a.id]!)[0];
  const training = parts.find((p) => p.id === part);
  const resume = () => {
    watch.current = new PlayWatch();
    setAsking(null);
    setPlaying(false);
  };
  const at = async (id: string, label: string) => {
    await patchSong(song.id, { stops: { ...stops, [id]: (stops[id] ?? 0) + 1 }, stuck: { part: label, date: today } });
    resume();
  };
  const other = async () => {
    const n = name.trim().slice(0, 40);
    if (!n) return;
    const had = parts.find((p) => p.name.toLowerCase() === n.toLowerCase());
    const id = had?.id ?? newId('part');
    if (!had) await editParts(song.id, (l) => [...l, { id, name: n, level: 0 }]);
    wipe(setName, name);
    await at(id, had?.name ?? n);
  };
  const said = async (ok: boolean) => {
    const n = ok ? clean + 1 : 0;
    setClean(n);
    resume();
    if (n < CLEAN || !training) return;
    const left = { ...stops };
    delete left[training.id];
    await editParts(song.id, (l) => l.map((p) => (p.id === training.id ? { ...p, level: 2 } : p)));
    await patchSong(song.id, { stops: left, stuck: null });
    playSfx('streak');
    setEnd('part');
  };
  const ideas = (['intro', 'verse', 'chorus', 'end'] as const).map((k) => t(`practice.spots.${k}`)).filter((x) => !parts.some((p) => p.name.toLowerCase() === x.toLowerCase()));
  const chip = 'min-h-12 rounded-2xl bg-surface-2 px-4 font-semibold text-fg active:scale-95';
  return (
    <Dialog open onClose={onClose} closeLabel={t('common.close')} title={training ? training.name : song.name} size="sm">
      <Ear mic={mic}>
        {end ? (
          <div className="flex flex-col gap-3 pb-3">
            <p className="text-lg font-semibold leading-snug text-fg">{t(end === 'part' ? 'listen.partDone' : 'listen.wholeDone', { part: training?.name ?? '', name: song.name })}</p>
            {end === 'part' ? (
              <Button
                size="lg"
                variant="primary"
                onClick={() => {
                  setPart(null);
                  setClean(0);
                  setEnd(null);
                  resume();
                }}
              >
                {t('listen.joinAll')}
              </Button>
            ) : (
              <Button size="lg" variant="primary" onClick={onClose}>
                {t('study.finish')}
              </Button>
            )}
          </div>
        ) : asking !== null ? (
          training ? (
            <div className="pb-3">
              <p className="font-display text-2xl font-bold text-fg">{t('listen.wasClean')}</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Button size="lg" onClick={() => void said(false)}>
                  {t('listen.notClean')}
                </Button>
                <Button size="lg" variant="primary" onClick={() => void said(true)}>
                  {t('listen.clean')}
                </Button>
              </div>
            </div>
          ) : (
            <div className="pb-3">
              <p className="font-display text-2xl font-bold text-fg">{t('listen.where')}</p>
              <p className="text-muted">{t('listen.played', { count: asking })}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {parts.map((p) => (
                  <button key={p.id} type="button" className={chip} onClick={() => void at(p.id, p.name)}>
                    {p.name}
                  </button>
                ))}
                {!parts.length &&
                  ideas.map((x) => (
                    <button key={x} type="button" className={chip} onClick={() => { const id = newId('part'); void editParts(song.id, (l) => [...l, { id, name: x, level: 0 }]).then(() => at(id, x)); }}>
                      {x}
                    </button>
                  ))}
              </div>
              <form
                className="mt-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void other();
                }}
              >
                <Input aria-label={t('listen.other')} placeholder={t('listen.other')} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
                <Button type="submit" disabled={!name.trim()}>
                  {t('common.save')}
                </Button>
              </form>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Button size="lg" onClick={resume}>
                  {t('listen.justPause')}
                </Button>
                <Button
                  size="lg"
                  variant="primary"
                  onClick={() => {
                    void endPractice(song.id, null, today);
                    playSfx('streak');
                    setEnd('whole');
                  }}
                >
                  {t('listen.toEnd')}
                </Button>
              </div>
            </div>
          )
        ) : (
          <div className="flex flex-col items-center gap-4 pb-3">
            <div className="relative flex h-40 w-40 items-center justify-center" aria-hidden>
              <span className="absolute inset-0 rounded-full bg-[#E9588F]/25 transition-transform duration-75" style={{ transform: `scale(${0.6 + level * 0.4})` }} />
              <span className="relative flex h-24 w-24 items-center justify-center rounded-full bg-[#A32A60] text-white">
                <Mic className="h-10 w-10" />
              </span>
            </div>
            <p role="status" className="text-center text-lg font-semibold leading-snug text-fg">
              {t(playing ? 'listen.hearing' : training ? 'listen.playPart' : 'listen.playAll', { part: training?.name ?? '' })}
            </p>
            {training && (
              <div className="flex gap-2" role="img" aria-label={t('listen.cleanCount', { n: clean })}>
                {Array.from({ length: CLEAN }, (_, i) => (
                  <i key={i} className={cn('h-4 w-12 rounded-full', i < clean ? 'bg-[#58B947]' : 'bg-surface-3')} />
                ))}
              </div>
            )}
            {!training && Object.keys(stops).length > 0 && (
              <ul className="w-full">
                {parts
                  .filter((p) => stops[p.id])
                  .sort((a, b) => stops[b.id]! - stops[a.id]!)
                  .slice(0, 5)
                  .map((p) => (
                    <li key={p.id} className="flex items-center gap-3 py-1.5">
                      <span className="w-28 truncate font-semibold text-fg">{p.name}</span>
                      <span className="h-3 flex-1 overflow-hidden rounded-full bg-surface-3">
                        <i className="block h-full rounded-full bg-[#E9588F]" style={{ width: `${(stops[p.id]! / Math.max(...Object.values(stops))) * 100}%` }} />
                      </span>
                      <span className="text-sm tabular text-muted">{t('listen.stops', { count: stops[p.id]! })}</span>
                    </li>
                  ))}
              </ul>
            )}
            {worst && !training && !playing && (
              <Button size="lg" variant="primary" className="w-full" onClick={() => (setPart(worst.id), setClean(0), resume())}>
                {t('listen.trainPart', { part: worst.name })}
              </Button>
            )}
          </div>
        )}
      </Ear>
    </Dialog>
  );
}
/** Os três jeitos de o app ouvir, na tela do violão. */
export function ListenRow({ onTune, onSong }: { onTune: () => void; onSong: (() => void) | null }) {
  const { t } = useSettings();
  const box = 'flex min-h-24 flex-col justify-between rounded-3xl bg-surface-2 p-4 text-left active:scale-[0.98]';
  return (
    <div>
      <h2 className="font-display text-xl font-bold text-fg">{t('listen.title')}</h2>
      <p className="text-sm leading-snug text-muted">{t('listen.body')}</p>
      <div className={cn('mt-3 grid gap-3', onSong && 'grid-cols-2')}>
        <button type="button" onClick={onTune} className={box}>
          <Gauge className="h-7 w-7 text-[#E9588F]" aria-hidden />
          <span className="font-bold leading-tight text-fg">{t('listen.tuner')}</span>
        </button>
        {onSong && (
          <button type="button" onClick={onSong} className={box}>
            <Mic className="h-7 w-7 text-[#E9588F]" aria-hidden />
            <span className="font-bold leading-tight text-fg">{t('listen.song')}</span>
          </button>
        )}
      </div>
    </div>
  );
}
