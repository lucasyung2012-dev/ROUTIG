import { COLS } from '@/domain/myPark';

/** A base de cada fileira. A rua passa entre a segunda e a terceira. */
export const BASE = [262, 348, 478, 572];
export const xy = (cell: number): [number, number] => [70 + (cell % COLS) * 115, BASE[Math.floor(cell / COLS)]!];
