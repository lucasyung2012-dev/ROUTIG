import { z } from 'zod';
import { plain } from '@/domain/routeIcons';

/** O que a Open Library (grátis, sem chave) sabe de um livro pelo título. Só o título sai do aparelho. */
export interface FoundBook {
  title: string;
  author: string;
  pages: number | null;
  coverUrl: string | null;
}
const doc = z.object({ title: z.string(), author_name: z.array(z.string()).optional(), number_of_pages_median: z.number().optional(), cover_i: z.number().optional(), edition_count: z.number().optional() });
export function readBooks(raw: unknown, said: string): FoundBook[] {
  const list = z.object({ docs: z.array(z.unknown()) }).safeParse(raw);
  if (!list.success) return [];
  const words = plain(said).split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  const score = (d: z.infer<typeof doc>) => {
    const t = plain(d.title);
    return (t === plain(said) ? 40 : 0) + words.filter((w) => t.includes(w)).length * 10 + (d.cover_i ? 5 : 0) + (d.author_name?.length ? 5 : 0) + Math.min(10, (d.edition_count ?? 0) / 10);
  };
  return list.data.docs
    .flatMap((x) => {
      const d = doc.safeParse(x);
      return d.success ? [d.data] : [];
    })
    .sort((a, b) => score(b) - score(a))
    .slice(0, 6)
    .map((d) => ({ title: d.title.slice(0, 200), author: (d.author_name ?? []).slice(0, 2).join(', ').slice(0, 200), pages: d.number_of_pages_median && d.number_of_pages_median < 5000 ? Math.round(d.number_of_pages_median) : null, coverUrl: d.cover_i && d.cover_i > 0 ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : null }));
}
export async function findBooks(said: string): Promise<FoundBook[]> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 9000);
  try {
    const r = await fetch(`https://openlibrary.org/search.json?${new URLSearchParams({ q: said, limit: '12', fields: 'title,author_name,number_of_pages_median,cover_i,edition_count' })}`, { signal: stop.signal });
    return r.ok ? readBooks(await r.json(), said) : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
