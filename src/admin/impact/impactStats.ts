/**
 * Program impact numbers for the admin "Dampak program" tab: participation per event and per
 * department, budget per participant, and how many departments a period reached.
 * Participants of an event = registrants of the form connected to it, or its RSVPs when no form
 * is connected (the same source the event statistics page uses). Rejected registrations do not count.
 */
import { isRejected } from '../../components/registration-stats/drawPool';

type R = Record<string, any>;

export const OTHER_DEPARTMENT = 'Lainnya / tidak diisi';

export interface ImpactInput { events: R[]; forms: R[]; submissions: R[]; eventRsvps: R[]; departments: R[]; divisions: R[]; tenureId: string }
export interface EventImpact { id: string; title: string; date: string; startDate: string; endDate: string; status: string; participants: number; rab: number; rabPerParticipant: number | null; source: 'Formulir' | 'RSVP' | '—' }
export interface Impact {
  events: EventImpact[];
  perDepartment: { name: string; count: number }[];
  totals: { events: number; completed: number; participants: number; departmentsReached: number; departmentsTotal: number; totalRab: number; rabCounted: number; rabPerParticipant: number | null };
}

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase();

export function connectedFormOf(forms: R[], eventId: string): R | undefined {
  return forms.find((f) => (f.isEventConnected || f.fields?.[0]?._isEventConnected) && String(f.eventId || f.fields?.[0]?._eventId) === String(eventId));
}

/** Department answer of a registration: the department dropdown, else a field whose label mentions it. */
export function submissionDepartment(sub: R, form: R | undefined): string {
  const data = sub.data || {};
  const deptField = (form?.fields || []).find((f: R) => f.type === 'select' && f.source === 'departments');
  if (deptField) {
    const v = data[deptField.label] ?? data[deptField.id];
    if (String(v ?? '').trim()) return String(v).trim();
  }
  for (const [key, val] of Object.entries(data)) {
    if (/departemen|dept/i.test(key) && String(val ?? '').trim()) return String(val).trim();
  }
  return '';
}

function resolveDepartment(value: string, departments: R[]): string {
  const v = norm(value);
  if (!v) return OTHER_DEPARTMENT;
  const hit = departments.find((d) => norm(d.name) === v || norm(d.id) === v || (d.code && norm(d.code) === v));
  return hit ? hit.name : OTHER_DEPARTMENT;
}

export function computeImpact({ events, forms, submissions, eventRsvps, departments, divisions, tenureId }: ImpactInput): Impact {
  const inTenure = events.filter((e) => e.tenureId === tenureId || (!e.tenureId && divisions.find((d) => d.id === e.divisionId)?.tenureId === tenureId));
  const deptCounts = new Map<string, number>(departments.map((d) => [d.name, 0]));
  const add = (name: string) => deptCounts.set(name, (deptCounts.get(name) || 0) + 1);

  const rows: EventImpact[] = inTenure.map((e) => {
    const form = connectedFormOf(forms, e.id);
    let participants = 0;
    let source: EventImpact['source'] = '—';
    if (form) {
      const subs = submissions.filter((s) => s.formId === form.id && !isRejected(s.status));
      participants = subs.length;
      source = 'Formulir';
      subs.forEach((s) => add(resolveDepartment(submissionDepartment(s, form), departments)));
    } else {
      const rsvps = eventRsvps.filter((r) => r.eventId === e.id);
      if (rsvps.length) source = 'RSVP';
      participants = rsvps.length;
      rsvps.forEach((r) => add(resolveDepartment(r.department || r.departmentId, departments)));
    }
    const rab = Number(e.totalRab || 0) || 0;
    return { id: e.id, title: e.title, date: e.date || '', startDate: e.startDate || '', endDate: e.endDate || '', status: e.status || '', participants, rab, rabPerParticipant: participants ? Math.round(rab / participants) : null, source };
  });

  const participants = rows.reduce((a, r) => a + r.participants, 0);
  const totalRab = rows.reduce((a, r) => a + r.rab, 0);
  // Budget per participant only over events that have participant data, so events without a form or RSVPs do not inflate it.
  const rabCounted = rows.filter((r) => r.participants > 0).reduce((a, r) => a + r.rab, 0);
  const perDepartment = [...deptCounts.entries()]
    .filter(([name, count]) => name !== OTHER_DEPARTMENT || count > 0)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || (a.name === OTHER_DEPARTMENT ? 1 : b.name === OTHER_DEPARTMENT ? -1 : a.name.localeCompare(b.name, 'id')));
  return {
    events: rows,
    perDepartment,
    totals: {
      events: rows.length,
      completed: rows.filter((r) => r.status === 'Completed').length,
      participants,
      departmentsReached: perDepartment.filter((d) => d.name !== OTHER_DEPARTMENT && d.count > 0).length,
      departmentsTotal: departments.length,
      totalRab,
      rabCounted,
      rabPerParticipant: participants ? Math.round(rabCounted / participants) : null
    }
  };
}
