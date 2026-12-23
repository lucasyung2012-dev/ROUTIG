import { useState } from 'react';
import { CalendarDays, Check, Plus, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { addDays, formatDateKey, todayKey, type DateKey } from '@/domain/dates';
import { newId } from '@/domain/ids';
import { parseDate, stripDateTime } from '@/domain/inbox';
import { nextStepOf, started, type Milestone, type ProjectInput } from '@/domain/projects';
import { AutoTextarea } from '@/features/notes/BlockEditor';
import { forWhite } from '@/features/today/routeLook';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { Surface } from '@/ui/Surface';
import { cn } from '@/ui/cn';
import { useToast } from '@/ui/toast';

/** Uma linha vira um passo; "comprar cartolina amanhã" já sai com o dia. */
export function stepsFrom(text: string, today: DateKey): Milestone[] {
  return text
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[-•*–]|\d+[.)]|\[[ x]?\])\s*/i, '').trim())
    .filter(Boolean)
    .slice(0, 50)
    .map((l) => {
      const date = parseDate(l, today);
      return { id: newId('ms'), title: ((date && stripDateTime(l).trim()) || l).slice(0, 200), date, done: false, doneAt: null };
    });
}

/** Os passos do projeto numa lista de marcar. O primeiro que falta fica em destaque. */
export function Steps({ draft, change }: { draft: ProjectInput; change: (p: Partial<ProjectInput>) => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const today = todayKey();
  const [text, setText] = useState('');
  const all = draft.milestones;
  const color = forWhite(draft.color);
  // Com dia primeiro, na ordem dos dias; os outros ficam na ordem em que foram escritos.
  const list = [...all].sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'));
  const next = nextStepOf(all)?.id;
  const left = all.filter((m) => !m.done).length;
  const patch = (id: string, p: Partial<Milestone>) => change({ milestones: all.map((x) => (x.id === id ? { ...x, ...p } : x)) });
  const add = () => {
    const made = stepsFrom(text, today);
    if (!made.length) return;
    change({ milestones: [...all, ...made] });
    setText('');
    playSfx('added');
  };
  const day = (d: DateKey) => (d === today ? t('projects.today') : d === addDays(today, 1) ? t('projects.tomorrow') : null);
  return (
    <Surface className="flex flex-col gap-1">
      {all.length > 0 && (
        <p className="mb-2 px-1 text-xl font-bold tracking-tight text-fg" aria-live="polite">
          {left === 0 ? t('projects.stepsAll') : t('projects.stepsLeft', { count: left })}
        </p>
      )}
      <ol className="flex flex-col divide-y divide-line/60">
        {list.map((m) => (
          <li key={m.id} className="flex items-start gap-1 py-1">
            <button
              type="button"
              aria-pressed={m.done}
              aria-label={`${t('projects.milestoneDone')}: ${m.title}`}
              onClick={() => {
                change({ milestones: all.map((x) => (x.id === m.id ? { ...x, done: !m.done } : x)), ...(m.done ? {} : started(draft.status)) });
                playSfx(m.done ? 'tap' : left === 1 ? 'finish' : 'done');
              }}
              className="flex h-12 w-12 shrink-0 items-center justify-center active:scale-90"
            >
              <span className={cn('flex h-7 w-7 items-center justify-center rounded-lg border-2 transition', !m.done && m.id !== next && 'border-line')} style={m.done ? { backgroundColor: color, borderColor: color } : m.id === next ? { borderColor: draft.color } : undefined}>
                {m.done && <Check className="h-5 w-5 animate-pop text-white" strokeWidth={3} aria-hidden />}
              </span>
            </button>
            <div className="min-w-0 flex-1 py-2.5">
              <AutoTextarea
                value={m.title}
                maxLength={200}
                aria-label={t('projects.milestoneTitle')}
                onChange={(e) => patch(m.id, { title: e.target.value.replace(/\n/g, ' ') })}
                className={cn('w-full rounded-lg px-1 leading-snug focus:bg-surface-2', m.done ? 'text-muted line-through' : m.id === next ? 'font-semibold text-fg' : 'text-fg')}
              />
              {m.date && <DayBox late={!m.done && m.date < today} value={m.date} name={day(m.date)} title={m.title} onChange={(date) => patch(m.id, { date })} />}
            </div>
            {!m.date && !m.done && <DayBox value={null} name={null} title={m.title} onChange={(date) => patch(m.id, { date })} />}
            <button
              type="button"
              aria-label={t('projects.removeMilestone', { title: m.title })}
              onClick={() => {
                change({ milestones: all.filter((x) => x.id !== m.id) });
                toast.show(t('projects.milestoneRemoved', { title: m.title }), 'success', { label: t('notes.undo'), run: () => change({ milestones: all }) });
              }}
              className="flex h-12 w-11 shrink-0 items-center justify-center text-subtle hover:text-danger active:scale-90"
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          </li>
        ))}
      </ol>
      <form
        className={cn('flex items-start gap-1 pt-1', all.length > 0 && 'border-t border-line/60')}
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center text-subtle" aria-hidden>
          <Plus className="h-6 w-6" />
        </span>
        <AutoTextarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey) return;
            e.preventDefault();
            add();
          }}
          placeholder={t(all.length ? 'projects.addMilestone' : 'projects.firstStep')}
          aria-label={t('projects.addMilestone')}
          className="min-w-0 flex-1 rounded-lg px-1 py-3 text-fg placeholder:text-subtle"
        />
        {text.trim() && (
          <Button type="submit" variant="primary" size="sm" className="mt-1">
            {t('projects.addStep')}
          </Button>
        )}
      </form>
      {all.length > 0 && left === 0 && draft.status !== 'done' && (
        <Button variant="primary" className="mt-3" onClick={() => (change({ status: 'done' }), playSfx('finish'))}>
          {t('projects.finish')}
        </Button>
      )}
    </Surface>
  );
}

function DayBox({ value, name, title, late, onChange }: { value: DateKey | null; name: string | null; title: string; late?: boolean; onChange: (d: DateKey | null) => void }) {
  const { t, settings } = useSettings();
  return (
    <label className={cn('relative inline-flex shrink-0 items-center gap-1.5 rounded-lg text-sm font-medium focus-within:ring-2 focus-within:ring-accent', value ? 'px-1 pt-1' : 'h-12 w-11 justify-center text-subtle', late ? 'text-danger' : 'text-muted')}>
      <CalendarDays className={value ? 'h-4 w-4' : 'h-5 w-5'} aria-hidden />
      {value && (name ?? formatDateKey(value, settings.locale, { weekday: 'short', day: 'numeric', month: 'short' }))}
      <input
        type="date"
        aria-label={t('projects.stepDay', { title })}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker?.();
          } catch {
            /* o toque já abre o calendário */
          }
        }}
        className="absolute inset-0 h-full w-full min-w-0 cursor-pointer opacity-0"
      />
    </label>
  );
}
