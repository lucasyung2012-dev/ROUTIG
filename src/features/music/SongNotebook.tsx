import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { NotebookPen } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { addSongEntry, SONG_SAID, songLines, songNotes, type SongEntryKind } from '@/data/songNoteRepo';
import { todayKey } from '@/domain/dates';
import type { Song } from '@/domain/music';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { Textarea } from '@/ui/Field';
import { useToast } from '@/ui/toast';
import { wipe } from '@/ui/inFlight';

/** O caderno da música: o que travou, o que o professor falou e o que mais vier à cabeça. */
export function SongNotebook({ song }: { song: Song }) {
  const { t } = useSettings();
  const toast = useToast();
  const [kind, setKind] = useState<SongEntryKind>('stuck');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const notes = useLiveQuery(() => songNotes(song.id), [song.id]);
  if (!notes) return null;
  const lines = notes.flatMap(songLines).slice(0, 5);
  const save = async () => {
    if (busy || !text.trim()) return;
    setBusy(true);
    try {
      const undo = await addSongEntry(song, kind, text, todayKey(), t(`songNotes.${kind}`));
      wipe(setText, text);
      playSfx('added');
      toast.show(t(kind === 'stuck' ? 'songNotes.savedStuck' : 'songNotes.saved'), 'success', { label: t('today.undo'), run: () => void undo() });
    } catch {
      toast.show(t('today.failed'), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="flex flex-col gap-3" aria-labelledby="song-notes">
      <h2 id="song-notes" className="text-xl font-bold tracking-tight text-fg">
        {t('songNotes.title')}
      </h2>
      {lines.length > 0 && (
        <ul className="note-paper flex flex-col gap-3 rounded-[4px_4px_18px_4px] p-4 pl-5 shadow-soft">
          {lines.map((x, i) => {
            const [, day, who, rest] = /^(\d{2}\/\d{2}) · ([^:]+): (.*)$/s.exec(x) ?? [null, '', '', x];
            return (
              <li key={i} className="select-text leading-snug">
                {who && <span className="text-sm font-semibold text-[#A32A60]">{`${who}, ${day}`}</span>}
                <span className="font-hand block whitespace-pre-wrap text-xl leading-snug">{rest}</span>
              </li>
            );
          })}
        </ul>
      )}
      <div role="group" aria-label={t('songNotes.what')} className="grid grid-cols-3 gap-2">
        {SONG_SAID.map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={cn('min-h-11 rounded-xl px-2 text-sm font-semibold leading-tight transition active:scale-95', kind === k ? 'bg-accent text-white' : 'bg-surface-2 text-fg')}>
            {t(`songNotes.${k}`)}
          </button>
        ))}
      </div>
      <Textarea rows={2} aria-label={t(`songNotes.ph.${kind}`)} placeholder={t(`songNotes.ph.${kind}`)} value={text} maxLength={500} onChange={(e) => setText(e.target.value)} />
      {text.trim() && (
        <Button variant="primary" disabled={busy} onClick={() => void save()}>
          {t('songNotes.save')}
        </Button>
      )}
      {notes.map((n) => (
        <Link key={n.id} to={`/notes/${n.id}`} className="flex min-h-11 items-center gap-2 font-semibold text-accent">
          <NotebookPen className="h-5 w-5 shrink-0" aria-hidden />
          {t('songNotes.open', { title: n.title || t('notes.untitled') })}
        </Link>
      ))}
    </section>
  );
}
