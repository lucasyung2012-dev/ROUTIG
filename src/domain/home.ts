/**
 * Lista ou caderno apagado num aparelho enquanto o outro punha algo nele: o registro aponta para o que não
 * existe mais. Nas telas vale como "sem lista" ou "sem caderno". O que está gravado não muda.
 */
export function withHome<K extends string, T extends { [P in K]: string | null }>(row: T, key: K, homes: ReadonlyArray<{ id: string }>): T {
  return row[key] && !homes.some((h) => h.id === row[key]) ? { ...row, [key]: null } : row;
}
