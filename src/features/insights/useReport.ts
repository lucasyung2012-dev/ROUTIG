import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { loadJournalMonth } from '@/data/journalRepo';
import { hasFinancePin } from '@/data/financePlanRepo';
import { lastClosedDay } from '@/data/dayReportSeen';
import { loadPrivacy } from '@/data/privacyRepo';
import { loadTasksConfig } from '@/data/tasksRepo';
import { loadReportPrefs } from '@/data/weeklyReportRepo';
import { todayKey } from '@/domain/dates';
import { CORE_SECTIONS, OPTIONAL_SECTIONS, reportRange, type ReportPeriodKind, type ReportPrefs, type ReportSection } from '@/domain/weeklyReport';
import { isFinanceUnlocked } from '@/features/finance/FinanceLock';
import type { JournalSheet } from '@/domain/journal';
import type { Range } from '@/domain/insights';
import { useInsightsData } from './useInsightsData';
import { buildReport, type ReportModel } from './weeklyReport';

/** Seções que seguem a privacidade do Insights (Settings → Privacidade). O Calendar não está lá. */
const PRIVACY_OF: Partial<Record<ReportSection, 'habits' | 'tasks' | 'goals' | 'focus' | 'academy' | 'sports' | 'music' | 'languages' | 'projects' | 'finance'>> = {
  habits: 'habits',
  tasks: 'tasks',
  goals: 'goals',
  focus: 'focus',
  academy: 'academy',
  sports: 'sports',
  music: 'music',
  languages: 'languages',
  projects: 'projects',
  finance: 'finance',
};

export interface ReportState {
  model: ReportModel;
  prefs: ReportPrefs;
  range: Range;
  locked: Set<ReportSection>;
  financeLocked: boolean;
  sheet: JournalSheet | null;
}

/** O relatório pronto, com as escolhas guardadas e a privacidade. Serve à página do relatório e à revisão da semana. */
export function useReport(kind: ReportPeriodKind, offset: number, comment: string | null): ReportState | null {
  const { t, settings } = useSettings();
  const raw = useInsightsData();
  const events = useLiveQuery(() => getDb().events.toArray(), []);
  const tasksConfig = useLiveQuery(() => loadTasksConfig(), []);
  const prefs = useLiveQuery(() => loadReportPrefs(), []);
  const privacy = useLiveQuery(() => loadPrivacy(), []);
  const financePin = useLiveQuery(() => hasFinancePin(), []);
  const today = todayKey();
  const range = reportRange(kind, today, offset);
  const closed = useLiveQuery(() => lastClosedDay(today), [today]);
  const sheet = useLiveQuery(async () => (kind === 'day' ? ((await loadJournalMonth(range.from.slice(0, 7), today)).days.find((x) => x.date === range.from) ?? null) : null), [kind, range.from, today]);
  const financeLocked = !!financePin && !isFinanceUnlocked();
  const locked = useMemo(() => {
    const out = new Set<ReportSection>();
    for (const s of [...CORE_SECTIONS, ...OPTIONAL_SECTIONS]) {
      const p = PRIVACY_OF[s];
      if (p && privacy?.insightsHidden.includes(p)) out.add(s);
    }
    if (financeLocked) out.add('finance');
    return out;
  }, [privacy, financeLocked]);
  const model = useMemo(() => {
    if (!raw || !events || !tasksConfig || !prefs || !closed || (kind === 'day' && sheet?.date !== range.from)) return null;
    return buildReport(
      { ...raw, events, tasksConfig },
      {
        kind,
        range,
        today,
        closed,
        weekStartsOn: settings.weekStartsOn,
        locale: settings.locale,
        sections: prefs.sections.filter((s) => !locked.has(s)),
        name: settings.profile.displayName,
        sheet,
        locked,
        comment: kind === 'day' ? comment : prefs.includeComment ? (comment ?? prefs.comment) : null,
      },
      t,
    );
  }, [raw, events, tasksConfig, prefs, kind, sheet, range.from, range.to, today, closed, settings.weekStartsOn, settings.locale, settings.profile.displayName, locked, comment, t]);
  // Sem a privacidade e o PIN conferidos, nada aparece.
  if (!prefs || !privacy || financePin === undefined || !model) return null;
  return { model, prefs, range, locked, financeLocked, sheet: sheet ?? null };
}
