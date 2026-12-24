import { useLiveQuery } from 'dexie-react-hooks';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { festiveOf } from '@/domain/festive';
import { todayKey, type DateKey } from '@/domain/dates';

const MINE = /^(?:o )?(?:meu anivers[aá]rio|my birthday)\b/i;
/** O tema da data, se a pessoa não desligou em Configurações. O aniversário sai do Calendário ("meu aniversário é dia..."). */
export function useFestive(date: DateKey = todayKey()) {
  const on = useSettings().settings.festive;
  const born = useLiveQuery(async () => (await getDb().events.filter((e) => !e.deletedAt && MINE.test(e.title.trim())).first())?.start.slice(5) ?? null, []);
  return on ? festiveOf(date, born) : null;
}
