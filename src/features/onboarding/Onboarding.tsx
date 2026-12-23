import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Lock, Plus } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { createQuick } from '@/data/routeRepo';
import { todayKey } from '@/domain/dates';
import { parseMany, type QuickItem } from '@/domain/quickParse';
import type { RouteIcon } from '@/domain/routeIcons';
import { toggleIn, type Settings } from '@/domain/settings';
import { usePeriod } from '@/features/home/period';
import { Confetti } from '@/features/today/Celebrate';
import { ROUTE_LOOK, lookFor, lookStyle, paint } from '@/features/today/routeLook';
import { WelcomeScene } from './WelcomeScene';
import { Scenery } from '@/features/today/Scenery';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { Input } from '@/ui/Field';
import { Segmented } from '@/ui/Segmented';
import { failKey } from '@/ui/failKey';
import { useToast } from '@/ui/toast';
import { cn } from '@/ui/cn';

export const ONBOARDING_STEPS = ['welcome', 'goals', 'ready'] as const;

const IDEAS = [
  ['read', 'book'],
  ['gym', 'sport'],
  ['music', 'music'],
  ['language', 'language'],
  ['school', 'study'],
  ['project', 'code'],
  ['care', 'health'],
  ['tidy', 'task'],
] as const satisfies ReadonlyArray<readonly [string, RouteIcon]>;
type Idea = (typeof IDEAS)[number][0];

const asGoal = (i: QuickItem): QuickItem => ({ ...i, kind: 'goal', time: null, durationMin: Math.min(i.durationMin, 60) });

/**
 * Primeiro uso, em três telas: o que é, o que você quer fazer e o primeiro dia já montado.
 * Nome, tema e módulos ficam em Configurações. O passo é gravado: fechar no meio volta daqui.
 */
