import type { PageViewRow } from '../../lib/analytics';

/** Today's date in WIB (UTC+7, no DST) as YYYY-MM-DD. */
export function wibToday(now = Date.now()): string {
  return new Date(now + 7 * 3600_000).toISOString().slice(0, 10);
}

/** The last `count` WIB dates, oldest first, ending today. */
export function lastDays(count: number, now = Date.now()): string[] {
  const today = wibToday(now);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - (count - 1 - i));
    return d.toISOString().slice(0, 10);
  });
}

/** Rounds the axis maximum up to a "nice" even number so the midline is a whole number too. */
export function niceAxisMax(max: number): number {
  if (max <= 2) return 2;
  const magnitude = 10 ** Math.floor(Math.log10(max));
  const step = [1, 2, 4, 5, 10].map((m) => m * magnitude).find((v) => v >= max) || 10 * magnitude;
  return step % 2 === 0 ? step : step + 1;
}

export interface VisitorSummary {
  daily: { day: string; views: number }[];
  pages: { page: string; views: number }[];
  total: number;
  max: number;
  busiest: { day: string; views: number };
}

/** Daily series (every day of the range, zero-filled), pages ranked by visits, totals. */
export function summarizeVisits(rows: PageViewRow[], days: number, now = Date.now()): VisitorSummary {
  const byDay = new Map<string, number>();
  const byPage = new Map<string, number>();
  rows.forEach((r) => {
    byDay.set(r.day, (byDay.get(r.day) || 0) + r.views);
    byPage.set(r.page, (byPage.get(r.page) || 0) + r.views);
  });
  const daily = lastDays(days, now).map((day) => ({ day, views: byDay.get(day) || 0 }));
  const pages = [...byPage.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([page, views]) => ({ page, views }));
  const total = daily.reduce((n, d) => n + d.views, 0);
  const busiest = daily.reduce((best, d) => (d.views > best.views ? d : best), daily[0] || { day: '', views: 0 });
  return { daily, pages, total, max: niceAxisMax(Math.max(0, ...daily.map((d) => d.views))), busiest };
}
