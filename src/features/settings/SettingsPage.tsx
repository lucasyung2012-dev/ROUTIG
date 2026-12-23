import { NotificationsSection } from '@/features/notifications/NotificationsSection';
import { ParkSettingsSection } from '@/features/park/ParkSettingsSection';
import { TrashSection } from '@/features/trash/TrashSection';
import { Avatar } from '@/features/profile/Avatar';
import { SyncSection } from './SyncSection';
import { ReplayIntro } from '@/features/onboarding/ReplayIntro';
import { StartOver } from './StartOver';
import { PrivacySection } from './PrivacySection';
import { SecuritySection } from '@/features/security/securityUi';
import { TransferSection } from '@/features/transfer/TransferSection';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Eye, EyeOff, Monitor, Moon, RotateCcw, Star, Sun } from 'lucide-react';
import { MODULES, NAV_MODULE_IDS, type NavModuleId } from '@/app/modules';
import { useSettings } from '@/app/SettingsProvider';
import { APP_VERSION } from '@/app/version';
import { DB_SCHEMA_VERSION } from '@/data/db';
import { isMenuModule, moveModule, toggleIn, type Settings } from '@/domain/settings';
import { RoutigMark, logoPngUrl, useVectorApproved } from '@/brand/Logo';
import { VECTOR_APPROVED_AT } from '@/brand/mark';
import { formatBytes, getStorageStatus, requestPersistence, type StorageStatus } from '@/services/storage';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { Field, Input, Textarea } from '@/ui/Field';
import { IconButton } from '@/ui/IconButton';
import { PageHeader } from '@/ui/PageHeader';
import { Segmented } from '@/ui/Segmented';
import { LoadingState } from '@/ui/States';
import { SoundsSection } from './SoundsSection';
import { Surface } from '@/ui/Surface';
import { Switch } from '@/ui/Switch';
import { failKey } from '@/ui/failKey';
import { useToast } from '@/ui/toast';
import { cn } from '@/ui/cn';
import { DevicesSection, HelpSection, ModulesSection } from './moreSections';
import { BackupSection } from '@/features/backup/BackupSection';
import { LibraryStorage } from '@/features/library/LibraryStorage';
import { loadSyncState } from '@/data/syncRepo';
import { useObjectUrl } from '@/features/files/useObjectUrl';
import { MERGED, SETTINGS_GROUPS, iconOf, isSettingsSection, partsOf, type SettingsSectionId } from './sections';

/** Grava uma mudança e avisa se falhar. */
function useSave() {
  const { update, t } = useSettings();
  const toast = useToast();
  return (change: (s: Settings) => Settings, successMessage?: string) =>
    update(change).then(
      () => successMessage && toast.show(successMessage, 'success'),
      (e: unknown) => toast.show(t(failKey(e)), 'error'),
    );
}

