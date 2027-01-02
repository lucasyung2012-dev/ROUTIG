const KEY = 'routig.penSeen';
let seen = false;

/** A caneta já encostou neste aparelho: daí em diante a mão apoiada não risca. */
export function penWasSeen(): boolean {
  if (seen) return true;
  try {
    seen = localStorage.getItem(KEY) === '1';
  } catch {
    /* sem armazenamento: vale só nesta sessão */
  }
  return seen;
}

export function markPenSeen(): void {
  if (penWasSeen()) return;
  seen = true;
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* só nesta sessão */
  }
}

/** Só para os testes. */
export const forgetPen = () => {
  seen = false;
  localStorage.removeItem(KEY);
};
