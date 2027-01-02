import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Check, ClipboardPaste, Clock, Compass, Flag, Pencil, Plus, ShieldCheck, Swords } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { changeMyYear } from '@/data/myYearRepo';
import { capitalizeFirst, formatDateKey, todayKey } from '@/domain/dates';
import { isBlank, nextStepOf, readYearText, type MyYear, type Step } from '@/domain/myYear';
import { Confetti } from '@/features/today/Celebrate';
import { lookFor } from '@/features/today/routeLook';
import { playSfx } from '@/services/sfx';
import { BackLink } from '@/ui/BackLink';
import { LoadingState } from '@/ui/States';
import { useToast } from '@/ui/toast';
import { cn } from '@/ui/cn';
import { BossArt, LifeBar } from './BossArt';
import { hitBoss, useFight } from './useFight';
import { YearForm, type Editing } from './YearForms';
import './year.css';

/** Sem desenho para aquela palavra, cada linha ganha um diferente. */
const PLAIN = lookFor('zzz', 'star').icon;
const SPARE = [Compass, Flag, Clock, ShieldCheck];
const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));

/** A estrada até dezembro: um marco por mês, e o de agora aceso. */
function Road({ at }: { at: number }) {
  const spots = [[196, 212], [150, 197], [196, 184], [246, 173], [268, 162], [236, 152], [208, 144], [222, 136.5], [246, 130], [262, 124.5], [257, 119.5], [251, 115]] as const;
  return (
    <svg viewBox="0 0 390 230" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-0 h-[14.5rem] w-full" aria-hidden>
      <circle cx={252} cy={98} r={62} fill="#f4c81c" />
      <circle cx={252} cy={98} r={76} fill="none" stroke="#f4c81c" strokeOpacity={0.25} strokeWidth={8} />
      <g fill="#a12a4f">
        <rect x={180} y={84} width={144} height={3.5} />
        <rect x={180} y={95} width={144} height={5} />
        <rect x={180} y={106} width={144} height={7} />
      </g>
      <path d="M0 126 46 100l34 18 52-34 44 34 40-12 60 14 54-36 60 38v110H0Z" fill="#5a1a6e" />
      <path d="M0 142c60-22 120-26 190-26s140 4 200 22v92H0Z" fill="#3a1573" />
      <path d="M0 176c80-26 170-30 390-22v76H0Z" fill="#24104f" />
      <path d="M104 230C96 206 150 196 190 188s78-14 76-26-54-14-54-24 36-8 40-23h5c6 14-32 16-28 24s58 8 60 24-46 24-68 34 10 14 28 33Z" fill="#c92a1f" />
      <path d="M178 230c-20-24 8-34 42-44s58-14 56-24-54-14-54-22 34-10 32-24" fill="none" stroke="#f5ead0" strokeWidth={2.4} strokeDasharray="9 8" />
      {spots.map(([x, y], i) => {
        const r = 7.5 - i * 0.45;
        return <circle key={i} cx={x} cy={y} r={i === at ? r + 3 : r} fill={i <= at ? '#f4c81c' : '#f5ead0'} stroke="#170a33" strokeWidth={2.5} />;
      })}
    </svg>
  );
}

function Band({ bg, dot, torn = true, children }: { bg: string; dot?: string; torn?: boolean; children: ReactNode }) {
  return (
    <section className={cn('relative px-6 pb-9 pt-7', torn && 'yr-torn')} style={{ background: bg }}>
      {dot && <span className="yr-dots" style={{ '--dot': dot, maskImage: 'radial-gradient(circle at 75% 30%,#000,transparent 65%)', WebkitMaskImage: 'radial-gradient(circle at 75% 30%,#000,transparent 65%)' } as CSSProperties} aria-hidden />}
      <div className="relative">{children}</div>
    </section>
  );
}

function Head({ hand, title, pop = true, drop, edit, onEdit }: { hand: string; title: string; pop?: boolean; drop?: string; edit: string; /** Sem isso, não há lápis: é o chefão do ano que está acabando. */ onEdit?: () => void }) {
  return (
    <div className="flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <p className="yr-hand text-[1.7rem]">{hand}</p>
        <h2 className={cn('yr-slab mt-0.5 break-words text-[2.1rem]', pop ? 'yr-pop' : 'text-[var(--red)]')} style={drop ? ({ '--drop': drop } as CSSProperties) : undefined}>
          {title}
        </h2>
      </div>
      {onEdit && (
        <button type="button" aria-label={edit} onClick={onEdit} className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition active:scale-90">
          <Pencil className="h-5 w-5" aria-hidden />
        </button>
      )}
    </div>
  );
}

