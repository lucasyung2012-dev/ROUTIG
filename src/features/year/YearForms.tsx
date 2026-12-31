import { useState } from 'react';
import { useSettings } from '@/app/SettingsProvider';
import { BOSS_ART, itemOf, keepDone, linesOf, unlink, type Boss, type MyYear } from '@/domain/myYear';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Field, Input, Textarea } from '@/ui/Field';
import { Stepper } from '@/ui/Stepper';
import { cn } from '@/ui/cn';
import { BossArt } from './BossArt';

export type Editing = { kind: 'win' } | { kind: 'boss'; month: string } | { kind: 'mission' } | { kind: 'decision'; index: number } | { kind: 'build' } | { kind: 'paste' };

const listText = (l: ReadonlyArray<{ text: string; note?: string }>) => l.map((s) => (s.note ? `${s.text}: ${s.note}` : s.text)).join('\n');

/** Uma janela para cada parte. Lista é um texto com uma coisa por linha: dá para ditar. */
export function YearForm({ editing, data, monthName, back, onSave, onPaste, onClose }: { editing: Editing; data: MyYear; monthName: string; back: Boss | null; onSave: (change: (y: MyYear) => MyYear) => void; onPaste: (text: string) => boolean; onClose: () => void }) {
  const { t } = useSettings();
  const boss = editing.kind === 'boss' ? data.bosses[editing.month] : undefined;
  const decision = editing.kind === 'decision' ? data.decisions[editing.index] : undefined;
  const [title, setTitle] = useState(boss?.name ?? decision?.title ?? (editing.kind === 'mission' ? data.mission : editing.kind === 'build' ? data.build.title : ''));
  const [text, setText] = useState(editing.kind === 'win' ? data.win : editing.kind === 'boss' ? (boss?.rule ?? '') : listText(decision?.steps ?? (editing.kind === 'build' ? data.build.items : [])));
  const [art, setArt] = useState(boss?.art ?? 'reel');
  const [life, setLife] = useState(boss?.life ?? 10);
  const [auto, setAuto] = useState(boss?.auto ?? '');
  const [bad, setBad] = useState(false);
  const k = editing.kind;
  const name = title.trim();
  const save = () => {
    if (k === 'paste') return onPaste(text) ? onClose() : setBad(true);
    onSave((y) => {
      if (k === 'win') y.win = text.trim();
      if (k === 'mission') y.mission = name;
      if (k === 'boss') y.bosses[editing.month] = { ...(auto.trim() ? { auto: auto.trim() } : {}), name, art, life, rule: text.trim(), hits: y.bosses[editing.month]?.hits ?? [] };
      if (k === 'decision') y.decisions[editing.index] = { title: name, steps: keepDone(y.decisions[editing.index]?.steps ?? [], linesOf(text).map((l) => ({ text: l }))) };
      if (k === 'build') y.build = { title: name, items: keepDone(y.build.items, linesOf(text).map(itemOf)) };
      return y;
    });
    onClose();
  };
  const drop = () => {
    onSave((y) => {
      if (k === 'boss') delete y.bosses[editing.month];
      if (k === 'decision') y.decisions.splice(editing.index, 1);
      return y;
    });
    onClose();
  };
  const need = k === 'boss' || k === 'decision' || k === 'build' ? !name : !text.trim() && k === 'paste';
  return (
    <Dialog
      open
      form
      plain
      onClose={onClose}
      title={t(`myYear.edit.${k}`, { month: monthName })}
      closeLabel={t('common.close')}
      footer={
        <>
          {(boss || decision) && (
            <Button variant="ghost" onClick={drop}>
              {t('myYear.drop')}
            </Button>
          )}
          <Button variant="primary" disabled={need} onClick={save}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {k === 'boss' && !boss && back && (
          <Button variant="secondary" onClick={() => { setTitle(back.name); setArt(back.art); setLife(back.life); setText(back.rule); setAuto(back.auto ?? ''); }}>
            {t('myYear.comesBack', { name: back.name, count: back.life })}
          </Button>
        )}
        {k !== 'win' && k !== 'paste' && (
          <Field label={t(`myYear.edit.title.${k}`)}>{(id) => <Input id={id} value={title} maxLength={60} placeholder={t(`myYear.edit.hint.${k}`)} onChange={(e) => setTitle(e.target.value)} />}</Field>
        )}
        {k === 'boss' && (
          <>
            <div role="radiogroup" aria-label={t('myYear.edit.art')} className="grid grid-cols-4 gap-2">
              {BOSS_ART.map((a) => (
                <button key={a} type="button" role="radio" aria-checked={art === a} aria-label={t(`myYear.arts.${a}`)} onClick={() => setArt(a)} className={cn('rounded-2xl bg-[#c92a1f] p-1.5 transition active:scale-95', art === a ? 'ring-4 ring-accent' : 'opacity-60')}>
                  <BossArt id={a} className="w-full" />
                </button>
              ))}
            </div>
            <Stepper label={t('myYear.edit.life')} value={life} min={1} max={31} onChange={setLife} />
          </>
        )}
        {k !== 'mission' && (
          <Field label={t(`myYear.edit.text.${k}`)} error={bad ? t('myYear.edit.bad') : undefined}>
            {(id) => <Textarea id={id} value={text} rows={k === 'win' || k === 'boss' ? 3 : 7} onChange={(e) => { setText(k === 'paste' ? unlink(e.target.value) : e.target.value); setBad(false); }} />}
          </Field>
        )}
        {k === 'boss' && (
          <Field label={t('myYear.edit.auto')} hint={t('myYear.edit.autoHint')}>
            {(id) => <Input id={id} value={auto} maxLength={40} onChange={(e) => setAuto(e.target.value)} />}
          </Field>
        )}
      </div>
    </Dialog>
  );
}
