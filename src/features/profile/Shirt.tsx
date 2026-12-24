import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, Dumbbell, Flame, GraduationCap, Languages, ListChecks, Music2, Target, Timer, Trophy } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { gymActs } from '@/data/gymRepo';
import { countedDays, loadStreak } from '@/data/routeRepo';
import { loadTopics } from '@/data/topicRepo';
import { startOfWeek, todayKey } from '@/domain/dates';
import { bestStreak } from '@/domain/route';
import { trophies, type TrophyKind } from '@/domain/trophies';
import { cn } from '@/ui/cn';

/** A camisa: listras tricolores, a inicial no peito e o número da sequência. Sem escudo de ninguém. */
export function Shirt({ letter, number, className }: { letter: string; number: number; className?: string }) {
  return (
    <svg viewBox="0 0 160 150" className={className} aria-hidden>
      <defs>
        <clipPath id="shirt-cut">
          <path d="M52 8L18 24 4 62l24 10 6-14v84h92V58l6 14 24-10-14-38-34-16c-8 14-48 14-56 0z" />
        </clipPath>
      </defs>
      <g clipPath="url(#shirt-cut)">
        <rect width="160" height="150" fill="#fff" />
        <rect x="34" y="52" width="92" height="11" fill="#D8232A" />
        <rect x="34" y="69" width="92" height="11" fill="#17151D" />
        <path d="M2 54l27 12M158 54l-27 12" stroke="#D8232A" strokeWidth="6" />
        <path d="M34 58v92M126 58v92" stroke="#17151D" strokeOpacity=".22" strokeWidth="2" />
      </g>
      <path d="M52 8c8 14 48 14 56 0" fill="none" stroke="#D8232A" strokeWidth="6" />
      <text x="80" y="42" textAnchor="middle" fontSize="19" fontWeight="800" fill="#17151D" className="font-display">
        {letter}
      </text>
      <text x="80" y="128" textAnchor="middle" fontSize={number > 99 ? 38 : 46} fontWeight="800" fill="#17151D" className="font-display">
        {number}
      </text>
    </svg>
  );
}
export function useStreakNumber() {
  const { settings } = useSettings();
  const today = todayKey();
  return useLiveQuery(() => loadStreak(today, settings.weekStartsOn).then((s) => s.days), [today, settings.weekStartsOn]) ?? 0;
}

const ICON: Record<TrophyKind, typeof Trophy> = { streak: Flame, books: BookOpen, lessons: GraduationCap, songs: Music2, gym: Dumbbell, focus: Timer, goals: Target, tasks: ListChecks, words: Languages };
/** A sala de troféus: cada um sai de algo que foi feito de verdade. O apagado mostra quanto falta. */
export function TrophyRoom() {
  const { t, settings } = useSettings();
  const today = todayKey();
  const list = useLiveQuery(async () => {
    const db = getDb();
    const [days, books, topics, songs, acts, focus, goals, tasks, words] = await Promise.all([countedDays(today), db.libraryItems.toArray(), loadTopics(), db.songs.toArray(), gymActs(), db.focusSessions.toArray(), db.goals.toArray(), db.tasks.filter((x) => !x.deletedAt && !!x.completedAt).count(), db.vocab.filter((x) => !x.deletedAt).count()]);
    return trophies({
      streak: bestStreak(days, settings.weekStartsOn),
      books: books.filter((b) => !b.deletedAt && b.kind === 'book' && b.readStatus === 'read').length,
      lessons: topics.filter((x) => x.runs.length > 0).length,
      songs: songs.filter((s) => !s.deletedAt && s.status === 'mastered').length,
      gym: new Set(acts.map((a) => startOfWeek(a.date, 1))).size,
      focus: Math.floor(focus.filter((f) => !f.deletedAt).reduce((n, f) => n + f.actualMin, 0) / 60),
      goals: goals.filter((g) => !g.deletedAt && g.status === 'done').length,
      tasks,
      words,
    });
  }, [today, settings.weekStartsOn]);
  if (!list) return null;
  const won = list.filter((x) => x.level > 0).length;
  return (
    <section aria-labelledby="trophies">
      <h2 id="trophies" className="text-xl font-bold text-fg">
        {t('trophies.title')}
      </h2>
      <p className="text-muted">{t('trophies.won', { count: won, total: list.length })}</p>
      <ul className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
        {list.map((x) => {
          const Icon = ICON[x.kind];
          const on = x.level > 0;
          return (
            <li key={x.kind} className={cn('relative flex min-h-36 flex-col items-center justify-between gap-1 overflow-hidden rounded-3xl p-3 text-center', on ? 'text-[#3A2A08]' : 'bg-surface-2 text-muted')} style={on ? { background: x.level > 2 ? 'linear-gradient(160deg,#FFF1BE,#E2B04A)' : x.level > 1 ? 'linear-gradient(160deg,#F4F6F9,#B3BCC9)' : 'linear-gradient(160deg,#F4CBA5,#C78549)' } : undefined}>
              <Icon className="mt-1 h-9 w-9" strokeWidth={1.9} aria-hidden />
              <span className="font-display text-2xl font-bold leading-none tabular">{x.value}</span>
              <span className="text-xs font-bold leading-tight">{t(`trophies.${x.kind}`)}</span>
              <span className="text-xs font-medium leading-tight">{x.next ? t('trophies.next', { n: x.next }) : t('trophies.top')}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