const Invite = ({ onClick, children }: { onClick: () => void; children: string }) => (
  <button type="button" onClick={onClick} className="mt-4 flex min-h-12 w-full items-center gap-3 rounded-2xl border-2 border-dashed border-current px-4 py-3 text-left font-semibold transition active:scale-[0.98]">
    <Plus className="h-5 w-5 shrink-0" aria-hidden />
    {children}
  </button>
);

export function MyYearPage() {
  const { t, settings } = useSettings();
  const toast = useToast();
  const today = todayKey();
  const now = useFight(today);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [shake, setShake] = useState(0);
  const [burst, setBurst] = useState(false);
  const names = useMemo(() => MONTHS.map((m) => formatDateKey(`2027-${m}-01`, settings.locale, { month: 'long' })), [settings.locale]);
  if (!now) return <LoadingState label={t('common.loading')} lines={8} />;
  const { year, month, data } = now;
  const { boss, fight, month: bossOf } = now.turn;
  const save = async (change: (y: MyYear) => MyYear) => {
    const before = await changeMyYear(year, change);
    toast.show(t('common.saved'), 'success', { label: t('plan.undo'), run: () => void changeMyYear(year, () => before) });
  };
  const prev = MONTHS[MONTHS.indexOf(editing?.kind === 'boss' ? editing.month : month) - 1];
  const lost = prev ? now.fight(prev) : null;
  const back = prev && lost && !lost.won ? { ...data.bosses[prev]!, life: lost.left, hits: [] } : null;
  const hit = async () => {
    if (!fight || !boss) return;
    const on = !fight.hitToday;
    if (on) {
      const last = fight.left === 1;
      playSfx(last ? 'finish' : 'done');
      setShake((n) => n + 1);
      setBurst(last);
    }
    await hitBoss(now.turn.year, bossOf, today, on);
  };
  const tick = (s: Step) => (s.done ? { text: s.text } : { ...s, done: today });
  const day = (d: string) => formatDateKey(d, settings.locale, { day: 'numeric', month: 'long' });

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3">
      <BackLink to="/">{t('myYear.toToday')}</BackLink>
      <article className="yr -mx-4 overflow-hidden sm:mx-0 sm:rounded-3xl">
        <header className="relative overflow-hidden px-6 pb-[13.5rem] pt-6" style={{ background: 'linear-gradient(#1c0c40,#3a1573 48%,#8c2358 82%)' }}>
          <span className="yr-dots" style={{ '--dot': '#5b2a9c', maskImage: 'linear-gradient(205deg,#000,transparent 48%)', WebkitMaskImage: 'linear-gradient(205deg,#000,transparent 48%)' } as CSSProperties} aria-hidden />
          <Road at={+month - 1} />
          <div className="relative">
            <h1 aria-label={t('myYear.title', { year })}>
              <span className="yr-hand block text-[2rem] leading-none">{t('myYear.my')}</span>
              <span className="yr-slab yr-pop block text-[6.3rem] leading-[0.95] tracking-tight">{year}</span>
            </h1>
            <button type="button" onClick={() => setEditing({ kind: 'win' })} className="yr-hand mt-3 block w-full text-left text-[1.55rem]">
              {data.win || t('myYear.winEmpty')}
              <span className="sr-only"> · {t('myYear.edit.win')}</span>
            </button>
          </div>
        </header>

        {isBlank(data) && (
          <Band bg="#24104f" torn={false}>
            <Invite onClick={() => setEditing({ kind: 'paste' })}>{t('myYear.paste')}</Invite>
          </Band>
        )}

        <Band bg="#c92a1f" dot="#a81d14">
          {boss && fight ? (
            <>
              <Head hand={t('myYear.bossOf', { month: names[+bossOf - 1]! })} title={boss.name} drop="#170a33" edit={t('myYear.edit.boss', { month: names[+bossOf - 1]! })} onEdit={now.turn.year === year ? () => setEditing({ kind: 'boss', month: bossOf }) : undefined} />
              <div className="relative">
                {burst && fight.won && <Confetti />}
                <div key={shake} className={cn(shake > 0 && 'yr-hit')}>
                  <BossArt id={boss.art} out={fight.won} className="mx-auto mt-2 w-full max-w-[22rem]" />
                </div>
              </div>
              <p className="mb-1.5 mt-2 flex justify-between text-base font-bold">
                <span>{t(fight.won ? 'myYear.beaten' : 'myYear.lifeOf')}</span>
                <span className="tabular">{t('myYear.ofLife', { left: fight.left, life: fight.life })}</span>
              </p>
              <LifeBar left={fight.left} life={fight.life} label={t('myYear.life', { left: fight.left, life: fight.life })} />
              {boss.rule && <p className="mt-4 text-[1.05rem] leading-snug">{t('myYear.rule', { rule: boss.rule })}</p>}
              <button
                type="button"
                disabled={fight.startsIn > 0 || fight.autoToday || (fight.won && !fight.hitToday)}
                aria-pressed={fight.hitToday}
                onClick={() => void hit()}
                className={cn('mt-4 flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-lg font-bold transition active:scale-[0.98]', fight.hitToday ? 'bg-[#12463f] text-white' : fight.startsIn || fight.won ? 'bg-[#170a33] text-[var(--cream)]' : 'bg-[var(--sun)] text-[#170a33]')}
              >
                {fight.hitToday ? <Check className="h-6 w-6" strokeWidth={3} aria-hidden /> : <Swords className="h-6 w-6" aria-hidden />}
                {fight.startsIn ? t(fight.startsIn === 1 ? 'myYear.startsTomorrow' : 'myYear.startsIn', { count: fight.startsIn }) : fight.hitToday ? t('myYear.hitToday') : fight.won ? t('myYear.won', { name: boss.name }) : t('myYear.hit')}
              </button>
              {!fight.won && <p className="mt-2 text-center text-sm">{t('myYear.until', { day: day(fight.lastDay) })}</p>}
            </>
          ) : (
            <>
              <p className="yr-hand text-[1.7rem]">{t('myYear.bossOf', { month: names[+month - 1]! })}</p>
              <Invite onClick={() => setEditing({ kind: 'boss', month })}>{t('myYear.bossEmpty')}</Invite>
            </>
          )}
        </Band>

        <Band bg="var(--cream)">
          <div className="text-[var(--ink)]">
            <Head hand={t('myYear.missionHand')} title={data.mission || t('myYear.missionTitle')} pop={false} edit={t('myYear.edit.mission')} onEdit={() => setEditing({ kind: 'mission' })} />
            {data.decisions.map((d, i) => {
              const next = nextStepOf(d);
              const done = d.steps.filter((s) => s.done).length;
              return (
                <div key={i} className="relative mt-5 bg-[#fffaf0] p-4 pb-5 shadow-[0_3px_0_#d8c79f,0_10px_20px_#24104f26]" style={{ transform: `rotate(${i % 2 ? 0.7 : -0.8}deg)` }}>
                  <span className="absolute -top-2.5 left-1/2 h-5 w-20 -translate-x-1/2 -rotate-2 bg-[#f4c81c]/75" aria-hidden />
                  <div className="flex items-start gap-2">
                    <h3 className="yr-slab min-w-0 flex-1 pt-1.5 text-[1.45rem]">{d.title}</h3>
                    <button type="button" aria-label={`${t('myYear.edit.decision')}: ${d.title}`} onClick={() => setEditing({ kind: 'decision', index: i })} className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center">
                      <Pencil className="h-5 w-5" aria-hidden />
                    </button>
                  </div>
                  <ul className="mt-2">
                    {d.steps.map((s, k) => (
                      <li key={k}>
                        <button type="button" aria-pressed={!!s.done} onClick={() => { if (!s.done) playSfx('done'); void changeMyYear(year, (y) => { const l = y.decisions[i]!.steps; l[k] = tick(l[k]!); return y; }); }} className="flex min-h-11 w-full items-center gap-3 py-1 text-left">
                          <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-[2.5px]', s.done ? 'border-[#12463f] bg-[#12463f] text-white' : s === next ? 'border-[var(--red)]' : 'border-[#b9a97c]')}>{s.done && <Check className="h-4 w-4" strokeWidth={3.5} aria-hidden />}</span>
                          <span className={cn('leading-snug', s.done ? 'text-[#6b5d86] line-through' : s === next ? 'font-bold' : '')}>{s.text}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {d.steps.length > 0 && done === d.steps.length && <p className="yr-hand mt-2 text-2xl text-[var(--red)]">{t('myYear.decided')}</p>}
                </div>
              );
            })}
            <Invite onClick={() => setEditing({ kind: 'decision', index: data.decisions.length })}>{t('myYear.addDecision')}</Invite>
          </div>
        </Band>

        <Band bg="var(--pine)" dot="#1b5a51">
          <Head hand={t('myYear.buildHand')} title={data.build.title || t('myYear.buildTitle')} edit={t('myYear.edit.build')} onEdit={() => setEditing({ kind: 'build' })} />
          {data.build.items.length ? (
            <ul className="mt-3">
              {data.build.items.map((s, i) => {
                const known = lookFor(s.text, 'star').icon;
                const Icon = known === PLAIN ? SPARE[i % SPARE.length]! : known;
                return (
                  <li key={i} className="border-t-2 border-[#1d6056]">
                    <button type="button" aria-pressed={!!s.done} onClick={() => { if (!s.done) playSfx('done'); void changeMyYear(year, (y) => { const it = y.build.items[i]!; y.build.items[i] = { ...tick(it), ...(it.note ? { note: it.note } : {}) }; return y; }); }} className="flex w-full items-center gap-3.5 py-3 text-left">
                      <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#170a33]', s.done ? 'bg-[var(--cream)]' : 'bg-[var(--sun)]')}>{s.done ? <Check className="h-6 w-6" strokeWidth={3} aria-hidden /> : <Icon className="h-6 w-6" aria-hidden />}</span>
                      <span className="min-w-0">
                        <span className="block text-lg font-bold leading-tight">{s.text}</span>
                        {s.note && <span className="block text-[0.95rem] leading-snug text-[#d5e6d8]">{s.note}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Invite onClick={() => setEditing({ kind: 'build' })}>{t('myYear.buildEmpty')}</Invite>
          )}
        </Band>

        <Band bg="var(--night)">
          <p className="yr-hand text-[1.7rem]">{t('myYear.shelf')}</p>
          <ul className="mt-3 grid grid-cols-4 gap-2.5 sm:grid-cols-6">
            {MONTHS.map((m, i) => {
              const b = data.bosses[m];
              const f = now.fight(m);
              return (
                <li key={m}>
                  <button type="button" onClick={() => setEditing({ kind: 'boss', month: m })} aria-label={`${capitalizeFirst(names[i]!)}: ${b ? b.name : t('myYear.unknown')}${f?.won ? `, ${t('myYear.beaten')}` : ''}`} className={cn('flex h-[5.3rem] w-full flex-col items-center justify-center gap-1 rounded-xl transition active:scale-95', f?.won ? 'bg-[var(--sun)] text-[#170a33]' : b ? 'bg-[var(--red)]' : 'bg-[#2a1556] text-[#c0aeea]')}>
                    {b ? <BossArt id={b.art} out={!!f?.won} className="h-11 w-14" /> : <span className="yr-slab text-2xl">?</span>}
                    <span className="text-sm font-semibold">{names[i]!.slice(0, 3)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {!isBlank(data) && (
            <button type="button" onClick={() => setEditing({ kind: 'paste' })} className="mt-5 flex min-h-11 items-center gap-2 text-base font-semibold text-[#d9ccf5]">
              <ClipboardPaste className="h-5 w-5" aria-hidden />
              {t('myYear.paste')}
            </button>
          )}
        </Band>
      </article>
      {editing && (
        <YearForm
          editing={editing}
          data={data}
          monthName={editing.kind === 'boss' ? names[+editing.month - 1]! : ''}
          back={back}
          onClose={() => setEditing(null)}
          onSave={(c) => void save(c)}
          onPaste={(text) => {
            const got = readYearText(text, year, today);
            if (!got) return false;
            // Colar soma: só troca a parte que veio no texto.
            void save((y) => ({ win: got.win || y.win, mission: got.mission || y.mission, decisions: got.decisions.length ? got.decisions : y.decisions, build: got.build.items.length ? got.build : y.build, bosses: { ...y.bosses, ...got.bosses } }));
            return true;
          }}
        />
      )}
    </div>
  );
}
