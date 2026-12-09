import { describe, expect, it } from 'vitest';
import { STALE_RELOAD_KEY, isStaleChunkError, reloadOnceForStaleChunk } from './staleChunk';

describe('stale chunk after a deploy', () => {
  it('recognises the module-load errors of Chrome, Safari and Firefox', () => {
    expect(isStaleChunkError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/AdminPortal-old.js'))).toBe(true);
    expect(isStaleChunkError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isStaleChunkError(new TypeError('error loading dynamically imported module'))).toBe(true);
    expect(isStaleChunkError(new Error('Unable to preload CSS for /assets/x.css'))).toBe(true);
    // Safari when Netlify answers the missing chunk with index.html (found with WebKit tests, 9 Des)
    expect(isStaleChunkError(new TypeError("'text/html' is not a valid JavaScript MIME type for module script 'https://x/assets/AdminPortal-old.js'."))).toBe(true);
    expect(isStaleChunkError(new Error('Loading module from "https://x/a.js" was blocked because of a disallowed MIME type ("text/html").'))).toBe(true);
    expect(isStaleChunkError(new TypeError("Cannot read properties of undefined (reading 'map')"))).toBe(false);
    expect(isStaleChunkError(null)).toBe(false);
  });

  it('reloads once, then not again within 30 seconds (no reload loop)', () => {
    const m = new Map<string, string>();
    const storage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
    let reloads = 0;
    let t = 1_000_000;
    const deps = { storage, reload: () => { reloads++; }, now: () => t };
    expect(reloadOnceForStaleChunk(deps)).toBe(true);
    expect(m.get(STALE_RELOAD_KEY)).toBe('1000000');
    t += 5_000;
    expect(reloadOnceForStaleChunk(deps)).toBe(false);
    t += 30_000;
    expect(reloadOnceForStaleChunk(deps)).toBe(true);
    expect(reloads).toBe(2);
  });

  it('still reloads when storage is unavailable', () => {
    let reloads = 0;
    expect(reloadOnceForStaleChunk({ storage: null, reload: () => { reloads++; } })).toBe(true);
    expect(reloads).toBe(1);
  });
});
