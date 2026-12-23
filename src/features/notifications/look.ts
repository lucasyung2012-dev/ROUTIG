import { CalendarDays, ClipboardList, DatabaseBackup, Flame, HardDrive, ListTodo, Repeat, Send, Target, Timer, type LucideIcon } from 'lucide-react';
import type { NotifCategory } from '@/domain/notifications';

/** O desenho e a cor de cada tipo de aviso, iguais no sino e nas Configurações. */
export const NOTIF_LOOK: Record<NotifCategory, [LucideIcon, string]> = {
  route: [Flame, '#CA3F68'],
  tasks: [ListTodo, '#5B3FE0'],
  events: [CalendarDays, '#2F6FCC'],
  assessments: [ClipboardList, '#6B35D0'],
  habits: [Repeat, '#0C8479'],
  goals: [Target, '#C93D6E'],
  focus: [Timer, '#CA4D0E'],
  report: [Send, '#0B7A94'],
  backup: [DatabaseBackup, '#4B5673'],
  storage: [HardDrive, '#4B5673'],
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
