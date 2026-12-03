import { describe, expect, it } from 'vitest';
import { autoCheckInActive, isEventDayWib, todayWib } from './eventDay';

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
