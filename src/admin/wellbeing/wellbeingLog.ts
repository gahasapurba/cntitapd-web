/**
 * Pencatatan kartu Social Wellbeing ke Log aktivitas yang tahan gangguan.
 *
 * Di Safari iOS, dialog unduh dan lembar berbagi menangguhkan halaman. Permintaan log yang sedang
 * berjalan saat itu terbatalkan setelah preflight CORS, jadi POST-nya tidak pernah sampai (terlihat di
 * log gateway Supabase 9 Des: hanya OPTIONS). Karena itu:
 *  - unduhan menunggu log terkirim (maks. LOG_WAIT_MS) sebelum dialog unduh dibuka;
 *  - kiriman yang gagal karena jaringan disimpan di perangkat admin (jenis kartu, cara kirim, isian teks
 *    kartu, waktu, id akun; maks. 24 jam) lalu dikirim ulang saat halaman aktif kembali, hanya untuk akun
 *    yang sama.
 */
export type LogChannel = 'download' | 'share';
export type SendResult = 'ok' | 'retry' | 'drop';
export type CardInputs = Record<string, string>;
export interface PendingLog { kind: string; channel: LogChannel; uid: string; at: number; inputs?: CardInputs }
export interface LogDeps {
  send: (kind: string, channel: LogChannel, inputs?: CardInputs) => Promise<SendResult>;
  currentUid: () => Promise<string | null>;
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
  now?: () => number;
}

export const LOG_QUEUE_KEY = 'cnt-wellbeing-pending-logs';
export const LOG_WAIT_MS = 2000;
const MAX_PENDING = 20;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

function read(deps: LogDeps): PendingLog[] {
  try {
    const raw = deps.storage?.getItem(LOG_QUEUE_KEY);
    const list = raw ? (JSON.parse(raw) as PendingLog[]) : [];
    return Array.isArray(list) ? list.filter((p) => p && typeof p.kind === 'string' && typeof p.uid === 'string') : [];
  } catch { return []; }
}

function write(deps: LogDeps, list: PendingLog[]) {
  try {
    if (list.length) deps.storage?.setItem(LOG_QUEUE_KEY, JSON.stringify(list.slice(-MAX_PENDING)));
    else deps.storage?.removeItem(LOG_QUEUE_KEY);
  } catch { /* storage penuh/diblokir: abaikan */ }
}

/** Kirim satu catatan; bila gagal karena jaringan, simpan untuk dikirim ulang. Tidak pernah melempar. */
export async function recordCard(deps: LogDeps, kind: string, channel: LogChannel, inputs?: CardInputs): Promise<SendResult> {
  let result: SendResult;
  try { result = await deps.send(kind, channel, inputs); } catch { result = 'retry'; }
  if (result === 'retry') {
    const uid = await deps.currentUid().catch(() => null);
    if (uid) write(deps, [...read(deps), { kind, channel, uid, at: (deps.now ?? Date.now)(), ...(inputs ? { inputs } : {}) }]);
  }
  return result;
}

/** Kirim ulang catatan yang tertunda milik akun yang sedang masuk. Yang kedaluwarsa dibuang. */
export async function flushPending(deps: LogDeps): Promise<number> {
  const list = read(deps);
  if (!list.length) return 0;
  const uid = await deps.currentUid().catch(() => null);
  if (!uid) return 0;
  const now = (deps.now ?? Date.now)();
  const keep: PendingLog[] = [];
  let sent = 0;
  for (const p of list) {
    if (now - p.at > MAX_AGE_MS) continue;
    if (p.uid !== uid) { keep.push(p); continue; }
    let r: SendResult;
    try { r = await deps.send(p.kind, p.channel, p.inputs); } catch { r = 'retry'; }
    if (r === 'ok') sent++;
    else if (r === 'retry') keep.push(p);
  }
  write(deps, keep);
  return sent;
}

/** Menunggu `p` paling lama `ms`; setelah itu lanjut tanpa membatalkan `p`. */
export function within<T>(p: Promise<T>, ms: number): Promise<T | undefined> {
  return Promise.race([p, new Promise<undefined>((r) => setTimeout(() => r(undefined), ms))]);
}
