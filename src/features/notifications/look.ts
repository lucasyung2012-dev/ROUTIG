import { CalendarDays, ClipboardList, DatabaseBackup, Flame, HardDrive, ListTodo, Repeat, Send, Target, Timer, type LucideIcon } from 'lucide-react';
import type { NotifCategory } from '@/domain/notifications';

/** O desenho e a cor de cada tipo de aviso, iguais no sino e nas Configurações. */
export const NOTIF_LOOK: Record<NotifCategory, [LucideIcon, string]> = {
  route: [Flame, 'linear-gradient(145deg,#FFB02E,#EE4B7A)'],
  tasks: [ListTodo, 'linear-gradient(145deg,#8B7BFF,#5B3FE0)'],
  events: [CalendarDays, 'linear-gradient(145deg,#38BDF8,#2F6FCC)'],
  assessments: [ClipboardList, 'linear-gradient(145deg,#A45CF6,#6B35D0)'],
  habits: [Repeat, 'linear-gradient(145deg,#2FC98E,#0E8F83)'],
  goals: [Target, 'linear-gradient(145deg,#F472B6,#C93D6E)'],
  focus: [Timer, 'linear-gradient(145deg,#FF8A5C,#D2500F)'],
  report: [Send, 'linear-gradient(145deg,#22B8CF,#0B7A94)'],
  backup: [DatabaseBackup, 'linear-gradient(145deg,#7C88A8,#4B5673)'],
  storage: [HardDrive, 'linear-gradient(145deg,#7C88A8,#4B5673)'],
};
/** No sino, o que é da vida da pessoa vem antes do que é do aplicativo. */
export const NOTIF_ORDER = Object.keys(NOTIF_LOOK) as NotifCategory[];

/** No sino, os avisos ficam juntos por assunto. */
export const NOTIF_GROUPS: Array<{ id: 'goals' | 'tasks' | 'events' | 'habits' | 'app'; look: NotifCategory; categories: NotifCategory[] }> = [
  { id: 'goals', look: 'goals', categories: ['route', 'goals'] },
  { id: 'tasks', look: 'tasks', categories: ['tasks', 'assessments'] },
  { id: 'events', look: 'events', categories: ['events'] },
  { id: 'habits', look: 'habits', categories: ['habits'] },
  { id: 'app', look: 'report', categories: ['report', 'focus', 'backup', 'storage'] },
];
