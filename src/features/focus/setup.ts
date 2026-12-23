import { FOCUS_ENVIRONMENTS, FOCUS_KINDS, FOCUS_SOUNDS, type FocusEnvironment, type FocusKind, type FocusSound } from '@/domain/focus';
import type { EntityRef } from '@/domain/entity';

/** As últimas escolhas de Personalizar: o cartão de cima começa com elas. */
export interface FocusSetup {
  kind: FocusKind;
  taskId: string | null;
  ref: EntityRef | null;
  environment: FocusEnvironment;
  sound: FocusSound;
}

const KEY = 'routig.focus.setup';
let live: Pick<FocusSetup, 'taskId' | 'ref'> = { taskId: null, ref: null };

export function loadSetup(): FocusSetup {
  let v: Partial<FocusSetup> = {};
  try {
    v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<FocusSetup>;
  } catch {
    /* sem armazenamento: o padrão */
  }
  return {
    kind: FOCUS_KINDS.includes(v.kind!) ? v.kind! : 'free',
    environment: FOCUS_ENVIRONMENTS.includes(v.environment!) ? v.environment! : 'nature',
    sound: FOCUS_SOUNDS.includes(v.sound!) ? v.sound! : 'none',
    ...live,
  };
}

/** A tarefa ligada vale só enquanto a tela está aberta. */
export function saveSetup({ taskId, ref, ...rest }: FocusSetup): void {
  live = { taskId, ref };
  try {
    localStorage.setItem(KEY, JSON.stringify(rest));
  } catch {
    /* só desta vez */
  }
}
export const dropLink = (): void => {
  live = { taskId: null, ref: null };
};
