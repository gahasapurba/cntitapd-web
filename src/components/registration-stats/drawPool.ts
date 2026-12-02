/**
 * Doorprize candidate status. A candidate is one unique registrant (same name + identifier counts
 * once); it may stand for several submissions, all of which are excluded or returned together.
 */
export type DrawStatus = 'eligible' | 'excluded' | 'won';
export interface DrawCandidate { id: string; submissionId?: string; submissionIds?: string[]; name?: string; identifier?: string; excluded?: boolean; department?: string }

const key = (v: unknown) => String(v ?? '').toLowerCase().trim();

/** Same matching the draw has always used: by submission id, by name, or by identifier. */
export function candidateHasWon(c: DrawCandidate, wonIds: Set<string>): boolean {
  if (wonIds.has(c.id)) return true;
  if (c.submissionId && wonIds.has(c.submissionId)) return true;
  if (c.name && wonIds.has(key(c.name))) return true;
  if (c.identifier && c.identifier !== '-' && wonIds.has(key(c.identifier))) return true;
  return false;
}

/** A winner stays "won" even if excluded later, so the counts never double-count. */
export function drawStatus(c: DrawCandidate, wonIds: Set<string>): DrawStatus {
  if (candidateHasWon(c, wonIds)) return 'won';
  return c.excluded ? 'excluded' : 'eligible';
}

export function filterCandidates<T extends DrawCandidate>(list: T[], statusOf: (c: T) => DrawStatus, { query = '', status = 'all', display }: {
  query?: string; status?: DrawStatus | 'all'; display?: (c: T) => string;
}): T[] {
  const q = key(query);
  return list.filter((c) => {
    if (status !== 'all' && statusOf(c) !== status) return false;
    if (!q) return true;
    return [c.name, c.identifier, c.department, display?.(c)].some((v) => key(v).includes(q));
  });
}

/** Every submission id behind the given candidates (for saving an exclusion). */
export function submissionIdsOf(list: DrawCandidate[]): string[] {
  return [...new Set(list.flatMap((c) => c.submissionIds?.length ? c.submissionIds : [c.submissionId || c.id]))];
}
