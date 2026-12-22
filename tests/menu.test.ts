import { describe, expect, it } from 'vitest';
import { SETTINGS_GROUPS, SETTINGS_SECTIONS } from '@/features/settings/sections';

describe('Configurações em grupos', () => {
  it('cada seção aparece em um grupo, e só em um', () => {
    const grouped = SETTINGS_GROUPS.flatMap((g) => g.items as readonly string[]);
    expect([...grouped].sort()).toEqual(SETTINGS_SECTIONS.map((s) => s.id).sort());
  });
});
