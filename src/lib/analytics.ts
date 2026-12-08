// Privacy-friendly page counts (same as Bapekkris): one increment per public page per browser
// session, stored as daily totals in Supabase. No cookies, IPs or visitor identifiers are collected.

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { PUBLIC_PAGE_IDS } from './appNavigation';

const db = supabase as unknown as SupabaseClient;
const SESSION_KEY = 'cnt_viewed_pages';

function alreadyCounted(page: string): boolean {
  try {
    const seen: string[] = JSON.parse(sessionStorage.getItem(SESSION_KEY) || '[]');
    if (seen.includes(page)) return true;
    sessionStorage.setItem(SESSION_KEY, JSON.stringify([...seen, page]));
    return false;
  } catch {
    return false;
  }
}

/**
 * Counts a visit to a public page once per session. Skipped for signed-in admins, automated
 * browsers (the UI tests) and offline visits so the numbers reflect real visitors.
 */
export function useTrackPageView(page: string, { enabled }: { enabled: boolean }) {
  useEffect(() => {
    if (!enabled || !(PUBLIC_PAGE_IDS as readonly string[]).includes(page)) return;
    if (typeof navigator === 'undefined' || navigator.webdriver || navigator.onLine === false) return;
    if (alreadyCounted(page)) return;
    db.rpc('track_page_view', { p_page: page }).then(({ error }) => {
      if (error) console.warn('Page view not recorded:', error.message);
    });
  }, [page, enabled]);
}

export interface PageViewRow { day: string; page: string; views: number }

async function fetchPageViewStats(days: number): Promise<PageViewRow[]> {
  const { data, error } = await db.rpc('get_page_view_stats', { p_days: days });
  if (error) throw new Error(`Gagal memuat statistik pengunjung: ${error.message}`);
  return ((data as any[]) || []).map((r) => ({ day: String(r.day), page: String(r.page), views: Number(r.views) || 0 }));
}

export function usePageViewStats(days: number, enabled = true) {
  return useQuery({ queryKey: ['analytics', days], queryFn: () => fetchPageViewStats(days), staleTime: 60_000, enabled });
}
