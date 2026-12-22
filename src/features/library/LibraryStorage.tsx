import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { HardDrive } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { storageUsage } from '@/data/libraryRepo';
import { formatBytes } from '@/domain/library';
import { Surface } from '@/ui/Surface';

/** Quanto os materiais e arquivos ocupam (Parte 18.5). Aparece em Configurações → Armazenamento. */
export function LibraryStorage() {
  const { t, settings } = useSettings();
  const usage = useLiveQuery(() => storageUsage(), []);
  const [quota, setQuota] = useState<{ usage: number; quota: number } | null>(null);
  useEffect(() => {
    void navigator.storage
      ?.estimate?.()
      .then((e) => e.quota && setQuota({ usage: e.usage ?? 0, quota: e.quota }))
      .catch(() => undefined);
  }, [usage]);
  if (!usage) return null;
  return (
    <Surface className="flex flex-col gap-2">
      <h2 className="flex items-center gap-2 font-semibold text-fg">
        <HardDrive className="h-4 w-4 text-accent" aria-hidden />
        {t('library.storage')}
      </h2>
      <p className="text-sm text-fg">{t('library.storageLibrary', { size: formatBytes(usage.library, settings.locale), count: usage.libraryFiles })}</p>
      <p className="text-sm text-muted">{t('library.storageAll', { size: formatBytes(usage.allFiles, settings.locale), count: usage.allCount })}</p>
      {quota && (
        <>
          <span className="block h-2 overflow-hidden rounded-full bg-surface-3">
            <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.min(100, (quota.usage / quota.quota) * 100)}%` }} />
          </span>
          <p className="text-xs text-muted">{t('library.storageDevice', { used: formatBytes(quota.usage, settings.locale), total: formatBytes(quota.quota, settings.locale) })}</p>
        </>
      )}
      <p className="text-xs text-subtle">{t('library.storageHint')}</p>
    </Surface>
  );
}
