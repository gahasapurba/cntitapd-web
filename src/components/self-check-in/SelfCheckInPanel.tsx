import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, QrCode, RefreshCw } from 'lucide-react';
import { manageSelfCheckIn, type AppItem, type SelfCheckInConfig } from '../../lib/supabase';
import { selfCheckInUrl } from '../../lib/appNavigation';
import { getPublicBaseUrl } from '../../utils/urlUtils';
import { generateFormQrPoster } from '../../utils/qrPosterGenerator';
import { Button, Card } from '../../ui';
import { Switch } from '../../admin/AdminUi';
import { checkInKeyFields, checkInKeyLabel } from './selfCheckInText';

/** Committee side of self check-in: switch it on, then show, print, share or replace the venue QR. */
export default function SelfCheckInPanel({ event, hasForm, fields }: { event: AppItem; hasForm: boolean; fields: Array<{ label?: string; isSearchIndex?: unknown }> }) {
  const eventId = String(event.id);
  const [config, setConfig] = useState<SelfCheckInConfig | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [message, setMessage] = useState('');

  const isActive = Boolean(config?.isActive);
  const url = config ? `${getPublicBaseUrl().replace(/\/+$/, '')}${selfCheckInUrl(config.token)}` : '';
  const keyLabels = checkInKeyFields(fields);
  const keyText = checkInKeyLabel({ mode: hasForm ? 'form' : 'rsvp', keyLabels });

  useEffect(() => {
    let cancelled = false;
    setConfig(null);
    setLoaded(false);
    manageSelfCheckIn(eventId, 'get')
      .then((c) => { if (!cancelled) { setConfig(c); setLoaded(true); } })
      .catch((err) => { if (!cancelled) setMessage((err as Error)?.message || 'Status absen mandiri belum bisa dimuat.'); });
    return () => { cancelled = true; };
  }, [eventId]);

  useEffect(() => {
    let cancelled = false;
    setQr('');
    if (!url || !isActive) return undefined;
    // Fixed dark-on-white so phones read it in both themes
    QRCode.toDataURL(url, { width: 480, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#0b2545', light: '#ffffff' } })
      .then((d) => { if (!cancelled) setQr(d); })
      .catch(() => { if (!cancelled) setMessage('QR gagal dibuat di browser ini.'); });
    return () => { cancelled = true; };
  }, [url, isActive]);

  const run = async (action: 'on' | 'off' | 'rotate', success: string) => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      setConfig(await manageSelfCheckIn(eventId, action));
      setLoaded(true);
      setMessage(success);
    } catch (err) {
      setMessage((err as Error)?.message || 'Perubahan belum tersimpan. Coba lagi.');
    } finally {
      setBusy(false);
      setConfirmRotate(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { setMessage('Tautan tidak bisa disalin di browser ini.'); }
  };

  const poster = async () => {
    setBusy(true);
    setMessage('');
    try {
      const result = await generateFormQrPoster({
        kind: 'attendance',
        title: event.title,
        category: 'Absen peserta terdaftar',
        subtitle: `Sudah mendaftar? Pindai QR ini, lalu isi ${keyText}.`,
        instruction: 'Untuk mencatat kehadiran Anda pada hari acara',
        filePrefix: 'poster-absen',
        formUrl: url
      });
      const a = document.createElement('a');
      a.href = result.dataUrl;
      a.download = result.fileName;
      a.click();
    } catch {
      setMessage('Poster gagal dibuat. Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card as="section" id="self-checkin" padding="lg" aria-labelledby="self-checkin-title" className="flex flex-col gap-4">
      <h2 id="self-checkin-title" className="m-0 inline-flex items-center gap-2 text-[1.15rem] font-extrabold text-ink"><QrCode size={18} className="text-navy-ink" aria-hidden="true" /> Absen mandiri</h2>
      <Switch checked={isActive} disabled={!loaded || busy} onChange={(v) => run(v ? 'on' : 'off', v ? 'Absen mandiri dinyalakan.' : 'Absen mandiri dimatikan.')} label="Peserta bisa absen sendiri"
        description={<>Peserta yang sudah terdaftar memindai satu QR di lokasi, lalu mengisi {keyText}. Hanya berlaku pada hari acara.</>} />
      {hasForm && keyLabels.length === 0 && <p className="m-0 rounded-xl bg-amber-tint px-3 py-2 text-[0.86rem] text-amber-ink">Formulir ini tidak punya pertanyaan NIP atau indeks pencarian, jadi peserta hanya bisa absen dengan ID pendaftaran.</p>}
      {isActive && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-subtle p-4 text-center">
          <div className="min-h-[120px] w-full max-w-[220px] rounded-2xl border border-line bg-[#ffffff] p-2">
            {qr && <img id="self-checkin-qr" src={qr} alt={`QR absen mandiri ${event.title}`} className="block h-auto w-full" />}
          </div>
          <p className="m-0 text-[0.84rem] text-muted">Pasang di lokasi saja. Siapa pun yang memegang QR atau tautan ini bisa absen pada hari acara.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button size="sm" variant="gold" loading={busy} onClick={poster} icon={<Download size={14} aria-hidden="true" />}>Unduh poster</Button>
            <Button size="sm" variant="secondary" onClick={copy} icon={copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}>{copied ? 'Tersalin' : 'Salin tautan'}</Button>
            {!confirmRotate && <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmRotate(true)} icon={<RefreshCw size={14} aria-hidden="true" />}>Ganti QR</Button>}
          </div>
          {confirmRotate && (
            <div role="group" aria-label="Konfirmasi ganti QR" className="flex flex-col items-center">
              <p className="m-0 text-[0.86rem] text-ink">Ganti QR? QR dan poster yang lama langsung tidak berlaku.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" variant="danger" loading={busy} onClick={() => run('rotate', 'QR diganti. Pasang poster yang baru.')}>Ya, ganti</Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmRotate(false)}>Batal</Button>
              </div>
            </div>
          )}
        </div>
      )}
      <p id="self-checkin-message" role="status" aria-live="polite" className="m-0 text-[0.86rem] font-semibold text-muted empty:hidden">{message}</p>
    </Card>
  );
}