export function SettingsIndexPage() {
  const { settings, t } = useSettings();
  const save = useSave();
  const [sync] = useState(loadSyncState);
  const photo = useObjectUrl(settings.profile.avatarFileId);
  const name = settings.profile.displayName.trim();
  return (
    <div className="flex max-w-5xl flex-col gap-7">
      <PageHeader title={t('settings.title')} description={t('settings.subtitle')} />
      <Link to="/settings/account" className="on-grid flex items-center gap-4 rounded-3xl p-5 text-white transition active:scale-[0.98]" style={{ backgroundColor: '#6542E0' }}>
        {photo ? <img src={photo} alt="" className="h-16 w-16 shrink-0 rounded-2xl object-cover" /> : <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-black/20 font-display text-3xl font-bold" aria-hidden>{(name[0] ?? 'R').toUpperCase()}</span>}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-2xl font-bold tracking-tight">{name || t('settings.sections.account')}</span>
          <span className="block leading-snug">{t(sync.email ? (sync.key ? 'settings.syncOn' : 'profile.almost') : 'settings.syncOff')}</span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0" aria-hidden />
      </Link>
      <section aria-labelledby="sg-theme">
        <h2 id="sg-theme" className="mb-2 text-xl font-bold tracking-tight text-fg">{t('settings.appearance.theme')}</h2>
        <ThemePicker value={settings.theme} onChange={(theme) => save((s) => ({ ...s, theme }))} />
      </section>
      <div className="grid items-start gap-7 lg:grid-cols-2">
        {SETTINGS_GROUPS.map(({ id, color, items }) => (
          <section key={id} aria-labelledby={`sg-${id}`}>
            <h2 id={`sg-${id}`} className="mb-1 text-xl font-bold tracking-tight text-fg">
              {t(`settings.groups.${id}`)}
            </h2>
            <ul className="divide-y divide-line/60">
              {items.map((x) => {
                const Icon = iconOf(x);
                return (
                  <li key={x}>
                    <Link to={`/settings/${x}`} className="group flex min-h-[4rem] items-center gap-3.5 py-2.5 transition active:opacity-70">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white transition-transform group-active:scale-90" style={{ backgroundColor: color }}>
                        <Icon className="h-5 w-5" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-fg">{t(`settings.pages.${x}`)}</span>
                        <span className="block text-sm leading-snug text-muted">{t(`settings.hints.${x}`)}</span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-subtle transition group-hover:translate-x-0.5" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <div className="flex flex-col gap-3">
          <ReplayIntro />
          <StartOver />
        </div>
      </div>
    </div>
  );
}

export function SettingsSectionPage() {
  const { section } = useParams();
  const { t } = useSettings();
  const known = isSettingsSection(section);
  // "Privacidade" abre a tela de Segurança já na parte dela.
  useEffect(() => {
    if (known && MERGED[section]) document.getElementById(`part-${section}`)?.scrollIntoView?.({ block: 'start' });
  }, [known, section]);
  // Perfil e conta são uma tela só.
  if (section === 'profile') return <Navigate to="/settings/account" replace />;
  if (!known) return <Navigate to="/settings" replace />;
  const page = MERGED[section] ?? section;
  const parts = partsOf(page);

  return (
    <div className="max-w-3xl">
      <Link to="/settings" className="mb-4 inline-flex min-h-11 items-center gap-1 rounded-xl bg-surface-2 px-3.5 text-sm font-semibold text-fg">
        <ChevronLeft className="h-4 w-4" aria-hidden />
        {t('settings.title')}
      </Link>
      <PageHeader title={t(`settings.pages.${page as Exclude<typeof page, keyof typeof MERGED>}`)} className="mb-6" />
      <div className="flex flex-col gap-9">
        {parts.map((id, i) => (
          <section key={id} id={`part-${id}`} aria-label={t(`settings.sections.${id}`)} className="scroll-mt-4">
            {i > 0 && <h2 className="mb-3 text-xl font-bold tracking-tight text-fg">{t(`settings.sections.${id}`)}</h2>}
            <SectionBody id={id} />
          </section>
        ))}
      </div>
    </div>
  );
}

export function SectionBody({ id }: { id: SettingsSectionId }) {
  switch (id) {
    case 'account':
      return (
        <div className="flex max-w-2xl flex-col gap-5">
          <ProfileSection />
          <SyncSection />
        </div>
      );
    case 'appearance':
      return <AppearanceSection />;
    case 'language':
      return <LanguageSection />;
    case 'region':
      return <RegionSection />;
    case 'navigation':
      return <NavigationSection />;
    case 'park':
      return <ParkSettingsSection />;
    case 'sounds':
      return <SoundsSection />;
    case 'accessibility':
      return <AccessibilitySection />;
    case 'storage':
      return <StorageSection />;
    case 'notifications':
      return <NotificationsSection />;
    case 'privacy':
      return <PrivacySection />;
    case 'security':
      return <SecuritySection />;
    case 'modules':
      return <ModulesSection />;
    case 'backup':
      return <BackupSection />;
    case 'trash':
      return <TrashSection />;
    case 'transfer':
      return <TransferSection />;
    case 'devices':
      return <DevicesSection />;
    case 'help':
      return <HelpSection />;
    case 'about':
      return <AboutSection />;
  }
}

function Row({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 py-5 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
      <div className="min-w-0 sm:max-w-xs">
        <div className="text-[0.9375rem] font-medium text-fg">{title}</div>
        {hint && <p className="mt-1 text-sm leading-relaxed text-muted">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function ProfileSection() {
  const { settings, t } = useSettings();
  const save = useSave();
  const [name, setName] = useState(settings.profile.displayName);
  const [bio, setBio] = useState(settings.profile.bio);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const timer = useRef<number>();

  // Salva sozinho meio segundo depois da última tecla.
  useEffect(() => {
    if (name === settings.profile.displayName && bio === settings.profile.bio) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      void save((s) => ({ ...s, profile: { ...s.profile, displayName: name.slice(0, 60), bio: bio.slice(0, 280) } })).then(() => setSavedAt(Date.now()));
    }, 500);
    return () => window.clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, bio]);
  // O nome chegou do Google com o campo ainda vazio.
  useEffect(() => {
    if (!name && settings.profile.displayName) setName(settings.profile.displayName);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.profile.displayName]);

  return (
    <Surface className="flex flex-col gap-5">
      <div className="flex items-end gap-5">
        <Avatar />
        <div className="min-w-0 flex-1">
          <Field label={t('settings.profile.displayName')}>
            {(id, d) => <Input id={id} aria-describedby={d} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={t('onboarding.displayNamePlaceholder')} />}
          </Field>
        </div>
      </div>
      <Field label={t('settings.profile.bio')} optionalLabel={t('common.optional')}>
        {(id, d) => <Textarea id={id} aria-describedby={d} rows={2} value={bio} maxLength={280} onChange={(e) => setBio(e.target.value)} placeholder={t('settings.profile.bioPlaceholder')} />}
      </Field>
      <div className="flex items-center justify-between text-xs text-subtle">
        <span>{t('profile.private')}</span>
        <span aria-live="polite">{savedAt ? t('common.saved') : ''}</span>
      </div>
    </Surface>
  );
}

export function ThemePicker({ value, onChange }: { value: Settings['theme']; onChange: (v: Settings['theme']) => void }) {
  const { t } = useSettings();
  return (
    <Segmented
      label={t('settings.appearance.theme')}
      value={value}
      onChange={onChange}
      options={[
        { value: 'auto', label: t('theme.auto'), icon: <Monitor className="h-4 w-4" aria-hidden /> },
        { value: 'light', label: t('theme.light'), icon: <Sun className="h-4 w-4" aria-hidden /> },
        { value: 'dark', label: t('theme.dark'), icon: <Moon className="h-4 w-4" aria-hidden /> },
      ]}
    />
  );
}

function AppearanceSection() {
  const { settings, t } = useSettings();
  const save = useSave();
  return (
    <Surface>
      <Row title={t('settings.appearance.theme')} hint={t('settings.appearance.themeHint')}>
        <ThemePicker value={settings.theme} onChange={(theme) => save((s) => ({ ...s, theme }))} />
      </Row>
    </Surface>
  );
}

function LanguageSection() {
  const { settings, t } = useSettings();
  const save = useSave();
  return (
    <Surface>
      <Row title={t('settings.language.label')} hint={t('settings.language.hint')}>
        <Segmented
          label={t('settings.language.label')}
          value={settings.locale}
          onChange={(locale) => save((s) => ({ ...s, locale }))}
          options={[
            { value: 'pt-BR', label: t('locale.pt-BR') },
            { value: 'en', label: t('locale.en') },
          ]}
        />
      </Row>
    </Surface>
  );
}

function RegionSection() {
  const { settings, t } = useSettings();
  const save = useSave();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const example = new Intl.DateTimeFormat(settings.locale, { dateStyle: 'full', timeStyle: 'short' }).format(new Date());
  return (
    <Surface className="divide-y divide-line/70">
      <Row title={t('settings.region.weekStart')}>
        <Segmented
          label={t('settings.region.weekStart')}
          value={String(settings.weekStartsOn) as '0' | '1'}
          onChange={(v) => save((s) => ({ ...s, weekStartsOn: v === '0' ? 0 : 1 }))}
          options={[
            { value: '1', label: t('weekday.monday') },
            { value: '0', label: t('weekday.sunday') },
          ]}
        />
      </Row>
      <Row title={t('settings.region.timezone')}>
        <span className="text-sm text-muted">{tz}</span>
      </Row>
      <Row title={t('settings.region.dateExample')}>
        <span className="text-sm text-muted">{example}</span>
      </Row>
    </Surface>
  );
}

function NavigationSection() {
  const { settings, t } = useSettings();
  const save = useSave();
  const order = settings.nav.order.filter(isMenuModule);
  const move = (id: NavModuleId, d: -1 | 1) => save((s) => ({ ...s, nav: { ...s.nav, order: [...moveModule(s.nav.order.filter(isMenuModule), id, d), ...s.nav.order.filter((x) => !isMenuModule(x))] } }));

  return (
    <div className="flex flex-col gap-6">
      <Surface>
        <Switch
          label={t('settings.navigation.compact')}
          hint={t('settings.navigation.compactHint')}
          checked={settings.nav.collapsed}
          onChange={(collapsed) => save((s) => ({ ...s, nav: { ...s.nav, collapsed } }))}
        />
      </Surface>

      <Surface padded={false}>
        <div className="flex flex-col gap-3 p-5 pb-3 sm:flex-row sm:items-start sm:justify-between sm:p-6 sm:pb-3">
          <div>
            <h2 className="text-[0.9375rem] font-semibold text-fg">{t('settings.navigation.orderTitle')}</h2>
            <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">{t('settings.navigation.orderHint')}</p>
          </div>
          <Button
            size="sm"
            variant="ghost"
            icon={<RotateCcw className="h-4 w-4" aria-hidden />}
            onClick={() => save((s) => ({ ...s, nav: { ...s.nav, order: [...NAV_MODULE_IDS] } }), t('settings.navigation.resetDone'))}
          >
            {t('settings.navigation.reset')}
          </Button>
        </div>
        <ol className="px-2 pb-2 sm:px-3 sm:pb-3">
          {order.map((id, index) => {
            const def = MODULES[id];
            const Icon = def.icon;
            const hidden = settings.nav.hidden.includes(id);
            const fav = settings.nav.favorites.includes(id);
            const name = t(`modules.${id}`);
            return (
              <li key={id} className={cn('flex items-center gap-2 rounded-xl px-2 py-1.5 sm:px-3', hidden && 'opacity-50')}>
                <span className="w-6 text-right text-xs tabular text-subtle">{index + 1}</span>
                <Icon className="h-[18px] w-[18px] shrink-0 text-muted" aria-hidden />
                <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-medium text-fg">{name}</span>
                <IconButton
                  size="sm"
                  label={`${t('common.moveUp')}: ${name}`}
                  icon={<ArrowUp className="h-4 w-4" />}
                  disabled={index === 0}
                  onClick={() => move(id, -1)}
                />
                <IconButton
                  size="sm"
                  label={`${t('common.moveDown')}: ${name}`}
                  icon={<ArrowDown className="h-4 w-4" />}
                  disabled={index === order.length - 1}
                  onClick={() => move(id, 1)}
                />
                <IconButton
                  size="sm"
                  label={`${fav ? t('common.unfavorite') : t('common.favorite')}: ${name}`}
                  active={fav}
                  icon={<Star className={cn('h-4 w-4', fav && 'fill-amber text-amber')} />}
                  onClick={() => save((s) => ({ ...s, nav: { ...s.nav, favorites: toggleIn(s.nav.favorites, id) } }))}
                />
                {def.hideable ? (
                  <IconButton
                    size="sm"
                    label={`${hidden ? t('common.show') : t('common.hide')}: ${name}`}
                    icon={hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    onClick={() => save((s) => ({ ...s, nav: { ...s.nav, hidden: toggleIn(s.nav.hidden, id) } }))}
                  />
                ) : (
                  <span className="flex h-9 w-9 items-center justify-center" title={t('settings.navigation.alwaysVisible')}>
                    <Eye className="h-4 w-4 text-subtle" aria-label={t('settings.navigation.alwaysVisible')} />
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </Surface>
    </div>
  );
}

function AccessibilitySection() {
  const { settings, t } = useSettings();
  const save = useSave();
  return (
    <Surface className="divide-y divide-line/70">
      <Row title={t('settings.accessibility.fontSize')}>
        <Segmented
          label={t('settings.accessibility.fontSize')}
          value={settings.fontSize}
          onChange={(fontSize) => save((s) => ({ ...s, fontSize }))}
          options={[
            { value: 'small', label: t('settings.accessibility.small') },
            { value: 'normal', label: t('settings.accessibility.normal') },
            { value: 'large', label: t('settings.accessibility.large') },
            { value: 'xlarge', label: t('settings.accessibility.xlarge') },
          ]}
        />
      </Row>
      <div className="pt-5">
        <Switch
          label={t('settings.accessibility.reduceMotion')}
          hint={t('settings.accessibility.reduceMotionHint')}
          checked={settings.reduceMotion}
          onChange={(reduceMotion) => save((s) => ({ ...s, reduceMotion }))}
        />
      </div>
    </Surface>
  );
}

function StorageSection() {
  const { settings, t } = useSettings();
  const toast = useToast();
  const [status, setStatus] = useState<StorageStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void getStorageStatus().then((s) => alive && setStatus(s));
    return () => {
      alive = false;
    };
  }, []);

  const persistLabel =
    status?.persisted === true ? t('settings.storage.persistedYes') : status?.persisted === false ? t('settings.storage.persistedNo') : t('settings.storage.persistedUnknown');

  return (
    <div className="flex flex-col gap-6">
      <Surface>
        <h2 className="text-[0.9375rem] font-semibold text-fg">{t('settings.storage.where')}</h2>
        <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">{t('settings.storage.whereBody')}</p>
      </Surface>
      <Surface className="divide-y divide-line/70">
        {!status ? (
          <LoadingState label={t('common.loading')} lines={2} />
        ) : (
          <>
            {status.supported ? (
              <>
                <Row title={t('settings.storage.usage')}>
                  <span className="text-sm tabular text-muted">{formatBytes(status.usageBytes, settings.locale)}</span>
                </Row>
                <Row title={t('settings.storage.quota')}>
                  <span className="text-sm tabular text-muted">{formatBytes(status.quotaBytes, settings.locale)}</span>
                </Row>
              </>
            ) : (
              <p className="pb-5 text-sm text-muted">{t('settings.storage.unsupported')}</p>
            )}
            <Row title={t('settings.storage.persisted')} hint={persistLabel}>
              {status.persisted !== true && (
                <Button
                  size="sm"
                  loading={busy}
                  onClick={async () => {
                    setBusy(true);
                    const granted = await requestPersistence();
                    setBusy(false);
                    setStatus(await getStorageStatus());
                    toast.show(granted ? t('settings.storage.persistGranted') : t('settings.storage.persistDenied'), granted ? 'success' : 'info');
                  }}
                >
                  {t('settings.storage.requestPersist')}
                </Button>
              )}
            </Row>
            <Row title={t('settings.storage.schema')}>
              <span className="text-sm tabular text-muted">v{DB_SCHEMA_VERSION}</span>
            </Row>
          </>
        )}
      </Surface>
      <p className="text-sm text-subtle">{t('settings.storage.backupLater')}</p>
      <LibraryStorage />
    </div>
  );
}

function AboutSection() {
  const { settings, t, tl } = useSettings();
  const vectorApproved = useVectorApproved();
  const approvedIso = VECTOR_APPROVED_AT ? `${VECTOR_APPROVED_AT}T12:00:00` : settings.brand.approvedAt;
  const approvedAt = approvedIso ? new Intl.DateTimeFormat(settings.locale, { dateStyle: 'medium' }).format(new Date(approvedIso)) : '';
  return (
    <div className="flex flex-col gap-6">
      <Surface className="flex flex-col gap-5 xl:flex-row xl:items-center">
        <div className="flex shrink-0 gap-3">
          <img src={logoPngUrl} alt="" className="h-20 w-20 rounded-2xl" />
          <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[#080B1C] p-2">
            <RoutigMark className="h-full w-full" />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[0.9375rem] font-semibold text-fg">{t('settings.about.logoTitle')}</h2>
            <Badge tone={vectorApproved ? 'success' : 'warning'}>
              {vectorApproved ? t('logo.statusApproved') : t('logo.statusPending')}
            </Badge>
          </div>
          <p className="mt-1 text-sm leading-relaxed text-muted">{t('settings.about.logoBody')}</p>
          <p className="mt-1 text-xs text-subtle">
            {vectorApproved ? t('settings.about.logoStatusVector', { date: approvedAt }) : t('settings.about.logoStatusPng')}
          </p>
        </div>
        <Link to="/settings/logo" className="inline-flex h-11 w-fit shrink-0 items-center rounded-xl bg-accent px-4 text-[0.9375rem] font-semibold text-white">
          {t('settings.about.logoCompare')}
        </Link>
      </Surface>

      <Surface className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <h2 className="text-[0.9375rem] font-semibold text-fg">{t('settings.about.designSystem')}</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">{t('settings.about.designSystemBody')}</p>
        </div>
        <Link to="/design" className="inline-flex h-11 shrink-0 items-center rounded-xl bg-surface-2 px-4 text-[0.9375rem] font-medium text-fg ring-1 ring-inset ring-line hover:bg-surface-3">
          {t('settings.about.openDesignSystem')}
        </Link>
      </Surface>

      <Surface className="divide-y divide-line/70">
        <div className="pb-5">
          <div className="text-[0.9375rem] font-medium text-fg">{t('settings.about.version')}</div>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            <span className="tabular font-medium text-fg">{APP_VERSION}</span> · {t('settings.about.build')}
          </p>
        </div>
        <div className="py-5">
          <div className="text-[0.9375rem] font-medium text-fg">{t('settings.about.upcoming')}</div>
          <p className="mt-1 text-sm text-muted">{t('settings.about.upcomingBody')}</p>
          <ul className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {tl('settings.about.upcomingItems').map((item) => (
              <li key={item} className="flex items-center gap-2 text-sm text-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-subtle" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="pt-5">
          <div className="text-[0.9375rem] font-medium text-fg">{t('settings.about.limitsTitle')}</div>
          <ul className="mt-3 flex flex-col gap-2.5">
            {tl('settings.about.limits').map((item) => (
              <li key={item} className="flex items-start gap-2 text-sm leading-relaxed text-muted">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-warning" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </Surface>
    </div>
  );
}
