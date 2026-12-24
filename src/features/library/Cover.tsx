import type { LibraryItem } from '@/domain/library';
import { cn } from '@/ui/cn';
import { Thumb } from './libraryUi';

/** Cor de capa para o que não tem foto: sempre a mesma para o mesmo material. */
const COVERS = ['#5B3FE0', '#B9540D', '#0B7A70', '#B23560', '#2A5FC0', '#7A3E8E'];
export const coverColor = (item: Pick<LibraryItem, 'id'>) => COVERS[[...item.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % COVERS.length]!;

export function Cover({ item, small }: { item: LibraryItem; small?: boolean }) {
  if (item.kind === 'image' || item.coverId || item.coverUrl) return <Thumb item={item} className="aspect-[3/4] w-full rounded-lg shadow-lift" />;
  return (
    <span className={cn('on-grid relative flex aspect-[3/4] w-full flex-col justify-end overflow-hidden rounded-lg text-white shadow-lift', small ? 'p-2' : 'p-3')} style={{ backgroundColor: coverColor(item) }} aria-hidden>
      <span className="absolute inset-y-0 left-0 w-2 bg-black/20" />
      <Thumb item={item} className={cn('absolute rounded-lg !bg-white/20 !text-white', small ? 'inset-x-0 mx-auto top-1/2 h-10 w-10 -translate-y-1/2' : 'left-5 top-3 h-10 w-10')} />
      {!small && <span className="line-clamp-4 pl-1.5 font-display text-lg font-bold leading-tight">{item.title}</span>}
    </span>
  );
}
