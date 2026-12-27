import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createGoal } from '@/data/goalsRepo';
import { loadMissions, swapMission } from '@/data/historyRepo';
import { createItem, purgeItem } from '@/data/libraryRepo';
import { storeNoteFile } from '@/data/notesRepo';
import { saveSettings } from '@/data/settingsRepo';
import { todayKey } from '@/domain/dates';
import { emptyGoalInput } from '@/domain/goals';
import { readTitle, suggestTags } from '@/domain/libraryTags';
import { defaultSettings } from '@/domain/settings';

beforeEach(() => setDbForTests(new RoutigDB(`test-libnew-${Math.random().toString(36).slice(2)}`)));
const goal = (name: string) => createGoal({ ...emptyGoalInput(), name, type: 'qualitative', status: 'active' });

describe('Library simples', () => {
  it('um link colado vira link; um nome continua nome', () => {
    expect(readTitle('Hunger Games')).toEqual({ title: 'Hunger Games', url: '' });
    expect(readTitle('Vol. 2')).toEqual({ title: 'Vol. 2', url: '' });
    expect(readTitle('https://www.site.com/blog/como-tocar-blues.html')).toEqual({ title: 'Como tocar blues', url: 'https://www.site.com/blog/como-tocar-blues.html' });
    expect(readTitle('youtu.be/abc12')).toEqual({ title: 'youtu.be', url: 'https://youtu.be/abc12' });
  });
  it('sugere tags pelo assunto, pelo objetivo e pelo que já foi usado', () => {
    const base = { url: '', kind: 'book' as const, author: '', tags: [], linked: [], pt: true };
    expect(suggestTags({ ...base, title: 'The Hunger Games' }, [])).toEqual(['distopia', 'em inglês']);
    expect(suggestTags({ ...base, title: 'Dom Casmurro', author: 'Machado' }, [{ tags: ['clássico'], kind: 'book', author: 'Machado' }, { tags: ['favoritos'], kind: 'pdf', author: '' }])).toEqual(['clássico', 'favoritos']);
    expect(suggestTags({ ...base, title: 'Songs', linked: ['Tocar violão'], tags: ['música'] }, [])).toEqual(['violão']);
  });
  it('a foto da capa sai junto com o material, se ninguém mais usa', async () => {
    const f = await storeNoteFile(new Blob(['capa'], { type: 'image/jpeg' }), 'capa.jpg');
    const meta = { kind: 'book' as const, title: 'A', author: '', url: '', folder: '', category: '', tags: [], collectionIds: [], favorite: false, readStatus: null, notes: '', coverId: f.id };
    const a = await createItem(meta);
    const b = await createItem({ ...meta, title: 'B' });
    await purgeItem(a.id);
    expect(await getDb().files.count()).toBe(1);
    await purgeItem(b.id);
    expect(await getDb().files.count()).toBe(0);
  });
  it('adicionar um livro: já vem ligado ao objetivo e com as tags', async () => {
    const g = await goal('Ler Hunger Games até o fim das férias');
    const s = defaultSettings();
    await saveSettings({ ...s, onboarding: { ...s.onboarding, completed: true } });
    window.location.hash = '#/library';
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Livro ou link' }, { timeout: 5000 }));
    await user.type(await screen.findByRole('textbox', { name: 'Título' }), 'Hunger Games');
    expect(await screen.findByRole('button', { name: 'Ler Hunger Games até o fim das férias', pressed: true })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pôr a tag distopia' }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(async () => expect(await getDb().libraryItems.toArray()).toMatchObject([{ kind: 'book', title: 'Hunger Games', readStatus: 'reading', tags: ['distopia'], refs: [{ type: 'goal', id: g.id }] }]));
    // O livro da vez aparece uma vez só, grande, no cartão de cima.
    expect(await screen.findAllByRole('link', { name: 'Abrir Hunger Games' })).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: 'Lendo agora' })).toBeNull();
  }, 20000);
});

describe('trocar missão', () => {
  it('entra um objetivo que não estava na lista, e só se houver', async () => {
    for (const n of ['Tocar violão', 'Estudar alemão']) await goal(n);
    const ids = async () => (await loadMissions(todayKey(), 1)).filter((m) => m.id.startsWith('goal:')).map((m) => m.id.slice(5));
    const before = await ids();
    expect(before).toHaveLength(2);
    expect(await swapMission(before[0]!, todayKey(), 1)).toBe(false);
    expect(await ids()).toEqual(before);
    const c = await goal('Fazer Kumon');
    const now = await ids();
    expect(await swapMission(now[0]!, todayKey(), 1)).toBe(true);
    const after = await ids();
    expect(after).toHaveLength(2);
    expect(after).not.toContain(now[0]);
    expect([...now, ...after]).toContain(c.id);
  });
});
