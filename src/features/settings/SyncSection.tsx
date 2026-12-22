import { useEffect, useRef, useState } from 'react';
import { Check, Cloud, Copy, ExternalLink, LogIn, LogOut, MonitorSmartphone, RefreshCw, Trash2 } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { Input } from '@/ui/Field';
import { Segmented } from '@/ui/Segmented';
import { Surface } from '@/ui/Surface';
import { Switch } from '@/ui/Switch';
import { useToast } from '@/ui/toast';
import { autoJoin, connectDropbox, connectGoogle, createSyncKey, disconnect, joinWithCode, listDevices, loadSyncState, removeDevice, saveSyncState, syncNow, type SyncDevice, type SyncProvider, type SyncState } from '@/data/syncRepo';
import { EraseForm } from '@/features/security/securityUi';
import { Dialog } from '@/ui/Dialog';
import { googleNeedsLogin, googleRedirectUri, startGoogleLogin, takeGoogleReturn } from '@/services/google';
import { CONFIG } from '@/config';
import { robotRenews } from '@/services/robot';
import { dropboxRedirectUri, startDropboxLogin, takeDropboxReturn } from '@/services/dropbox';

const KNOWN_ERRORS = ['no-client-id', 'no-app-key', 'key-exists', 'bad-code', 'wrong-code', 'no-key', 'popup_closed', 'popup_failed_to_open', 'dbx-state', 'dbx-expired', 'dbx-denied', 'google-expired', 'google-denied', 'google-scope', 'google-other', 'robot-key'];

/**
 * Configurações → Conta e sincronização: manter os dados iguais entre iPad, iPhone e computador.
 * Os dados vão criptografados para a pasta do app no Google Drive ou no Dropbox.
 */
