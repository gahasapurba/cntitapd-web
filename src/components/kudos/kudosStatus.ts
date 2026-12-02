/** Kudos moderation status (Fase 4C-2). Rows saved before moderation have no status and count as published. */
export type KudosStatus = 'published' | 'pending' | 'hidden';
export const KUDOS_STATUSES: KudosStatus[] = ['pending', 'published', 'hidden'];

export const kudosStatusOf = (k: { status?: string | null } | null | undefined): KudosStatus =>
  k?.status === 'pending' || k?.status === 'hidden' ? k.status : 'published';

/** Only published kudos appear on public pages, even for a signed-in admin (who can read every row). */
export const isKudosPublished = (k: { status?: string | null } | null | undefined) => kudosStatusOf(k) === 'published';
