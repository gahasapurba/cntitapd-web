/**
 * Doorprize candidate status. A candidate is one unique registrant (same name + identifier counts
 * once); it may stand for several submissions, all of which are excluded or returned together.
 */
export type DrawStatus = 'eligible' | 'absent' | 'excluded' | 'won';
export interface DrawCandidate { id: string; submissionId?: string; submissionIds?: string[]; name?: string; identifier?: string; excluded?: boolean; present?: boolean; department?: string }

const key = (v: unknown) => String(v ?? '').toLowerCase().trim();

/** Same matching the draw has always used: by submission id, by name, or by identifier. */
export function candidateHasWon(c: DrawCandidate, wonIds: Set<string>): boolean {
  if (wonIds.has(c.id)) return true;
  if (c.submissionId && wonIds.has(c.submissionId)) return true;
  if (c.name && wonIds.has(key(c.name))) return true;
  if (c.identifier && c.identifier !== '-' && wonIds.has(key(c.identifier))) return true;
  return false;
}

/** Rejected registrations never take part in the draw. */
export const isRejected = (status: unknown) => ['Rejected', 'Ditolak'].includes(String(status ?? ''));

/**
 * A winner stays "won" even if excluded later, so the counts never double-count. With `presentOnly`,
 * registrants who have not been checked in are "absent" and are not drawn.
 */
export function drawStatus(c: DrawCandidate, wonIds: Set<string>, presentOnly = false): DrawStatus {
  if (candidateHasWon(c, wonIds)) return 'won';
  if (c.excluded) return 'excluded';
  return presentOnly && !c.present ? 'absent' : 'eligible';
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

const presentOnlyKey = (eventId: string) => `draw_present_only:${eventId}`;

/** "Only draw people who are present", remembered per event in this browser so a reload does not switch it off. */
export function loadPresentOnly(eventId: string | null | undefined): boolean {
  try { return Boolean(eventId) && localStorage.getItem(presentOnlyKey(String(eventId))) === '1'; } catch { return false; }
}
export function savePresentOnly(eventId: string, on: boolean): void {
  try {
    if (on) localStorage.setItem(presentOnlyKey(eventId), '1');
    else localStorage.removeItem(presentOnlyKey(eventId));
  } catch { /* storage unavailable: the choice lasts until the page is reloaded */ }
}