export function Onboarding() {
  const { settings, update, t } = useSettings();
  const toast = useToast();
  const period = usePeriod();
  const step = Math.min(settings.onboarding.step, ONBOARDING_STEPS.length - 1);
  const current = ONBOARDING_STEPS[step]!;
  const [picked, setPicked] = useState<Idea[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(settings.profile.displayName);
  const [stops, setStops] = useState<QuickItem[]>([]);
  const own = useMemo(() => parseMany(text, todayKey()), [text]);

  const save = (change: (s: Settings) => Settings) => update(change).catch((e: unknown) => toast.show(t(failKey(e)), 'error'));
  const goTo = (n: number) => save((s) => ({ ...s, onboarding: { ...s.onboarding, step: n } }));
  const finish = () => {
    playSfx('start');
    return save((s) => ({ ...s, profile: { ...s.profile, displayName: name.trim().slice(0, 60) }, onboarding: { completed: true, step: ONBOARDING_STEPS.length - 1 } }));
  };
  const skip = () => save((s) => ({ ...s, onboarding: { completed: true, step } }));

  const createGoals = async () => {
    if (busy) return;
    setBusy(true);
    const ideas = IDEAS.filter(([id]) => picked.includes(id)).flatMap(([id, icon]) => parseMany(t(`onboarding.ideas.${id}`), todayKey()).slice(0, 1).map((i) => ({ ...asGoal(i), icon })));
    // O que tem data (uma viagem, um almoço) continua sendo compromisso; o resto é objetivo.
    const all = [...own.map((i) => (i.kind === 'task' && !i.hasDate ? asGoal(i) : i)), ...ideas];
    const done: QuickItem[] = [];
    let failed = 0;
    for (const i of all) {
      try {
        await createQuick(i);
        done.push(i);
      } catch {
        failed++;
      }
    }
    setBusy(false);
    if (failed) toast.show(t('onboarding.someFailed', { count: failed }), 'error');
    if (done.length) playSfx('streak');
    setStops(done);
    setText('');
    setPicked([]);
    await goTo(2);
  };
  const count = picked.length + own.length;

  return (
    <div className="ambient min-h-full overflow-y-auto pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      {/* A paisagem encolhe quando chega a hora de escrever. */}
      <div className={cn('relative overflow-hidden transition-[height] duration-500', current === 'welcome' ? 'h-[52vh] min-h-72' : 'rounded-b-[2.5rem]', current === 'goals' ? 'h-40' : current === 'ready' && 'h-[42vh] min-h-64')}>
        {current === 'welcome' ? <WelcomeScene period={period} className="h-full w-full pt-[env(safe-area-inset-top)]" /> : <Scenery period={period} className="h-full w-full" />}
        {current === 'ready' && (
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="relative">
              <Confetti />
            </span>
          </span>
        )}
        <div className="absolute inset-x-0 top-0 flex items-center justify-between px-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
          <div className="flex gap-1.5" role="img" aria-label={t('onboarding.stepOf', { current: step + 1, total: ONBOARDING_STEPS.length })}>
            {ONBOARDING_STEPS.map((s, i) => (
              <span key={s} className={cn('h-2 rounded-full bg-white transition-all duration-500', i === step ? 'w-8' : 'w-2', i > step && 'opacity-40')} />
            ))}
          </div>
          {current !== 'ready' && (
            <button type="button" onClick={() => void skip()} className="flex h-11 items-center rounded-full bg-black/25 px-4 text-sm font-semibold text-white">
              {t('common.skip')}
            </button>
          )}
        </div>
      </div>

      <div key={current} className="mx-auto w-full max-w-xl animate-fade-up px-5">
        {current === 'welcome' && (
          <div className="flex flex-col items-center text-center">
            <h1 className="mt-3 text-balance text-3xl font-bold tracking-tight text-fg">{t('onboarding.welcomeTitle')}</h1>
            <p className="mt-1 text-gradient text-lg font-semibold">{t('app.tagline')}</p>
            <p className="mt-4 max-w-sm text-lg leading-snug text-muted">{t('onboarding.welcomeBody')}</p>
            <Button variant="primary" size="lg" onClick={() => void goTo(1)} className="mt-7 h-14 w-full max-w-sm text-lg">
              {t('onboarding.start')}
              <ArrowRight className="h-5 w-5" aria-hidden />
            </Button>
            <Segmented
              label={t('settings.language.label')}
              value={settings.locale}
              onChange={(locale) => save((s) => ({ ...s, locale }))}
              options={[
                { value: 'pt-BR', label: t('locale.pt-BR') },
                { value: 'en', label: t('locale.en') },
              ]}
              className="mt-6"
            />
            <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-subtle">
              <Lock className="h-3.5 w-3.5" aria-hidden />
              {t('onboarding.localMode')}
            </p>
          </div>
        )}

        {current === 'goals' && (
          <div>
            <h1 className="mt-6 text-balance text-3xl font-bold tracking-tight text-fg">{t('onboarding.goalsTitle')}</h1>
            <p className="mt-1 text-muted">{t('onboarding.goalsBody')}</p>
            <ul className="mt-5 grid grid-cols-2 gap-2.5">
              {IDEAS.map(([id, icon], i) => {
                const Icon = ROUTE_LOOK[icon].icon;
                const on = picked.includes(id);
                return (
                  <li key={id} className="animate-pop" style={{ animationDelay: `${i * 40}ms` }}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => setPicked((p) => toggleIn(p, id))}
                      style={on ? lookStyle(icon) : undefined}
                      className={cn('relative flex h-[4.5rem] w-full items-center gap-3 rounded-2xl px-3 text-left font-semibold leading-tight transition duration-200 active:scale-95', on ? 'text-white' : 'bg-surface text-fg shadow-soft ring-1 ring-line/70')}
                    >
                      <span style={on ? undefined : lookStyle(icon)} className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white', on && 'animate-hop bg-white/25')}>
                        {on ? <Check className="h-5 w-5" strokeWidth={3} aria-hidden /> : <Icon className="h-5 w-5" aria-hidden />}
                      </span>
                      {t(`onboarding.ideas.${id}`)}
                    </button>
                  </li>
                );
              })}
            </ul>
            <label className="mt-5 block">
              <span className="font-semibold text-fg">{t('onboarding.own')}</span>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={2}
                placeholder={t('onboarding.ownPlaceholder')}
                className="mt-2 w-full resize-none rounded-2xl bg-surface px-4 py-3 text-lg leading-snug text-fg outline-none ring-2 ring-inset ring-line transition placeholder:text-muted focus:ring-accent"
              />
            </label>
            {own.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-2">
                {own.map((i, n) => (
                  <li key={n} style={lookStyle(i.icon)} className="flex max-w-full animate-pop items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-white">
                    <Plus className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="truncate">{i.title}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-6 flex gap-2">
              <Button variant="ghost" size="lg" aria-label={t('common.back')} onClick={() => void goTo(0)} className="h-14 px-4">
                <ArrowLeft className="h-5 w-5" aria-hidden />
              </Button>
              <Button variant="primary" size="lg" loading={busy} onClick={() => void createGoals()} className="h-14 flex-1 text-lg">
                {count ? t('onboarding.build', { count }) : t('onboarding.later')}
              </Button>
            </div>
          </div>
        )}

        {current === 'ready' && (
          <div>
            <h1 className="mt-6 text-balance text-center text-3xl font-bold tracking-tight text-fg">{t('onboarding.readyTitle')}</h1>
            <p className="mt-1 text-center text-muted">{t(stops.length ? 'onboarding.readyBody' : 'onboarding.readyEmpty')}</p>
            {stops.length > 0 && (
              <ol className="relative mx-auto mt-5 flex max-w-sm flex-col gap-3">
                <span className="absolute bottom-6 left-[1.6rem] top-6 border-l-4 border-dotted border-line" aria-hidden />
                {stops.slice(0, 4).map((i, n) => {
                  const look = lookFor(i.title, i.icon);
                  const Icon = look.icon;
                  return (
                    <li key={n} className="relative flex animate-pop items-center gap-4" style={{ animationDelay: `${200 + n * 140}ms`, marginLeft: `${n % 2 ? 1.25 : 0}rem` }}>
                      <span style={paint(look)} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-white ring-4 ring-bg">
                        <Icon className="h-6 w-6" aria-hidden />
                      </span>
                      <span className="line-clamp-2 font-semibold leading-tight text-fg">{i.title}</span>
                    </li>
                  );
                })}
              </ol>
            )}
            <label className="mx-auto mt-7 block max-w-sm">
              <span className="text-sm font-semibold text-fg">{t('onboarding.profileTitle')}</span>
              <Input value={name} maxLength={60} autoComplete="nickname" placeholder={t('onboarding.displayNamePlaceholder')} onChange={(e) => setName(e.target.value)} className="mt-2" />
            </label>
            <Button variant="primary" size="lg" onClick={() => void finish()} className="mx-auto mt-5 flex h-14 w-full max-w-sm text-lg">
              {t('onboarding.enter')}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
