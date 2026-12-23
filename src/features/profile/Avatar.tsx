import { useRef } from 'react';
import { Camera } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { storeNoteFile } from '@/data/notesRepo';
import { useObjectUrl } from '@/features/files/useObjectUrl';
import { failKey } from '@/ui/failKey';
import { useToast } from '@/ui/toast';

/** A foto (ou a inicial) com o botão de trocar. */
export function Avatar() {
  const { settings, t, update } = useSettings();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const url = useObjectUrl(settings.profile.avatarFileId);
  const initial = (settings.profile.displayName.trim()[0] ?? 'R').toUpperCase();
  return (
    <div className="relative w-fit shrink-0">
      {url ? (
        <img src={url} alt={t('profile.avatar.alt')} className="h-20 w-20 rounded-3xl object-cover shadow-soft" />
      ) : (
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-brand text-3xl font-semibold text-white shadow-glow" aria-hidden>
          {initial}
        </div>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void storeNoteFile(f, f.name).then((s) => update((x) => ({ ...x, profile: { ...x.profile, avatarFileId: s.id } }))).catch((e: unknown) => toast.show(t(failKey(e)), 'error'));
        }}
      />
      <button type="button" onClick={() => input.current?.click()} className="absolute -bottom-2 -right-2 flex h-11 w-11 items-center justify-center rounded-full bg-surface text-fg shadow-lift ring-1 ring-line hover:bg-surface-2" aria-label={url ? t('profile.avatar.change') : t('profile.avatar.add')}>
        <Camera className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );
}
