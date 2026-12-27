import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { Play } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { todayKey } from '@/domain/dates';
import { Cube } from './LessonPlayer';
import { studyToday } from './StudyPath';

/** No Hoje: a lição da vez. Só aparece quando há lição esperando. */
export function StudyCard() {
  const { t } = useSettings();
  const today = todayKey();
  const d = useLiveQuery(() => studyToday(today), [today]);
  if (!d) return null;
  return (
    <Link to={d.to} className="on-grid mt-4 flex items-center gap-4 rounded-3xl bg-[#2B1B5E] p-4 text-white transition active:scale-[0.98]">
      <svg viewBox="0 0 64 60" className="h-16 w-16 shrink-0" aria-hidden>
        <Cube x={32} y={18} s={28} top="#FFD45C" left="#D99A1E" right="#B87C10" />
      </svg>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-[#FFD98A]">{d.kind === 'exam' && d.exam !== null ? t(d.exam <= 0 ? 'study.todayExam_now' : 'study.todayExam', { count: d.exam }) : d.kind === 'new' ? t('study.todayNew') : d.kind === 'miss' ? t('miss.title') : t('study.todayCount', { count: Math.max(1, d.count) })}</span>
        <span className="line-clamp-2 font-display text-xl font-bold leading-tight">{d.kind === 'miss' ? t('study.todayMiss', { count: d.count }) : d.title}</span>
        <span className="block text-sm">{d.subject}</span>
      </span>
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[#2B1B5E]">
        <Play className="h-5 w-5 fill-current" aria-hidden />
      </span>
    </Link>
  );
}
