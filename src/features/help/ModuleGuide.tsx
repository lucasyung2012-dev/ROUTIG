import { MODULE_COLORS } from '@/app/moduleColors';
import { MODULES, type ModuleId } from '@/app/modules';
import { useSettings } from '@/app/SettingsProvider';

const STEPS = ['a', 'b', 'c'] as const;

/** Um módulo explicado em três passos e um exemplo, na cor dele (dicas das telas e Ajuda). */
export function ModuleGuide({ id }: { id: ModuleId }) {
  const { t } = useSettings();
  const Icon = MODULES[id].icon;
  const [from, to] = id === 'profile' || id === 'settings' ? ['#8B7BFF', '#5B3FE0'] : MODULE_COLORS[id];
  return (
    <div>
      <div className="relative overflow-hidden rounded-2xl p-4 text-white" style={{ backgroundImage: `linear-gradient(140deg, ${from}, ${to})` }}>
        <Icon className="absolute -right-3 -top-3 h-20 w-20 rotate-12 animate-float opacity-25" strokeWidth={1.6} aria-hidden />
        <p className="relative max-w-[80%] text-lg font-bold leading-tight">{t(`tips.modules.${id}.title`)}</p>
      </div>
      <ol className="mt-4 flex flex-col">
        {STEPS.map((s, i) => (
          <li key={s} className="relative flex animate-fade-up gap-3 pb-4 last:pb-0" style={{ animationDelay: `${i * 90}ms` }}>
            {i < STEPS.length - 1 && <span className="absolute left-[15px] top-8 h-[calc(100%-2rem)] border-l-2 border-dashed border-line" aria-hidden />}
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: to }} aria-hidden>
              {i + 1}
            </span>
            <span className="pt-1 leading-snug text-fg">{t(`tips.modules.${id}.${s}`)}</span>
          </li>
        ))}
      </ol>
      <p className="mt-4 rounded-2xl rounded-bl-md bg-surface-2 px-4 py-3 text-sm text-fg">
        <span className="font-semibold text-accent">{t('tips.example')}</span> {t(`tips.modules.${id}.ex`)}
      </p>
    </div>
  );
}
