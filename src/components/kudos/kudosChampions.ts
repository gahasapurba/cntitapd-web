import { CORE_VALUES, DEFAULT_CORE_VALUE } from '../../utils/coreValues';

type Kudos = { recipient?: string; category?: string; likes?: number | string; createdAt?: string };
export type RecipientStat = { name: string; count: number; totalLikes: number; topCategory: string };

const ORDER: string[] = CORE_VALUES.map((v) => v.value);
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

/** "YYYY-MM" of a timestamp in WIB (UTC+7, no daylight saving). */
export function monthKeyWib(iso: string | Date): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const d = new Date(t + 7 * 3600 * 1000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return y && m ? `${MONTHS[m - 1]} ${y}` : key;
}

function stats(list: Kudos[]): RecipientStat[] {
  const map = new Map<string, { name: string; count: number; totalLikes: number; cats: Record<string, number> }>();
  for (const k of list) {
    const name = (k.recipient || '').trim();
    if (!name) continue;
    const s = map.get(name) || { name, count: 0, totalLikes: 0, cats: {} };
    s.count += 1;
    s.totalLikes += Number(k.likes ?? 1) || 0;
    const cat = k.category || DEFAULT_CORE_VALUE;
    s.cats[cat] = (s.cats[cat] || 0) + 1;
    map.set(name, s);
  }
  return [...map.values()].map(({ cats, ...s }) => ({
    ...s,
    // Most frequent value; ties follow the value order.
    topCategory: Object.entries(cats).sort((a, b) => b[1] - a[1] || ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]))[0]?.[0] || DEFAULT_CORE_VALUE
  }));
}

/** All-time ranking shown as "Juara budaya": most appreciation (likes) first, then most kudos. */
export function allTimeChampions(list: Kudos[], limit = 3): RecipientStat[] {
  return stats(list).sort((a, b) => b.totalLikes - a.totalLikes || b.count - a.count || a.name.localeCompare(b.name, 'id')).slice(0, limit);
}

/** Monthly Kudos Champion: most kudos received that month, then most appreciation, then name. */
function monthRanking(list: Kudos[]): RecipientStat[] {
  return stats(list).sort((a, b) => b.count - a.count || b.totalLikes - a.totalLikes || a.name.localeCompare(b.name, 'id'));
}

export type MonthlyChampions = {
  current: { key: string; label: string; champion: RecipientStat | null; total: number };
  history: { key: string; label: string; champion: RecipientStat; total: number }[];
};

export function monthlyChampions(list: Kudos[], now: Date = new Date(), historyMonths = 6): MonthlyChampions {
  const byMonth = new Map<string, Kudos[]>();
  for (const k of list) {
    const key = k.createdAt ? monthKeyWib(k.createdAt) : '';
    if (!key) continue;
    byMonth.set(key, [...(byMonth.get(key) || []), k]);
  }
  const currentKey = monthKeyWib(now);
  const currentList = byMonth.get(currentKey) || [];
  const history = [...byMonth.keys()]
    .filter((key) => key < currentKey)
    .sort((a, b) => b.localeCompare(a))
    .slice(0, historyMonths)
    .map((key) => ({ key, label: monthLabel(key), champion: monthRanking(byMonth.get(key)!)[0], total: byMonth.get(key)!.length }))
    .filter((h) => h.champion);
  return {
    current: { key: currentKey, label: monthLabel(currentKey), champion: monthRanking(currentList)[0] || null, total: currentList.length },
    history
  };
}
