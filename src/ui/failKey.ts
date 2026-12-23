import type { MessageKey } from '@/i18n';

/** Por que não salvou: nome repetido não é falta de espaço. */
export function failKey(e: unknown): MessageKey {
  const code = (e as { code?: unknown } | null)?.code;
  return code === 'duplicate' ? 'errors.duplicate' : code === 'future' ? 'errors.future' : 'errors.saveFailed';
}
