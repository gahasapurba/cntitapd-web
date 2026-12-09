import { describe, expect, it } from 'vitest';
import { LOG_QUEUE_KEY, flushPending, recordCard, within, type LogDeps, type SendResult } from './wellbeingLog';

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, m };
}

function deps(results: SendResult[] | (() => never), uid: string | null = 'u1', now = 1_000_000) {
  const calls: string[] = [];
  const sentInputs: unknown[] = [];
  const storage = memoryStorage();
  const d: LogDeps = {
    send: async (kind, channel, inputs) => {
      calls.push(`${kind}/${channel}`);
      sentInputs.push(inputs);
      if (typeof results === 'function') return results();
      return results.shift() ?? 'ok';
    },
    currentUid: async () => uid,
    storage,
    now: () => now
  };
  return { d, calls, storage, sentInputs };
}

describe('wellbeing activity log queue', () => {
  it('sends once and stores nothing when the server accepts', async () => {
    const { d, calls, storage } = deps(['ok']);
    expect(await recordCard(d, 'wedding', 'download')).toBe('ok');
    expect(calls).toEqual(['wedding/download']);
    expect(storage.m.has(LOG_QUEUE_KEY)).toBe(false);
  });

  it('keeps a network failure (e.g. Safari cancelling the request) and resends it later', async () => {
    const { d, calls, storage } = deps(['retry', 'ok']);
    expect(await recordCard(d, 'baby', 'share')).toBe('retry');
    const saved = JSON.parse(storage.m.get(LOG_QUEUE_KEY) || '[]');
    expect(saved).toEqual([{ kind: 'baby', channel: 'share', uid: 'u1', at: 1_000_000 }]);
    expect(await flushPending(d)).toBe(1);
    expect(calls).toEqual(['baby/share', 'baby/share']);
    expect(storage.m.has(LOG_QUEUE_KEY)).toBe(false);
  });

  it('treats a thrown sender as a network failure and never throws itself', async () => {
    const { d, storage } = deps(() => { throw new Error('Load failed'); });
    await expect(recordCard(d, 'condolence', 'download')).resolves.toBe('retry');
    expect(JSON.parse(storage.m.get(LOG_QUEUE_KEY) || '[]')).toHaveLength(1);
  });

  it('does not queue a server rejection (no permission / invalid input)', async () => {
    const { d, storage } = deps(['drop']);
    expect(await recordCard(d, 'birthday', 'download')).toBe('drop');
    expect(storage.m.has(LOG_QUEUE_KEY)).toBe(false);
  });

  it('only resends entries of the signed-in account and drops entries older than a day', async () => {
    const { d, calls, storage } = deps([], 'u1', 100 * 3600e3);
    storage.setItem(LOG_QUEUE_KEY, JSON.stringify([
      { kind: 'wedding', channel: 'download', uid: 'u1', at: 100 * 3600e3 - 60e3 },
      { kind: 'baby', channel: 'download', uid: 'u2', at: 100 * 3600e3 - 60e3 },
      { kind: 'condolence', channel: 'share', uid: 'u1', at: 100 * 3600e3 - 25 * 3600e3 }
    ]));
    expect(await flushPending(d)).toBe(1);
    expect(calls).toEqual(['wedding/download']);
    expect(JSON.parse(storage.m.get(LOG_QUEUE_KEY) || '[]').map((p: { uid: string }) => p.uid)).toEqual(['u2']);
  });

  it('keeps entries while signed out', async () => {
    const { d, calls, storage } = deps([], null);
    storage.setItem(LOG_QUEUE_KEY, JSON.stringify([{ kind: 'wedding', channel: 'download', uid: 'u1', at: 1_000_000 }]));
    expect(await flushPending(d)).toBe(0);
    expect(calls).toEqual([]);
    expect(storage.m.has(LOG_QUEUE_KEY)).toBe(true);
  });

  it('keeps the card text with a queued entry and resends it', async () => {
    const { d, storage, sentInputs } = deps(['retry', 'ok']);
    const inputs = { employee: 'Pegawai Uji', spouse: 'Pasangan Uji' };
    expect(await recordCard(d, 'wedding', 'download', inputs)).toBe('retry');
    expect(JSON.parse(storage.m.get(LOG_QUEUE_KEY) || '[]')[0].inputs).toEqual(inputs);
    expect(await flushPending(d)).toBe(1);
    expect(sentInputs).toEqual([inputs, inputs]);
    expect(storage.m.has(LOG_QUEUE_KEY)).toBe(false);
  });

  it('within() stops waiting after the limit but lets the promise finish', async () => {
    let done = false;
    const slow = new Promise<string>((r) => setTimeout(() => { done = true; r('late'); }, 50));
    expect(await within(slow, 5)).toBeUndefined();
    expect(await slow).toBe('late');
    expect(done).toBe(true);
    expect(await within(Promise.resolve('fast'), 50)).toBe('fast');
  });
});
