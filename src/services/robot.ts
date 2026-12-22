import { CONFIG } from '@/config';

/** O robô do ROUTIG na Cloudflare (worker/robo.js): renova o acesso do Google e manda os avisos. */
export const hasRobot = () => !!CONFIG.robotUrl;
/** O robô só renova o acesso do Google depois que o cliente OAuth existe (sem ele, valem só os avisos). */
export const robotRenews = () => hasRobot() && !!CONFIG.googleClientId;

/** Resposta de recusa do robô. `code` é o motivo curto (ex.: "entrar-de-novo"). */
export class RobotError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`robot-${code || status}`);
  }
}

export async function askRobot<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`${CONFIG.robotUrl}${path}`, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as { erro?: string };
  if (!r.ok) throw new RobotError(r.status, j.erro ?? '');
  return j as T;
}
