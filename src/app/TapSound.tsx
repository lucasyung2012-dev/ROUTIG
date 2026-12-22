import { useEffect } from 'react';
import { playTap, prepareSfx } from '@/services/sfx';

/** O Campus 3D tem os próprios sons. */
const OWN_SOUND = /^#\/campus/;

/** Abas e itens do menu trocam de tela o tempo todo: ficam em silêncio, para o som não cansar. */
const QUIET = 'nav a, nav button, [role="tab"], [data-quiet]';

/** Um toque de madeira, baixinho, nos botões do app. */
export function TapSound() {
  useEffect(() => {
    const click = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target.closest('button, summary, [role="switch"]') : null;
      if (el && !el.matches(QUIET) && !OWN_SOUND.test(location.hash)) playTap();
    };
    document.addEventListener('pointerup', prepareSfx);
    document.addEventListener('click', click, true);
    return () => {
      document.removeEventListener('pointerup', prepareSfx);
      document.removeEventListener('click', click, true);
    };
  }, []);
  return null;
}
