import { useEffect, useRef } from 'react';
import Dexie from 'dexie';
import { useSettings } from '@/app/SettingsProvider';
import { useToast } from '@/ui/toast';

const EVERY = 10_000;
const DEXIE = new Set<string>(Object.values(Dexie.errnames as unknown as Record<string, string>));

/** Erro do banco ou da memória do aparelho. Rede, permissão e compartilhar cancelado ficam de fora. */
export function isStorageError(e: unknown): boolean {
  const name = (e as { name?: unknown } | null)?.name;
  if (name === 'QuotaExceededError' || name === 'TransactionInactiveError') return true;
  // Gravação em lote que falhou: vem sem `inner`.
  if (name === 'BulkError' || e instanceof Dexie.ModifyError) return true;
  // "AbortError" e "NotFoundError" também vêm do compartilhar e do microfone: os do banco trazem `inner`.
  return typeof name === 'string' && DEXIE.has(name) && 'inner' in (e as object);
}

/** Gravação que falhou sem ninguém tratar: a pessoa fica sabendo, no máximo uma vez a cada 10 segundos. */
export function SaveErrors() {
  const { t } = useSettings();
  const toast = useToast();
  const say = useRef(() => undefined as void);
  say.current = () => toast.show(t('errors.saveFailed'), 'error');
  const last = useRef(-EVERY);
  useEffect(() => {
    const on = (e: PromiseRejectionEvent) => {
      if (!isStorageError(e.reason) || performance.now() - last.current < EVERY) return;
      last.current = performance.now();
      say.current();
    };
    window.addEventListener('unhandledrejection', on);
    return () => window.removeEventListener('unhandledrejection', on);
  }, []);
  return null;
}
