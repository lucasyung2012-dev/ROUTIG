import { Accessibility, ArrowLeftRight, Bell, DatabaseBackup, Globe, HardDrive, Info, Languages, LayoutGrid, LifeBuoy, Lock, Palette, PanelsTopLeft, ShieldCheck, Smartphone, Trash2, Trees, UserRound, Volume2, type LucideIcon } from 'lucide-react';

/** Seções de Settings com comportamento real (Parte 22). As que dependem de etapas futuras aparecem em Sobre. */
export const SETTINGS_SECTIONS = [
  { id: 'account', icon: UserRound },
  { id: 'appearance', icon: Palette },
  { id: 'language', icon: Languages },
  { id: 'region', icon: Globe },
  { id: 'navigation', icon: PanelsTopLeft },
  { id: 'park', icon: Trees },
  { id: 'modules', icon: LayoutGrid },
  { id: 'notifications', icon: Bell },
  { id: 'sounds', icon: Volume2 },
  { id: 'privacy', icon: ShieldCheck },
  { id: 'security', icon: Lock },
  { id: 'storage', icon: HardDrive },
  { id: 'backup', icon: DatabaseBackup },
  { id: 'trash', icon: Trash2 },
  { id: 'transfer', icon: ArrowLeftRight },
  { id: 'devices', icon: Smartphone },
  { id: 'accessibility', icon: Accessibility },
  { id: 'help', icon: LifeBuoy },
  { id: 'about', icon: Info },
] as const satisfies ReadonlyArray<{ id: string; icon: LucideIcon }>;

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]['id'];

export function isSettingsSection(id: string | undefined): id is SettingsSectionId {
  return SETTINGS_SECTIONS.some((s) => s.id === id);
}

export const iconOf = (id: SettingsSectionId): LucideIcon => SETTINGS_SECTIONS.find((s) => s.id === id)!.icon;

/** Como as seções aparecem: poucos grupos, o mais usado primeiro e o Campus 3D por último. */
export const SETTINGS_GROUPS = [
  { id: 'look', color: '#A045D8', items: ['appearance', 'sounds', 'accessibility'] },
  { id: 'you', color: '#5B3FE0', items: ['account', 'language', 'region'] },
  { id: 'modules', color: '#D34247', items: ['notifications', 'navigation', 'modules'] },
  { id: 'data', color: '#2F6FCC', items: ['trash', 'backup', 'transfer', 'devices', 'storage'] },
  { id: 'safety', color: '#0C8479', items: ['security', 'privacy'] },
  { id: 'more', color: '#5A6385', items: ['help', 'about', 'park'] },
] as const satisfies ReadonlyArray<{ id: string; color: string; items: readonly SettingsSectionId[] }>;
