import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, Download, KeyRound, Lock, LockOpen, ShieldCheck, Smartphone, Trash2, Wallet } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { eraseEverywhere, type SyncState } from '@/data/syncRepo';
import { PinError, eraseAllData, loadSecurity, removeAppPin, setAppPin, setLockAfter } from '@/data/securityRepo';
import { LOCK_AFTER, isValidPin, type LockAfter } from '@/domain/security';
import { ExportBackupDialog } from '@/features/backup/BackupPasswordDialogs';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Field, Input, Select } from '@/ui/Field';
import { useToast } from '@/ui/toast';
import { useAppLock } from './AppLock';

const digits = (v: string) => v.replace(/\D/g, '').slice(0, 8);

/** Settings → Segurança (Parte 26.2, 26.3 e 26.5). */
export function SecuritySection() {
  const { t } = useSettings();
  const toast = useToast();
  const lock = useAppLock();
  const cfg = useLiveQuery(() => loadSecurity(), []);
  const [pinOpen, setPinOpen] = useState(false);
  const [eraseOpen, setEraseOpen] = useState(false);
  if (!cfg) return null;
  const has = !!cfg.pin;
  return (
    <div className="flex flex-col gap-6">
      <section className="on-grid rounded-3xl p-5 text-white" style={{ backgroundColor: has ? '#0C7D63' : '#5A6385' }} aria-labelledby="sec-lock">
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-black/20">{has ? <Lock className="h-7 w-7" aria-hidden /> : <LockOpen className="h-7 w-7" aria-hidden />}</span>
          <div className="min-w-0">
            <h2 id="sec-lock" className="font-display text-2xl font-bold tracking-tight">{t('security.app.title')}</h2>
            <p className="leading-snug">{t(has ? 'security.app.on' : 'security.app.off')}</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => setPinOpen(true)} className="min-h-12 rounded-xl bg-white px-5 font-semibold text-[#14121C] transition active:scale-95">
            {t(has ? 'security.app.change' : 'security.app.set')}
          </button>
          {has && (
            <button type="button" onClick={lock.lockNow} className="min-h-12 rounded-xl bg-black/20 px-5 font-semibold transition active:scale-95">
              {t('security.app.lockNow')}
            </button>
          )}
        </div>
      </section>
      {has && (
          <Field label={t('security.app.after')}>
            {(id) => (
              <Select
                id={id}
                className="max-w-xs"
                value={cfg.lockAfterMin}
                onChange={(e) =>
                  void setLockAfter(Number(e.target.value) as LockAfter)
                    .then(lock.refresh)
                    .then(() => toast.show(t('security.saved')))
                }
              >
                {LOCK_AFTER.map((m) => (
                  <option key={m} value={m}>
                    {m === 0 ? t('security.app.always') : t('security.app.minutes', { count: m })}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
      <Link to="/finance" className="flex min-h-[4rem] items-center gap-3.5 transition active:opacity-70">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white" style={{ backgroundColor: '#0E8F83' }}>
          <Wallet className="h-5 w-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-fg">{t('security.finance.open')}</span>
          <span className="block text-sm text-muted">{t('security.finance.body')}</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-subtle" aria-hidden />
      </Link>
      <section aria-labelledby="sec-know">
        <h2 id="sec-know" className="text-xl font-bold tracking-tight text-fg">{t('security.limits.title')}</h2>
        <ul className="mt-2 flex flex-col gap-3">
          {([['protects', ShieldCheck], ['device', Smartphone], ['forgot', KeyRound]] as const).map(([k, Icon]) => (
            <li key={k} className="flex gap-3 leading-snug text-fg">
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
              {t(`security.limits.${k}`)}
            </li>
          ))}
        </ul>
      </section>
      <button type="button" onClick={() => setEraseOpen(true)} className="flex w-full items-center gap-3.5 rounded-2xl bg-danger/10 p-4 text-left transition active:scale-[0.98]">
        <Trash2 className="h-6 w-6 shrink-0 text-danger" aria-hidden />
        <span>
          <span className="block font-semibold text-danger">{t('security.erase.open')}</span>
          <span className="block text-sm text-muted">{t('security.erase.intro')}</span>
        </span>
      </button>

      {pinOpen && <AppPinDialog has={has} onClose={() => setPinOpen(false)} />}
      <Dialog open={eraseOpen} onClose={() => setEraseOpen(false)} closeLabel={t('common.close')} title={t('security.erase.title')}>
        <EraseForm allowExport />
      </Dialog>
    </div>
  );
}

/** Definir, trocar ou remover o PIN do app. */
function AppPinDialog({ has, onClose }: { has: boolean; onClose: () => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const lock = useAppLock();
  const [current, setCurrent] = useState('');
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await fn();
      await lock.refresh();
      toast.show(done, 'success');
      onClose();
    } catch (e) {
      toast.show(e instanceof PinError && e.code === 'wrong' ? t('security.pin.wrong') : t('security.pin.rule'), 'error');
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    if (!isValidPin(pin)) return toast.show(t('security.pin.rule'), 'error');
    if (pin !== again) return toast.show(t('security.pin.mismatch'), 'error');
    void run(() => setAppPin(pin, has ? current : undefined), t('security.pin.saved'));
  };
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={has ? t('security.app.change') : t('security.app.set')}
      description={t('security.pin.hint')}
      footer={
        <>
          {has && (
            <Button variant="danger" className="mr-auto" disabled={current.length < 4 || busy} onClick={() => void run(() => removeAppPin(current), t('security.pin.removed'))}>
              {t('security.pin.remove')}
            </Button>
          )}
          <Button variant="primary" loading={busy} disabled={pin.length < 4 || (has && current.length < 4)} onClick={save}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {has && <Field label={t('security.pin.current')}>{(id) => <Input id={id} type="password" inputMode="numeric" autoComplete="off" value={current} onChange={(e) => setCurrent(digits(e.target.value))} />}</Field>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t('security.pin.new')}>{(id) => <Input id={id} type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(digits(e.target.value))} />}</Field>
          <Field label={t('security.pin.repeat')}>{(id) => <Input id={id} type="password" inputMode="numeric" autoComplete="off" value={again} onChange={(e) => setAgain(digits(e.target.value))} />}</Field>
        </div>
      </div>
    </Dialog>
  );
}

/**
 * Apagar todos os dados deste aparelho, com confirmação forte: marcar que
 * entendeu e digitar a palavra. Depois, o app recomeça do zero.
 * Com `everywhere` (sincronização ligada): apaga também a cópia da nuvem e manda os outros
 * aparelhos apagarem na próxima sincronização; os aparelhos continuam conectados.
 */
export function EraseForm({ allowExport, everywhere }: { allowExport: boolean; everywhere?: SyncState }) {
  const { t } = useSettings();
  const toast = useToast();
  const [understood, setUnderstood] = useState(false);
  // Exportar antes de apagar: mesma janela do backup (protegido por senha por padrão).
  const [exporting, setExporting] = useState(false);
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = understood && word.trim().toUpperCase() === t('security.erase.word');
  const erase = async () => {
    setBusy(true);
    try {
      if (everywhere) await eraseEverywhere(everywhere);
      else await eraseAllData();
      window.location.hash = '#/';
      window.location.reload();
    } catch {
      setBusy(false);
      toast.show(t(everywhere ? 'security.eraseAll.failed' : 'security.erase.failed'), 'error');
    }
  };
  const items = everywhere ? (['records', 'files', 'cloud', 'others'] as const).map((k) => t(`security.eraseAll.items.${k}`)) : (['records', 'files', 'snapshots', 'settings'] as const).map((k) => t(`security.erase.items.${k}`));
  return (
    <div className="flex flex-col gap-3 text-sm">
      {everywhere && <p className="text-fg">{t('security.eraseAll.intro')}</p>}
      <p className="font-medium text-fg">{t(everywhere ? 'security.eraseAll.whatGoes' : 'security.erase.whatGoes')}</p>
      <ul className="flex list-disc flex-col gap-1 pl-5 text-fg">
        {items.map((label) => (
          <li key={label}>{label}</li>
        ))}
      </ul>
      <p className="text-muted">{t(everywhere ? 'security.eraseAll.stays' : 'security.erase.stays')}</p>
      {allowExport && (
        <Button
          variant="secondary"
          className="w-fit"
          icon={<Download className="h-4 w-4" />}
          onClick={() => setExporting(true)}
        >
          {t('security.erase.exportFirst')}
        </Button>
      )}
      {exporting && <ExportBackupDialog source={{ kind: 'now' }} onClose={() => setExporting(false)} />}
      <label className="flex items-start gap-3 text-fg">
        <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[rgb(var(--danger))]" />
        {t(everywhere ? 'security.eraseAll.understand' : 'security.erase.understand')}
      </label>
      <Field label={t('security.erase.typeWord', { word: t('security.erase.word') })}>
        {(id) => <Input id={id} autoComplete="off" autoCapitalize="characters" value={word} onChange={(e) => setWord(e.target.value)} />}
      </Field>
      <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} loading={busy} disabled={!ready || busy} onClick={() => void erase()}>
        {t(everywhere ? 'security.eraseAll.confirm' : 'security.erase.confirm')}
      </Button>
    </div>
  );
}
