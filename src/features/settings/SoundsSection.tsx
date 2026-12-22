import { useState } from 'react';
import { Play } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { loadSfxPrefs, playSfx, prepareSfx, saveSfxPrefs, SFX, type SfxPrefs } from '@/services/sfx';
import { Field } from '@/ui/Field';
import { Surface } from '@/ui/Surface';
import { Switch } from '@/ui/Switch';

/** Configurações → Sons: ligar, volume e ouvir cada um. Vale só para este aparelho. */
export function SoundsSection() {
  const { t } = useSettings();
  const [p, setP] = useState(loadSfxPrefs);
  const set = (c: Partial<SfxPrefs>) => {
    const next = { ...p, ...c };
    setP(next);
    saveSfxPrefs(next);
    if (next.on) prepareSfx();
  };
  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <Surface className="flex flex-col gap-5">
        <Switch label={t('sfx.on')} hint={t('sfx.onHint')} checked={p.on} onChange={(on) => set({ on })} />
        {p.on && (
          <>
            <Switch label={t('sfx.taps')} hint={t('sfx.tapsHint')} checked={p.taps} onChange={(taps) => set({ taps })} />
            <Field label={t('sfx.volume')}>
              {(id) => <input id={id} type="range" min={0} max={1} step={0.05} value={p.volume} onChange={(e) => set({ volume: Number(e.target.value) })} onPointerUp={() => playSfx('added')} className="h-11 w-full accent-[rgb(var(--accent))]" />}
            </Field>
          </>
        )}
      </Surface>
      {p.on && (
        <Surface>
          <h2 className="font-semibold text-fg">{t('sfx.listen')}</h2>
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {SFX.map((name) => (
              <li key={name}>
                <button type="button" onClick={() => playSfx(name)} className="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-surface-2 px-3 text-left font-medium text-fg transition active:scale-[0.97]">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-white">
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden />
                  </span>
                  {t(`sfx.names.${name}`)}
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-subtle">{t('sfx.credit')}</p>
        </Surface>
      )}
    </div>
  );
}
