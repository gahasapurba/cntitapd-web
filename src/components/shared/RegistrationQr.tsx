import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, QrCode } from 'lucide-react';
import { Button, cn } from '../../ui';

/** QR a participant shows at the venue; it holds the registration id (sub-… / rsvp-…) the committee scans. */
export default function RegistrationQr({ code, label = 'QR check-in acara', compact = false }: { code: string; label?: string; compact?: boolean }) {
  const [dataUrl, setDataUrl] = useState('');
  useEffect(() => {
    let cancelled = false;
    // Fixed dark-on-white colours so scanners read it in both themes.
    QRCode.toDataURL(code, { width: 360, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#0a3e80', light: '#ffffff' } })
      .then((url) => { if (!cancelled) setDataUrl(url); })
      .catch((err) => console.error('QR generation failed:', err));
    return () => { cancelled = true; };
  }, [code]);

  const size = compact ? 128 : 176;
  return (
    <figure className={cn('m-0 flex flex-col items-center gap-3 rounded-2xl border border-line bg-subtle', compact ? 'px-4 py-4' : 'px-6 py-5')}>
      <figcaption className="inline-flex items-center gap-1.5 text-[0.76rem] font-bold uppercase tracking-[0.1em] text-muted">
        <QrCode size={14} aria-hidden="true" />{label}
      </figcaption>
      <div className="grid place-items-center rounded-xl bg-[#ffffff] p-2" style={{ width: size + 16, height: size + 16 }}>
        {dataUrl
          ? <img src={dataUrl} alt={`QR berisi ID pendaftaran ${code}`} width={size} height={size} />
          : <span className="text-[0.8rem] text-muted">Membuat QR…</span>}
      </div>
      {!compact && <p className="m-0 max-w-[36ch] text-center text-[0.86rem] text-muted">Tunjukkan QR ini kepada panitia saat tiba di lokasi acara.</p>}
      {dataUrl && (
        <Button size="sm" variant="secondary" icon={<Download size={14} aria-hidden="true" />}
          onClick={() => { const a = document.createElement('a'); a.href = dataUrl; a.download = `qr-checkin-${code}.png`; a.click(); }}>
          Simpan QR
        </Button>
      )}
    </figure>
  );
}
