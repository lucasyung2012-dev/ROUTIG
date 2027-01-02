import { useEffect, useSyncExternalStore, type RefObject } from 'react';

/**
 * "Só a caneta": uma regra só para a nota, a folha do dia e "Minha letra".
 * A caneta encosta e a mão apoiada para de riscar; "Usar o dedo" libera até a caneta encostar de novo.
 * O que a caneta liga vale só enquanto o app está aberto. Fica guardada apenas a escolha feita no botão.
 */
const CHOICE = 'routig.notes.penOnly';

function chosen(): boolean {
  try {
    // Versões de teste guardavam a trava para sempre.
    localStorage.removeItem('routig.penSeen');
    return localStorage.getItem(CHOICE) === '1';
  } catch {
    return false;
  }
}
let only = chosen();
/** O que as telas mostram: no meio de um traço, ainda o de antes. */
let shown = only;
const subs = new Set<() => void>();
const tell = () => {
  shown = only;
  subs.forEach((f) => f());
};

export const penOnlyNow = () => only;

export function choosePenOnly(on: boolean): void {
  only = on;
  try {
    localStorage.setItem(CHOICE, on ? '1' : '0');
  } catch {
    /* só nesta sessão */
  }
  tell();
}

/** A caneta encostou. O botão só aparece quando o traço acaba: nada se mexe embaixo da caneta. */
export function penTouched(): void {
  if (only) return;
  only = true;
  const end = () => {
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    tell();
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
}

export const usePenOnly = () =>
  useSyncExternalStore((f) => {
    subs.add(f);
    return () => void subs.delete(f);
  }, () => shown);

/**
 * No iPad, só `touch-action` não basta: o Safari às vezes começa a rolar a página quando a caneta
 * encosta e cancela o traço. Bloqueamos o toque direto no elemento (listener não passivo). Com
 * "Só a caneta", o dedo rola a página, a não ser que `holds` diga que o gesto é do desenho.
 */
export function useTouchGuard(ref: RefObject<Element>, holds: () => boolean): void {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const block = (ev: Event) => {
      const e = ev as TouchEvent;
      const stylus = [...e.touches, ...e.changedTouches].some((x) => (x as Touch & { touchType?: string }).touchType === 'stylus');
      if (!only || stylus || holds()) e.preventDefault();
    };
    el.addEventListener('touchstart', block, { passive: false });
    el.addEventListener('touchmove', block, { passive: false });
    return () => {
      el.removeEventListener('touchstart', block);
      el.removeEventListener('touchmove', block);
    };
    // `holds` só lê refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** Só para os testes. */
export const forgetPen = () => {
  only = chosen();
  tell();
};
