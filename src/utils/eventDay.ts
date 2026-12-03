/**
 * Event-day helpers for auto check-in. Mirrors public.is_event_day_wib() (migration 20261204010000):
 * event dates are stored as 'YYYY-MM-DDTHH:MM' in WIB, and "today" is the calendar date in Asia/Jakarta.
 */
const DATE_RE = /^(\d{4}-\d{2}-\d{2})/;

export function todayWib(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** True when today (WIB) falls within the event's start..end dates (end defaults to start). */
export function isEventDayWib(startDate: unknown, endDate: unknown, now: Date = new Date()): boolean {
  const start = DATE_RE.exec(String(startDate || ''))?.[1];
  if (!start) return false;
  const end = DATE_RE.exec(String(endDate || ''))?.[1] || start;
  const today = todayWib(now);
  return today >= start && today <= end;
}

interface FormLike { autoCheckIn?: boolean; isEventConnected?: boolean; eventId?: unknown; fields?: Array<Record<string, unknown>> }
interface EventLike { id: unknown; title?: string; startDate?: unknown; endDate?: unknown }

/** The event a form is connected to (column or the legacy fields[0] markers), if any. */
export function connectedEventOfForm<E extends EventLike>(form: FormLike | null | undefined, events: E[] | null | undefined): E | null {
  if (!form) return null;
  const connected = form.isEventConnected || form.fields?.[0]?._isEventConnected === true;
  const id = form.eventId || form.fields?.[0]?._eventId;
  if (!connected || !id) return null;
  return (events || []).find((e) => String(e.id) === String(id)) || null;
}

/** Will a submission sent now be checked in automatically by submit_form? */
export function autoCheckInActive(form: FormLike | null | undefined, events: EventLike[] | null | undefined, now: Date = new Date()): boolean {
  if (!form?.autoCheckIn) return false;
  const evt = connectedEventOfForm(form, events);
  return Boolean(evt && isEventDayWib(evt.startDate, evt.endDate, now));
}
