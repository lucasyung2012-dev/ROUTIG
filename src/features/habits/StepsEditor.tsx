import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import type { Habit } from '@/domain/habits';
import { newId } from '@/domain/ids';
import { IconButton } from '@/ui/IconButton';
import { Input } from '@/ui/Field';

type Items = NonNullable<Habit['steps']>;

/** Os passos da rotina: escreve, aperta "+" e vem o próximo. */
export function StepsEditor({ items, onChange }: { items: Items; onChange: (items: Items) => void }) {
  const { t } = useSettings();
  const [text, setText] = useState('');
  const add = () => {
    if (!text.trim() || items.length >= 20) return;
    onChange([...items, { id: newId('stp'), text: text.trim().slice(0, 200) }]);
    setText('');
  };
  return (
    <div className="flex flex-col gap-2">
      {items.map((s, i) => (
        <div key={s.id} className="flex min-h-12 items-center gap-3 rounded-2xl bg-surface-2 pl-4 pr-1">
          <span className="font-bold tabular text-accent">{i + 1}</span>
          <span className="min-w-0 flex-1 font-medium text-fg">{s.text}</span>
          <IconButton label={t('routine.removeStep', { name: s.text })} icon={<X className="h-4 w-4" />} onClick={() => onChange(items.filter((x) => x.id !== s.id))} />
        </div>
      ))}
      <div className="flex gap-2">
        <Input
          value={text}
          aria-label={t('routine.addStep')}
          placeholder={t(items.length ? 'routine.nextStep' : 'routine.firstStep')}
          maxLength={200}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            add();
          }}
        />
        <button type="button" onClick={add} disabled={!text.trim()} aria-label={t('routine.addStep')} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand text-white transition active:scale-95 disabled:opacity-40">
          <Plus className="h-5 w-5" aria-hidden />
        </button>
      </div>
    </div>
  );
}
