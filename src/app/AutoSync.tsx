import { useEffect, useRef } from 'react';
import { liveQuery } from 'dexie';
import { getDb } from '@/data/db';
import { mendJournal } from '@/data/journalRepo';
import { mendGoalNames } from '@/data/quickKindsRepo';
import { mendProjectColors } from '@/data/projectsRepo';
import { useSettings } from '@/app/SettingsProvider';
import { googleNeedsLogin, startGoogleLogin } from '@/services/google';
import { useToast } from '@/ui/toast';
import { loadSyncState, syncNow, syncReady } from '@/data/syncRepo';

/** Espera depois de uma alteração antes de enviar (junta várias mudanças seguidas numa ida só). */
const AFTER_CHANGE_MS = 8000;
/** Com o app na tela, busca as mudanças dos outros aparelhos a cada minuto (barato: só baixa o que mudou). */
const VISIBLE_EVERY_MS = 60_000;

/**
 * Sincronização automática, se a conta estiver ligada neste aparelho:
 * - poucos segundos depois de cada alteração feita aqui (criar, editar, concluir, apagar);
 * - ao abrir o app, ao voltar para ele, ao voltar a internet e ao sair dele;
 * - a cada minuto enquanto o app está na tela, para receber o que mudou nos outros aparelhos.
 * Nunca abre janela de login sozinha. No Google, quando o acesso vence (~1 hora), oferece
 * "Reconectar" uma vez por abertura do app; um toque renova. Erros não interrompem nada.
 */
export function AutoSync() {
  const { t } = useSettings();
  const toast = useToast();
  const ui = useRef({ t, toast });
  ui.current = { t, toast };
  useEffect(() => {
    let asked = false;
    let running = false;
    let again = false;
    let timer = 0;
    const go = () => {
      const s = loadSyncState();
      if (!s.auto || !syncReady(s) || !navigator.onLine) return;
      if (s.provider === 'google' && googleNeedsLogin(s.clientId)) {
        if (!asked && document.visibilityState === 'visible') {
          asked = true;
          const { t, toast } = ui.current;
          toast.show(t('settings.sync.reconnectNotice'), 'info', { label: t('settings.sync.reconnect'), run: () => startGoogleLogin(s.clientId, s.email) }, { persistent: true });
        }
        return;
      }
      // Já sincronizando: roda de novo no fim, para levar o que mudou no meio.
      if (running) {
        again = true;
        return;
      }
      running = true;
      void syncNow(s, false)
        .then((r) => {
          // Outro aparelho apagou tudo: a tela recomeça do zero (os dados daqui já foram apagados).
          if (r.reset) window.location.reload();
        })
        .catch(() => undefined)
        .finally(() => {
          running = false;
          if (again) {
            again = false;
            go();
          }
        });
    };
    const soon = (ms: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(go, ms);
    };

    // O que o "+" guardou errado antes se conserta sozinho, e segue para os outros aparelhos.
    void mendProjectColors().catch(() => undefined);
    void mendGoalNames().catch(() => undefined);
    void mendJournal()
      .then((n) => n && ui.current.toast.show(ui.current.t('dayTalk.mended', { count: n }), 'success'))
      .catch(() => undefined);
    soon(4000);
    const id = window.setInterval(() => document.visibilityState === 'visible' && go(), VISIBLE_EVERY_MS);
    const vis = () => (document.visibilityState === 'hidden' ? go() : soon(1000));
    const online = () => soon(1000);
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('online', online);

    // Alteração local (o changelog só recebe o que foi feito neste aparelho, não o que chega da nuvem).
    let lastSeq: number | null = null;
    const sub = liveQuery(async () => (await getDb().changelog.orderBy('seq').last())?.seq ?? 0).subscribe({
      next: (seq) => {
        if (lastSeq !== null && seq !== lastSeq) soon(AFTER_CHANGE_MS);
        lastSeq = seq;
      },
      error: () => undefined,
    });

    return () => {
      window.clearTimeout(timer);
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('online', online);
      sub.unsubscribe();
    };
  }, []);
  return null;
}
