import { BookOpen, Car, CodeXml, Dumbbell, Gamepad2, GraduationCap, HeartPulse, Languages, ListTodo, Music, PartyPopper, Repeat, Star, Utensils, type LucideIcon } from 'lucide-react';
import type { RouteIcon } from '@/domain/routeIcons';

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
export const lookStyle = (i: RouteIcon) => ({ backgroundImage: `linear-gradient(145deg, ${ROUTE_LOOK[i].from}, ${ROUTE_LOOK[i].to})` });
