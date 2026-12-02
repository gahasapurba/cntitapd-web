import type { ReactNode } from 'react';
import { CalendarDays, Camera, ClipboardList, FileCheck2, FileText, Gift, Image as ImageIcon, Layers, Users } from 'lucide-react';
import { Button, Dialog, Notice } from '../../ui';
import { useAdminPortal } from '../AdminPortalContext';

/** Per type: noun for the title, confirm label and success toast. */
const TYPES: Record<string, { title: string; blocked: string; confirm: string; done?: (n: string) => string }> = {
  tenure: { title: 'Hapus periode?', blocked: 'Periode masih memiliki data terkait', confirm: 'Ya, hapus periode', done: (n) => `Periode "${n}" berhasil dihapus!` },
  division: { title: 'Hapus divisi?', blocked: 'Divisi masih memiliki data terkait', confirm: 'Ya, hapus divisi', done: (n) => `Divisi "${n}" berhasil dihapus!` },
  role: { title: 'Hapus jabatan?', blocked: 'Jabatan masih dipakai pengurus', confirm: 'Ya, hapus jabatan', done: (n) => `Role "${n}" berhasil dihapus!` },
  department: { title: 'Hapus departemen?', blocked: 'Departemen masih dipakai RSVP', confirm: 'Ya, hapus departemen', done: (n) => `Departemen "${n}" berhasil dihapus!` },
  member: { title: 'Hapus personel?', blocked: 'Pimpro masih memimpin anggota', confirm: 'Ya, hapus personel', done: (n) => `Personel "${n}" berhasil dihapus!` },
  event: { title: 'Hapus acara?', blocked: 'Acara masih memiliki data terkait', confirm: 'Ya, hapus acara', done: (n) => `Event "${n}" berhasil dihapus!` },
  form: { title: 'Hapus formulir?', blocked: 'Formulir masih memiliki data terkait', confirm: 'Ya, hapus formulir', done: (n) => `Formulir "${n}" berhasil dihapus!` },
  submission: { title: 'Hapus berkas pendaftaran?', blocked: 'Peserta adalah pemenang undian', confirm: 'Ya, hapus berkas' },
  gallery: { title: 'Hapus album?', blocked: 'Album masih terhubung ke acara', confirm: 'Ya, hapus album' },
  gallery_photo: { title: 'Hapus foto?', blocked: '', confirm: 'Hapus foto', done: (n) => `${n} berhasil dihapus dari daftar!` },
  reset_all: { title: 'Muat ulang data?', blocked: '', confirm: 'Ya, muat ulang', done: () => 'Cache berhasil dibersihkan & data berhasil dimuat ulang!' }
};
const FALLBACK = { title: 'Hapus data?', blocked: 'Data masih memiliki ketergantungan', confirm: 'Ya, hapus' };

function Stat({ icon, label, value, alert = true }: { icon: ReactNode; label: string; value: ReactNode; alert?: boolean }) {
  return (
    <li className="flex items-center gap-3 rounded-xl bg-subtle px-3 py-2.5">
      <span className={alert ? 'text-loyal-ink' : 'text-muted'} aria-hidden="true">{icon}</span>
      <span className="min-w-0">
        <span className="block text-[0.78rem] text-muted">{label}</span>
        <strong className={`block text-[0.94rem] ${alert ? 'text-ink' : 'text-muted'}`}>{value}</strong>
      </span>
    </li>
  );
}
const Stats = ({ children }: { children: ReactNode }) => <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">{children}</ul>;
const Lead = ({ children }: { children: ReactNode }) => <p className="m-0 text-[0.94rem] leading-relaxed text-ink">{children}</p>;
const Safe = ({ children }: { children: ReactNode }) => <Notice tone="success" title="Aman dihapus">{children}</Notice>;
const Hint = ({ children }: { children: ReactNode }) => <Notice tone="info" title="Langkah berikutnya">{children}</Notice>;

