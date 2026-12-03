/**
 * A storage file may be referenced by more than one row: an admin can paste the link of an existing
 * photo into another album, a member profile or a brand asset. Before a file is deleted because one
 * row stopped using it, check that no other row still points at the same storage path.
 */
export type RowRef = { table: string; id: unknown };

export function isMediaShared(
  path: string | null | undefined,
  sets: Record<string, ReadonlyArray<{ id?: unknown; [key: string]: unknown }> | null | undefined>,
  skip: RowRef
): boolean {
  if (!path) return false;
  return Object.entries(sets).some(([table, rows]) => (rows || []).some((row) => (
    !(table === skip.table && row?.id === skip.id) && JSON.stringify(row).includes(path)
  )));
}
