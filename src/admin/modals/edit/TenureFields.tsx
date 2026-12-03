import { AdminField, fieldProps } from '../../AdminUi';
import { patcher } from './editKit';

export default function TenureFields({ editingItem, setEditingItem }: { editingItem: any; setEditingItem: any }) {
  if (editingItem.type !== 'tenure') return null;
  const set = patcher(editingItem, setEditingItem);
  const it = editingItem.item;
  const misi = it.rawMisi !== undefined ? it.rawMisi : (Array.isArray(it.misi) ? it.misi.join('\n') : (it.misi || ''));
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        {/* Same fields and labels as the add form; the code is the tenure's id, so it is read-only here */}
        <AdminField id="edit-tenure-code" label="Kode tahun" hint="Tidak bisa diubah: kode menjadi ID periode">
          <input {...fieldProps('edit-tenure-code')} type="text" value={it.code || ''} readOnly aria-readonly="true" />
        </AdminField>
        <AdminField id="edit-tenure-title" label="Nama periode" required>
          <input {...fieldProps('edit-tenure-title')} type="text" value={it.title || ''} onChange={(e) => set({ title: e.target.value })} />
        </AdminField>
        <AdminField id="edit-tenure-tagline" label="Motto / tagline tema budaya">
          <input {...fieldProps('edit-tenure-tagline')} type="text" value={it.themeTagline || ''} onChange={(e) => set({ themeTagline: e.target.value })} />
        </AdminField>
        <AdminField id="edit-tenure-headline" label="Judul beranda">
          <input {...fieldProps('edit-tenure-headline')} type="text" value={it.heroHeadline || ''} onChange={(e) => set({ heroHeadline: e.target.value })} />
        </AdminField>
        <AdminField id="edit-tenure-highlight" label="Sorotan judul">
          <input {...fieldProps('edit-tenure-highlight')} type="text" value={it.heroHighlight || ''} onChange={(e) => set({ heroHighlight: e.target.value })} />
        </AdminField>
      </div>
      <AdminField id="edit-tenure-visi" label="Visi budaya periode ini">
        <textarea {...fieldProps('edit-tenure-visi', null, 'resize-y leading-relaxed')} rows={3} value={it.visi || ''} onChange={(e) => set({ visi: e.target.value })} />
      </AdminField>
      <AdminField id="edit-tenure-misi" label="Misi budaya" hint="Satu butir misi per baris">
        <textarea {...fieldProps('edit-tenure-misi', null, 'resize-y leading-relaxed')} rows={4} value={misi} placeholder="Tulis poin misi, satu per baris"
          onChange={(e) => set({ rawMisi: e.target.value, misi: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean) })} />
      </AdminField>
    </>
  );
}
