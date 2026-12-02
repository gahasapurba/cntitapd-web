/** eNPS maths for the pulse survey (Fase 4C-5). Pure, shared by the public card and the admin dashboard. */

export type EnpsGroup = 'promoter' | 'passive' | 'detractor';

/** Departments with fewer answers than this are not broken out (anonymity). */
export const MIN_GROUP_SIZE = 5;

export const GROUP_LABELS: Record<EnpsGroup, string> = { promoter: 'Promotor', passive: 'Pasif', detractor: 'Detraktor' };

export const groupOf = (score: number): EnpsGroup => (score >= 9 ? 'promoter' : score >= 7 ? 'passive' : 'detractor');

export interface EnpsSummary {
  total: number;
  promoters: number;
  passives: number;
  detractors: number;
  /** -100..100, rounded; null without answers */
  enps: number | null;
  average: number | null;
}

export function summarize(scores: number[]): EnpsSummary {
  const total = scores.length;
  let promoters = 0, passives = 0, detractors = 0, sum = 0;
  for (const s of scores) {
    sum += s;
    const g = groupOf(s);
    if (g === 'promoter') promoters++; else if (g === 'passive') passives++; else detractors++;
  }
  return {
    total, promoters, passives, detractors,
    enps: total ? Math.round(((promoters - detractors) / total) * 100) : null,
    average: total ? Math.round((sum / total) * 10) / 10 : null
  };
}

/** Count per score 0..10. */
export function distribution(scores: number[]): number[] {
  const out = Array.from({ length: 11 }, () => 0);
  for (const s of scores) if (s >= 0 && s <= 10) out[Math.round(s)]++;
  return out;
}

/** Plain-language reading of an eNPS value. */
export function enpsVerdict(enps: number | null): string {
  if (enps === null) return 'Belum ada jawaban';
  if (enps >= 50) return 'Sangat baik';
  if (enps >= 20) return 'Baik';
  if (enps >= 0) return 'Cukup';
  return 'Perlu perhatian';
}

export interface DepartmentRow {
  departmentId: string | null;
  summary: EnpsSummary;
  hidden: boolean;
}

/**
 * eNPS per department. Groups under MIN_GROUP_SIZE are marked hidden (shown only as a count); answers
 * without a department are grouped under null. Largest groups first.
 */
export function byDepartment(responses: { score: number; departmentId: string | null }[]): DepartmentRow[] {
  const map = new Map<string | null, number[]>();
  for (const r of responses) {
    const k = r.departmentId || null;
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(r.score);
  }
  return [...map.entries()]
    .map(([departmentId, scores]) => ({ departmentId, summary: summarize(scores), hidden: scores.length < MIN_GROUP_SIZE }))
    .sort((a, b) => b.summary.total - a.summary.total || String(a.departmentId).localeCompare(String(b.departmentId)));
}

/** Open = switched on and not past its closing time. */
export function isSurveyOpen(s: { isOpen: boolean; closesAt: string | null }, now = Date.now()): boolean {
  return s.isOpen && (!s.closesAt || new Date(s.closesAt).getTime() > now);
}

const ANSWERED_KEY = 'cnt_pulse_answered';

/** Surveys answered on this device (to show "thank you" instead of the form; the server is authoritative). */
export function answeredSurveys(): string[] {
  try { return JSON.parse(localStorage.getItem(ANSWERED_KEY) || '[]'); } catch { return []; }
}
export function markAnswered(id: string) {
  try { localStorage.setItem(ANSWERED_KEY, JSON.stringify([...new Set([...answeredSurveys(), id])].slice(-50))); } catch { /* storage full or blocked */ }
}
