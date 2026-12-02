import { Image as ImageIcon, Upload } from 'lucide-react';
import { AdminField, AdminFilePick, PendingFileNote, fieldProps } from '../../AdminUi';
import { patcher } from './editKit';

const CATEGORIES = [
  { value: 'Logo & Brand', label: 'Logo & brand' },
  { value: 'Template Presentasi', label: 'Template presentasi (PPT)' },
  { value: 'Virtual Background', label: 'Virtual background (Teams / Zoom)' },
  { value: 'Media & Publikasi', label: 'Media, twibbon & publikasi' }
];

export default function BrandAssetFields({ editingItem, handleBrandAssetUpload, setEditingItem }: { editingItem: any; handleBrandAssetUpload: any; setEditingItem: any }) {
  if (editingItem.type !== 'brand_asset') return null;
  const set = patcher(editingItem, setEditingItem);
  const it = editingItem.item;
  return (
    <>
      <AdminField id="edit-asset-title" label="Judul" required>
        <input {...fieldProps('edit-asset-title')} type="text" value={it.title || ''} onChange={(e) => set({ title: e.target.value })} />
      </AdminField>
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField id="edit-asset-category" label="Kategori">
          <select {...fieldProps('edit-asset-category', null, 'cursor-pointer')} value={it.category || 'Logo & Brand'} onChange={(e) => set({ category: e.target.value })}>
            {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </AdminField>
        <AdminField id="edit-asset-badge" label="Label tambahan">
          <input {...fieldProps('edit-asset-badge')} type="text" value={it.badge || ''} onChange={(e) => set({ badge: e.target.value })} />
        </AdminField>
        <AdminField id="edit-asset-type" label="Format">
          <input {...fieldProps('edit-asset-type')} type="text" value={it.fileType || ''} onChange={(e) => set({ fileType: e.target.value })} />
        </AdminField>
        <AdminField id="edit-asset-size" label="Ukuran">
          <input {...fieldProps('edit-asset-size')} type="text" value={it.fileSize || ''} onChange={(e) => set({ fileSize: e.target.value })} />
        </AdminField>
      </div>
      <AdminField id="edit-asset-url" label="Berkas atau URL unduhan" required>
        <div className="flex flex-col gap-2 sm:flex-row">
          <AdminFilePick label={editingItem.pendingFile ? 'Ganti berkas' : 'Pilih berkas'} icon={<Upload size={15} aria-hidden="true" />}
            accept="*/*,.zip,.rar,.7z,.pdf,.pptx,.ppt,.png,.jpg,.jpeg,.svg,.docx,.xlsx" onChange={(e) => handleBrandAssetUpload(e, 'fileUrl', true)} />
          <input {...fieldProps('edit-asset-url')} type="text" value={it.fileUrl || ''} placeholder="Atau tempel URL berkas" onChange={(e) => set({ fileUrl: e.target.value })} />
        </div>
        {editingItem.pendingFile && (
          <PendingFileNote onCancel={() => setEditingItem((prev: any) => prev ? ({ ...prev, pendingFile: null, item: { ...prev.item, fileUrl: prev.originalFileUrl || '' } }) : null)}>
            Berkas baru <strong>{editingItem.pendingFile.name}</strong>{it.fileSize ? ` (${it.fileSize})` : ''} diunggah saat Anda menekan Simpan perubahan.
          </PendingFileNote>
        )}
      </AdminField>
      <AdminField id="edit-asset-preview" label="Gambar pratinjau" hint="Opsional">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {it.previewUrl && <span aria-hidden="true" className="size-11 shrink-0 rounded-xl border border-line bg-cover bg-center" style={{ backgroundImage: `url("${String(it.previewUrl).replace(/"/g, '%22')}")` }} />}
          <AdminFilePick label={editingItem.pendingPreviewFile ? 'Ganti pratinjau' : 'Pilih gambar'} icon={<ImageIcon size={15} aria-hidden="true" />}
            accept="image/*" onChange={(e) => handleBrandAssetUpload(e, 'previewUrl', true)} />
          <input {...fieldProps('edit-asset-preview')} type="text" value={it.previewUrl || ''} placeholder="URL gambar pratinjau" onChange={(e) => set({ previewUrl: e.target.value })} />
        </div>
        {editingItem.pendingPreviewFile && (
          <PendingFileNote onCancel={() => setEditingItem((prev: any) => prev ? ({ ...prev, pendingPreviewFile: null, item: { ...prev.item, previewUrl: '' } }) : null)}>
            Pratinjau baru <strong>{editingItem.pendingPreviewFile.name}</strong> diunggah saat Anda menekan Simpan perubahan.
          </PendingFileNote>
        )}
      </AdminField>
      <AdminField id="edit-asset-desc" label="Deskripsi">
        <textarea {...fieldProps('edit-asset-desc', null, 'resize-y leading-relaxed')} rows={3} value={it.description || ''} onChange={(e) => set({ description: e.target.value })} />
      </AdminField>
    </>
  );
}
