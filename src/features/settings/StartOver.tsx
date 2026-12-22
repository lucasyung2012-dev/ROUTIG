import { useEffect, useRef, useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { eraseAllData } from '@/data/securityRepo';
import { eraseEverywhere, loadSyncState } from '@/data/syncRepo';
import { ExportBackupDialog } from '@/features/backup/BackupPasswordDialogs';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';

const HOLD_MS = 3000;

/** Recomeçar do zero, na primeira tela das Configurações: sem digitar nada, só segurar por 3 segundos. */
export function StartOver() {
  const { t } = useSettings();
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'local' | 'cloud' | null>(null);
  const [synced, setSynced] = useState(false);

  const erase = async (onlyHere: boolean) => {
    setBusy(true);
    setError(null);
    const s = loadSyncState();
    const cloud = Boolean(s.key) && !onlyHere;
    try {
      if (cloud) await eraseEverywhere(s);
      else await eraseAllData();
      window.location.hash = '#/';
      window.location.reload();
    } catch {
      setBusy(false);
      setError(cloud ? 'cloud' : 'local');
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSynced(Boolean(loadSyncState().key));
          setError(null);
          setOpen(true);
        }}
        className="flex w-full items-center gap-4 rounded-2xl bg-danger/10 p-4 text-left transition active:scale-[0.98]"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-danger/15 text-danger">
          <RotateCcw className="h-5 w-5" aria-hidden />
        </span>
        <span>
          <span className="block font-semibold text-danger">{t('startOver.title')}</span>
          <span className="block text-sm text-muted">{t('startOver.hint')}</span>
        </span>
      </button>
      <Dialog open={open} onClose={() => !busy && setOpen(false)} closeLabel={t('common.close')} title={t('startOver.title')} description={t(synced ? 'startOver.bodySync' : 'startOver.bodyLocal')}>
        <div className="flex flex-col gap-3">
          <Button icon={<Download className="h-4 w-4" aria-hidden />} disabled={busy} onClick={() => setExporting(true)}>
            {t('startOver.export')}
          </Button>
          <HoldButton label={t('startOver.hold')} busy={busy} onDone={() => void erase(false)} />
          {error && (
            <p role="alert" className="text-sm text-danger">
              {t(error === 'cloud' ? 'startOver.cloudFailed' : 'startOver.failed')}
            </p>
          )}
          {error === 'cloud' && <HoldButton label={t('startOver.onlyHere')} busy={busy} onDone={() => void erase(true)} />}
        </div>
      </Dialog>
      {exporting && <ExportBackupDialog source={{ kind: 'now' }} onClose={() => setExporting(false)} />}
    </>
  );
}

/** Só dispara depois de segurar até o fim; soltar antes cancela. Funciona com dedo, mouse e teclado. */
export function HoldButton({ label, busy, onDone }: { label: string; busy: boolean; onDone: () => void }) {
  const { t } = useSettings();
  const [holding, setHolding] = useState(false);
  const timer = useRef(0);
  const stop = () => {
    window.clearTimeout(timer.current);
    setHolding(false);
  };
  const start = () => {
    if (busy) return;
    window.clearTimeout(timer.current);
    setHolding(true);
    timer.current = window.setTimeout(() => {
      setHolding(false);
      navigator.vibrate?.(60);
      onDone();
    }, HOLD_MS);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      data-quiet
      disabled={busy}
      onPointerDown={(e) => {
        // O dedo escorregar um pouco não cancela.
        e.currentTarget.setPointerCapture?.(e.pointerId);
        start();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          start();
        }
      }}
      onKeyUp={stop}
      onBlur={stop}
      className="relative h-14 w-full touch-none select-none overflow-hidden rounded-2xl bg-danger/15 font-bold text-danger disabled:opacity-60"
      style={{ WebkitUserSelect: 'none', WebkitTouchCallout: 'none' } as React.CSSProperties}
    >
      <span aria-hidden className="absolute inset-0 origin-left bg-danger/30" style={{ transform: `scaleX(${holding ? 1 : 0})`, transition: `transform ${holding ? HOLD_MS : 200}ms linear` }} />
      <span className="relative">{busy ? t('startOver.working') : holding ? t('startOver.holding') : label}</span>
    </button>
  );
}
