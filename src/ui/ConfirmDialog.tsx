import { Button } from './Button';
import { Dialog } from './Dialog';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  above?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Confirmação antes de ações difíceis de desfazer (Parte 34, regra 13). */
export function ConfirmDialog({ open, title, body, confirmLabel, cancelLabel, danger = false, above, onConfirm, onCancel }: ConfirmDialogProps) {
  return (
    <Dialog
      plain
      above={above}
      open={open}
      onClose={onCancel}
      title={title}
      description={body}
      closeLabel={cancelLabel}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
}
