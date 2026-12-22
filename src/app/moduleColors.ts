import type { NavModuleId } from './modules';

/** Cor própria de cada módulo (a mesma em qualquer tema; texto branco por cima). */
export const MODULE_COLORS: Record<NavModuleId, [string, string]> = {
  dashboard: ['#7D6BFA', '#5B34C9'],
  calendar: ['#4B93F0', '#2A5FC0'],
  academy: ['#9A62F7', '#6A35D4'],
  languages: ['#12A594', '#0B7168'],
  tasks: ['#7A5CF5', '#4F33C4'],
  projects: ['#D9760C', '#A44E07'],
  music: ['#DB4A86', '#A32A60'],
  sports: ['#1C9A6C', '#0D6B4B'],
  focus: ['#6A4BE8', '#33208F'],
  habits: ['#0E9AA7', '#0A6672'],
  goals: ['#C9701A', '#943F0C'],
  finance: ['#3D7BDB', '#234E9E'],
  notes: ['#B77A0A', '#85540A'],
  library: ['#4A6FE0', '#2C439F'],
  insights: ['#CC4470', '#8F2450'],
  inbox: ['#6B6F92', '#454868'],
};
