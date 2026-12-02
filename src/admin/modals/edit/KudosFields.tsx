import { AKHLAK_VALUES, DEFAULT_AKHLAK_VALUE } from '../../../utils/akhlak';
import { AdminField, fieldProps } from '../../AdminUi';
import { patcher } from './editKit';

export default function KudosFields({ editingItem, setEditingItem }: { editingItem: any; setEditingItem: any }) {
  if (editingItem.type !== 'kudos') return null;
  const set = patcher(editingItem, setEditingItem);
  const it = editingItem.item;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField id="edit-kudos-sender" label="Pengirim">
          <input {...fieldProps('edit-kudos-sender')} type="text" value={it.sender || ''} onChange={(e) => set({ sender: e.target.value })} />
        </AdminField>
        <AdminField id="edit-kudos-recipient" label="Penerima" required>
          <input {...fieldProps('edit-kudos-recipient')} type="text" value={it.recipient || ''} onChange={(e) => set({ recipient: e.target.value })} />
        </AdminField>
      </div>
      <AdminField id="edit-kudos-category" label="Nilai AKHLAK">
        <select {...fieldProps('edit-kudos-category', null, 'cursor-pointer')} value={it.category || DEFAULT_AKHLAK_VALUE} onChange={(e) => set({ category: e.target.value })}>
          {AKHLAK_VALUES.map((v) => <option key={v.value} value={v.value}>{v.value} ({v.description})</option>)}
        </select>
      </AdminField>
      <AdminField id="edit-kudos-message" label="Pesan apresiasi" required>
        <textarea {...fieldProps('edit-kudos-message', null, 'resize-y leading-relaxed')} rows={4} value={it.message || ''} onChange={(e) => set({ message: e.target.value })} />
      </AdminField>
    </>
  );
}