function Body({ d }: { d: any }) {
  const q = (s: string) => <strong>“{s}”</strong>;
  switch (d.type) {
    case 'tenure':
      if (d.isOnlyTenure) return <>
        <Lead>Periode {q(d.name)} adalah satu-satunya periode kepengurusan yang tersisa.</Lead>
        <Notice tone="warning" title="Proteksi sistem">Situs memerlukan minimal satu periode agar struktur organisasi, acara, dan info kabinet tetap berjalan.</Notice>
      </>;
      if (d.isActiveTenure) return <>
        <Lead>Periode {q(d.name)} sedang menjadi <strong>periode aktif</strong> situs.</Lead>
        <Notice tone="warning" title="Proteksi periode aktif">Jadikan periode lain aktif terlebih dahulu (tombol <strong>Jadikan aktif</strong> di tab Periode), lalu hapus periode ini.</Notice>
      </>;
      if (d.totalDependentCount > 0) return <>
        <Lead>Periode {q(d.name)} masih menaungi <strong>{d.totalDependentCount} data</strong>. Hapus atau pindahkan data berikut terlebih dahulu:</Lead>
        <Stats>
          <Stat icon={<Layers size={18} />} label="Divisi" value={`${d.divCount} divisi`} alert={d.divCount > 0} />
          <Stat icon={<Users size={18} />} label="Pengurus & anggota" value={`${d.memCount} orang`} alert={d.memCount > 0} />
          <Stat icon={<CalendarDays size={18} />} label="Acara" value={`${d.evtCount} acara`} alert={d.evtCount > 0} />
          <Stat icon={<ImageIcon size={18} />} label="Galeri" value={`${d.galCount} album`} alert={d.galCount > 0} />
          <Stat icon={<FileText size={18} />} label="Formulir" value={`${d.formCount} formulir`} alert={d.formCount > 0} />
        </Stats>
        <Hint>Buka tab terkait untuk menghapus atau memindahkan periode data di atas.</Hint>
      </>;
      return <>
        <Lead>Hapus periode {q(d.name)}? Data periode ini dihapus permanen.</Lead>
        <Safe>Periode tidak aktif dan tidak punya data terkait (0 divisi, 0 anggota, 0 acara, 0 galeri, 0 formulir).</Safe>
      </>;
    case 'division':
      if (d.isBlocked) return <>
        <Lead>Divisi {q(d.name)} masih menaungi <strong>{d.totalDependentCount} data</strong>. Alihkan atau hapus data berikut terlebih dahulu:</Lead>
        <Stats>
          <Stat icon={<Users size={18} />} label="Anggota divisi" value={`${d.memCount} orang`} alert={d.memCount > 0} />
          <Stat icon={<CalendarDays size={18} />} label="Acara" value={`${d.evtCount} acara`} alert={d.evtCount > 0} />
          {d.galCount > 0 && <Stat icon={<ImageIcon size={18} />} label="Galeri" value={`${d.galCount} album`} />}
        </Stats>
        <Hint>Pindahkan divisi personel dan acara lewat tab <strong>Pengurus &amp; anggota</strong> dan <strong>Acara</strong>, atau hapus terlebih dahulu.</Hint>
      </>;
      return <><Lead>Hapus divisi {q(d.name)}?</Lead><Safe>Divisi ini tidak menaungi anggota maupun acara.</Safe></>;
    case 'member':
      if (d.isBlocked) return <>
        <Lead>Personel {q(d.name)} adalah <strong>Pimpro / ketua</strong> divisi {q(d.divName)}.</Lead>
        <Stats><Stat icon={<Users size={18} />} label="Anggota aktif di divisi ini" value={`${d.squadCount} anggota`} /></Stats>
        <Hint>Menghapus ketua membuat anggotanya kehilangan garis komando di bagan. Tunjuk Pimpro pengganti atau alihkan anggota terlebih dahulu.</Hint>
      </>;
      return <><Lead>Hapus personel {q(d.name)}?</Lead><Safe>Personel tidak memimpin anggota aktif. Foto akan dibersihkan dari penyimpanan.</Safe></>;
    case 'event':
      if (d.isBlocked) return <>
        <Lead>Acara {q(d.name)} masih memiliki data terkait:</Lead>
        <Stats>
          {d.rsvpCount > 0 && <Stat icon={<ClipboardList size={18} />} label="RSVP terdaftar" value={`${d.rsvpCount} pendaftar`} />}
          {d.formCount > 0 && <Stat icon={<FileText size={18} />} label="Formulir terhubung" value={`${d.formCount}: ${d.connectedFormNames}`} />}
          {d.formSubCount > 0 && <Stat icon={<Users size={18} />} label="Isian formulir" value={`${d.formSubCount} berkas`} />}
          {d.luckyDrawCount > 0 && <Stat icon={<Gift size={18} />} label="Pemenang undian" value={`${d.luckyDrawCount} pemenang`} />}
          {d.galCount > 0 && <Stat icon={<Camera size={18} />} label="Album terhubung" value={`${d.galCount}: ${d.connectedGalTitles}`} />}
        </Stats>
        <Hint>Putuskan koneksi formulir/galeri ke acara ini, atau bersihkan RSVP dan hasil undian terlebih dahulu.</Hint>
      </>;
      return <><Lead>Hapus acara {q(d.name)}?</Lead><Safe>Acara tidak punya RSVP, formulir terhubung, galeri, maupun pemenang undian.</Safe></>;
    case 'submission':
      if (d.isBlocked) return <>
        <Lead><strong>{d.name}</strong> tidak dapat dihapus karena peserta tercatat sebagai <strong>pemenang undian</strong>.</Lead>
        <Stats><Stat icon={<Gift size={18} />} label="Hadiah" value={d.drawPrize || 'Hadiah doorprize acara'} /></Stats>
        <Hint>Buka halaman <strong>Statistik &amp; undian</strong> acara untuk membatalkan pemenang terlebih dahulu.</Hint>
      </>;
      return <Lead>Hapus berkas pendaftaran {q(d.name)}? Berkas dan lampirannya akan dibersihkan.</Lead>;
    case 'form':
      if (d.isBlocked) return <>
        <Lead>Formulir {q(d.name)} masih memiliki data terkait:</Lead>
        <Stats>
          {d.submissionCount > 0 && <Stat icon={<FileCheck2 size={18} />} label="Isian peserta" value={`${d.submissionCount} isian`} />}
          {d.eventCount > 0 && <Stat icon={<CalendarDays size={18} />} label="Terhubung ke acara" value={d.connectedEventTitle} />}
        </Stats>
        <Hint>
          {d.eventCount > 0 ? 'Putuskan koneksi acara lewat Edit acara atau Edit formulir terlebih dahulu. ' : ''}
          {d.submissionCount > 0 ? 'Tinjau atau ekspor isian di tab Data pendaftaran sebelum membersihkannya.' : ''}
        </Hint>
      </>;
      return <><Lead>Hapus formulir {q(d.name)}?</Lead><Safe>Formulir tidak punya isian peserta dan tidak terhubung ke acara.</Safe></>;
    case 'role':
      if (d.isBlocked) return <>
        <Lead>Jabatan {q(d.name)} masih dipakai <strong>{d.dependentCount} personel</strong> pada periode ini:</Lead>
        <ul className="m-0 flex list-none flex-col gap-1 rounded-xl bg-subtle p-3 text-[0.9rem]">
          {(d.dependentMembers || []).map((m: any, i: number) => <li key={m.id || i}><strong>{m.name}</strong> <span className="text-muted">({m.role})</span></li>)}
        </ul>
        <Hint>Ubah jabatan personel di atas lewat tab <strong>Pengurus &amp; anggota</strong>, lalu hapus jabatan ini.</Hint>
      </>;
      return <><Lead>Hapus jabatan {q(d.name)} dari periode ini?</Lead><Safe>Tidak ada personel yang memakai jabatan ini.</Safe></>;
    case 'department':
      if (d.isBlocked) return <>
        <Lead>Departemen {q(d.name)} masih dipakai <strong>{d.rsvpCount} RSVP</strong>.</Lead>
        <Hint>Hapus atau sesuaikan RSVP terkait di tab Acara terlebih dahulu.</Hint>
      </>;
      return <><Lead>Hapus departemen {q(d.name)}? Departemen tidak lagi muncul di pilihan RSVP.</Lead><Safe>Tidak ada RSVP yang memakai departemen ini.</Safe></>;
    case 'gallery':
      if (d.isBlocked) return <>
        <Lead>Album {q(d.name)} masih terhubung ke acara:</Lead>
        <Stats><Stat icon={<CalendarDays size={18} />} label="Acara" value={d.connectedEventTitle} /></Stats>
        <Hint>Lepas tautan acara lewat <strong>Edit</strong> album (pilih “Tidak terhubung ke acara”), lalu hapus album.</Hint>
      </>;
      return <><Lead>Hapus album {q(d.name)}? Foto di dalamnya akan dibersihkan.</Lead><Safe>Album tidak terhubung ke acara.</Safe></>;
    case 'gallery_photo':
      return <Lead>Hapus {q(d.name)} dari album? Foto di penyimpanan dibersihkan saat Anda menekan <strong>Simpan perubahan</strong>.</Lead>;
    case 'reset_all':
      return <Lead>Bersihkan cache dan muat ulang data? Tidak ada data yang dihapus; semuanya dimuat ulang dari server.</Lead>;
    default:
      return <Lead>Hapus {q(d.name)}?</Lead>;
  }
}

