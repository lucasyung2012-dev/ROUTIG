import { useRef, useState } from 'react';
import { ArrowUp, Check, Pencil, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { learnMood, removeFeel, putDayMood, sayDayMood } from '@/data/journalRepo';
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

/** Como a pessoa está: com as palavras dela, ou tocando nas carinhas. Só muda depois de confirmar. */
export function Mood({ date, feels, shown }: { date: DateKey; feels: Feel[]; shown: MoodId[] }) {
  const { t } = useSettings();
  const toast = useToast();
  const today = date === todayKey();
  const now = () => (today ? minutesNow() : null);
  const [text, setText] = useState('');
  /** Palavras que o app não conhece: esperam a pessoa mostrar a carinha. */
  const [ask, setAsk] = useState('');
  const [fresh, setFresh] = useState('');
  /** As carinhas escolhidas que ainda esperam o Confirmar. `id`: o humor que está sendo corrigido. */
  const [draft, setDraft] = useState<{ id: string | null; moods: MoodId[] } | null>(null);
  const [erase, setErase] = useState('');
  const faces = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const fail = (e: unknown) => toast.show(t(failKey(e)), 'error');
  const cur = currentFeel(feels, now());
  const saved = cur?.moods ?? (feels.length ? [] : shown);
  const on = draft?.moods ?? saved;
  const names = (l: readonly MoodId[]) => l.map((m) => t(`journal.moods.${m}`)).join(' + ');
  // Folha antiga, de antes das palavras: a carinha dela também dá para mudar.
  const rows: Feel[] = feels.length ? feels : shown.length ? [{ id: '', at: null, moods: shown, text: '' }] : [];

  const say = () => {
    const v = text.trim();
    if (!v) return;
    const picked = draft && !draft.id ? draft.moods : [];
    const moods = picked.length ? picked : readMoods(v);
    box.current?.blur();
    // Já tocou numa carinha agora há pouco: as palavras são dela.
    if (moods.length || (cur && !cur.text)) {
      const one = moods.length ? picked : cur!.moods;
      if (one.length === 1 && !readMoods(v).length) void learnMood(v, one[0]!);
      setText('');
      setAsk('');
      setDraft(null);
      playSfx('added');
      void sayDayMood(date, v, moods, now()).catch(fail);
    } else {
      setAsk(v);
      setDraft({ id: null, moods: [] });
    }
  };
  const tap = (m: MoodId) => {
    playSfx('tap');
    setFresh(m);
    setErase('');
    const d = draft ?? { id: cur?.id ?? null, moods: saved };
    const moods = d.moods.includes(m) ? d.moods.filter((x) => x !== m) : [...d.moods, m];
    // Voltou ao que já estava guardado: não há o que confirmar.
    if (!ask && !draft?.id && moods.length === saved.length && moods.every((x) => saved.includes(x))) return setDraft(null);
    setDraft({ ...d, moods });
  };
  const cancel = () => {
    setDraft(null);
    setAsk('');
  };
  const confirm = () => {
    if (!draft?.moods.length) return;
    playSfx('added');
    if (ask) {
      if (draft.moods.length === 1) void learnMood(ask, draft.moods[0]!);
      void sayDayMood(date, ask, draft.moods, now()).catch(fail);
      setText('');
    } else void putDayMood(date, draft.id, draft.moods, now()).catch(fail);
    cancel();
  };
  const edit = (f: Feel) => {
    playSfx('tap');
    setAsk('');
    setErase('');
    setDraft({ id: f.id || null, moods: f.moods });
    faces.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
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
      <div ref={faces} role="group" aria-label={t('journal.faces')} className="grid grid-cols-5 gap-y-1 px-2 pt-1">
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
      {draft && (
        <div className="mx-4 mt-2 animate-pop rounded-2xl border-2 border-[var(--jpen)] bg-[var(--paper)] p-3" role="group" aria-label={t('journal.feelConfirm')}>
          <p className="flex min-h-10 items-center gap-3 text-lg leading-snug" aria-live="polite">
            {draft.moods.length > 0 && <Face moods={draft.moods} className="h-10 w-10 shrink-0" />}
            <span>{draft.moods.length ? t(draft.id ? 'journal.feelTo' : 'journal.feelNew', { moods: names(draft.moods) }) : t('journal.feelPick')}</span>
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2 text-lg">
            <button type="button" onClick={cancel} className="min-h-12 rounded-xl border-2 border-[var(--jline)] transition active:scale-95">
              {t('common.cancel')}
            </button>
            <button type="button" disabled={!draft.moods.length} onClick={confirm} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--jpen)] text-[var(--paper)] transition active:scale-95 disabled:opacity-40">
              <Check className="h-5 w-5" strokeWidth={3} aria-hidden />
              {t('journal.feelOk')}
            </button>
          </div>
        </div>
      )}
      {rows.length > 0 && (
        <ul className="mt-2 px-4">
          {rows.map((f) => {
            const words = f.text || names(f.moods);
            if (f.id && erase === f.id)
              return (
                <li key={f.id} className="flex min-h-14 animate-pop flex-wrap items-center gap-2 text-lg leading-snug">
                  <span className="min-w-0 flex-1">{t('journal.feelGone', { words })}</span>
                  <button type="button" onClick={() => setErase('')} className="min-h-11 rounded-xl border-2 border-[var(--jline)] px-4 transition active:scale-95">
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErase('');
                      setDraft(null);
                      void removeFeel(date, f.id).catch(fail);
                    }}
                    className="min-h-11 rounded-xl bg-[#c22a50] px-4 text-white transition active:scale-95"
                  >
                    {t('journal.feelDrop')}
                  </button>
                </li>
              );
            return (
              <li key={f.id || 'old'} className="flex min-h-12 items-center text-lg leading-snug">
                <button type="button" onClick={() => edit(f)} aria-label={t('journal.feelEdit', { words })} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left transition active:opacity-60">
                  <Face moods={f.moods} className="h-8 w-8 shrink-0" />
                  <span className="min-w-0 flex-1 break-words py-1">
                    {words}
                    {f.at !== null && <span className="ml-2 whitespace-nowrap text-base text-[var(--jsoft)]">{clock(f.at)}</span>}
                  </span>
                  <Pencil className="h-5 w-5 shrink-0 text-[var(--jpen)]" aria-hidden />
                </button>
                {f.id && (
                  <button type="button" onClick={() => (setDraft(null), setErase(f.id))} aria-label={t('journal.feelRemove', { words })} className="-mr-3 flex h-12 w-12 shrink-0 items-center justify-center text-[var(--jsoft)]">
                    <X className="h-5 w-5" aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
