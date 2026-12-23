import { MODULE_COLORS } from '@/app/moduleColors';
import { MODULES, type ModuleId } from '@/app/modules';
import { useSettings } from '@/app/SettingsProvider';
import { cn } from '@/ui/cn';

const STEPS = ['a', 'b', 'c'] as const;

/** Um módulo explicado em três passos e um exemplo, na cor dele (dicas das telas e Ajuda). `wide`: no iPad os passos ficam lado a lado. */
export function ModuleGuide({ id, wide = false }: { id: ModuleId; wide?: boolean }) {
  const { t } = useSettings();
  const Icon = MODULES[id].icon;
  const [, to] = id === 'profile' || id === 'settings' ? ['#8B7BFF', '#5B3FE0'] : MODULE_COLORS[id];
  return (
    <div>
      <div className={cn('on-grid relative overflow-hidden rounded-2xl p-4 text-white', wide && 'md:py-3')} style={{ backgroundColor: to }}>
        <Icon className="absolute -right-3 -top-3 h-20 w-20 rotate-12 animate-float opacity-25" strokeWidth={1.6} aria-hidden />
        <p className="relative max-w-[80%] text-lg font-bold leading-tight">{t(`tips.modules.${id}.title`)}</p>
      </div>
      <ol className={cn('mt-4 flex flex-col', wide && 'md:mt-3 md:grid md:grid-cols-3 md:gap-4')}>
        {STEPS.map((s, i) => (
          <li key={s} className={cn('relative flex animate-fade-up gap-3 pb-4 last:pb-0', wide && 'md:pb-0')} style={{ animationDelay: `${i * 90}ms` }}>
            {i < STEPS.length - 1 && <span className={cn('absolute left-[15px] top-8 h-[calc(100%-2rem)] border-l-2 border-dashed border-line', wide && 'md:hidden')} aria-hidden />}
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: to }} aria-hidden>
              {i + 1}
            </span>
            <span className="pt-1 leading-snug text-fg">{t(`tips.modules.${id}.${s}`)}</span>
          </li>
        ))}
      </ol>
      <p className={cn('mt-4 rounded-2xl rounded-bl-md bg-surface-2 px-4 py-3 text-sm text-fg', wide && 'md:mt-3 md:py-2')}>
        <span className="font-semibold text-accent">{t('tips.example')}</span> {t(`tips.modules.${id}.ex`)}
      </p>
    </div>
  );
}
