import { useSettings } from '@/app/SettingsProvider';
import { formatDateKey, todayKey, type DateKey } from '@/domain/dates';
import { episodes, isVerb, type Episode } from '@/domain/episodes';

/** A semana como episódio, com nome do que mais marcou. Tocar num antigo abre aquela semana. */
export function Episodes({ history, week, onWeek }: { history: ReadonlyArray<{ date: DateKey; title: string }>; week: DateKey; onWeek: (d: DateKey) => void }) {
  const { t, settings } = useSettings();
  const list = episodes(history, todayKey(), 60);
  const i = list.findIndex((e) => e.monday === week);
  const cur = list[i];
  if (!cur) return null;
  const name = (e: Episode) => (!e.star ? t('episodes.quiet') : isVerb(e.star) ? t('episodes.verb', { title: e.star.charAt(0).toLowerCase() + e.star.slice(1) }) : t('episodes.noun', { title: e.star }));
  const old = list.slice(i + 1, i + 4).filter((e) => e.star);
  return (
    <section aria-label={t('episodes.title')} className="overflow-hidden rounded-3xl bg-[#17070B] text-white lg:col-span-2">
      <div className="relative p-5" style={{ background: 'linear-gradient(120deg,#B3122B,#6E0A1E)' }}>
        <svg viewBox="0 0 120 90" className="absolute -right-3 -top-2 h-28 opacity-25" fill="none" stroke="#fff" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
          <rect x="16" y="26" width="88" height="54" rx="10" />
          <path d="M42 6l18 20L82 4M84 44v2M84 60v2" />
        </svg>
        <p className="font-bold text-[#FFD9A0]">{t('episodes.at', { season: cur.season, n: cur.number })}</p>
        <h2 className="mt-1 max-w-[85%] text-balance font-display text-3xl font-bold leading-tight">{name(cur)}</h2>
        {cur.star && cur.count > 1 && <p className="mt-1 font-medium">{t('episodes.times', { count: cur.count })}</p>}
      </div>
      {old.length > 0 && (
        <ul className="px-5 py-2" aria-label={t('episodes.before')}>
          {old.map((e) => (
            <li key={e.monday} className="border-b border-white/10 last:border-0">
              <button type="button" onClick={() => onWeek(e.monday)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left active:scale-[0.99]">
                <span className="w-10 shrink-0 font-display text-2xl font-bold tabular text-[#FF8FA0]">{e.number}</span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-semibold leading-snug">{name(e)}</span>
                  <span className="text-sm text-white/75">{formatDateKey(e.monday, settings.locale, { day: 'numeric', month: 'long' })}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
