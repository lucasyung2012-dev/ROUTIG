import { useState } from 'react';
import { ClipboardPaste, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { saveReportCard } from '@/data/reportCardRepo';
import { todayKey } from '@/domain/dates';
import { parseReportCard, type ReportCard } from '@/domain/reportCard';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { IconButton } from '@/ui/IconButton';
import { failKey } from '@/ui/failKey';
import { useToast } from '@/ui/toast';

/** Colar o boletim: as matérias e as médias nascem prontas, sem cadastrar professor nem disciplina. */
export function ReportCardDialog({ yearId, onClose }: { yearId: string | null; onClose: () => void }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const [text, setText] = useState('');
  const [card, setCard] = useState<ReportCard | null>(null);
  const [none, setNone] = useState(false);
  const [busy, setBusy] = useState(false);

  const read = () => {
    const c = parseReportCard(text);
    setNone(!c.rows.length);
    if (c.rows.length) setCard(c);
  };
  const paste = async () => {
    try {
      setText(await navigator.clipboard.readText());
    } catch {
      toast.show(t('report.pasteBlocked'), 'info');
    }
  };
  const save = async () => {
    if (!card || busy) return;
    setBusy(true);
    try {
      const r = await saveReportCard(card, yearId, { mean: t('report.mean'), period: t('report.period'), label: todayKey().slice(0, 4) });
      playSfx('done');
      toast.show(r.kept.length ? t('report.savedKept', { count: r.grades, names: r.kept.join(', ') }) : t('report.saved', { subjects: card.rows.length, grades: r.grades }), 'success', { label: t('notes.undo'), run: () => void r.undo().then(() => toast.show(t('report.undone')), () => toast.show(t('today.failed'), 'error')) });
      onClose();
    } catch (e) {
      toast.show(t(failKey(e)), 'error');
      setBusy(false);
    }
  };
  const setScore = (r: number, c: number, raw: string) => {
    const v = raw.trim() === '' ? null : Number(raw.replace(',', '.'));
    if (v !== null && (!Number.isFinite(v) || v < 0 || v > card!.scale)) return;
    setCard({ ...card!, rows: card!.rows.map((x, i) => (i === r ? { ...x, scores: x.scores.map((s, j) => (j === c ? v : s)) } : x)) });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t('report.title')}
      description={t(card ? 'report.check' : 'report.hint')}
      footer={
        card ? (
          <>
            <Button variant="ghost" onClick={() => setCard(null)}>
              {t('common.back')}
            </Button>
            <Button variant="primary" loading={busy} disabled={!card.rows.length} onClick={() => void save()}>
              {t('report.save', { count: card.rows.length })}
            </Button>
          </>
        ) : (
          <Button variant="primary" disabled={!text.trim()} onClick={read}>
            {t('report.read')}
          </Button>
        )
      }
    >
      {!card ? (
        <div className="flex flex-col gap-3">
          <textarea value={text} onChange={(e) => (setNone(false), setText(e.target.value))} rows={7} aria-label={t('report.title')} placeholder={t('report.placeholder')} className="w-full resize-none rounded-2xl bg-surface-2 px-4 py-3 text-base text-fg outline-none ring-2 ring-inset ring-line transition placeholder:text-muted focus:ring-accent" />
          {none && (
            <p role="alert" className="text-sm text-danger">
              {t('report.none')}
            </p>
          )}
          <Button className="self-start" icon={<ClipboardPaste className="h-4 w-4" aria-hidden />} onClick={() => void paste()}>
            {t('report.paste')}
          </Button>
        </div>
      ) : (
        <div className="-mx-2 overflow-x-auto">
          <table className="w-full border-separate border-spacing-x-1 border-spacing-y-1.5 text-left">
            {card.columns.length > 0 && (
              <thead>
                <tr>
                  <th className="px-2 text-sm font-medium text-muted">{t('report.subject')}</th>
                  {card.columns.map((c, i) => (
                    <th key={i} className="w-16 text-center text-xs font-medium text-muted">
                      <button type="button" aria-label={t('report.dropColumn', { name: c })} onClick={() => setCard({ ...card, columns: card.columns.filter((_, j) => j !== i), rows: card.rows.map((r) => ({ ...r, scores: r.scores.filter((_, j) => j !== i) })) })} className="inline-flex min-h-9 items-center gap-0.5">
                        {c}
                        <X className="h-3 w-3" aria-hidden />
                      </button>
                    </th>
                  ))}
                  <th />
                </tr>
              </thead>
            )}
            <tbody>
              {card.rows.map((r, i) => (
                <tr key={i}>
                  <td className="min-w-[8.5rem]">
                    <input aria-label={t('report.subject')} value={r.name} maxLength={80} onChange={(e) => setCard({ ...card, rows: card.rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} className="h-11 w-full rounded-xl bg-surface-2 px-3 font-semibold text-fg outline-none focus:ring-2 focus:ring-accent" />
                  </td>
                  {r.scores.map((s, j) => (
                    <td key={j}>
                      {/* A chave recria o campo quando a nota muda por fora; digitando, vale o texto da pessoa. */}
                      <input aria-label={`${r.name}: ${card.columns[j]}`} inputMode="decimal" defaultValue={s === null ? '' : s.toLocaleString(settings.locale)} onChange={(e) => setScore(i, j, e.target.value)} className="h-11 w-full min-w-[3.25rem] rounded-xl bg-surface-2 text-center tabular text-fg outline-none focus:ring-2 focus:ring-accent" />
                    </td>
                  ))}
                  <td className="w-10">
                    <IconButton size="sm" label={t('report.dropRow', { name: r.name })} icon={<X className="h-4 w-4" />} onClick={() => setCard({ ...card, rows: card.rows.filter((_, j) => j !== i) })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Dialog>
  );
}
