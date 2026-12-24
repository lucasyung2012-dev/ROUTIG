import { useSettings } from '@/app/SettingsProvider';
import { festiveOf } from '@/domain/festive';
import { todayKey, type DateKey } from '@/domain/dates';

/** O tema da data, se a pessoa não desligou em Configurações. */
export function useFestive(date: DateKey = todayKey()) {
  return useSettings().settings.festive ? festiveOf(date) : null;
}
