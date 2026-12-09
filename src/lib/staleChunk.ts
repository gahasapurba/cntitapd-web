/**
 * Tab yang dibuka sebelum deploy baru masih menjalankan versi lama. Saat tab itu memuat bagian yang
 * dimuat belakangan (mis. portal admin), berkas versi lama sudah tidak ada di Netlify dan dijawab
 * dengan index.html, sehingga impor modul gagal dan ErrorBoundary menampilkan "Terjadi Kendala
 * Memuat Halaman" (laporan pemilik 9 Des, iPhone). Solusinya: muat ulang halaman sekali ke versi
 * terbaru. Penjaga waktu mencegah muat ulang berulang bila masalahnya bukan versi lama.
 */
export const STALE_RELOAD_KEY = 'cnt-stale-chunk-reload-at';
const MIN_INTERVAL_MS = 30_000;

// Chrome: "Failed to fetch dynamically imported module" / "Failed to load module script"; Safari: "Importing a
// module script failed" or, when the missing chunk is answered with index.html, "'text/html' is not a valid
// JavaScript MIME type" (found 9 Des with WebKit tests); Firefox: "error loading dynamically imported module",
// "disallowed MIME type".
const CHUNK_ERROR = /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Failed to load module script|is not a valid JavaScript MIME type|disallowed MIME type|Unable to preload CSS|Loading (CSS )?chunk [\w-]+ failed/i;

export function isStaleChunkError(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err ?? '');
  return CHUNK_ERROR.test(msg);
}

export interface ReloadDeps {
  storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  reload: () => void;
  now?: () => number;
}

/** Muat ulang sekali per 30 detik. Mengembalikan true bila muat ulang dijalankan. */
export function reloadOnceForStaleChunk(deps: ReloadDeps): boolean {
  const now = (deps.now ?? Date.now)();
  let last = 0;
  try { last = Number(deps.storage?.getItem(STALE_RELOAD_KEY) || 0); } catch { /* storage diblokir */ }
  if (now - last < MIN_INTERVAL_MS) return false;
  try { deps.storage?.setItem(STALE_RELOAD_KEY, String(now)); } catch { /* storage diblokir */ }
  deps.reload();
  return true;
}

export function browserReloadDeps(): ReloadDeps {
  let storage: ReloadDeps['storage'] = null;
  try { storage = window.sessionStorage; } catch { /* diblokir */ }
  return { storage, reload: () => window.location.reload() };
}
