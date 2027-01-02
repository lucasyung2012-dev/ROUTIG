import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Swords } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import type { DateKey } from '@/domain/dates';
import { isBlank } from '@/domain/myYear';
import { playSfx } from '@/services/sfx';
import { useToast } from '@/ui/toast';
import { cn } from '@/ui/cn';
import { BossArt, LifeBar } from './BossArt';
import { hitBoss, useFight } from './useFight';
import './year.css';

/** No Hoje: o chefão do mês numa faixa. Sem nada montado, só convida na virada do ano. */
export function YearStrip({ today }: { today: DateKey }) {
  const { t } = useSettings();
  const toast = useToast();
  const now = useFight(today);
  const [shake, setShake] = useState(0);
  if (!now) return null;
  const { year, data } = now;
  const { boss, fight } = now.turn;
  const newYear = today.slice(5) >= '12-26' || today.slice(5) <= '01-31';
  if (isBlank(data) && !boss && !newYear) return null;
  if (!boss || !fight)
    return (
      <Link to="/my-year" className="yr relative mt-4 flex items-center gap-4 overflow-hidden rounded-3xl p-4 transition active:scale-[0.98]">
        <span className="yr-slab yr-pop text-3xl">{year}</span>
        <span className="min-w-0 text-base font-semibold leading-snug">{t(isBlank(data) ? 'myYear.invite' : 'myYear.noBoss')}</span>
      </Link>
    );
  const life = t('myYear.life', { left: fight.left, life: fight.life });
  const hit = async () => {
    const on = !fight.hitToday;
    if (on) {
      playSfx(fight.left === 1 ? 'finish' : 'done');
      setShake((n) => n + 1);
    }
    await hitBoss(now.turn.year, now.turn.month, today, on);
    if (on) toast.show(t(fight.left === 1 ? 'myYear.won' : 'myYear.hitDone', { name: boss.name, count: fight.left - 1 }), 'success');
  };
  return (
    <section aria-label={t('myYear.title', { year: now.turn.year })} className="yr relative mt-4 flex items-center gap-2 overflow-hidden rounded-3xl pr-3" style={{ background: '#c92a1f' }}>
      <span className="yr-dots" style={{ '--dot': '#a81d14', maskImage: 'linear-gradient(90deg,#000,transparent 60%)', WebkitMaskImage: 'linear-gradient(90deg,#000,transparent 60%)' } as React.CSSProperties} aria-hidden />
      <Link to="/my-year" className="relative flex min-w-0 flex-1 items-center gap-2 py-3 pl-2">
        <span key={shake} className={cn('shrink-0', shake > 0 && 'yr-hit')}>
          <BossArt id={boss.art} out={fight.won} className="h-[4.5rem] w-[5.9rem]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="yr-slab block text-[1.05rem] text-[var(--sun)]">{boss.name}</span>
          <span className="mb-1 mt-0.5 block text-sm font-semibold">{fight.won ? t('myYear.beaten') : fight.startsIn ? t(fight.startsIn === 1 ? 'myYear.startsTomorrow' : 'myYear.startsIn', { count: fight.startsIn }) : life}</span>
          <LifeBar left={fight.left} life={fight.life} thin label={life} />
        </span>
      </Link>
      {!fight.startsIn && !fight.autoToday && (!fight.won || fight.hitToday) && (
        <button type="button" aria-pressed={fight.hitToday} aria-label={t(fight.hitToday ? 'myYear.undoHit' : 'myYear.hit')} onClick={() => void hit()} className={cn('relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition active:scale-90', fight.hitToday ? 'bg-[#12463f] text-white' : 'bg-[#f4c81c] text-[#170a33]')}>
          {fight.hitToday ? <Check className="h-6 w-6" strokeWidth={3} aria-hidden /> : <Swords className="h-6 w-6" aria-hidden />}
        </button>
      )}
    </section>
  );
}
