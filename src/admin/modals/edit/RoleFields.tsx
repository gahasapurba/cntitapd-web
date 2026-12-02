import { LEVEL_OPTIONS, formatLevelOptionLabel } from '../../../utils/memberQuotaUtils';
import { AdminField, Switch, fieldProps } from '../../AdminUi';
import { patcher } from './editKit';

export default function RoleFields({ activeTenure, editingItem, setEditingItem, tenureRoles, tenures }: { activeTenure: any; editingItem: any; setEditingItem: any; tenureRoles: any; tenures: any }) {
  if (editingItem.type !== 'role') return null;
  const set = patcher(editingItem, setEditingItem);
  const it = editingItem.item;
  return (
    <>
      <AdminField id="edit-role-name" label="Nama jabatan" required>
        <input {...fieldProps('edit-role-name')} type="text" value={it.name || ''} placeholder="Mis. Sekretaris Jenderal" onChange={(e) => set({ name: e.target.value })} />
      </AdminField>
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField id="edit-role-tenure" label="Periode kepengurusan">
          <select {...fieldProps('edit-role-tenure', null, 'cursor-pointer')} value={it.tenureId || activeTenure?.id || ''} onChange={(e) => set({ tenureId: e.target.value })}>
            {tenures.map((t: any) => <option key={t.id} value={t.id}>{t.title || t.code} ({t.code})</option>)}
          </select>
        </AdminField>
        <AdminField id="edit-role-level" label="Tingkat di bagan organisasi">
          <select {...fieldProps('edit-role-level', null, 'cursor-pointer')} value={it.level ?? 5} onChange={(e) => set({ level: Number(e.target.value) })}>
            {LEVEL_OPTIONS.map((lvl) => <option key={lvl.level} value={lvl.level}>{formatLevelOptionLabel(lvl, tenureRoles, it.tenureId || activeTenure?.id || tenures[0]?.id)}</option>)}
          </select>
        </AdminField>
        <AdminField id="edit-role-max" label="Kuota maksimal" hint="0 berarti tanpa batas">
          <input {...fieldProps('edit-role-max')} type="number" min="0" max="100" inputMode="numeric" value={it.max ?? it.maxQuota ?? 0}
            onChange={(e) => { const val = parseInt(e.target.value) || 0; set({ max: val, maxQuota: val }); }} />
        </AdminField>
      </div>
      <Switch checked={Boolean(it.requiresDivision)} onChange={(next) => set({ requiresDivision: next })} label="Wajib memilih divisi penugasan"
        description="Pemegang jabatan ini harus ditempatkan di divisi tertentu; kuota dihitung per divisi." />
    </>
  );
}
