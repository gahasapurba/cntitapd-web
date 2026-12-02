import { Edit2, ExternalLink, Image as ImageIcon, Plus, Trash2, Upload } from 'lucide-react';
import { formatLastUpdatedWib } from '../../utils/dateUtils';
import { Button, Pagination } from '../../ui';
import { useAdminPortal } from '../AdminPortalContext';
import {
  AdminEmpty, AdminField, AdminFilePick, AdminFormBox, AdminListHeader, AdminPanel, AdminSearch, AdminSelect, PendingFileNote, RowAction, StatusChip, fieldProps
} from '../AdminUi';

const ASSET_CATEGORIES = [
  { value: 'Logo & Brand', label: 'Logo & brand' },
  { value: 'Template Presentasi', label: 'Template presentasi (PPT)' },
  { value: 'Virtual Background', label: 'Virtual background (Teams / Zoom)' },
  { value: 'Media & Publikasi', label: 'Media, twibbon & publikasi' }
];
const PER_PAGE = 9;

export default function AssetsTab() {
  const {
    activeTab, assetBadge, assetCatFilter, assetCategory, assetDesc, assetFileSize, assetFileType, assetFileUrl, assetPage, assetPreviewUrl, assetSearchQuery,
    assetTitle, brandAssets, clearFieldError, formErrors, handleBrandAssetUpload, handleCreateBrandAsset, isUploadingMedia, pendingAssetFile, pendingPreviewFile,
    setAssetBadge, setAssetCatFilter, setAssetCategory, setAssetDesc, setAssetFileSize, setAssetFileType, setAssetFileUrl, setAssetPage, setAssetPreviewUrl,
    setAssetSearchQuery, setAssetTitle, setDeleteConfirm, setEditingItem, setPendingAssetFile, setPendingPreviewFile
  } = useAdminPortal();
  if (activeTab !== 'assets') return null;

  const filtered = brandAssets.filter((item: any) => {
    const q = assetSearchQuery.trim().toLowerCase();
    const matchesSearch = !q || [item.title, item.description, item.badge, item.fileType].some((v) => String(v || '').toLowerCase().includes(q));
    return matchesSearch && (assetCatFilter === 'all' || item.category === assetCatFilter);
  });
  const totalPages = Math.ceil(filtered.length / PER_PAGE) || 1;
  const page = Math.min(Math.max(1, assetPage), totalPages);
  const items = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const err = (k: string) => formErrors?.[k] || null;

  return (
    <AdminPanel id="admin-assets" title={`Katalog aset (${brandAssets.length})`}
      description="Logo, template presentasi, virtual background, dan panduan identitas. Berkas diunggah ke penyimpanan saat disimpan dan bisa diunduh di halaman Aset.">
      <AdminFormBox title="Tambah aset" onSubmit={handleCreateBrandAsset}>
        <div className="grid gap-4 md:grid-cols-2">
          <AdminField id="admin-asset-title" label="Judul" required error={err('assetTitle')}>
            <input {...fieldProps('admin-asset-title', err('assetTitle'))} type="text" value={assetTitle} placeholder="Mis. Template PPT Townhall 2026"
              onChange={(e) => { setAssetTitle(e.target.value); clearFieldError('assetTitle'); }} />
          </AdminField>
          <AdminField id="admin-asset-category" label="Kategori" required error={err('assetCategory')}>
            <select {...fieldProps('admin-asset-category', err('assetCategory'), 'cursor-pointer')} value={assetCategory}
              onChange={(e) => { setAssetCategory(e.target.value); clearFieldError('assetCategory'); }}>
              <option value="">Pilih kategori…</option>
              {ASSET_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </AdminField>
          <AdminField id="admin-asset-badge" label="Label tambahan" hint="Mis. Official Asset, PPTX, HD">
            <input {...fieldProps('admin-asset-badge')} type="text" value={assetBadge} placeholder="Mis. Template resmi" onChange={(e) => setAssetBadge(e.target.value)} />
          </AdminField>
          <div className="grid grid-cols-2 gap-3">
            <AdminField id="admin-asset-type" label="Format" required error={err('assetFileType')}>
              <input {...fieldProps('admin-asset-type', err('assetFileType'))} type="text" value={assetFileType} placeholder="PNG / PPTX / ZIP"
                onChange={(e) => { setAssetFileType(e.target.value); clearFieldError('assetFileType'); }} />
            </AdminField>
            <AdminField id="admin-asset-size" label="Ukuran">
              <input {...fieldProps('admin-asset-size')} type="text" value={assetFileSize} placeholder="Otomatis / 2,4 MB" onChange={(e) => setAssetFileSize(e.target.value)} />
            </AdminField>
          </div>
        </div>

        <AdminField id="admin-asset-url" label="Berkas atau URL unduhan" required error={err('assetFileUrl')}>
          <div className="flex flex-col gap-2 sm:flex-row">
            <AdminFilePick label={pendingAssetFile ? 'Ganti berkas' : 'Pilih berkas'} icon={<Upload size={15} aria-hidden="true" />}
              accept="*/*,.zip,.rar,.7z,.pdf,.pptx,.ppt,.png,.jpg,.jpeg,.svg,.docx,.xlsx" onChange={(e) => handleBrandAssetUpload(e, 'fileUrl', false)} />
            <input {...fieldProps('admin-asset-url', err('assetFileUrl'))} type="text" value={assetFileUrl} placeholder="Atau tempel URL (https://… atau /assets/…)"
              onChange={(e) => { setAssetFileUrl(e.target.value); clearFieldError('assetFileUrl'); }} />
          </div>
          {pendingAssetFile && (
            <PendingFileNote onCancel={() => { setPendingAssetFile(null); setAssetFileUrl(''); setAssetFileSize(''); }}>
              Berkas <strong>{pendingAssetFile.name}</strong>{assetFileSize ? ` (${assetFileSize})` : ''} diunggah saat Anda menekan Simpan.
            </PendingFileNote>
          )}
        </AdminField>

        <AdminField id="admin-asset-preview" label="Gambar pratinjau" hint="Opsional; kosongkan bila sama dengan berkas">
          <div className="flex flex-col gap-2 sm:flex-row">
            <AdminFilePick label={pendingPreviewFile ? 'Ganti pratinjau' : 'Pilih gambar'} icon={<ImageIcon size={15} aria-hidden="true" />}
              accept="image/*" onChange={(e) => handleBrandAssetUpload(e, 'previewUrl', false)} />
            <input {...fieldProps('admin-asset-preview')} type="text" value={assetPreviewUrl} placeholder="URL gambar pratinjau" onChange={(e) => setAssetPreviewUrl(e.target.value)} />
          </div>
          {pendingPreviewFile && (
            <PendingFileNote onCancel={() => { setPendingPreviewFile(null); setAssetPreviewUrl(''); }}>
              Pratinjau <strong>{pendingPreviewFile.name}</strong> diunggah saat Anda menekan Simpan.
            </PendingFileNote>
          )}
        </AdminField>

        <AdminField id="admin-asset-desc" label="Deskripsi">
          <textarea {...fieldProps('admin-asset-desc', null, 'resize-y leading-relaxed')} rows={2} value={assetDesc} placeholder="Kegunaan singkat berkas atau template"
            onChange={(e) => setAssetDesc(e.target.value)} />
        </AdminField>
        <Button type="submit" variant="gold" className="self-end" loading={isUploadingMedia} icon={<Plus size={16} aria-hidden="true" />}>
          {isUploadingMedia ? 'Mengunggah…' : 'Simpan & terbitkan'}
        </Button>
      </AdminFormBox>

      <div className="flex flex-col gap-4">
        <AdminListHeader title={`Aset (${filtered.length} dari ${brandAssets.length})`}>
          <AdminSearch id="admin-asset-search" label="Cari aset" value={assetSearchQuery} placeholder="Cari aset atau format" onChange={(v) => { setAssetSearchQuery(v); setAssetPage(1); }} />
          <AdminSelect id="admin-asset-filter" label="Saring kategori" value={assetCatFilter} onChange={(v) => { setAssetCatFilter(v); setAssetPage(1); }}>
            <option value="all">Semua kategori</option>
            {ASSET_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </AdminSelect>
        </AdminListHeader>
        {filtered.length === 0 ? <AdminEmpty>Tidak ada aset yang cocok dengan pencarian atau filter.</AdminEmpty> : (
          <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2 xl:grid-cols-3">
            {items.map((item: any) => (
              <li key={item.id} className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusChip tone="gold">{item.category || 'Logo & Brand'}</StatusChip>
                  <span className="text-[0.8rem] font-semibold text-muted">{[item.fileType, item.fileSize].filter(Boolean).join(' · ')}</span>
                </div>
                <h4 className="m-0 text-[0.98rem] font-extrabold leading-snug text-ink">{item.title}</h4>
                {item.description && <p className="m-0 text-[0.86rem] leading-relaxed text-muted">{item.description}</p>}
                {item.updatedAt && <p className="m-0 text-[0.78rem] text-dim">{formatLastUpdatedWib(item.updatedAt)}</p>}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  <a href={item.fileUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[0.84rem] font-bold text-navy-ink no-underline hover:underline">
                    <ExternalLink size={14} aria-hidden="true" /> Buka berkas
                  </a>
                  <span className="flex gap-1.5">
                    <RowAction onClick={() => setEditingItem({ type: 'brand_asset', item: { ...item } })} icon={<Edit2 size={14} aria-hidden="true" />}>Edit</RowAction>
                    <RowAction danger onClick={() => setDeleteConfirm({ type: 'brand_asset', id: item.id, name: item.title })} icon={<Trash2 size={14} aria-hidden="true" />}
                      label={`Hapus aset: ${item.title}`}>Hapus</RowAction>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pagination page={page} total={totalPages} count={filtered.length} perPage={PER_PAGE} noun="aset" label="Halaman aset" onChange={setAssetPage} />
      </div>
    </AdminPanel>
  );
}
