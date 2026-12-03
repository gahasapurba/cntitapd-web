import { Upload } from 'lucide-react';
import { LEVEL_OPTIONS, getCategoryFromLevel, getTenureRoles } from '../../../utils/memberQuotaUtils';
import { Notice } from '../../../ui';
import { AdminField, AdminFilePick, PendingFileNote, fieldProps } from '../../AdminUi';
import { patcher } from './editKit';

export default function MemberFields({ activeTenure, divisions, editModalError, editingItem, handleMemberPhotoUpload, roleQuotas, setEditModalError, setEditingItem, tenureRoles, tenures }: { activeTenure: any; divisions: any; editModalError: any; editingItem: any; handleMemberPhotoUpload: any; roleQuotas: any; setEditModalError: any; setEditingItem: any; tenureRoles: any; tenures: any }) {
  if (editingItem.type !== 'member') return null;
  const set = patcher(editingItem, setEditingItem);
  const it = editingItem.item;
  const tenureId = it.tenureId || activeTenure?.id || '';
  const availableRoles = getTenureRoles(tenureId, roleQuotas, tenureRoles);
  const selectedRole: any = availableRoles.find((r: any) => r.id === it.roleId) || availableRoles.find((r: any) => r.name.toLowerCase() === (it.role || '').toLowerCase()) || null;
  const requiresDiv = selectedRole ? selectedRole.requiresDivision : (it.category === 'anggota' || it.category === 'pimpro');
  const divs = divisions.filter((d: any) => d.tenureId === tenureId);
  const resp = it.rawResponsibilities !== undefined ? it.rawResponsibilities : (Array.isArray(it.responsibilities) ? it.responsibilities.join('\n') : '');

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField id="edit-mem-name" label="Nama lengkap" required>
          <input {...fieldProps('edit-mem-name')} type="text" value={it.name || ''} autoComplete="off" onChange={(e) => set({ name: e.target.value })} />
        </AdminField>
        <AdminField id="edit-mem-tenure" label="Periode kepengurusan" required>
          <select {...fieldProps('edit-mem-tenure', null, 'cursor-pointer')} value={tenureId}
            onChange={(e) => {
              const newTenure = e.target.value;
              const keepDiv = divisions.filter((d: any) => d.tenureId === newTenure).some((d: any) => d.id === it.divisionId);
              set({ tenureId: newTenure, divisionId: keepDiv ? it.divisionId : undefined });
            }}>
            {tenures.map((t: any) => <option key={t.id} value={t.id}>{t.title || t.code} ({t.code})</option>)}
          </select>
        </AdminField>
        <AdminField id="edit-mem-role" label="Jabatan" required>
          <select {...fieldProps('edit-mem-role', null, 'cursor-pointer')} value={selectedRole?.id || ''} disabled={availableRoles.length === 0}
            onChange={(e) => {
              const rObj: any = availableRoles.find((r: any) => r.id === e.target.value);
              if (rObj) set({ roleId: rObj.id, role: rObj.name, category: getCategoryFromLevel(rObj.level), divisionId: rObj.requiresDivision ? it.divisionId : undefined });
            }}>
            {availableRoles.length === 0 ? <option value="">Belum ada jabatan di periode ini</option> : <>
              <option value="">Pilih jabatan…</option>
              {availableRoles.map((r: any) => {
                const levelInfo = LEVEL_OPTIONS.find((l) => l.level === r.level);
                return <option key={r.id} value={r.id}>{r.name} ({levelInfo?.shortLabel || `Level ${r.level}`} · {r.max > 0 ? `maks ${r.max}` : 'tanpa batas'}{r.requiresDivision ? ' · per divisi' : ''})</option>;
              })}
            </>}
          </select>
        </AdminField>
        {requiresDiv ? (
          <AdminField id="edit-mem-division" label="Divisi penugasan" required hint={divs.length === 0 ? 'Periode ini belum memiliki divisi' : undefined}>
            <select {...fieldProps('edit-mem-division', null, 'cursor-pointer')} value={it.divisionId || ''} onChange={(e) => set({ divisionId: e.target.value || undefined })}>
              <option value="">Pilih divisi…</option>
              {divs.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </AdminField>
        ) : (
          <div className="flex flex-col gap-1.5">
            <span className="text-[0.9rem] font-bold text-ink">Lingkup tugas</span>
            <p className="m-0 flex min-h-11 items-center rounded-xl bg-subtle px-3.5 text-[0.9rem] text-muted">Lintas divisi</p>
          </div>
        )}
        <AdminField id="edit-mem-wa" label="Nomor WhatsApp" hint="Opsional; hanya terlihat oleh admin">
          <input {...fieldProps('edit-mem-wa')} type="tel" inputMode="tel" value={it.whatsapp || ''} placeholder="Mis. 08123456789" autoComplete="off"
            onChange={(e) => set({ whatsapp: e.target.value })} />
        </AdminField>
        <AdminField id="edit-mem-motto" label="Motto / pesan semangat">
          <input {...fieldProps('edit-mem-motto')} type="text" value={it.motto || ''} onChange={(e) => set({ motto: e.target.value })} />
        </AdminField>
      </div>
      {availableRoles.length === 0 && <Notice tone="warning" title="Jabatan masih kosong">Buat jabatan untuk periode ini di tab <strong>Jabatan &amp; kuota</strong>.</Notice>}
      <AdminField id="edit-mem-resp" label="Tanggung jawab utama" hint="Satu poin per baris">
        <textarea {...fieldProps('edit-mem-resp', null, 'resize-y leading-relaxed')} rows={3} value={resp}
          onChange={(e) => set({ rawResponsibilities: e.target.value, responsibilities: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean) })} />
      </AdminField>
      <AdminField id="edit-mem-image" label="Foto profil">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {it.image && <span aria-hidden="true" className="size-11 shrink-0 rounded-full border-2 border-gold bg-cover bg-center" style={{ backgroundImage: `url("${String(it.image).replace(/"/g, '%22')}")` }} />}
          <AdminFilePick label={editingItem.pendingPhoto ? 'Ganti foto' : 'Pilih foto'} icon={<Upload size={15} aria-hidden="true" />} accept="image/*"
            onChange={(e) => handleMemberPhotoUpload(e, true)} />
          <input {...fieldProps('edit-mem-image')} type="text" value={it.image || ''} placeholder="Atau tempel URL foto (https://…)"
            onChange={(e) => { set({ image: e.target.value }); if (editModalError) setEditModalError(''); }} />
        </div>
        {editingItem.pendingPhoto && (
          <PendingFileNote onCancel={() => setEditingItem((prev: any) => prev ? ({ ...prev, pendingPhoto: null, item: { ...prev.item, image: '' } }) : null)}>
            Foto baru <strong>{editingItem.pendingPhoto.name}</strong> diunggah saat Anda menekan Simpan perubahan.
          </PendingFileNote>
        )}
      </AdminField>
    </>
  );
}
