import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Play } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { loadGuitar, pickSkill, saveTraining, songNow } from '@/data/guitarRepo';
import type { DateKey } from '@/domain/dates';
import { isOpenGoal } from '@/domain/goals';
import { isGuitar, partAt, SKILLS, skillToday, stateOf, TOP } from '@/domain/guitarPath';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { Dialog } from '@/ui/Dialog';
import { useToast } from '@/ui/toast';

type Lv = 1 | 2 | 3 | 4;
const lv = (n: number) => Math.min(TOP, Math.max(1, n)) as Lv;

/** As cinco técnicas e em que nível cada uma está. Tocar em uma faz dela o próximo treino. */
export function GuitarPathCard({ sure = false }: { /** Já se sabe que toca violão. Sem isso, só aparece para quem tem um objetivo de violão. */ sure?: boolean }) {
  const { t } = useSettings();
  const navigate = useNavigate();
  const path = useLiveQuery(loadGuitar, []);
  const goal = useLiveQuery(async () => (await getDb().goals.filter((g) => !g.deletedAt && isOpenGoal(g) && isGuitar(g.name)).toArray()).sort((a, b) => a.name.length - b.name.length)[0] ?? null, []);
  if (!path || goal === undefined || (!sure && !goal)) return null;
  const now = skillToday(path, '');
  const s = stateOf(path, now);
  return (
    <section aria-label={t('train.title')} className="flex flex-col gap-4">
      <div className="on-grid rounded-3xl bg-[#A2305F] p-5 text-white">
        <p className="font-semibold">{t('train.next')}</p>
        <h2 className="text-2xl font-bold tracking-tight">{t('train.level', { name: t(`train.names.${now}`), n: lv(s.level) })}</h2>
        <p className="mt-2 text-lg leading-snug">{t(`train.does.${now}.l${lv(s.level)}`)}</p>
        <p className="mt-2">{t(s.level > TOP ? 'train.top' : s.clean ? 'train.once' : 'train.rule')}</p>
        {goal && (
          <button type="button" onClick={() => navigate(`/?begin=${goal.id}`)} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white text-base font-bold text-[#7A1F45] transition active:scale-[0.98]">
            <Play className="h-5 w-5 fill-current" aria-hidden />
            {t('train.start')}
          </button>
        )}
      </div>
      <ul role="radiogroup" aria-label={t('train.pick')} className="divide-y divide-line/60">
        {SKILLS.map((k) => {
          const x = stateOf(path, k);
          return (
            <li key={k}>
              <button type="button" role="radio" aria-checked={k === now} onClick={() => void pickSkill(k)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left transition active:scale-[0.99]">
                <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2', k === now ? 'border-[#A2305F] bg-[#A2305F] text-white' : 'border-line')} aria-hidden>
                  {k === now && <Check className="h-4 w-4" strokeWidth={3} />}
                </span>
                <span className="min-w-0 flex-1 font-semibold text-fg">{t(`train.names.${k}`)}</span>
                <span className="flex gap-1.5" role="img" aria-label={t('train.levelOf', { n: Math.min(TOP, x.level), total: TOP })}>
                  {Array.from({ length: TOP }, (_, i) => (
                    <i key={i} className={cn('h-3 w-6 rounded-full', i < x.level - 1 ? 'bg-[#A2305F]' : i === x.level - 1 ? 'bg-[#A2305F]/40' : 'bg-surface-3')} />
                  ))}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Durante o foco: o que fazer agora. Muda sozinho conforme o tempo anda. */
export function TrainNow({ title, minute, total }: { title: string; minute: number; total: number }) {
  const { t } = useSettings();
  const path = useLiveQuery(loadGuitar, []);
  const song = useLiveQuery(songNow, []);
  if (!path) return null;
  const k = skillToday(path, title);
  const part = partAt(minute, total);
  const text = part === 'warm' ? t('train.warm') : part === 'skill' ? t(`train.does.${k}.l${lv(stateOf(path, k).level)}`) : song ? t('train.song', { name: song }) : t('train.anySong');
  return (
    <div key={part} className="mx-auto mt-4 max-w-sm animate-fade-up rounded-2xl bg-[#0B1030]/70 px-4 py-3 text-left" aria-live="polite">
      <p className="font-bold">{part === 'skill' ? t('train.level', { name: t(`train.names.${k}`), n: lv(stateOf(path, k).level) }) : t(`train.parts.${part}`)}</p>
      <p className="leading-snug">{text}</p>
    </div>
  );
}

/** Terminou de tocar: saiu limpo? É isso que faz subir. */
export function TrainDone({ title, date, onClose }: { title: string; date: DateKey; onClose: () => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const path = useLiveQuery(loadGuitar, []);
  if (!path) return null;
  const k = skillToday(path, title);
  const answer = async (clean: boolean) => {
    if (busy) return;
    setBusy(true);
    const up = await saveTraining(k, date, clean);
    if (up) {
      playSfx('streak');
      const n = stateOf(await loadGuitar(), k).level;
      toast.show(n > TOP ? t('train.finished', { name: t(`train.names.${k}`) }) : t('train.up', { name: t(`train.names.${k}`), n }), 'success');
    }
    onClose();
  };
  return (
    <Dialog open onClose={onClose} closeLabel={t('common.close')} title={t('train.ask', { name: t(`train.names.${k}`) })} size="sm">
      <p className="text-muted">{t(`train.does.${k}.l${lv(stateOf(path, k).level)}`)}</p>
      <div className="grid grid-cols-2 gap-2 pb-4 pt-5">
        <Button size="lg" onClick={() => void answer(false)}>
          {t('train.no')}
        </Button>
        <Button size="lg" variant="primary" onClick={() => void answer(true)}>
          {t('train.yes')}
        </Button>
      </div>
    </Dialog>
  );
}
