import { describe, expect, it } from 'vitest';
import { GLYPHS, glyphFor, glyphOf } from '@/domain/glyphs';
import { Pencil } from 'lucide-react';
import { lookFor } from '@/features/today/routeLook';
import { GLYPH_ICONS } from '@/ui/glyphIcons';

const g = (s: string) => glyphFor(s)?.name ?? null;

describe('um desenho para cada coisa', () => {
  it('mais de 300 desenhos, sem repetir, e todos existem', () => {
    const names = GLYPHS.map((x) => x.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names.length).toBeGreaterThanOrEqual(300);
    expect(names.filter((n) => !GLYPH_ICONS[n])).toEqual([]);
    expect(Object.keys(GLYPH_ICONS).filter((n) => !names.includes(n))).toEqual([]);
  });
  it.each([
    ['Joguei videogame', 'gamepad-2'],
    ['Terminei meus aplicativos', 'code-xml'],
    ['Fui dormir', 'moon'],
    ['Acordei meio-dia', 'alarm-clock'],
    ['Fiquei fazendo com o Claude os jogos', 'bot'],
    ['Continuei trabalhando no jogo', 'gamepad-2'],
    ['Joguei bola com meus amigos', 'soccer-ball'],
    ['Joguei Minecraft com meu primo', 'pickaxe'],
    ['Trabalhar', 'briefcase'],
    ['Lavar o cachorro', 'dog'],
    ['Dormir às 23h', 'moon'],
    ['Tocar violão', 'guitar'],
    ['Almoço de família', 'utensils'],
    ['Café da manhã', 'coffee'],
    ['Fazer Kumon', 'calculator'],
    ['Ir na academia', 'dumbbell'],
    ['Estudar chinês', 'chinese-character'],
    ['Estudar alemão', 'languages'],
    ['Estudar história', 'landmark'],
    ['Prova de matemática', 'file-pen'],
    ['Dentista', 'tooth'],
    ['Lavar a louça', 'dishwasher'],
    ['Passear com o cachorro', 'dog'],
    ['Aniversário da vovó', 'cake'],
    ['Comprar presente', 'gift'],
    ['Comprar pão', 'croissant'],
    ['Assistir um filme', 'clapperboard'],
    ['Quebra-cabeça', 'puzzle'],
    ['Menos celular', 'smartphone'],
    ['Beber água', 'glass-water'],
    ['Arrumar a cama', 'bed-double'],
    ['Escovar os dentes', 'tooth'],
    ['Cortar o cabelo', 'scissors'],
    ['Viagem para a praia', 'plane'],
    ['Jogar tênis', 'tennis-racket'],
    ['Go swimming', 'waves-ladder'],
    ['Ler um livro', 'book-open'],
    ['Xyz qualquer coisa', null],
  ])('%s', (text, name) => expect(g(text)).toBe(name));
  it('palavra desconhecida ganha um lápis; com tipo conhecido, fica o desenho do tipo', () => {
    for (const i of ['star', 'task', 'habit'] as const) expect(lookFor('Xyz qualquer coisa', i).icon).toBe(Pencil);
    expect(lookFor('Xyz', 'food').icon).not.toBe(Pencil);
  });
  it('título de livro não vira outro desenho', () => expect(glyphOf('Jogos Vorazes: capítulo 5', 'book')).toBeNull());
});
