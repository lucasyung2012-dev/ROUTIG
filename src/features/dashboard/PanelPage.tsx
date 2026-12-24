import { LayoutDashboard } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { PageHeader } from '@/ui/PageHeader';
import { DashboardPage } from './DashboardPage';

/** O Painel: atrasados, provas, projetos e notas em cartões que a pessoa escolhe. */
export function PanelPage() {
  const { t } = useSettings();
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={t('modules.dashboard')} description={t('moduleSummary.dashboard')} icon={<LayoutDashboard className="h-7 w-7" aria-hidden />} />
      <DashboardPage embedded />
    </div>
  );
}
