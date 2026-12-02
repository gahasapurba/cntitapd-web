import { AlertTriangle, Eye, EyeOff, Globe, Megaphone } from 'lucide-react';
import { isPageVisible } from '../../lib/appNavigation';
import { formatLastUpdatedWib } from '../../utils/dateUtils';
import { Button, Notice } from '../../ui';
import { useAdminPortal } from '../AdminPortalContext';
import { AdminField, AdminPanel, Switch, fieldProps } from '../AdminUi';

const PAGE_ITEMS = [
  { id: 'home', label: 'Beranda', desc: 'Hero, statistik, visi & misi, pimpinan, dan empat divisi' },
  { id: 'organisasi', label: 'Organisasi', desc: 'Bagan pengurus: pembina, pimpinan, pimpro, dan anggota' },
  { id: 'event', label: 'Acara & kalender', desc: 'Daftar acara divisi dan kalender bulanan' },
  { id: 'galeri', label: 'Galeri', desc: 'Foto kegiatan dan tautan folder dokumentasi' },
  { id: 'kudos', label: 'Kudos', desc: 'Kirim kudos, dinding apresiasi, dan juara budaya' },
  { id: 'aspirasi', label: 'Aspirasi', desc: 'Kotak ide dan papan tindak lanjut (bila belum diatur, mengikuti Kudos)' },
  { id: 'assets', label: 'Aset', desc: 'Evolusi logo dan unduhan aset resmi' },
  { id: 'faq', label: 'FAQ', desc: 'Tanya jawab dan formulir pertanyaan pengunjung' },
  { id: 'form', label: 'Formulir', desc: 'Pendaftaran acara, open recruitment, dan survei' }
];
const CTA_TARGETS = [
  { value: 'oprec', label: 'Formulir' }, { value: 'program', label: 'Acara & kalender' }, { value: 'organisasi', label: 'Organisasi' },
  { value: 'galeri', label: 'Galeri' }, { value: 'kudos', label: 'Kudos' }, { value: 'aspirasi', label: 'Aspirasi' }, { value: 'assets', label: 'Aset' }
];

