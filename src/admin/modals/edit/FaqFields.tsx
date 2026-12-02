import { AdminField, fieldProps } from '../../AdminUi';
import { patcher } from './editKit';

const CATEGORIES = ['Tentang CNT', 'Kegiatan & Event', 'Operasional & Sekben', 'Aspirasi & Usulan', 'Pendaftaran & Oprec', 'Umum'];

export default function FaqFields({ editingItem, setEditingItem }: { editingItem: any; setEditingItem: any }) {
  if (editingItem.type !== 'faq') return null;
  const set = patcher(editingItem, setEditingItem);
  const it = editingItem.item;
  return (
    <>
      <AdminField id="edit-faq-category" label="Kategori">
        <select {...fieldProps('edit-faq-category', null, 'cursor-pointer')} value={it.category || 'Umum'} onChange={(e) => set({ category: e.target.value })}>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </AdminField>
      <AdminField id="edit-faq-question" label="Pertanyaan" required>
        <input {...fieldProps('edit-faq-question')} type="text" value={it.question || ''} onChange={(e) => set({ question: e.target.value })} />
      </AdminField>
      <AdminField id="edit-faq-answer" label="Jawaban" required>
        <textarea {...fieldProps('edit-faq-answer', null, 'resize-y leading-relaxed')} rows={5} value={it.answer || ''} onChange={(e) => set({ answer: e.target.value })} />
      </AdminField>
    </>
  );
}
