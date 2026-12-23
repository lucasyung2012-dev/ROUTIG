import { useRef, useState } from 'react';
import { ArrowUp, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { learnMood, removeFeel, sayDayMood, tapDayMood } from '@/data/journalRepo';
import { todayKey, type DateKey } from '@/domain/dates';
import { clock } from '@/domain/journal';
import { currentFeel, FEEL_MAX, MOODS, readMoods, type Feel, type MoodId } from '@/domain/moods';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';
import { failKey } from '@/ui/failKey';
import { useToast } from '@/ui/toast';
import { Face, Ring } from './ink';
import { Label } from './pages';

const minutesNow = () => new Date().getHours() * 60 + new Date().getMinutes();

/** Como a pessoa está: com as palavras dela, ou tocando em até duas carinhas. */
export function Mood({ date, feels, shown }: { date: DateKey; feels: Feel[]; shown: MoodId[] }) {
  const { t } = useSettings();
  const toast = useToast();
  const today = date === todayKey();
  const now = () => (today ? minutesNow() : null);
  const [text, setText] = useState('');
  /** Palavras que o app não conhece: esperam a pessoa mostrar a carinha. */
  const [ask, setAsk] = useState('');
  const [fresh, setFresh] = useState('');
  const box = useRef<HTMLInputElement>(null);
  const fail = (e: unknown) => toast.show(t(failKey(e)), 'error');
  const cur = currentFeel(feels, now());
  const on = cur?.moods ?? (feels.length ? [] : shown);

  const say = () => {
    const v = text.trim();
    if (!v) return;
    const moods = readMoods(v);
    box.current?.blur();
    // Já tocou numa carinha agora há pouco: as palavras são dela.
    if (moods.length || (cur && !cur.text)) {
      if (!moods.length && cur?.moods.length === 1) void learnMood(v, cur.moods[0]!);
      setText('');
      setAsk('');
      playSfx('added');
      void sayDayMood(date, v, moods, now()).catch(fail);
    } else setAsk(v);
  };
  const tap = (m: MoodId) => {
    playSfx('tap');
    setFresh(m);
    if (ask) {
      void learnMood(ask, m);
      void sayDayMood(date, ask, [m], now()).catch(fail);
      setAsk('');
      setText('');
    } else void tapDayMood(date, m, now()).catch(fail);
  };

  return (
    <>
      <Label>{t(today ? 'journal.feelAsk' : 'journal.moodAsk')}</Label>
      <form
        className="mt-1 flex items-center gap-2 px-4"
        onSubmit={(e) => {
          e.preventDefault();
          say();
        }}
      >
        <input
          ref={box}
          value={text}
          maxLength={FEEL_MAX}
          enterKeyHint="done"
          onChange={(e) => {
            setText(e.target.value);
            setAsk('');
          }}
          onKeyDown={(e) => e.stopPropagation()}
          aria-label={t(today ? 'journal.feelAsk' : 'journal.moodAsk')}
          placeholder={t('journal.feelHint')}
          className="jn-write h-12 min-w-0 flex-1 rounded-xl border-2 border-[var(--jline)] !bg-[var(--paper)] px-3"
        />
        {text.trim() && (
          <button type="submit" aria-label={t('journal.feelSave')} className="flex h-12 w-12 shrink-0 animate-pop items-center justify-center rounded-full bg-[var(--jpen)] text-[var(--paper)] transition active:scale-90">
            <ArrowUp className="h-6 w-6" strokeWidth={2.6} aria-hidden />
          </button>
        )}
      </form>
      <p aria-live="polite" className={cn('px-4 pt-2 text-base leading-snug', ask ? 'animate-pop text-[#c22a50] dark:text-[#ff8fa8]' : 'text-[var(--jsoft)]')}>
        {ask ? t('journal.feelTeach', { words: ask }) : t('journal.feelTap')}
      </p>
      <div role="group" aria-label={t('journal.faces')} className="grid grid-cols-5 gap-y-1 px-2 pt-1">
        {MOODS.map((m) => (
          <button key={m} type="button" aria-pressed={on.includes(m)} onClick={() => tap(m)} className="flex flex-col items-center pb-1 text-[0.95rem] leading-tight transition active:scale-90">
            <span className="relative flex h-12 w-12 items-center justify-center">
              <Face moods={[m]} className="h-10 w-10" />
              {on.includes(m) && <Ring fresh={fresh === m} />}
            </span>
            {t(`journal.moods.${m}`)}
          </button>
        ))}
      </div>
      {feels.some((f) => f.text || feels.length > 1) && (
        <ul className="mt-2 px-4">
          {feels.map((f) => (
            <li key={f.id} className="flex min-h-11 items-center gap-3 text-lg leading-snug">
              <Face moods={f.moods} className="h-8 w-8 shrink-0" />
              <span className="min-w-0 flex-1 break-words py-1">
                {f.text || f.moods.map((m) => t(`journal.moods.${m}`)).join(' + ')}
                {f.at !== null && <span className="ml-2 whitespace-nowrap text-base text-[var(--jsoft)]">{clock(f.at)}</span>}
              </span>
              <button type="button" onClick={() => void removeFeel(date, f.id).catch(fail)} aria-label={t('journal.feelRemove', { words: f.text || t(`journal.moods.${f.moods[0]!}`) })} className="-mr-3 flex h-11 w-11 shrink-0 items-center justify-center text-[var(--jsoft)]">
                <X className="h-5 w-5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
