import { AlarmClock, BookOpen, Repeat, Target, type LucideIcon } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { shortName } from '@/domain/route';

/** Tudo o que isto também marca: o objetivo, os hábitos e o livro da Biblioteca. */
export function LinkLine({ goal, habits = [], book }: { goal?: { name: string }; habits?: ReadonlyArray<{ name: string }>; book?: { title: string } }) {
  const { t } = useSettings();
  const all: Array<[LucideIcon, string, string]> = [
    ...(goal ? [[Target, t('links.goal'), shortName(goal.name)] as [LucideIcon, string, string]] : []),
    ...habits.map((h): [LucideIcon, string, string] => [Repeat, t('links.habit'), h.name]),
    ...(book ? [[BookOpen, t('links.book'), book.title] as [LucideIcon, string, string]] : []),
  ];
  if (!all.length) return null;
  return (
    <ul aria-label={t('links.title')} className="mt-1 flex flex-col gap-0.5 text-sm font-medium text-accent">
      {all.map(([Icon, kind, name]) => (
        <li key={`${kind}${name}`} className="flex items-center gap-1.5">
          <Icon className="h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0 truncate">
            {kind} {name}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Várias coisas sem hora: um toque diz quando começa, e uma entra depois da outra. */
export function AskStart({ first, options, onPick }: { first: string; options: readonly string[]; onPick: (time: string) => void }) {
  const { t } = useSettings();
  return (
    <section aria-label={t('links.askTimes')} className="rounded-3xl bg-surface-2 p-4">
      <p className="flex items-center gap-2 font-semibold text-fg">
        <AlarmClock className="h-5 w-5 shrink-0 text-accent" aria-hidden />
        {t('links.askTimes')}
      </p>
      <p className="mt-0.5 text-sm text-muted">{t('links.askHint', { name: first })}</p>
      <div className="mt-2.5 grid grid-cols-4 gap-1.5">
        {options.map((x) => (
          <button key={x} type="button" onClick={() => onPick(x)} className="min-h-11 rounded-xl bg-surface text-sm font-bold tabular text-fg transition active:scale-95">
            {x}
          </button>
        ))}
      </div>
    </section>
  );
}
