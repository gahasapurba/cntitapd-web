import { AdminField, fieldProps } from '../../AdminUi';
import { patcher } from './editKit';

export default function DepartmentFields({ editingItem, setEditingItem }: { editingItem: any; setEditingItem: any }) {
  if (editingItem.type !== 'department') return null;
  const set = patcher(editingItem, setEditingItem);
  const it = editingItem.item;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <AdminField id="edit-dept-name" label="Nama departemen" required>
          <input {...fieldProps('edit-dept-name')} type="text" value={it.name || ''} placeholder="Mis. Digital Banking Delivery" onChange={(e) => set({ name: e.target.value })} />
        </AdminField>
        <AdminField id="edit-dept-code" label="Kode / singkatan">
          <input {...fieldProps('edit-dept-code', null, 'uppercase')} type="text" value={it.code || ''} placeholder="Mis. DBD" onChange={(e) => set({ code: e.target.value.toUpperCase() })} />
        </AdminField>
      </div>
      <AdminField id="edit-dept-desc" label="Deskripsi / tanggung jawab">
        <textarea {...fieldProps('edit-dept-desc', null, 'resize-y leading-relaxed')} rows={3} value={it.description || ''} placeholder="Ruang lingkup departemen"
          onChange={(e) => set({ description: e.target.value })} />
      </AdminField>
    </>
  );
}
