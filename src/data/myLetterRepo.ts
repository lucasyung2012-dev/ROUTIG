import { nowIso } from '@/domain/ids';
import type { Letters } from '@/domain/myLetter';
import { getDb } from './db';

const KEY = 'my.letter';
export interface MyLetter {
  on: boolean;
  letters: Letters;
}

export async function loadLetter(): Promise<MyLetter> {
  return ((await getDb().kv.get(KEY))?.value as MyLetter | undefined) ?? { on: false, letters: {} };
}
export async function changeLetter(change: (l: MyLetter) => MyLetter): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.kv, async () => void (await db.kv.put({ key: KEY, value: change(await loadLetter()), updatedAt: nowIso() })));
}
