import { describe, expect, it } from 'vitest';
import { isKudosPublished, kudosStatusOf } from './kudosStatus';

describe('kudosStatus', () => {
  it('treats missing or unknown status as published (rows from before moderation)', () => {
    expect([kudosStatusOf({}), kudosStatusOf({ status: null }), kudosStatusOf({ status: 'aneh' }), kudosStatusOf(null)]).toEqual(['published', 'published', 'published', 'published']);
  });
  it('keeps pending and hidden off public pages', () => {
    expect([{ status: 'pending' }, { status: 'hidden' }, { status: 'published' }].map(isKudosPublished)).toEqual([false, false, true]);
  });
});
