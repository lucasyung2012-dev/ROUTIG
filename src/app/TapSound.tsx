import { useEffect } from 'react';
import { playTap, prepareSfx } from '@/services/sfx';

/** O Campus 3D tem os próprios sons. */
const OWN_SOUND = /^#\/campus/;

/** Trocar de tela ou de aba: uma nota curtinha, que muda a cada vez. O resto é o toque de madeira. */
const TABS = 'a, nav button, [role="tab"], [role="radio"]';

export function TapSound() {
  useEffect(() => {
    const click = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target.closest('a[href*="#/"], button, summary, [role="switch"]') : null;
      if (el && !el.matches('[data-quiet]') && !OWN_SOUND.test(location.hash)) playTap(el.matches(TABS) ? 'tab' : 'tap');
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
