import { OnToday } from '@/features/now/OnToday';
import { BackLink as BackTo } from '@/ui/BackLink';
import { useState, type FormEvent } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { BookOpen, PenLine, Plus, Trash2, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { editParts, patchSong, restorePractice, savePractice, softDeletePractice } from '@/data/musicRepo';
import { formatDateKey, todayKey } from '@/domain/dates';
import { newId } from '@/domain/ids';
import { emptyPracticeInput, type Instrument, type Song, type SongStatus } from '@/domain/music';
import { chordShape, partsProgress, songStats, type PartLevel, type SongPart } from '@/domain/songs';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { LoadingState } from '@/ui/States';
import { useToast } from '@/ui/toast';
import { cn } from '@/ui/cn';
import { ChordDiagram, ChordSheetView, SongDialog, VideoLink } from './musicUi';
import { SongNotebook } from './SongNotebook';
import { useMusic, type MusicData } from './useMusic';

const h2 = 'text-xl font-bold tracking-tight text-fg';
const STEPS: SongStatus[] = ['want', 'learning', 'reviewing', 'mastered'];
const pill = (on: boolean) => cn('inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-[0.95rem] font-semibold transition active:scale-95', on ? 'bg-accent text-white' : 'bg-surface-2 text-fg');

/** Uma música por dentro: em que pé está, as partes, os acordes, a cifra e as vezes em que foi tocada. */
export function SongPage() {
  const { t } = useSettings();
  const { id = '', songId = '' } = useParams();
  const data = useMusic();
  const [editing, setEditing] = useState(false);
  const [reading, setReading] = useState(false);
  if (data.loading) return <LoadingState label={t('common.loading')} lines={5} />;
  const ins = data.byId.get(id);
  const song = ins && data.songsOf(id).find((s) => s.id === songId);
  if (!ins || ins.deletedAt || !song) return <Navigate to={ins && !ins.deletedAt ? `/music/${id}` : '/music'} replace />;
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 min-[1080px]:mx-0 min-[1080px]:max-w-none">
      <div>
        <BackTo to={`/music/${ins.id}?tab=repertoire`}>{t('songPage.back', { name: ins.name })}</BackTo>
        <header className="on-grid mt-1 rounded-3xl p-5 text-white" style={{ backgroundColor: '#A32A60' }}>
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h1 className="text-balance text-2xl font-bold leading-tight">{song.name}</h1>
              {song.artist && <p className="mt-0.5">{song.artist}</p>}
            </div>
            <IconButton label={t('songPage.edit')} icon={<PenLine className="h-5 w-5" />} onClick={() => setEditing(true)} className="text-white hover:bg-white/15 hover:text-white" />
          </div>
          <Played song={song} data={data} />
          <OnToday tone="white" className="mt-2" thing={{ title: t('onToday.song', { name: song.name }), module: 'music' }} />
        </header>
      </div>

      <div className="duo flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h2 className={h2}>{t('songPage.how')}</h2>
        <div role="group" aria-label={t('songPage.how')} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {STEPS.map((s) => (
            <button key={s} type="button" aria-pressed={song.status === s} onClick={() => (playSfx(s === 'mastered' ? 'finish' : 'tap'), void patchSong(song.id, { status: s }))} className={pill(song.status === s)}>
              {t(`music.songStatuses.${s}`)}
            </button>
          ))}
        </div>
      </section>

      <SongNotebook song={song} />
      <Parts song={song} />
      <Chords song={song} ins={ins} data={data} />

      {(song.chordSheet || song.videoUrl || song.notes) && (
        <section className="flex flex-col items-start gap-3">
          <h2 className={h2}>{t('songPage.sheet')}</h2>
          {song.chordSheet && (
            <Button icon={<BookOpen className="h-5 w-5" />} onClick={() => setReading(true)}>
              {t('music.readSheet')}
            </Button>
          )}
          <VideoLink url={song.videoUrl} />
          {song.notes && <p className="select-text whitespace-pre-wrap text-fg">{song.notes}</p>}
        </section>
      )}

      <Times song={song} data={data} />
      </div>
      {editing && <SongDialog instrument={ins} song={song} onClose={() => setEditing(false)} />}
      {reading && <ChordSheetView song={song} onClose={() => setReading(false)} />}
    </div>
  );
}

