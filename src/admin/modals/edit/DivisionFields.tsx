import { AdminField, Switch, fieldProps } from '../../AdminUi';
import { patcher } from './editKit';

export default function DivisionFields({ activeTenure, divisions, editingItem, setEditingItem, tenures }: { activeTenure: any; divisions: any; editingItem: any; setEditingItem: any; tenures: any }) {
  if (editingItem.type !== 'division') return null;
  const set = patcher(editingItem, setEditingItem);
  const it = editingItem.item;
  const focusText = it.rawFocusAreas !== undefined ? it.rawFocusAreas : (Array.isArray(it.focusAreas) ? it.focusAreas.join(', ') : '');
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField id="edit-div-name" label="Nama divisi" required>
          <input {...fieldProps('edit-div-name')} type="text" value={it.name || ''} onChange={(e) => set({ name: e.target.value })} />
        </AdminField>
        <AdminField id="edit-div-tenure" label="Periode kepengurusan">
          <select {...fieldProps('edit-div-tenure', null, 'cursor-pointer')} value={it.tenureId || activeTenure?.id || ''}
            onChange={(e) => {
              const newTenure = e.target.value;
              const keepDiv = divisions.filter((d: any) => d.tenureId === newTenure).some((d: any) => d.id === it.divisionId);
              set({ tenureId: newTenure, divisionId: keepDiv ? it.divisionId : undefined });
            }}>
            {tenures.map((t: any) => <option key={t.id} value={t.id}>{t.title || t.code} ({t.code})</option>)}
          </select>
        </AdminField>
        <AdminField id="edit-div-color" label="Warna identitas" hint="Format hex, mis. #0284C7">
          <div className="flex items-center gap-2">
            <input type="color" aria-label="Pilih warna" value={/^#[0-9a-f]{6}$/i.test(it.color || '') ? it.color : '#0284c7'}
              onChange={(e) => set({ color: e.target.value })} className="h-11 w-12 shrink-0 cursor-pointer rounded-xl border border-line bg-surface p-1" />
            <input {...fieldProps('edit-div-color')} type="text" value={it.color || '#0284c7'} onChange={(e) => set({ color: e.target.value })} />
          </div>
        </AdminField>
        <AdminField id="edit-div-motto" label="Motto">
          <input {...fieldProps('edit-div-motto')} type="text" value={it.motto || ''} onChange={(e) => set({ motto: e.target.value })} />
        </AdminField>
      </div>
      <Switch checked={Boolean(it.isRecruiting)} onChange={(next) => set({ isRecruiting: next })} label="Rekrutmen dibuka"
        description="Bila aktif, label rekrutmen tampil pada divisi ini di situs." />
      <AdminField id="edit-div-desc" label="Deskripsi tugas">
        <textarea {...fieldProps('edit-div-desc', null, 'resize-y leading-relaxed')} rows={3} value={it.description || ''} onChange={(e) => set({ description: e.target.value })} />
      </AdminField>
      <AdminField id="edit-div-focus" label="Fokus program" hint={Array.isArray(it.focusAreas) && it.focusAreas.length > 0 ? `${it.focusAreas.length} fokus: ${it.focusAreas.join(' · ')}` : 'Pisahkan dengan koma'}>
        <input {...fieldProps('edit-div-focus')} type="text" value={focusText} placeholder="Mis. Internal Engagement, Wellness, Learning"
          onChange={(e) => set({ rawFocusAreas: e.target.value, focusAreas: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} />
      </AdminField>
    </>
  );
}
