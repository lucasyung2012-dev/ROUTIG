import { describe, expect, it } from 'vitest';
import { placeAt, PLACES, ridePlace, rideStart } from '@/domain/ride';
import { hourMix, paintSky, SKY_H, SKY_W } from '@/features/ride/pixel';
import { groundAt, RAIL_Y, railX, roadX, roadY } from '@/features/ride/world';

describe('a viagem', () => {
  it('anda com os dias vividos e com as paradas, e para no fim da vila', () => {
    expect(ridePlace(0, 0, 5)).toBe(1);
    expect(ridePlace(0, 2, 4)).toBeGreaterThan(ridePlace(0, 1, 4));
    // O dia inteiro feito vale o mesmo que o dia seguinte começando: o ônibus não volta à meia-noite.
    expect(ridePlace(3, 4, 4)).toBe(ridePlace(4, 0, 6));
    expect(placeAt(ridePlace(300, 9, 9)).id).toBe('village');
    expect(ridePlace(2, 9, 4)).toBe(ridePlace(3, 0, 0));
  });
  it('começa na última semana de dezembro', () => {
    expect(rideStart('2026-12-31')).toBe('2026-12-26');
    expect(rideStart('2027-05-10')).toBe('2026-12-26');
    expect(rideStart('2026-12-25')).toBe('2025-12-26');
  });
  it('os lugares se encostam, sem buraco no meio', () => {
    PLACES.slice(1).forEach((x, i) => expect(x.from).toBe(PLACES[i]!.to));
    expect(placeAt(999).id).toBe('harbor');
  });
});

describe('o mundo em blocos', () => {
  it('a estrada nunca fica enterrada, e o morro não tapa o trilho', () => {
    for (let p = -20; p < 200; p++) {
      expect(groundAt(Math.round(roadX(p)), p)).toBeLessThanOrEqual(roadY(p) + 0.01);
      expect(groundAt(Math.round(railX(p)), p)).toBeLessThan(RAIL_Y);
    }
  });
  it('o céu acompanha o relógio', () => {
    expect(hourMix(720)[0]).toBe('day');
    expect(hourMix(1085)[1]).toBe('dusk');
    expect(hourMix(1300)[0]).toBe('night');
    expect(hourMix(0)[1]).toBe('night');
    for (let m = 0; m < 1440; m += 7) {
      const k = hourMix(m)[2];
      expect(k >= 0 && k <= 1).toBe(true);
    }
    expect(paintSky('dusk')).toHaveLength(SKY_W * SKY_H * 4);
  });
});
