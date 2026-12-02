import { Download } from 'lucide-react';
import { Button, Dialog } from '../../../ui';
import { useRegistrationStats } from '../RegistrationStatsContext';

export default function PosterModal() {
  const { posterModal, setPosterModal } = useRegistrationStats() as Record<string, any>;
  const close = () => setPosterModal(null);
  const download = () => {
    const blobUrl = URL.createObjectURL(posterModal.blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = posterModal.fileName;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(blobUrl); }, 2000);
  };
  return (
    <Dialog open={Boolean(posterModal)} onClose={close} size="sm" eyebrow="Bagikan acara" title="Poster QR pendaftaran"
      footer={<>
        <Button variant="secondary" onClick={close}>Tutup</Button>
        <Button variant="gold" onClick={download} icon={<Download size={16} aria-hidden="true" />}>Unduh PNG</Button>
      </>}>
      {posterModal && (
        <div className="flex flex-col gap-3">
          <img src={posterModal.dataUrl} alt="Poster QR pendaftaran" className="max-h-[52vh] w-full rounded-xl border border-line object-contain" />
          <p className="m-0 rounded-xl bg-subtle px-4 py-3 text-[0.86rem] leading-relaxed text-muted">
            Di ponsel: tekan dan tahan gambar, lalu pilih <strong className="text-ink">Simpan ke Foto</strong> atau bagikan ke WhatsApp.
          </p>
        </div>
      )}
    </Dialog>
  );
}