function Played({ song, data }: { song: Song; data: MusicData }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const s = songStats(song.id, data.practiceOf(song.instrumentId));
  const log = async (durationMin: number) => {
    if (busy) return;
    setBusy(true);
    try {
      const p = await savePractice(null, { ...emptyPracticeInput(song.instrumentId, todayKey()), durationMin, songIds: [song.id] });
      if (song.status === 'want') await patchSong(song.id, { status: 'learning' });
      playSfx('done');
      toast.show(t('now.saved', { title: `${song.name}, ${durationMin} min` }), 'success', { label: t('today.undo'), run: () => void softDeletePractice(p.id) });
    } catch {
      toast.show(t('today.failed'), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <p className="mt-3 font-semibold">{s.last ? `${t('songPage.times', { count: s.times })}, ${t('songPage.total', { min: s.minutes })}. ${t('songPage.last', { date: formatDateKey(s.last, settings.locale) })}` : t('songPage.never')}</p>
      <p className="mt-4 text-sm font-semibold">{t('songPage.playedToday')}</p>
      <div className="mt-2 grid grid-cols-4 gap-2">
        {[10, 20, 30, 60].map((m) => (
          <button key={m} type="button" disabled={busy} onClick={() => void log(m)} className="h-12 rounded-xl bg-white font-bold text-[#211D2A] transition active:scale-95">
            {t('today.minutes', { count: m })}
          </button>
        ))}
      </div>
    </>
  );
}

/** Intro, verso, refrão: cada toque diz se a parte já sai. É daí que vem o quanto falta. */
function Parts({ song }: { song: Song }) {
  const { t } = useSettings();
  const [name, setName] = useState('');
  const toast = useToast();
  const parts = song.parts ?? [];
  const save = (change: (list: SongPart[]) => SongPart[]) => void editParts(song.id, change);
  const add = (raw: string) => {
    const n = raw.trim().slice(0, 40);
    if (!n || parts.some((p) => p.name.toLowerCase() === n.toLowerCase())) return;
    save((list) => (list.some((p) => p.name.toLowerCase() === n.toLowerCase()) ? list : [...list, { id: newId('part'), name: n, level: 0 }]));
    setName('');
  };
  const ideas = (['intro', 'verse', 'chorus', 'bridge', 'solo', 'end'] as const).map((k) => t(`songPage.ideas.${k}`)).filter((x) => !parts.some((p) => p.name.toLowerCase() === x.toLowerCase()));
  const pct = parts.some((p) => p.level) ? partsProgress(parts) : (song.progress ?? partsProgress(parts));
  return (
    <section className="flex flex-col gap-3" aria-labelledby="song-parts">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="song-parts" className={h2}>
          {t('songPage.parts')}
        </h2>
        {pct !== null && <p className="tabular text-muted">{t('songPage.ready', { pct })}</p>}
      </div>
      {!parts.length && <p className="text-muted">{t('songPage.partsHint')}</p>}
      {parts.length > 0 && (
        <ul className="flex flex-col divide-y divide-line">
          {parts.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2.5">
              <span className="min-w-24 flex-1 font-semibold text-fg">{p.name}</span>
              <span role="group" aria-label={p.name} className="flex gap-1">
                {([0, 1, 2] as PartLevel[]).map((l) => (
                  <button
                    key={l}
                    type="button"
                    aria-pressed={p.level === l}
                    onClick={() => (playSfx(l === 2 ? 'done' : 'tap'), save((list) => list.map((x) => (x.id === p.id ? { ...x, level: l } : x))))}
                    className={cn('h-11 rounded-lg px-3 text-sm font-semibold transition active:scale-95', p.level !== l ? 'bg-surface-2 text-muted' : l === 2 ? 'bg-[#0D7A5F] text-white' : l === 1 ? 'bg-[#A85B00] text-white' : 'bg-surface-3 text-fg')}
                  >
                    {t(`songPage.levels.l${l}` as 'songPage.levels.l0')}
                  </button>
                ))}
              </span>
              <IconButton label={t('songPage.removePart', { name: p.name })} icon={<X className="h-4 w-4" />} onClick={() => {
                const at = parts.findIndex((x) => x.id === p.id);
                save((list) => list.filter((x) => x.id !== p.id));
                toast.show(t('songPage.partRemoved', { name: p.name }), 'success', { label: t('notes.undo'), run: () => save((list) => (list.some((x) => x.id === p.id) ? list : [...list.slice(0, at), p, ...list.slice(at)])) });
              }} />
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {ideas.map((x) => (
          <button key={x} type="button" onClick={() => add(x)} className={cn(pill(false), 'gap-1.5')}>
            <Plus className="h-4 w-4" aria-hidden />
            {x}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          add(name);
        }}
      >
        <input value={name} maxLength={40} enterKeyHint="done" aria-label={t('songPage.otherPart')} placeholder={t('songPage.otherPart')} onChange={(e) => setName(e.target.value)} className="h-12 w-full rounded-xl bg-surface-2 px-4 text-base text-fg placeholder:text-muted" />
      </form>
    </section>
  );
}

function Chords({ song, ins, data }: { song: Song; ins: Instrument; data: MusicData }) {
  const { t } = useSettings();
  if (!song.chords.length) return null;
  const items = data.itemsOf(ins.id);
  return (
    <section className="flex flex-col gap-3">
      <h2 className={h2}>{t('songPage.chords')}</h2>
      <ul className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-6">
        {song.chords.map((c) => {
          const frets = chordShape(c, items, ins);
          return (
            <li key={c} className="flex flex-col items-center gap-1">
              <span className="font-display text-lg font-bold text-fg">{c}</span>
              {frets && <ChordDiagram frets={frets} strings={ins.strings} size={72} label={`${c}: ${frets}`} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Times({ song, data }: { song: Song; data: MusicData }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const { sessions } = songStats(song.id, data.practiceOf(song.instrumentId));
  if (!sessions.length) return null;
  return (
    <section className="flex flex-col gap-1">
      <h2 className={h2}>{t('songPage.history')}</h2>
      <ul className="flex flex-col divide-y divide-line">
        {sessions.slice(0, 10).map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block text-fg first-letter:uppercase">{formatDateKey(p.date, settings.locale, { weekday: 'long', day: 'numeric', month: 'short' })}</span>
              {(p.practiced || p.notes) && <span className="block text-sm text-muted">{p.practiced || p.notes}</span>}
            </span>
            <span className="tabular text-muted">{p.durationMin} min</span>
            <IconButton label={t('music.removePractice')} icon={<Trash2 className="h-4 w-4" />} onClick={() => void softDeletePractice(p.id).then(() => toast.show(t('music.practiceRemoved'), 'success', { label: t('today.undo'), run: () => void restorePractice(p.id) }))} />
          </li>
        ))}
      </ul>
    </section>
  );
}
