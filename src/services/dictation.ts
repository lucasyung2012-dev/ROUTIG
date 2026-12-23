import { askRobot, hasRobot } from './robot';

/** O ditado do ROUTIG: a fala vai para o robô, vira texto e não fica guardada lá. */
export const DICTATION_MAX_SECONDS = 120;

let known: Promise<boolean> | null = null;
/** O robô desta pessoa já sabe ouvir? Sem internet, pergunta de novo na próxima vez. */
export function dictationReady(): Promise<boolean> {
  if (!hasRobot()) return Promise.resolve(false);
  known ??= askRobot<{ ditado?: boolean }>('/').then(
    (r) => !!r.ditado,
    () => {
      known = null;
      return false;
    },
  );
  return known;
}
export const forgetDictation = () => {
  known = null;
};

const base64 = (blob: Blob) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, ''));
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });

/** `words`: nomes que a pessoa usa (Kumon, Hunger Games), para o robô escrever certo. */
export async function transcribe(blob: Blob, words: readonly string[], lang: string): Promise<string> {
  const r = await askRobot<{ texto: string }>('/ditado', { audio: await base64(blob), lingua: lang.slice(0, 2), palavras: [...new Set(words)].join(', ').slice(0, 400) });
  return r.texto.trim();
}