export function SyncSection() {
  const { t, settings, update: updateSettings } = useSettings();
  const toast = useToast();
  const [s, setS] = useState<SyncState>(loadSyncState);
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [code, setCode] = useState('');
  const [shownCode, setShownCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [clientInput, setClientInput] = useState(s.clientId);
  const [appKeyInput, setAppKeyInput] = useState(s.dbxKey);
  const [pasteMode, setPasteMode] = useState(false);
  const [dbxCode, setDbxCode] = useState('');
  const [devices, setDevices] = useState<SyncDevice[] | null>(null);
  const [removing, setRemoving] = useState<SyncDevice | null>(null);
  const [erasing, setErasing] = useState(false);
  const loadDevices = () => run(async () => setDevices(await listDevices(s)));

  const fail = (e: unknown) => {
    const m = e instanceof Error ? e.message : '';
    // Só fala de internet quando o pedido nem saiu do aparelho.
    const key = KNOWN_ERRORS.includes(m) ? m : e instanceof TypeError || !navigator.onLine ? 'generic' : 'other';
    toast.show(t(`settings.sync.errors.${key}` as 'settings.sync.errors.other', { code: m.slice(0, 40) || '?' }), 'error');
  };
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
  const finishDropbox = (c: string) =>
    run(async () => {
      const r = await connectDropbox(s, c);
      setS(r.state);
      setHasKey(r.hasKey);
      setPasteMode(false);
      setDbxCode('');
    });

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

  // Volta do login do Dropbox: termina sozinho com o código que veio no endereço (só ao abrir a tela).
  const returned = useRef(false);
  useEffect(() => {
    if (returned.current) return;
    returned.current = true;
    const back = takeDropboxReturn();
    if (back?.code) void finishDropbox(back.code);
    else if (back?.error) fail(new Error('dbx-denied'));
    const google = takeGoogleReturn();
    if (google?.error) fail(new Error(google.error));
    else if (google) void finishGoogle();
    else if (s.provider === 'google' && s.email && !s.key) void run(() => link(s));
  }, []);

  const fmt = (iso: string) => (iso ? new Intl.DateTimeFormat(settings.locale, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso)) : t('settings.sync.never'));
  const connected = !!s.email;
  const dropbox = s.provider === 'dropbox';

  return (
    <div className="flex flex-col gap-5">
      <h2 className="mt-3 flex items-center gap-2 text-xl font-bold tracking-tight text-fg">
        <Cloud className="h-6 w-6 text-accent" aria-hidden />
        {t('settings.sync.title')}
      </h2>
      {!s.key && <p className="-mt-3 text-[0.9375rem] leading-relaxed text-muted">{t('settings.sync.intro')}</p>}

      {/* Onde guardar: só antes de conectar (cada provedor tem a sua chave e os seus arquivos). */}
      {!connected && (
        <Surface className="flex flex-col gap-3">
          <h2 className="text-[0.9375rem] font-semibold text-fg">{t('settings.sync.providerTitle')}</h2>
          <Segmented<SyncProvider>
            label={t('settings.sync.providerTitle')}
            value={s.provider}
            onChange={(p) => update({ ...s, provider: p })}
            options={[
              { value: 'google', label: t('settings.sync.providers.google') },
              { value: 'dropbox', label: t('settings.sync.providers.dropbox') },
            ]}
            className="w-full sm:w-auto"
          />
          <p className="text-sm text-muted">{t(dropbox ? 'settings.sync.providerDropboxHint' : robotRenews() ? 'settings.sync.providerGoogleRobot' : 'settings.sync.providerGoogleHint')}</p>
        </Surface>
      )}

      {dropbox ? (
        <>
          {/* 1. Chave do app no Dropbox (criada pelo dono) */}
          {!connected && (
            <Surface className="flex flex-col gap-3">
              <h2 className="text-[0.9375rem] font-semibold text-fg">{t('settings.sync.dbxStep1')}</h2>
              <p className="text-sm text-muted">{t('settings.sync.dbxKeyHint')}</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input value={appKeyInput} onChange={(e) => setAppKeyInput(e.target.value.trim())} placeholder="abc123def456ghi" aria-label={t('settings.sync.dbxKey')} autoComplete="off" />
                <Button variant="secondary" disabled={!/^[a-z0-9]{8,}$/i.test(appKeyInput)} onClick={() => update({ ...s, dbxKey: appKeyInput })}>
                  {t('common.save')}
                </Button>
              </div>
              <p className="text-xs text-subtle">
                {t('settings.sync.dbxRedirect')} <code className="select-all break-all rounded bg-surface-2 px-1.5 py-0.5 text-fg">{dropboxRedirectUri()}</code>
              </p>
            </Surface>
          )}

          {/* 2. Entrar com o Dropbox */}
          <Surface className="flex flex-col gap-3">
            <h2 className="text-[0.9375rem] font-semibold text-fg">{t('settings.sync.dbxStep2')}</h2>
            {connected ? (
              <p className="text-sm text-fg">{t('settings.sync.signedAs', { email: s.email })}</p>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" icon={<LogIn className="h-4 w-4" />} disabled={!s.dbxKey || busy} onClick={() => run(() => startDropboxLogin(s.dbxKey, 'redirect'))}>
                    {t('settings.sync.dbxSignIn')}
                  </Button>
                  <Button
                    variant="ghost"
                    icon={<ExternalLink className="h-4 w-4" />}
                    disabled={!s.dbxKey || busy}
                    onClick={() =>
                      run(async () => {
                        await startDropboxLogin(s.dbxKey, 'code');
                        setPasteMode(true);
                      })
                    }
                  >
                    {t('settings.sync.dbxWithCode')}
                  </Button>
                </div>
                <p className="text-xs text-subtle">{t('settings.sync.dbxSignInHint')}</p>
                {pasteMode && (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input value={dbxCode} onChange={(e) => setDbxCode(e.target.value.trim())} placeholder={t('settings.sync.dbxCodePlaceholder')} aria-label={t('settings.sync.dbxCodePlaceholder')} autoComplete="off" />
                    <Button variant="primary" disabled={busy || dbxCode.length < 10} onClick={() => void finishDropbox(dbxCode)}>
                      {t('settings.sync.dbxConfirm')}
                    </Button>
                  </div>
                )}
              </>
            )}
          </Surface>
        </>
      ) : (
        <>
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
        </>
      )}

      {/* 3. Chave: criar (primeiro aparelho) ou entrar com o código (os outros) */}
      {connected && !s.key && (
        <Surface className="flex flex-col gap-3">
          {dropbox && <h2 className="text-[0.9375rem] font-semibold text-fg">{t('settings.sync.step3')}</h2>}
          {!dropbox && hasKey !== true && (
            <>
              <p className="text-base font-semibold text-fg">{t(busy ? 'settings.sync.linking' : 'settings.sync.notLinked')}</p>
              <Button variant="primary" icon={<RefreshCw className="h-4 w-4" />} loading={busy} onClick={() => void run(() => link(s))} className="self-start">
                {t('settings.sync.linkNow')}
              </Button>
            </>
          )}
          {dropbox && hasKey !== true && (
            <>
              <p className="text-sm text-muted">{t('settings.sync.firstDevice')}</p>
              <Button
                variant="primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const r = await createSyncKey(s);
                    setShownCode(r.code);
                    setS(r.state);
                  })
                }
                className="self-start"
              >
                {t('settings.sync.createKey')}
              </Button>
            </>
          )}
          {(dropbox ? hasKey !== false : hasKey === true) && (
            <>
              <p className="text-sm text-muted">{t(dropbox ? 'settings.sync.otherDevice' : 'settings.sync.oldKey')}</p>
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

      {shownCode && (
        <Surface className="flex flex-col gap-3 ring-2 ring-warning/40">
          <h2 className="text-[0.9375rem] font-semibold text-fg">{t('settings.sync.codeTitle')}</h2>
          <p className="text-sm text-muted">{t('settings.sync.codeHint')}</p>
          <code className="select-all rounded-xl bg-surface-2 px-4 py-3 text-center font-mono text-lg tracking-wider text-fg">{shownCode}</code>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={<Copy className="h-4 w-4" />} onClick={() => void navigator.clipboard?.writeText(shownCode).then(() => toast.show(t('settings.sync.copied'), 'success'))}>
              {t('settings.sync.copy')}
            </Button>
            <Button variant="primary" icon={<Check className="h-4 w-4" />} onClick={() => setShownCode('')}>
              {t('settings.sync.saved')}
            </Button>
          </div>
        </Surface>
      )}

      {/* 4. Sincronizar */}
      {s.key && (
        <Surface className="flex flex-col gap-4">
          <h2 className="break-words text-base font-semibold text-fg">{t('settings.sync.signedAs', { email: s.email })}</h2>
          <p className="text-sm text-muted">{t('settings.sync.last', { when: fmt(s.lastSync), count: s.lastChanged })}</p>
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
          <p className="text-sm text-muted">{t(dropbox ? 'settings.sync.privacyDropbox' : 'settings.sync.privacy')}</p>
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
