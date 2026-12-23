import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { purgeForever } from '@/data/trashRepo';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { IconButton } from '@/ui/IconButton';
import { failKey } from '@/ui/failKey';
import { useToast } from '@/ui/toast';

/** Apagar de vez uma coisa que já está na lixeira, com confirmação. */
export function PurgeButton({ table, id }: { table: string; id: string }) {
  const { t } = useSettings();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <IconButton label={t('trash.purge')} icon={<Trash2 className="h-4 w-4 text-danger" />} onClick={() => setAsking(true)} />
      <ConfirmDialog
        open={asking}
        danger
        title={t('trash.askOne')}
        body={t('trash.askBody')}
        confirmLabel={t('trash.purge')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          purgeForever([{ table, id }]).then(() => toast.show(t('trash.purged')), (e: unknown) => toast.show(t(failKey(e)), 'error'));
        }}
      />
    </>
  );
}
