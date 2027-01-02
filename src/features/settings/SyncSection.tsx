import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Cloud, ExternalLink, LogIn, LogOut, MonitorSmartphone, RefreshCw, Trash2, TriangleAlert } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { Input } from '@/ui/Field';
import { Surface } from '@/ui/Surface';
import { Switch } from '@/ui/Switch';
import { useToast } from '@/ui/toast';
import { autoJoin, connectGoogle, disconnect, joinWithCode, listDevices, loadSyncProblem, loadSyncState, removeDevice, saveSyncState, syncErrorCode, syncNow, type SyncDevice, type SyncState } from '@/data/syncRepo';
import { EraseForm } from '@/features/security/securityUi';
import { Dialog } from '@/ui/Dialog';
import { googleNeedsLogin, googleRedirectUri, startGoogleLogin, takeGoogleReturn } from '@/services/google';
import { CONFIG } from '@/config';
import { robotRenews } from '@/services/robot';

const KNOWN_ERRORS = ['no-client-id', 'bad-code', 'wrong-code', 'no-key', 'popup_closed', 'popup_failed_to_open', 'google-expired', 'google-denied', 'google-scope', 'google-other', 'robot-key'];

/**
 * Configurações → Conta e sincronização: manter os dados iguais entre iPad, iPhone e computador.
 * Os dados vão criptografados para a pasta do app no Google Drive.
 */
