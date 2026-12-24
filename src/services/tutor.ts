import { hasRobot, askRobot } from './robot';
import { readLesson, type Topic, type TopicLesson } from '@/domain/lesson';
import { languageOf } from '@/domain/areaTalk';
import type { Locale } from '@/domain/settings';

/** O professor (IA pelo robô). Vão só a matéria, o assunto e o que foi contado da aula. */
export async function teach(t: Pick<Topic, 'subject' | 'title' | 'said' | 'hard'>, locale: Locale): Promise<TopicLesson | null> {
  const r = await askRobot<{ licao?: unknown }>('/aula', { materia: t.subject.slice(0, 80), assunto: t.title.slice(0, 200), contado: t.said.slice(0, 6000), lingua: locale === 'en' ? 'en' : 'pt', idioma: languageOf(t.subject), dificil: !!t.hard });
  return readLesson(r.licao);
}
export interface Graded {
  grade: 'right' | 'almost' | 'wrong';
  note: string;
}
export async function gradeOpen(q: string, model: string, said: string, locale: Locale): Promise<Graded | null> {
  try {
    const r = await askRobot<{ nota?: string; comentario?: string }>('/corrigir', { pergunta: q.slice(0, 400), modelo: model.slice(0, 600), resposta: said.slice(0, 2000), lingua: locale === 'en' ? 'en' : 'pt' });
    return { grade: r.nota === 'certa' ? 'right' : r.nota === 'errada' ? 'wrong' : 'almost', note: r.comentario ?? '' };
  } catch {
    return null;
  }
}
/** Divide um objetivo grande em passos pequenos, na ordem. */
export async function splitGoal(goal: string, until: string, locale: Locale): Promise<string[]> {
  try {
    const r = await askRobot<{ passos?: unknown }>('/passos', { objetivo: goal.slice(0, 160), ate: until, lingua: locale === 'en' ? 'en' : 'pt' });
    return Array.isArray(r.passos) ? r.passos.filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => x.replace(/\s+/g, ' ').trim().slice(0, 200)).slice(0, 12) : [];
  } catch {
    return [];
  }
}
let ready: Promise<boolean> | null = null;
/** O robô já tem a chave da IA? Pergunta uma vez por abertura; sem internet, pergunta de novo depois. */
export function tutorReady(): Promise<boolean> {
  if (!hasRobot()) return Promise.resolve(false);
  ready ??= askRobot<{ aula?: boolean }>('/')
    .then((r) => r.aula === true)
    .catch(() => {
      ready = null;
      return false;
    });
  return ready;
}
