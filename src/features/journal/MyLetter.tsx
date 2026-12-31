import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { loadLetter } from '@/data/myLetterRepo';
import { buildFont, FAMILY, type Letters } from '@/domain/myLetter';

let current: FontFace | null = null;

/** Troca a letra de mão do app pela da pessoa. As que ela não escreveu continuam na letra comum. */
export async function wearLetter(letters: Letters | null): Promise<void> {
  if (typeof FontFace === 'undefined' || !document.fonts) return;
  const next = letters ? await new FontFace(FAMILY, buildFont(letters).buffer as ArrayBuffer).load().catch(() => null) : null;
  if (current) document.fonts.delete(current);
  if (next) document.fonts.add(next);
  current = next;
}

/** Fica ligado o tempo todo: a letra chega também no outro aparelho, pela sincronização. */
export function MyLetterFont() {
  const mine = useLiveQuery(() => loadLetter().catch(() => null), []);
  useEffect(() => {
    if (mine) void wearLetter(mine.on ? mine.letters : null);
  }, [mine]);
  return null;
}