export default function DeleteConfirmModal() {
  const {
    deleteConfirm: d, editingItem, onDeleteAspirasi, onDeleteBrandAsset, onDeleteDepartment, onDeleteDivision, onDeleteEvent, onDeleteEventRsvp, onDeleteFaq,
    onDeleteForm, onDeleteGallery, onDeleteKudos, onDeleteMember, onDeleteSubmission, onDeleteTenure, onDeleteTenureRole, onResetDefault, setDeleteConfirm,
    setEditingItem, showToast
  } = useAdminPortal();
  const meta = (d && TYPES[d.type]) || FALLBACK;
  const close = () => setDeleteConfirm(null);

  const confirm = () => {
    if (d.type === 'member' && onDeleteMember) onDeleteMember(d.id);
    if (d.type === 'division' && onDeleteDivision) onDeleteDivision(d.id);
    if (d.type === 'role' && onDeleteTenureRole) onDeleteTenureRole(d.id);
    if (d.type === 'department' && onDeleteDepartment) onDeleteDepartment(d.id);
    if (d.type === 'gallery' && onDeleteGallery) onDeleteGallery(d.id);
    if (d.type === 'tenure' && onDeleteTenure) onDeleteTenure(d.id);
    if (d.type === 'kudos' && onDeleteKudos) onDeleteKudos(d.id);
    if (d.type === 'aspirasi' && onDeleteAspirasi) onDeleteAspirasi(d.id);
    if (d.type === 'event_rsvp' && onDeleteEventRsvp) onDeleteEventRsvp(d.id);
    if (d.type === 'form' && onDeleteForm) onDeleteForm(d.id, true);
    if (d.type === 'event' && onDeleteEvent) onDeleteEvent(d.id);
    if (d.type === 'submission' && onDeleteSubmission) onDeleteSubmission(d.id);
    if (d.type === 'brand_asset' && onDeleteBrandAsset) onDeleteBrandAsset(d.id);
    if (d.type === 'faq' && onDeleteFaq) onDeleteFaq(d.id);
    if (d.type === 'reset_all' && onResetDefault) onResetDefault();
    if (d.type === 'gallery_photo' && editingItem?.item) {
      const nextPhotos = (editingItem.item.photos || []).filter((_: any, i: number) => i !== d.photoIdx);
      setEditingItem({ ...editingItem, item: { ...editingItem.item, photos: nextPhotos } });
    }
    const toastMsg = (TYPES[d.type] as any)?.done?.(d.name) || 'Data berhasil dihapus & disinkronkan!';
    setDeleteConfirm(null);
    showToast(toastMsg);
  };

  const isReset = d?.type === 'reset_all';
  return (
    <Dialog open={Boolean(d)} onClose={close} role="alertdialog" size="sm"
      eyebrow={d?.isBlocked ? 'Belum bisa dihapus' : isReset ? 'Sinkron data' : 'Konfirmasi hapus'}
      title={d?.isBlocked ? (d.type === 'tenure' && d.isOnlyTenure ? 'Tidak dapat menghapus periode' : d.type === 'tenure' && d.isActiveTenure ? 'Periode sedang aktif' : meta.blocked || FALLBACK.blocked) : meta.title}
      footer={d?.isBlocked
        ? <Button variant="primary" onClick={close} data-autofocus>Mengerti</Button>
        : <>
          <Button variant="secondary" onClick={close} data-autofocus>Batal</Button>
          <Button variant={isReset ? 'primary' : 'danger'} onClick={confirm}>{meta.confirm}</Button>
        </>}>
      {d && <div className="flex flex-col gap-3"><Body d={d} /></div>}
    </Dialog>
  );
}
