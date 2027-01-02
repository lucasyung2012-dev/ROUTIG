import { ChevronLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from './cn';

/** O mesmo botão de voltar em todas as telas de dentro: só o nome do lugar. */
export function BackLink({ to, className, children }: { to: string; className?: string; children: string }) {
  return (
    <Link to={to} state={{ back: true }} className={cn('-mb-2 -ml-1.5 inline-flex min-h-11 w-fit items-center gap-1 pr-2 text-[0.9375rem] font-semibold text-muted hover:text-fg', className)}>
      <ChevronLeft className="h-5 w-5" aria-hidden />
      {children}
    </Link>
  );
}
