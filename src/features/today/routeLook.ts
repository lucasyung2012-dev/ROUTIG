import { BookOpen, Car, CodeXml, Dumbbell, Gamepad2, GraduationCap, HeartPulse, Languages, ListTodo, Music, PartyPopper, Pencil, Repeat, Star, Utensils, type LucideIcon } from 'lucide-react';
import { glyphOf } from '@/domain/glyphs';
import { iconFor, type RouteIcon } from '@/domain/routeIcons';
import { tintOf } from '@/domain/tints';
import { GLYPH_ICONS } from '@/ui/glyphIcons';

/** Desenho e cor de cada tipo de parada: dá para reconhecer o dia só pelas cores. */
export const ROUTE_LOOK: Record<RouteIcon, { icon: LucideIcon; from: string; to: string }> = {
  food: { icon: Utensils, from: '#FB923C', to: '#E5484D' },
  health: { icon: HeartPulse, from: '#2DD4BF', to: '#0E8F83' },
  trip: { icon: Car, from: '#38BDF8', to: '#2F6FCC' },
  party: { icon: PartyPopper, from: '#F472B6', to: '#C93D6E' },
  sport: { icon: Dumbbell, from: '#34D399', to: '#0D8C7F' },
  music: { icon: Music, from: '#F0609E', to: '#A045D8' },
  language: { icon: Languages, from: '#22C1D6', to: '#2F6FCC' },
  game: { icon: Gamepad2, from: '#8B7BFF', to: '#5B3FE0' },
  code: { icon: CodeXml, from: '#6C8CFF', to: '#4B45D6' },
  book: { icon: BookOpen, from: '#F9A93B', to: '#D2600F' },
  study: { icon: GraduationCap, from: '#9C6BFF', to: '#6C3FE8' },
  task: { icon: ListTodo, from: '#8B7BFF', to: '#7340F5' },
  habit: { icon: Repeat, from: '#2DD4BF', to: '#0E8F83' },
  star: { icon: Star, from: '#A06BFF', to: '#C1489F' },
};
export const lookStyle = (i: RouteIcon) => ({ backgroundColor: ROUTE_LOOK[i].to });

/** Cor por assunto do desenho, para o que ainda não tem um tipo de parada ("fui dormir", "lavar a louça"). */
const GROUP: Record<string, [string, string]> = {
  game: ['#8B7BFF', '#5B3FE0'], code: ['#6C8CFF', '#4B45D6'], sleep: ['#7C6CF5', '#3B2FA8'], food: ['#FB923C', '#E5484D'], sport: ['#34D399', '#0D8C7F'],
  music: ['#F0609E', '#A045D8'], language: ['#22C1D6', '#2F6FCC'], study: ['#9C6BFF', '#6C3FE8'], book: ['#F9A93B', '#D2600F'], home: ['#E0A04A', '#A85B1E'],
  health: ['#2DD4BF', '#0E8F83'], trip: ['#38BDF8', '#2F6FCC'], party: ['#F472B6', '#C93D6E'], animal: ['#D69A5B', '#8A5328'], money: ['#4CC38A', '#13805B'],
  art: ['#F76B8A', '#B8327E'], talk: ['#4FA8FF', '#2B62C9'], work: ['#7E8CA8', '#47546E'], nature: ['#6FBF4B', '#2E7D4F'],
};
export interface Look {
  icon: LucideIcon;
  from: string;
  to: string;
  /** Cor clara: o desenho fica escuro para aparecer. */
  ink?: string;
}
/** O mesmo desenho pintado com a cor que a pessoa escolheu. */
export function dye(look: Look, color: string | undefined): Look {
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return look;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as [number, number, number];
  return { icon: look.icon, from: color, to: color, ...(0.299 * r + 0.587 * g + 0.114 * b > 190 ? { ink: '#1B1B2B' } : {}) };
}
/** O desenho e a cor desta coisa. A cor que a pessoa escolheu para o assunto vem antes de tudo. */
export const lookFor = (title: string, icon: RouteIcon): Look => dye(plainLook(title, icon), tintOf(title, icon));
/** Preto sobre fundo escuro, ou branco sobre papel, some: puxa para um cinza que aparece nos dois. */
export function visible(hex: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const light = (c[0]! * 0.3 + c[1]! * 0.59 + c[2]! * 0.11) / 255;
  if (light >= 0.14 && light <= 0.88) return hex;
  return `#${c.map((v, i) => Math.round(v * 0.25 + [138, 143, 170][i]! * 0.75).toString(16).padStart(2, '0')).join('')}`;
}
/** A cor de um hábito: a escolhida ou, sem escolha, a do assunto. */
export const habitColor = (h: { name: string }) => visible(lookFor(h.name, iconFor(h.name, 'habit')).to);
/** Pelo nome e, se o nome não disser nada, pelo tipo. */
function plainLook(title: string, icon: RouteIcon): Look {
  const base = ROUTE_LOOK[icon] ?? ROUTE_LOOK.star;
  const g = glyphOf(title, icon);
  const general = icon === 'star' || icon === 'task' || icon === 'habit';
  // Palavra desconhecida: um lápis.
  if (!g) return general && title ? { ...base, icon: Pencil } : base;
  const color = general ? GROUP[g.group] : undefined;
  return { icon: GLYPH_ICONS[g.name] ?? base.icon, from: color?.[0] ?? base.from, to: color?.[1] ?? base.to };
}
/** Escurece a cor só o bastante para a letra branca dar para ler em cima. */
export function forWhite(hex: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  let c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const lum = () => c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i]!, 0);
  for (let i = 0; i < 40 && 1.05 / (lum() + 0.05) < 4.5; i++) c = c.map((v) => v * 0.96);
  return `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}
export const paint = (l: Look) => ({ backgroundColor: l.ink ? l.to : forWhite(l.to), ...(l.ink ? { color: l.ink } : {}) });
