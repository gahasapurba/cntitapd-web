import { describe, expect, it } from 'vitest';
import { autoCheckInActive, autoCheckInFields, autoCheckInMode, isEventDayWib, todayWib } from './eventDay';

// 4 Dec 2026 01:30 WIB = 3 Dec 2026 18:30 UTC (the WIB date is what counts)
const NOW = new Date('2026-12-03T18:30:00Z');

describe('eventDay', () => {
  it('uses the calendar date in WIB, not UTC', () => {
    expect(todayWib(NOW)).toBe('2026-12-04');
  });
  it('single and multi-day events', () => {
    expect(isEventDayWib('2026-12-04T09:00', '', NOW)).toBe(true);
    expect(isEventDayWib('2026-12-03T09:00', '2026-12-05T17:00', NOW)).toBe(true);
    expect(isEventDayWib('2026-12-03T09:00', '2026-12-03T17:00', NOW)).toBe(false);
    expect(isEventDayWib('2026-12-05T09:00', '', NOW)).toBe(false);
    expect(isEventDayWib('', '', NOW)).toBe(false);
  });
  it('auto check-in needs the option, a connected event, and the event day', () => {
    const events = [{ id: 'e1', startDate: '2026-12-04T09:00', endDate: '2026-12-04T12:00' }, { id: 'e2', startDate: '2026-12-10T09:00' }];
    expect(autoCheckInActive({ autoCheckIn: true, isEventConnected: true, eventId: 'e1' }, events, NOW)).toBe(true);
    expect(autoCheckInActive({ autoCheckIn: true, fields: [{ _isEventConnected: true, _eventId: 'e1' }] }, events, NOW)).toBe(true);
    expect(autoCheckInActive({ autoCheckIn: false, isEventConnected: true, eventId: 'e1' }, events, NOW)).toBe(false);
    expect(autoCheckInActive({ autoCheckIn: true, isEventConnected: true, eventId: 'e2' }, events, NOW)).toBe(false);
    expect(autoCheckInActive({ autoCheckIn: true, isEventConnected: false, eventId: 'e1' }, events, NOW)).toBe(false);
  });
});

describe('auto check-in mode', () => {
  it('maps the three choices to the two stored fields and back', () => {
    for (const mode of ['off', 'event_day', 'anytime'] as const) expect(autoCheckInMode(autoCheckInFields(mode))).toBe(mode);
    expect(autoCheckInMode(null)).toBe('off');
    expect(autoCheckInMode({ autoCheckIn: false, autoCheckInAnytime: true })).toBe('off');
  });
  it('"anytime" is active outside the event day, but only for a connected event', () => {
    const events = [{ id: 'e1', startDate: '2030-01-01T09:00', endDate: '' }];
    const now = new Date('2026-12-04T03:00:00Z');
    const form = { isEventConnected: true, eventId: 'e1' };
    expect(autoCheckInActive({ ...form, ...autoCheckInFields('anytime') }, events, now)).toBe(true);
    expect(autoCheckInActive({ ...form, ...autoCheckInFields('event_day') }, events, now)).toBe(false);
    expect(autoCheckInActive({ ...autoCheckInFields('anytime'), isEventConnected: false, eventId: 'e1' }, events, now)).toBe(false);
  });
});
