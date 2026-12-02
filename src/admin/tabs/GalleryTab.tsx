import { Edit2, Image as ImageIcon, Images, Link2, Plus, Trash2, X } from 'lucide-react';
import { buildFlexibleDate, formatLastUpdatedWib, formatWibDateTime } from '../../utils/dateUtils';
import { Button, Notice, Pagination, Segmented } from '../../ui';
import { useAdminPortal } from '../AdminPortalContext';
import {
  AdminEmpty, AdminField, AdminFilePick, AdminFormBox, AdminList, AdminListHeader, AdminPanel, AdminRow, AdminSearch, AdminSelect, RowAction, StatusChip, fieldProps
} from '../AdminUi';

const PER_PAGE = 8;
export const DATE_MODES = [
  { id: 'date', label: 'Satu tanggal' },
  { id: 'dates', label: 'Beberapa tanggal' },
  { id: 'range', label: 'Rentang' },
  { id: 'month', label: 'Bulan' },
  { id: 'year', label: 'Tahun' }
];
export const bgUrl = (u: string) => ({ backgroundImage: `url("${String(u).replace(/"/g, '%22')}")` });

export default function GalleryTab() {
  const {
    activeTab, activeTenure, addDocLinkField, adminGalleryPage, clearFieldError, divisions, events, formErrors, galDateMode, galDateVal, galDates, galDesc,
    galDivision, galDivisionId, galDocLinks, galEndDate, galEventId, galMonth, galPhotos, galStartDate, galTenureId, galTitle, galYear, galleries,
    galleryDivFilter, gallerySearchQuery, galleryTenureFilter, handleCreateGallery, handleDeleteGalleryClick, handlePhotoUpload, removeDocLinkField,
    removeUploadedPhoto, setAdminGalleryPage, setEditingItem, setFormErrors, setGalDateMode, setGalDateVal, setGalDates, setGalDesc, setGalDivision,
    setGalDivisionId, setGalEndDate, setGalEventId, setGalMonth, setGalPhotos, setGalStartDate, setGalTenureId, setGalTitle, setGalYear,
    setGalleryDivFilter, setGallerySearchQuery, setGalleryTenureFilter, tenures, updateDocLinkField, uploadedPhotos
  } = useAdminPortal();
  if (activeTab !== 'gallery') return null;

  const err = (k: string) => formErrors?.[k] || null;
  const tenureId = galTenureId || activeTenure?.id || '';
  const divs = divisions.filter((d: any) => d.tenureId === tenureId);
  const currentDivId = galDivisionId || divs.find((d: any) => d.name === galDivision)?.id || '';
  const preview = formatWibDateTime(buildFlexibleDate(galDateMode, { date: galDateVal, dates: galDates, startDate: galStartDate, endDate: galEndDate, month: galMonth, year: galYear }));

  const tenureOf = (gal: any) => gal.tenureId || divisions.find((d: any) => d.id === gal.divisionId || d.name === gal.division)?.tenureId;
  const filtered = galleries.filter((gal: any) => {
    const q = gallerySearchQuery.trim().toLowerCase();
    const matchesSearch = !q || (gal.title || '').toLowerCase().includes(q) || (gal.description || '').toLowerCase().includes(q);
    const matchesTenure = galleryTenureFilter === 'all' || tenureOf(gal) === galleryTenureFilter;
    const matchesDiv = galleryDivFilter === 'all' || gal.divisionId === galleryDivFilter || gal.division === galleryDivFilter;
    return matchesSearch && matchesTenure && matchesDiv;
  });
  const totalPages = Math.ceil(filtered.length / PER_PAGE) || 1;
  const page = Math.min(Math.max(1, adminGalleryPage), totalPages);
  const items = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  return (
    <AdminPanel id="admin-gallery" title={`Galeri (${galleries.length})`}
      description="Album dokumentasi kegiatan: judul, waktu, deskripsi, foto, dan tautan folder lengkap. Foto tampil sebagai carousel di halaman Galeri.">
      <AdminFormBox title="Tambah album" onSubmit={handleCreateGallery}>
        <AdminField id="admin-gal-title" label="Judul kegiatan" required error={err('galTitle')}>
          <input {...fieldProps('admin-gal-title', err('galTitle'))} type="text" value={galTitle} placeholder="Mis. IT APD Fun Run 5K"
            onChange={(e) => { setGalTitle(e.target.value); clearFieldError('galTitle'); }} />
        </AdminField>

        <fieldset className="m-0 flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-surface p-3 sm:p-4">
          <legend className="px-1 text-[0.9rem] font-bold text-ink">Waktu pelaksanaan</legend>
          <Segmented label="Format waktu" className="self-start"
            options={DATE_MODES.map((m) => ({ key: m.id, label: m.label, active: galDateMode === m.id, onClick: () => setGalDateMode(m.id) }))} />
          {galDateMode === 'date' && (
            <AdminField id="admin-gal-date" label="Tanggal">
              <input {...fieldProps('admin-gal-date')} type="date" value={galDateVal} onChange={(e) => setGalDateVal(e.target.value)} />
            </AdminField>
          )}
          {galDateMode === 'dates' && (
            <div className="flex flex-col gap-2">
              <p className="m-0 text-[0.84rem] text-muted">Pilih dua tanggal atau lebih; urutannya disusun otomatis.</p>
              {galDates.map((dVal: string, i: number) => (
                <div key={i} className="flex items-end gap-2">
                  <AdminField id={`admin-gal-dates-${i}`} label={`Hari ke-${i + 1}`} className="flex-1">
                    <input {...fieldProps(`admin-gal-dates-${i}`)} type="date" value={dVal}
                      onChange={(e) => { const next = [...galDates]; next[i] = e.target.value; setGalDates(next); }} />
                  </AdminField>
                  {galDates.length > 1 && (
                    <RowAction danger icon={<Trash2 size={14} aria-hidden="true" />} label={`Hapus hari ke-${i + 1}`}
                      onClick={() => setGalDates(galDates.filter((_: any, j: number) => j !== i))}>Hapus</RowAction>
                  )}
                </div>
              ))}
              <Button size="sm" variant="secondary" className="self-start" icon={<Plus size={15} aria-hidden="true" />}
                onClick={() => setGalDates([...galDates, new Date().toISOString().split('T')[0]])}>Tambah tanggal</Button>
            </div>
          )}
          {galDateMode === 'range' && (
            <div className="grid grid-cols-2 gap-3">
              <AdminField id="admin-gal-start" label="Mulai">
                <input {...fieldProps('admin-gal-start')} type="date" value={galStartDate} onChange={(e) => setGalStartDate(e.target.value)} />
              </AdminField>
              <AdminField id="admin-gal-end" label="Selesai">
                <input {...fieldProps('admin-gal-end')} type="date" value={galEndDate} onChange={(e) => setGalEndDate(e.target.value)} />
              </AdminField>
            </div>
          )}
          {galDateMode === 'month' && (
            <AdminField id="admin-gal-month" label="Bulan">
              <input {...fieldProps('admin-gal-month')} type="month" value={galMonth} onChange={(e) => setGalMonth(e.target.value)} />
            </AdminField>
          )}
          {galDateMode === 'year' && (
            <AdminField id="admin-gal-year" label="Tahun">
              <input {...fieldProps('admin-gal-year')} type="number" min="2000" max="2099" inputMode="numeric" value={galYear} placeholder="Mis. 2026"
                onChange={(e) => setGalYear(e.target.value)} />
            </AdminField>
          )}
          <p className="m-0 text-[0.86rem] text-muted" aria-live="polite">Tampil di situs: <strong className="text-ink">{preview}</strong></p>
        </fieldset>

        <div className="grid gap-4 md:grid-cols-2">
          <AdminField id="admin-gal-tenure" label="Periode kepengurusan" required>
            <select {...fieldProps('admin-gal-tenure', null, 'cursor-pointer')} value={tenureId}
              onChange={(e) => { setGalTenureId(e.target.value); setGalDivision(''); }}>
              {tenures.map((t: any) => <option key={t.id} value={t.id}>{t.title || t.code} ({t.code})</option>)}
            </select>
          </AdminField>
          <AdminField id="admin-gal-div" label="Divisi penyelenggara" required error={err('galDivision')}>
            <select {...fieldProps('admin-gal-div', err('galDivision'), 'cursor-pointer')} value={currentDivId} disabled={divs.length === 0}
              onChange={(e) => {
                const found = divs.find((d: any) => d.id === e.target.value);
                setGalDivisionId(e.target.value);
                setGalDivision(found ? found.name : '');
                clearFieldError('galDivision');
              }}>
              {divs.length === 0 ? <option value="">Belum ada divisi di periode ini</option> : <>
                <option value="">Pilih divisi…</option>
                {divs.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </>}
            </select>
          </AdminField>
        </div>
        {divs.length === 0 && <Notice tone="warning" title="Divisi masih kosong">Buat divisi untuk periode ini terlebih dahulu di tab <strong>Divisi</strong>.</Notice>}
        <AdminField id="admin-gal-event" label="Hubungkan ke acara" hint="Opsional; album akan tampil di halaman acara tersebut">
          <select {...fieldProps('admin-gal-event', null, 'cursor-pointer')} value={galEventId} onChange={(e) => setGalEventId(e.target.value)}>
            <option value="">Tidak terhubung ke acara</option>
            {(events || []).filter((ev: any) => !galTenureId || ev.tenureId === galTenureId)
              .map((ev: any) => <option key={ev.id} value={ev.id}>{ev.title} ({ev.date || 'tanpa tanggal'})</option>)}
          </select>
        </AdminField>
        <AdminField id="admin-gal-desc" label="Deskripsi singkat" required error={err('galDesc')}>
          <textarea {...fieldProps('admin-gal-desc', err('galDesc'), 'resize-y leading-relaxed')} rows={3} value={galDesc}
            placeholder="Cerita singkat kegiatan dan antusiasme insan IT APD" onChange={(e) => { setGalDesc(e.target.value); clearFieldError('galDesc'); }} />
        </AdminField>

        <fieldset className="m-0 flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-surface p-3 sm:p-4" aria-describedby={err('galPhotos') ? 'admin-gal-photos-error' : undefined}>
          <legend className="px-1 text-[0.9rem] font-bold text-ink">Foto <span className="text-[#c42b2b]" aria-hidden="true">*</span><span className="sr-only">(wajib)</span></legend>
          <p className="m-0 text-[0.84rem] text-muted">Unggah berkas foto, tempel tautan foto, atau keduanya.</p>
          <AdminFilePick label="Pilih foto (bisa banyak)" icon={<ImageIcon size={15} aria-hidden="true" />} accept="image/*" multiple onChange={handlePhotoUpload} />
          {uploadedPhotos.length > 0 && (
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label="Foto yang akan diunggah">
              {uploadedPhotos.map((p: string, idx: number) => (
                <li key={idx} className="relative">
                  <span aria-hidden="true" className="block size-16 rounded-xl border border-line bg-cover bg-center" style={bgUrl(p)} />
                  <button type="button" onClick={() => removeUploadedPhoto(idx)} aria-label={`Batalkan foto ${idx + 1}`}
                    className="absolute -right-2 -top-2 grid size-7 cursor-pointer place-items-center rounded-full border border-line bg-surface text-ink shadow-card">
                    <X size={14} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <AdminField id="admin-gal-photos" label="Tautan foto" hint="Satu tautan per baris; diperiksa otomatis sebelum disimpan" error={err('galPhotos')}>
            <textarea {...fieldProps('admin-gal-photos', err('galPhotos'), 'resize-y leading-relaxed')} rows={2} value={galPhotos}
              placeholder={'https://…/foto-1.jpg\nhttps://…/foto-2.png'}
              onChange={(e) => {
                setGalPhotos(e.target.value);
                if (formErrors.galPhotos && e.target.value.trim()) setFormErrors((prev: any) => ({ ...prev, galPhotos: null }));
              }} />
          </AdminField>
        </fieldset>

        <fieldset className="m-0 flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-surface p-3 sm:p-4">
          <legend className="inline-flex items-center gap-1.5 px-1 text-[0.9rem] font-bold text-ink"><Link2 size={15} aria-hidden="true" /> Folder dokumentasi lengkap</legend>
          <p className="m-0 text-[0.84rem] text-muted">Tautan Google Drive, OneDrive, atau Teams beserta teks tombolnya (mis. “Foto HD di Google Drive”).</p>
          {galDocLinks.map((link: any, i: number) => (
            <div key={i} className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]">
              <AdminField id={`admin-gal-link-text-${i}`} label={`Teks tombol ${i + 1}`}>
                <input {...fieldProps(`admin-gal-link-text-${i}`)} type="text" value={link.text} placeholder="Mis. Dokumentasi GDrive"
                  onChange={(e) => updateDocLinkField(i, 'text', e.target.value)} />
              </AdminField>
              <AdminField id={`admin-gal-link-url-${i}`} label={`URL ${i + 1}`}>
                <input {...fieldProps(`admin-gal-link-url-${i}`)} type="url" value={link.url} placeholder="https://drive.google.com/…"
                  onChange={(e) => updateDocLinkField(i, 'url', e.target.value)} />
              </AdminField>
              {galDocLinks.length > 1 && (
                <RowAction danger icon={<Trash2 size={14} aria-hidden="true" />} label={`Hapus tautan ${i + 1}`} onClick={() => removeDocLinkField(i)}>Hapus</RowAction>
              )}
            </div>
          ))}
          <Button size="sm" variant="secondary" className="self-start" icon={<Plus size={15} aria-hidden="true" />} onClick={addDocLinkField}>Tambah tautan</Button>
        </fieldset>
        <Button type="submit" variant="gold" className="self-end" icon={<Plus size={16} aria-hidden="true" />}>Terbitkan ke galeri</Button>
      </AdminFormBox>

      <div className="flex flex-col gap-4">
        <AdminListHeader title={`Arsip galeri (${filtered.length} dari ${galleries.length})`}>
          <AdminSearch id="admin-gal-search" label="Cari album" value={gallerySearchQuery} placeholder="Cari judul atau deskripsi"
            onChange={(v) => { setGallerySearchQuery(v); setAdminGalleryPage(1); }} />
          <AdminSelect id="admin-gal-tenure-filter" label="Saring periode" value={galleryTenureFilter}
            onChange={(v) => { setGalleryTenureFilter(v); setGalleryDivFilter('all'); setAdminGalleryPage(1); }}>
            <option value="all">Semua periode</option>
            {tenures.map((t: any) => <option key={t.id} value={t.id}>Periode {t.code || t.title}</option>)}
          </AdminSelect>
          <AdminSelect id="admin-gal-div-filter" label="Saring divisi" value={galleryDivFilter} onChange={(v) => { setGalleryDivFilter(v); setAdminGalleryPage(1); }}>
            <option value="all">Semua divisi</option>
            {(galleryTenureFilter === 'all' ? divisions : divisions.filter((d: any) => d.tenureId === galleryTenureFilter)).map((d: any) => {
              const t = tenures.find((x: any) => x.id === d.tenureId);
              return <option key={d.id} value={d.id}>{d.name}{t ? ` (${t.code || t.title})` : ''}</option>;
            })}
          </AdminSelect>
        </AdminListHeader>
        {filtered.length === 0 ? <AdminEmpty>Tidak ada album yang cocok dengan pencarian atau filter.</AdminEmpty> : (
          <AdminList label="Daftar album">
            {items.map((gal: any) => {
              const divObj = divisions.find((d: any) => d.id === gal.divisionId);
              const divName = divObj?.name || gal.divisionName || gal.division || 'Umum';
              // No photo thumbnail here: originals are full-size uploads (several MB each).
              const evt = gal.eventId ? (events || []).find((e: any) => String(e.id) === String(gal.eventId)) : null;
              return (
                <AdminRow key={gal.id} actions={<>
                  <RowAction icon={<Edit2 size={14} aria-hidden="true" />} label={`Edit album: ${gal.title}`}
                    onClick={() => setEditingItem({ type: 'gallery', item: { ...gal } })}>Edit</RowAction>
                  <RowAction danger icon={<Trash2 size={14} aria-hidden="true" />} label={`Hapus album: ${gal.title}`}
                    onClick={() => handleDeleteGalleryClick(gal)}>Hapus</RowAction>
                </>}>
                  <div className="flex min-w-0 gap-3">
                    <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-xl bg-subtle text-muted"><Images size={22} /></span>
                    <div className="min-w-0">
                      <h4 className="m-0 text-[1rem] font-extrabold leading-snug text-ink">{gal.title}</h4>
                      <p className="m-0 mt-1 text-[0.86rem] text-muted">{formatWibDateTime(gal.date)} · {divName}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <StatusChip tone="neutral">{gal.photos?.length || 0} foto</StatusChip>
                        {gal.eventId && <StatusChip tone="navy">Acara: {evt?.title || gal.eventId}</StatusChip>}
                      </div>
                      {gal.updatedAt && <p className="m-0 mt-2 text-[0.78rem] text-dim">{formatLastUpdatedWib(gal.updatedAt)}</p>}
                    </div>
                  </div>
                </AdminRow>
              );
            })}
          </AdminList>
        )}
        <Pagination page={page} total={totalPages} count={filtered.length} perPage={PER_PAGE} noun="album" label="Halaman galeri" onChange={setAdminGalleryPage} />
      </div>
    </AdminPanel>
  );
}
