import { beforeEach, describe, expect, it } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { captureText } from '@/data/inboxRepo';
import { deliveriesOf } from '@/data/inboxSend';

const T = '2026-12-23';
describe('a Caixa de entrada reconhece o módulo', () => {
  beforeEach(() => setDbForTests(new RoutigDB(`test-send-${Math.random().toString(36).slice(2)}`)));
  const to = async (text: string) => (await deliveriesOf(await captureText(text), T)).map((d) => d.to);

  it('dinheiro, treino e o que não é de nenhum', async () => {
    expect(await to('Lanche 25')).toContain('finance');
    expect(await to('Supino 3x10 40kg')).toContain('sports');
    expect(await to('Ligar para a vó')).toEqual([]);
  });
  it('guarda no módulo, some da caixa e dá para desfazer', async () => {
    const item = await captureText('Lanche 25');
    const undo = await (await deliveriesOf(item, T))[0]!.send((c) => c);
    expect((await getDb().budgetEntries.toArray()).filter((e) => !e.deletedAt)).toMatchObject([{ amount: 25 }]);
    expect((await getDb().inbox.get(item.id))!.status).toBe('processed');
    await undo();
    expect((await getDb().budgetEntries.toArray()).filter((e) => !e.deletedAt)).toHaveLength(0);
    expect((await getDb().inbox.get(item.id))!.status).toBe('open');
  });
});