export default function VisibilityTab() {
  const { activeTab, announcementBar, onUpdateAnnouncementBar, onUpdatePageVisibility, pageVisibility, showToast } = useAdminPortal();
  if (activeTab !== 'visibility') return null;

  const visible = (id: string) => isPageVisible(pageVisibility, id);
  const visibleCount = PAGE_ITEMS.filter((p) => visible(p.id)).length;
  const navbarVisible = pageVisibility.navbar !== false;

  const toggle = (key: string) => {
    if (!onUpdatePageVisibility) return;
    const next = !visible(key);
    const nextState: Record<string, any> = { ...pageVisibility, [key]: next };
    if (key === 'event') nextState.program = next;
    if (key === 'form') nextState.oprec = next;
    onUpdatePageVisibility(nextState);
  };
  const setAll = (showPages: boolean, showNavbar: boolean) => {
    if (!onUpdatePageVisibility) return;
    const nextState: Record<string, any> = { navbar: showNavbar, event: showPages, program: showPages, form: showPages, oprec: showPages };
    PAGE_ITEMS.forEach((p) => { nextState[p.id] = showPages; });
    onUpdatePageVisibility(nextState);
  };
  const saveBar = (patch: Record<string, any>, message: string) => { onUpdateAnnouncementBar({ ...announcementBar, ...patch }); showToast(message); };

  return (
    <AdminPanel id="admin-visibility" title="Visibilitas halaman"
      description={<>Atur halaman yang tampil untuk publik, termasuk menu utama. Bila semua halaman disembunyikan, pengunjung melihat layar pemeliharaan yang tetap menyediakan akses ke Admin portal.
        {pageVisibility?._updatedAt && <span className="mt-1 block text-[0.8rem] text-dim">{formatLastUpdatedWib(pageVisibility._updatedAt)}</span>}</>}
      actions={<>
        <Button size="sm" variant="secondary" onClick={() => setAll(true, true)} icon={<Eye size={15} aria-hidden="true" />}>Tampilkan semua</Button>
        <Button size="sm" variant="secondary" onClick={() => setAll(false, true)} icon={<EyeOff size={15} aria-hidden="true" />}>Sembunyikan semua halaman</Button>
        <Button size="sm" variant="ghost" onClick={() => setAll(false, false)} icon={<EyeOff size={15} aria-hidden="true" />}>Sembunyikan semua + menu</Button>
      </>}>
      {visibleCount === 0 ? (
        <Notice tone="danger" title="Semua halaman sedang disembunyikan">Pengunjung saat ini melihat layar pemeliharaan.</Notice>
      ) : (
        <p className="m-0 flex items-center gap-2 rounded-2xl bg-subtle px-4 py-3 text-[0.9rem] text-ink">
          <Globe size={17} className="shrink-0 text-muted" aria-hidden="true" />
          <span><strong>{visibleCount} dari {PAGE_ITEMS.length}</strong> halaman tampil · menu utama <strong>{navbarVisible ? 'tampil' : 'disembunyikan'}</strong></span>
        </p>
      )}

      <Switch checked={navbarVisible} onChange={() => toggle('navbar')} label="Menu utama (header)"
        description="Bilah navigasi atas beserta logo, pencarian, dan tombol tema." />

      {onUpdateAnnouncementBar && (
        <section aria-labelledby="announcement-title" className="flex flex-col gap-4 rounded-2xl border border-line bg-subtle p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 id="announcement-title" className="m-0 inline-flex items-center gap-2 text-[1rem] font-extrabold text-ink"><Megaphone size={17} aria-hidden="true" /> Bilah pengumuman</h3>
              <p className="m-0 mt-1 text-[0.86rem] text-muted">Pengumuman singkat di bagian paling atas halaman publik (info Townhall, tenggat oprec, jadwal penting).</p>
              {announcementBar?._updatedAt && <p className="m-0 mt-1 text-[0.78rem] text-dim">{formatLastUpdatedWib(announcementBar._updatedAt)}</p>}
            </div>
            <div className="w-full sm:w-72">
              <Switch checked={Boolean(announcementBar?.isActive)} label={announcementBar?.isActive ? 'Aktif' : 'Nonaktif'}
                onChange={(next) => saveBar({ isActive: next }, next ? 'Banner Pengumuman diaktifkan!' : 'Banner Pengumuman disembunyikan!')} />
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <AdminField id="ann-badge" label="Label" hint="Mis. INFO, UPDATE">
              <input {...fieldProps('ann-badge')} type="text" defaultValue={announcementBar?.badge || 'INFO TERBARU'}
                onBlur={(e) => saveBar({ badge: e.target.value.trim() || 'INFO' }, 'Label pengumuman disimpan!')} />
            </AdminField>
            <AdminField id="ann-message" label="Pesan" hint="Tersimpan saat kolom ditinggalkan">
              <input {...fieldProps('ann-message')} type="text" defaultValue={announcementBar?.message || ''}
                onBlur={(e) => saveBar({ message: e.target.value.trim() }, 'Pesan pengumuman disimpan!')} />
            </AdminField>
            <AdminField id="ann-cta" label="Teks tombol" hint="Opsional">
              <input {...fieldProps('ann-cta')} type="text" defaultValue={announcementBar?.ctaText || ''}
                onBlur={(e) => saveBar({ ctaText: e.target.value.trim() }, 'Tombol aksi pengumuman disimpan!')} />
            </AdminField>
            <AdminField id="ann-target" label="Halaman tujuan tombol">
              <select {...fieldProps('ann-target', null, 'cursor-pointer')} value={announcementBar?.ctaTab || 'oprec'}
                onChange={(e) => saveBar({ ctaTab: e.target.value }, 'Target halaman pengumuman disimpan!')}>
                {CTA_TARGETS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </AdminField>
          </div>
        </section>
      )}

      <section aria-labelledby="pages-title" className="flex flex-col gap-3">
        <h3 id="pages-title" className="m-0 inline-flex items-center gap-2 text-[1.02rem] font-extrabold text-ink">
          {visibleCount === 0 && <AlertTriangle size={17} className="text-loyal-ink" aria-hidden="true" />}
          Halaman situs ({visibleCount}/{PAGE_ITEMS.length} tampil)
        </h3>
        <div className="grid gap-3 md:grid-cols-2">
          {PAGE_ITEMS.map((p) => <Switch key={p.id} checked={visible(p.id)} onChange={() => toggle(p.id)} label={p.label} description={p.desc} />)}
        </div>
      </section>
    </AdminPanel>
  );
}
