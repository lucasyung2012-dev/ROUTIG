import type { ReactNode } from 'react';

export const Label = ({ children }: { children: ReactNode }) => <h3 className="mt-5 px-4 text-lg leading-snug text-[var(--jpen)]">{children}</h3>;
