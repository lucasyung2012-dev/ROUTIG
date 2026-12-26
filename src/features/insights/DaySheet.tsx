import '@fontsource/patrick-hand/latin-400.css';
import { useEffect, useMemo, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSettings } from '@/app/SettingsProvider';
import { loadDayGoals } from '@/data/dayGoalsRepo';
import { clock, hoursText, sleepHours, type JournalSheet } from '@/domain/journal';
import { longTime } from '@/domain/route';
import type { ReportSection } from '@/domain/weeklyReport';
import { habitColor, lookFor, paint } from '@/features/today/routeLook';
import { drawDayPage, drawDayPhotos } from './dayPageArt';
import { BULLET, dayThings, rowTime, type ReportModel } from './weeklyReport';

const NIGHT = { title: 'dormir', icon: 'star' as const };

/**
 * O relatório do dia como folha do caderno. A tela mostra a própria imagem que será enviada:
 * humor, frase, foto e tempo de tela não entram nela. Quem usa leitor de tela lê a versão em texto.
 */
export function DaySheet({ model, sheet, locked, commentTitle, onImage }: { model: ReportModel; sheet: JournalSheet; locked: ReadonlySet<ReportSection>; commentTitle: string; onImage: (b: Blob[] | null) => void }) {
  const { t } = useSettings();
  const all = useLiveQuery(() => loadDayGoals(sheet.date), [sheet.date]);
  const goals = useMemo(() => (locked.has('goals') ? [] : all), [locked, all]);
  const things = useMemo(() => dayThings(sheet, locked), [sheet, locked]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const give = useRef(onImage);
  give.current = onImage;
  const linesOf = (id: string) => (model.blocks.find((b) => b.id === id)?.lines ?? []).map((l) => (l.startsWith(BULLET) ? l.slice(BULLET.length) : l));
  const habits = linesOf('habits');
  const left = linesOf('tasks');
  const extra = model.blocks.filter((b) => b.id === 'focus' || b.id === 'academy');
  const wake = sheet.entry?.wake ?? null;
  const slept = sleepHours(sheet.entry);
  const rows = things.map((x) => ({ key: x.key, look: lookFor(x.title, x.icon), title: x.title, time: rowTime(x, sheet.date, t), long: x.minutes ? longTime(x.minutes) : '', inner: !!x.inner }));
  if (sheet.nextBed != null) rows.push({ key: 'bed', look: lookFor(NIGHT.title, NIGHT.icon), title: t('weeklyReport.day.bed'), time: rowTime({ time: clock(sheet.nextBed), ...(sheet.nextBed < 720 ? { next: true as const } : {}) }, sheet.date, t), long: '', inner: false });
  const goalSub = (g: NonNullable<typeof goals>[number]) => [g.minutes ? longTime(g.minutes) : '', g.percent !== null ? t('weeklyReport.day.percent', { n: g.percent }) : t('weeklyReport.day.week', { done: g.days, total: g.perWeek })].filter(Boolean).join(' · ');

  useEffect(() => {
    if (!goals) return;
    let alive = true;
    const go = async () => {
      // A letra de mão precisa ter chegado, senão a folha sai com a letra comum.
      await document.fonts?.load('20px "Patrick Hand"', 'Aá').catch(() => undefined);
      const c = canvas.current;
      if (!alive || !c) return;
      const icon = (k: string) => words.current?.querySelector<SVGSVGElement>(`[data-row="${CSS.escape(k)}"] svg`) ?? null;
      const tint = (l: ReturnType<typeof lookFor>) => ({ color: paint(l).backgroundColor, ink: l.ink ?? '#ffffff' });
      const art = {
        title: model.title,
        date: model.period.replace('-feira', ''),
        note: model.partial ?? '',
        boxes: [
          ...(wake !== null ? [{ label: t('weeklyReport.day.wake'), value: clock(wake), color: '#e8a020' }] : []),
          ...(slept !== null ? [{ label: t('weeklyReport.day.sleep'), value: hoursText(slept), color: '#6a7cf0' }] : []),
          { label: t('weeklyReport.day.count'), value: String(things.length), color: '#30a46c' },
        ],
        route: { title: t('weeklyReport.day.route'), empty: t('weeklyReport.day.none'), rows: rows.map((r) => ({ icon: icon(r.key), ...tint(r.look), title: r.title, inner: r.inner, sub: [r.time, r.long].filter(Boolean).join(' · ') })) },
        habits: { title: t('weeklyReport.sections.habits'), rows: habits.map((name) => ({ name, color: habitColor({ name }) })) },
        goals: { title: t('weeklyReport.sections.goals'), rows: goals.map((g) => ({ icon: icon(`g${g.id}`), ...tint(lookFor(g.name, g.icon)), title: g.name, sub: goalSub(g), share: g.percent !== null ? g.percent / 100 : Math.min(1, g.days / Math.max(1, g.perWeek)) })) },
        extra: extra.map((b) => ({ title: b.title, lines: b.lines })),
        left: { title: t('weeklyReport.day.left'), rows: left },
        message: { title: commentTitle, text: model.comment ?? '' },
        footer: model.footer,
      };
      // Na tela, comprida e fácil de ler; para mandar, em fotos de letra grande.
      if (!drawDayPage(c, art)) return;
      const photos = drawDayPhotos(art, (n, total) => t('park2d.of', { n, total }));
      const files = await Promise.all(photos.map((x) => new Promise<Blob | null>((ok) => x.toBlob(ok, 'image/png'))));
      const ready = files.filter((b): b is Blob => !!b);
      if (alive && ready.length === photos.length && ready.length) give.current(ready);
    };
    void go();
    return () => {
      alive = false;
    };
    // As linhas saem todas do modelo, da folha e dos objetivos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, sheet, things, goals, commentTitle, t]);

  return (
    <section aria-label={model.title} className="mx-auto w-full max-w-lg" data-private="insights">
      <canvas ref={canvas} aria-hidden className="block h-auto w-full rounded-[6px_18px_18px_6px] shadow-[4px_4px_0_#cfcab8]" />
      <div ref={words} className="sr-only">
        <h2>{model.title}</h2>
        <p>{model.period}</p>
        {model.partial && <p>{model.partial}</p>}
        {wake !== null && <p>{slept === null ? t('weeklyReport.day.woke', { time: clock(wake) }) : t('weeklyReport.day.slept', { time: clock(wake), hours: hoursText(slept) })}</p>}
        <h3>{t('weeklyReport.day.route')}</h3>
        {!rows.length && <p>{t('weeklyReport.day.none')}</p>}
        <ol>
          {rows.map((r) => (
            <li key={r.key} data-row={r.key}>
              <r.look.icon aria-hidden />
              <span>{r.title}</span> {r.time && <span>{r.time}</span>} {r.long && <span>{r.long}</span>}
            </li>
          ))}
        </ol>
        {habits.length > 0 && <h3>{t('weeklyReport.sections.habits')}</h3>}
        <ul>{habits.map((h) => <li key={h}>{h}</li>)}</ul>
        {!!goals?.length && <h3>{t('weeklyReport.sections.goals')}</h3>}
        <ul>
          {goals?.map((g) => {
            const Icon = lookFor(g.name, g.icon).icon;
            return (
              <li key={g.id} data-row={`g${g.id}`}>
                <Icon aria-hidden />
                {g.name}: {goalSub(g)}
              </li>
            );
          })}
        </ul>
        {extra.map((b) => (
          <div key={b.id}>
            <h3>{b.title}</h3>
            {b.lines.map((l, i) => <p key={i}>{l}</p>)}
          </div>
        ))}
        {left.length > 0 && <h3>{t('weeklyReport.day.left')}</h3>}
        <ul>{left.map((l, i) => <li key={i}>{l}</li>)}</ul>
        {model.comment && <p>{model.comment}</p>}
      </div>
    </section>
  );
}
