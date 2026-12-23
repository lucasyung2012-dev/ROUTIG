import { Play } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSettings } from '@/app/SettingsProvider';
import type { EntityRef } from '@/domain/entity';
import { ICON_KIND } from '@/domain/focusFacts';
import type { RouteIcon } from '@/domain/routeIcons';
import { Button } from '@/ui/Button';
import { useFocus } from './FocusProvider';

/** Um toque e o foco começa já ligado ao que está aberto. O tempo se guarda sozinho no fim. */
export function StartFocus({ refTo, icon, minutes = 25, variant = 'primary' }: { refTo: EntityRef; icon: RouteIcon; minutes?: number; variant?: 'primary' | 'secondary' }) {
  const { t } = useSettings();
  const focus = useFocus();
  const navigate = useNavigate();
  // Com um foco andando, a pílula dele já está na tela.
  if (focus.timer) return null;
  return (
    <Button
      variant={variant}
      icon={<Play className="h-5 w-5 fill-current" />}
      onClick={() => {
        focus.start({ mode: 'custom', kind: ICON_KIND[icon] ?? 'free', taskId: null, ref: refTo, environment: 'nature', sound: 'none', customMin: minutes });
        navigate('/focus');
      }}
    >
      {t('focusMore.start', { n: minutes })}
    </Button>
  );
}
