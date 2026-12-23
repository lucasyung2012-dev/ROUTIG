import { describe, expect, it } from 'vitest';
import { partsOf, SETTINGS_GROUPS, SETTINGS_SECTIONS } from '@/features/settings/sections';

describe('Configurações em grupos', () => {
  it('cada seção aparece em uma tela, e só em uma (o perfil fica no cartão do topo)', () => {
    const grouped = SETTINGS_GROUPS.flatMap((g) => g.items.flatMap((id) => partsOf(id)));
    expect([...grouped, 'account'].sort()).toEqual(SETTINGS_SECTIONS.map((s) => s.id).sort());
  });
});
