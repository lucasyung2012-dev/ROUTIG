import { useEffect } from 'react';
import { playTap, prepareSfx } from '@/services/sfx';

/** O Campus 3D tem os próprios sons. */
const OWN_SOUND = /^#\/campus/;

/** Um toque de madeira, baixinho, em cada botão ou link do app. */
export function TapSound() {
  useEffect(() => {
    const click = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target.closest('button, a[href], summary, [role="switch"], [role="tab"]') : null;
      if (el && !OWN_SOUND.test(location.hash)) playTap();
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
