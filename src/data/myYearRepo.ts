import { nowIso } from '@/domain/ids';
import { emptyYear, type MyYear } from '@/domain/myYear';
import { getDb } from './db';

const key = (year: number) => `year.${year}`;

export async function loadMyYear(year: number): Promise<MyYear> {
  const v = (await getDb().kv.get(key(year)))?.value as Partial<MyYear> | undefined;
  return { ...emptyYear(), ...v };
}

/** Muda uma parte e devolve como estava, para poder desfazer. */
export async function changeMyYear(year: number, change: (y: MyYear) => MyYear): Promise<MyYear> {
  const db = getDb();
  return db.transaction('rw', db.kv, async () => {
    const before = await loadMyYear(year);
    await db.kv.put({ key: key(year), value: change(structuredClone(before)), updatedAt: nowIso() });
    return before;
  });
}