export function SyncSection() {
  const { t, settings, update: updateSettings } = useSettings();
  const toast = useToast();
  const [s, setS] = useState<SyncState>(loadSyncState);
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [clientInput, setClientInput] = useState(s.clientId);
  const [devices, setDevices] = useState<SyncDevice[] | null>(null);
  const [removing, setRemoving] = useState<SyncDevice | null>(null);
  const [erasing, setErasing] = useState(false);
  const loadDevices = () => run(async () => setDevices(await listDevices(s)));

  // Só fala de internet quando o pedido nem saiu do aparelho.
  const errorText = (code: string) => t(`settings.sync.errors.${code === 'generic' || KNOWN_ERRORS.includes(code) ? code : 'other'}` as 'settings.sync.errors.other', { code });
  const fail = (e: unknown) => {
    const m = e instanceof Error ? e.message : '';
    toast.show(errorText(KNOWN_ERRORS.includes(m) ? m : syncErrorCode(e)), 'error');
  };
  const problem = useLiveQuery(() => loadSyncProblem(), []);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  const update = (next: SyncState) => {
    saveSyncState(next);
    setS(next);
  };
  // Sem nome escolhido, vale o da conta. Depois a pessoa muda quando quiser.
  useEffect(() => {
    if (s.name && !settings.profile.displayName.trim()) void updateSettings((x) => (x.profile.displayName.trim() ? x : { ...x, profile: { ...x.profile, displayName: s.name.slice(0, 60) } }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.name]);

  /** Google: entrou na conta, já sincroniza. Só a chave antiga, de outra versão, ainda pede o código. */
  const link = async (from: SyncState) => {
    const joined = await autoJoin(from);
    setHasKey(joined === null);
    if (!joined) return;
    setS(joined);
    const r = await syncNow(joined);
    setS(r.state);
    toast.show(t('settings.sync.done', { count: r.changed, devices: r.devices }), 'success');
    if (r.reset) location.reload();
  };
  const finishGoogle = () =>
    run(async () => {
      const r = await connectGoogle(s);
      setS(r.state);
      await link(r.state);
    });

  // Volta do login: termina sozinho (só ao abrir a tela).
  const returned = useRef(false);
  useEffect(() => {
    if (returned.current) return;
    returned.current = true;
    const google = takeGoogleReturn();
    if (google?.error) fail(new Error(google.error));
    else if (google) void finishGoogle();
    else if (s.email && !s.key) void run(() => link(s));
  }, []);

  const fmt = (iso: string) => (iso ? new Intl.DateTimeFormat(settings.locale, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso)) : t('settings.sync.never'));
  const connected = !!s.email;

  return (
    <div className="flex flex-col gap-5">
      <h2 className="mt-3 flex items-center gap-2 text-xl font-bold tracking-tight text-fg">
        <Cloud className="h-6 w-6 text-accent" aria-hidden />
        {t('settings.sync.title')}
      </h2>
      {!s.key && <p className="-mt-3 text-[0.9375rem] leading-relaxed text-muted">{t('settings.sync.intro')}</p>}

          {/* 1. ID do cliente do Google Cloud (criado pelo dono) */}
          {!connected && !CONFIG.googleClientId && (
            <Surface className="flex flex-col gap-3">
              <h2 className="text-[0.9375rem] font-semibold text-fg">{t('settings.sync.step1')}</h2>
              <p className="text-sm text-muted">{t('settings.sync.clientHint')}</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input value={clientInput} onChange={(e) => setClientInput(e.target.value.trim())} placeholder="xxxxxxxx.apps.googleusercontent.com" aria-label={t('settings.sync.clientId')} />
                <Button variant="secondary" disabled={!clientInput.endsWith('.apps.googleusercontent.com')} onClick={() => update({ ...s, clientId: clientInput })}>
                  {t('common.save')}
                </Button>
              </div>
              <p className="text-xs text-subtle">
                {t('settings.sync.googleRedirect')} <code className="select-all break-all rounded bg-surface-2 px-1.5 py-0.5 text-fg">{googleRedirectUri()}</code>
              </p>
            </Surface>
          )}

          {/* 2. Entrar com o Google */}
          {(!s.key || googleNeedsLogin(s.clientId)) && <Surface className="flex flex-col gap-3">
            <h2 className="text-[0.9375rem] font-semibold text-fg">{t('settings.sync.step2')}</h2>
            {connected ? (
              <>
                <p className="text-sm text-fg">{t('settings.sync.signedAs', { email: s.email })}</p>
                {googleNeedsLogin(s.clientId) && (
                  <div className="flex flex-col gap-2 rounded-xl bg-warning/10 p-3">
                    <p className="text-sm text-fg">{t('settings.sync.reconnectNotice')}</p>
                    <Button variant="primary" icon={<RefreshCw className="h-4 w-4" />} disabled={busy} onClick={() => startGoogleLogin(s.clientId, s.email)} className="self-start">
                      {t('settings.sync.reconnect')}
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" icon={<LogIn className="h-4 w-4" />} disabled={!s.clientId || busy} onClick={() => startGoogleLogin(s.clientId)}>
                    {t('settings.sync.signIn')}
                  </Button>
                  {!robotRenews() && (
                    <Button variant="ghost" icon={<ExternalLink className="h-4 w-4" />} disabled={!s.clientId || busy} onClick={() => void finishGoogle()}>
                      {t('settings.sync.googleWindow')}
                    </Button>
                  )}
                </div>
                <p className="text-xs text-subtle">{t(robotRenews() ? 'settings.sync.googleSignInRobot' : 'settings.sync.googleSignInHint')}</p>
              </>
            )}
          </Surface>}

      {/* 3. Ligar o aparelho; a chave antiga ainda pede o código */}
      {connected && !s.key && (
        <Surface className="flex flex-col gap-3">
          {hasKey !== true && (
            <>
              <p className="text-base font-semibold text-fg">{t(busy ? 'settings.sync.linking' : 'settings.sync.notLinked')}</p>
              <Button variant="primary" icon={<RefreshCw className="h-4 w-4" />} loading={busy} onClick={() => void run(() => link(s))} className="self-start">
                {t('settings.sync.linkNow')}
              </Button>
            </>
          )}
          {hasKey === true && (
            <>
              <p className="text-sm text-muted">{t('settings.sync.oldKey')}</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" aria-label={t('settings.sync.code')} autoComplete="off" />
                <Button variant="primary" disabled={busy || code.replace(/[^A-Za-z0-9]/g, '').length !== 24} onClick={() => run(async () => setS(await joinWithCode(s, code)))}>
                  {t('settings.sync.join')}
                </Button>
              </div>
            </>
          )}
          <Button variant="ghost" icon={<LogOut className="h-4 w-4" />} disabled={busy} onClick={() => run(async () => setS(await disconnect(s)))} className="self-start">
            {t('settings.sync.disconnect')}
          </Button>
        </Surface>
      )}

      {/* 4. Sincronizar */}
      {s.key && (
        <Surface className="flex flex-col gap-4">
          <h2 className="break-words text-base font-semibold text-fg">{t('settings.sync.signedAs', { email: s.email })}</h2>
          <p className="text-sm text-muted">{t('settings.sync.last', { when: fmt(s.lastSync), count: s.lastChanged })}</p>
          {problem && (
            <p role="status" className="flex items-start gap-2 rounded-xl bg-warning/10 p-3 text-sm text-fg">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
              <span>{problem.code ? `${t('settings.sync.failed', { when: fmt(problem.at) })} ${errorText(problem.code)}` : t('settings.sync.filesMissing', { count: problem.files, when: fmt(problem.at) })}</span>
            </p>
          )}
          <label className="flex flex-col gap-1 text-sm text-fg">
            {t('settings.sync.deviceName')}
            <Input value={s.deviceName} onChange={(e) => update({ ...s, deviceName: e.target.value.slice(0, 40) })} />
          </label>
          <Switch label={t('settings.sync.auto')} hint={t('settings.sync.autoHint')} checked={s.auto} onChange={(on) => update({ ...s, auto: on })} />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              icon={<RefreshCw className="h-4 w-4" />}
              loading={busy}
              onClick={() =>
                run(async () => {
                  const r = await syncNow(s, true);
                  setS(r.state);
                  toast.show(t('settings.sync.done', { count: r.changed, devices: r.devices }), 'success');
                })
              }
            >
              {t('settings.sync.now')}
            </Button>
            <Button variant="ghost" icon={<LogOut className="h-4 w-4" />} disabled={busy} onClick={() => run(async () => setS(await disconnect(s)))}>
              {t('settings.sync.disconnect')}
            </Button>
          </div>
          <p className="text-sm text-muted">{t('settings.sync.privacy')}</p>
        </Surface>
      )}

      {/* Aparelhos nesta conta: ver quais estão ligados e tirar os que não existem mais. */}
      {s.key && (
        <Surface className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-[0.9375rem] font-semibold text-fg">
              <MonitorSmartphone className="h-4 w-4 text-accent" aria-hidden />
              {t('settings.sync.devices.title')}
            </h2>
            <Button variant="secondary" size="sm" icon={<RefreshCw className="h-4 w-4" />} disabled={busy} onClick={() => void loadDevices()}>
              {devices ? t('settings.sync.devices.refresh') : t('settings.sync.devices.show')}
            </Button>
          </div>
          <p className="text-sm text-muted">{t('settings.sync.devices.hint')}</p>
          {devices && (
            <ul className="flex flex-col divide-y divide-line rounded-xl ring-1 ring-line">
              {devices.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-fg">
                      {d.name || t('settings.sync.devices.unnamed')}
                      {d.current && <Badge tone="accent">{t('settings.sync.devices.current')}</Badge>}
                    </p>
                    <p className="text-xs text-muted">{d.unreadable ? t('settings.sync.devices.unreadable') : t('settings.sync.devices.last', { when: fmt(d.current ? s.lastSync || d.at : d.at) })}</p>
                  </div>
                  {!d.current && (
                    <Button variant="ghost" size="sm" icon={<Trash2 className="h-4 w-4" />} disabled={busy} onClick={() => setRemoving(d)}>
                      {t('settings.sync.devices.remove')}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Surface>
      )}

      {/* Apagar em todos os aparelhos: aqui, na nuvem e nos outros aparelhos conectados. */}
      {s.key && (
        <Surface className="flex flex-col gap-3 ring-1 ring-danger/30">
          <h2 className="flex items-center gap-2 text-[0.9375rem] font-semibold text-fg">
            <Trash2 className="h-4 w-4 text-danger" aria-hidden />
            {t('security.eraseAll.title')}
          </h2>
          <p className="text-sm text-muted">{t('security.eraseAll.intro')}</p>
          <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} disabled={busy} onClick={() => setErasing(true)} className="self-start">
            {t('security.eraseAll.open')}
          </Button>
        </Surface>
      )}
      <Dialog open={erasing} onClose={() => setErasing(false)} closeLabel={t('common.close')} title={t('security.eraseAll.title')}>
        <EraseForm allowExport everywhere={s} />
      </Dialog>

      <ConfirmDialog
        open={!!removing}
        title={t('settings.sync.devices.confirmTitle', { name: removing?.name || t('settings.sync.devices.unnamed') })}
        body={t('settings.sync.devices.confirmBody')}
        confirmLabel={t('settings.sync.devices.remove')}
        cancelLabel={t('common.cancel')}
        danger
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          const d = removing;
          setRemoving(null);
          if (!d) return;
          void run(async () => {
            const next = await removeDevice(s, d.id);
            setS(next);
            setDevices(await listDevices(next));
            toast.show(t('settings.sync.devices.removed'), 'success');
          });
        }}
      />
    </div>
  );
}
