import { describe, expect, it } from 'vitest';
import { OTHER_DEPARTMENT, computeImpact, submissionDepartment } from './impactStats';

const departments = [{ id: 'd1', name: 'Core Banking', code: 'CBD' }, { id: 'd2', name: 'Digital Channel', code: 'DCH' }, { id: 'd3', name: 'Data Platform' }];
const divisions = [{ id: 'div1', tenureId: 't1' }];
const form = { id: 'f1', isEventConnected: true, eventId: 'e1', fields: [{ id: 'q1', label: 'Nama' }, { id: 'q2', label: 'Departemen', type: 'select', source: 'departments' }] };
const base = {
  departments, divisions, tenureId: 't1', forms: [form],
  events: [
    { id: 'e1', tenureId: 't1', title: 'Townhall', status: 'Completed', totalRab: 1000000 },
    { id: 'e2', divisionId: 'div1', title: 'Fun Run', status: 'Upcoming', totalRab: 600000 },
    { id: 'e3', tenureId: 't2', title: 'Periode lain', status: 'Completed', totalRab: 999 }
  ],
  submissions: [
    { formId: 'f1', data: { Departemen: 'Core Banking' } }, { formId: 'f1', data: { Departemen: 'core banking ' } },
    { formId: 'f1', data: { Departemen: 'Tidak ada di daftar' } }, { formId: 'other', data: { Departemen: 'Core Banking' } },
    { formId: 'f1', status: 'Ditolak', data: { Departemen: 'Core Banking' } } // rejected: not a participant
  ],
  eventRsvps: [{ eventId: 'e2', department: 'DCH' }, { eventId: 'e2', departmentId: 'd2' }, { eventId: 'e3', department: 'Core Banking' }]
};

describe('computeImpact', () => {
  const r = computeImpact(base);
  it('keeps only events of the period (direct tenure or via division)', () => {
    expect(r.events.map((e) => e.id)).toEqual(['e1', 'e2']);
  });
  it('counts form registrants for connected events and RSVPs otherwise', () => {
    expect(r.events.map((e) => [e.id, e.participants, e.source])).toEqual([['e1', 3, 'Formulir'], ['e2', 2, 'RSVP']]);
  });
  it('maps departments by name, id or code; unknown goes to the other bucket; zeros stay listed', () => {
    expect(r.perDepartment).toEqual([
      { name: 'Core Banking', count: 2 }, { name: 'Digital Channel', count: 2 }, { name: OTHER_DEPARTMENT, count: 1 }, { name: 'Data Platform', count: 0 }
    ]);
  });
  it('summarises reach and budget', () => {
    expect(r.totals).toEqual({ events: 2, completed: 1, participants: 5, departmentsReached: 2, departmentsTotal: 3, totalRab: 1600000, rabCounted: 1600000, rabPerParticipant: 320000 });
    expect(r.events[0].rabPerParticipant).toBe(333333);
  });
  it('leaves events without participant data out of the budget per participant', () => {
    const t = computeImpact({ ...base, eventRsvps: [] }).totals;
    expect([t.totalRab, t.rabCounted, t.rabPerParticipant]).toEqual([1600000, 1000000, 333333]);
  });
  it('handles a period without participants', () => {
    const empty = computeImpact({ ...base, submissions: [], eventRsvps: [] });
    expect(empty.totals.rabPerParticipant).toBeNull();
    expect(empty.perDepartment.every((d) => d.count === 0 && d.name !== OTHER_DEPARTMENT)).toBe(true);
  });
});

describe('submissionDepartment', () => {
  it('falls back to a field whose label mentions the department', () => {
    expect(submissionDepartment({ data: { 'Asal Dept / Unit': 'Data Platform' } }, undefined)).toBe('Data Platform');
  });
});
