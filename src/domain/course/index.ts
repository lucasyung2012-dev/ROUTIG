import { plain } from '../routeIcons';
import { parseCourse, type Course } from './parse';

/* Cada matéria só é carregada quando a pessoa abre: o app continua abrindo rápido. */
const COURSES = {
  matematica: { names: /matematica|\bmath|algebra|geometria/, voice: '', load: () => import('./text/matematica') },
  fisica: { names: /\bfisica\b(?! ed)|\bphysi/, voice: '', load: () => import('./text/fisica') },
  quimica: { names: /quimica|\bchemi/, voice: '', load: () => import('./text/quimica') },
  biologia: { names: /biologi|\bciencias?\b/, voice: '', load: () => import('./text/biologia') },
  historia: { names: /historia|geschichte|\bhistory/, voice: '', load: () => import('./text/historia') },
  geografia: { names: /geografia|geogra(?:ph|f)/, voice: '', load: () => import('./text/geografia') },
  portugues: { names: /portugues|gramatica|literatura|redacao/, voice: '', load: () => import('./text/portugues') },
  ingles: { names: /ingles|english|englisch/, voice: 'en', load: () => import('./text/ingles') },
  alemao: { names: /alemao|deutsch|german/, voice: 'de', load: () => import('./text/alemao') },
} as const;
export type CourseKey = keyof typeof COURSES;
export const COURSE_KEYS = Object.keys(COURSES) as CourseKey[];

/** "Matemática II" e "Mathe" são Matemática. Educação Física não é Física. */
export function courseOf(subject: string): CourseKey | null {
  const p = plain(subject);
  if (/\bed(?:ucacao)?\.? fisica|\bsport\b/.test(p)) return null;
  return COURSE_KEYS.find((k) => COURSES[k].names.test(p) || (k === 'matematica' && /\bmathe?\b|\bmat\b/.test(p))) ?? null;
}
const cache = new Map<CourseKey, Promise<Course>>();
export function loadCourse(key: CourseKey): Promise<Course> {
  const c = COURSES[key];
  let p = cache.get(key);
  if (!p) {
    p = c.load().then((m) => {
      const course = parseCourse(key, m.default, c.voice);
      // Primeiro a base, depois o ano: a numeração segue a ordem em que as lições aparecem.
      const rank = (n: number) => (n === 9 ? 0 : n);
      return { ...course, units: [...course.units].sort((a, b) => rank(a.level) - rank(b.level)) };
    });
    // Sem internet na primeira vez: tenta de novo na próxima.
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}
