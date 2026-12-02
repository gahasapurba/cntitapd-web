import { Edit2, Plus, Trash2 } from 'lucide-react';
import { LEVEL_OPTIONS, canDeleteRole, formatLevelOptionLabel } from '../../utils/memberQuotaUtils';
import { formatLastUpdatedWib } from '../../utils/dateUtils';
import { Button, Pagination } from '../../ui';
import { useAdminPortal } from '../AdminPortalContext';
import {
  AdminEmpty, AdminField, AdminFormBox, AdminList, AdminListHeader, AdminPanel, AdminRow, AdminSearch, AdminSelect, RowAction, StatusChip, Switch, fieldProps
} from '../AdminUi';

const PER_PAGE = 8;

export default function RolesTab() {
  const {
    activeTab, activeTenure, clearFieldError, formErrors, handleCreateRole, members, newRoleLevel, newRoleMax, newRoleName, newRoleRequiresDivision,
    newRoleTenureId, roleLevelFilter, rolePage, roleSearchQuery, roleTenureFilter, setDeleteConfirm, setEditingItem, setNewRoleLevel, setNewRoleMax,
    setNewRoleName, setNewRoleRequiresDivision, setNewRoleTenureId, setRoleLevelFilter, setRolePage, setRoleSearchQuery, setRoleTenureFilter, tenureRoles, tenures
  } = useAdminPortal();
  if (activeTab !== 'roles') return null;

  const all = tenureRoles || [];
  const formTenureId = newRoleTenureId || activeTenure?.id || tenures[0]?.id || '';
  const filtered = all.filter((r: any) => {
    const matchQuery = (r.name || '').toLowerCase().includes(roleSearchQuery.toLowerCase());
    const matchTenure = roleTenureFilter === 'all' || r.tenureId === roleTenureFilter;
    const matchLevel = roleLevelFilter === 'all' || String(r.level) === String(roleLevelFilter);
    return matchQuery && matchTenure && matchLevel;
  });
  const totalPages = Math.ceil(filtered.length / PER_PAGE) || 1;
  const page = Math.min(Math.max(1, rolePage), totalPages);
  const items = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const err = (k: string) => formErrors?.[k] || null;

  const occupantsOf = (role: any) => members
    .filter((m: any) => !role.tenureId || m.tenureId === role.tenureId)
    .filter((m: any) => {
      if (m.roleId && m.roleId === role.id) return true;
      const mRole = String(m.role || '').toLowerCase().trim();
      const rName = role.name.toLowerCase().trim();
      return mRole === rName || (role.requiresDivision && mRole.startsWith(rName));
    });

  return (
    <AdminPanel id="admin-roles" title={`Jabatan & kuota (${all.length})`}
      description="Jabatan per periode kepengurusan beserta kuota maksimal, tingkat di bagan organisasi (level 0–5), dan kewajiban penempatan divisi.">
      <AdminFormBox title="Tambah jabatan" onSubmit={handleCreateRole}>
        <div className="grid gap-4 md:grid-cols-2">
          <AdminField id="admin-role-name" label="Nama jabatan" required error={err('newRoleName')}>
            <input {...fieldProps('admin-role-name', err('newRoleName'))} type="text" value={newRoleName} placeholder="Mis. Sekretaris Jenderal, Wakil Pimpro"
              onChange={(e) => { setNewRoleName(e.target.value); clearFieldError('newRoleName'); }} />
          </AdminField>
          <AdminField id="admin-role-tenure" label="Periode kepengurusan" required>
            <select {...fieldProps('admin-role-tenure', null, 'cursor-pointer')} value={formTenureId} onChange={(e) => setNewRoleTenureId(e.target.value)}>
              {tenures.map((t: any) => <option key={t.id} value={t.id}>{t.title || t.code} ({t.code})</option>)}
            </select>
          </AdminField>
          <AdminField id="admin-role-level" label="Tingkat di bagan organisasi" required>
            <select {...fieldProps('admin-role-level', null, 'cursor-pointer')} value={newRoleLevel} onChange={(e) => setNewRoleLevel(Number(e.target.value))}>
              {LEVEL_OPTIONS.map((lvl) => <option key={lvl.level} value={lvl.level}>{formatLevelOptionLabel(lvl, tenureRoles, formTenureId)}</option>)}
            </select>
          </AdminField>
          <AdminField id="admin-role-max" label="Kuota maksimal"
            hint={newRoleMax > 0 ? `${newRoleMax} orang per ${newRoleRequiresDivision ? 'divisi' : 'periode'}` : '0 berarti tanpa batas'}>
            <input {...fieldProps('admin-role-max')} type="number" min="0" max="100" inputMode="numeric" value={newRoleMax}
              onChange={(e) => setNewRoleMax(parseInt(e.target.value) || 0)} />
          </AdminField>
        </div>
        <Switch checked={newRoleRequiresDivision} onChange={setNewRoleRequiresDivision} label="Wajib memilih divisi penugasan"
          description="Aktifkan bila pemegang jabatan ini harus ditempatkan di divisi tertentu (mis. Pimpro, Anggota Divisi). Kuota lalu dihitung per divisi." />
        <Button type="submit" variant="gold" className="self-end" icon={<Plus size={16} aria-hidden="true" />}>Tambah jabatan</Button>
      </AdminFormBox>

      <div className="flex flex-col gap-4">
        <AdminListHeader title={`Daftar jabatan (${filtered.length} dari ${all.length})`}>
          <AdminSearch id="admin-role-search" label="Cari jabatan" value={roleSearchQuery} placeholder="Cari nama jabatan"
            onChange={(v) => { setRoleSearchQuery(v); setRolePage(1); }} />
          <AdminSelect id="admin-role-tenure-filter" label="Saring periode" value={roleTenureFilter} onChange={(v) => { setRoleTenureFilter(v); setRolePage(1); }}>
            <option value="all">Semua periode</option>
            {tenures.map((t: any) => <option key={t.id} value={t.id}>{t.title || t.code}</option>)}
          </AdminSelect>
          <AdminSelect id="admin-role-level-filter" label="Saring tingkat" value={roleLevelFilter} onChange={(v) => { setRoleLevelFilter(v); setRolePage(1); }}>
            <option value="all">Semua tingkat</option>
            {LEVEL_OPTIONS.map((lvl) => (
              <option key={lvl.level} value={String(lvl.level)}>{formatLevelOptionLabel(lvl, tenureRoles, roleTenureFilter === 'all' ? null : roleTenureFilter, true)}</option>
            ))}
          </AdminSelect>
        </AdminListHeader>
        {filtered.length === 0 ? <AdminEmpty>Tidak ada jabatan yang cocok dengan pencarian atau filter.</AdminEmpty> : (
          <AdminList label="Daftar jabatan">
            {items.map((role: any) => {
              const levelInfo = LEVEL_OPTIONS.find((l) => l.level === role.level);
              const tObj = tenures.find((t: any) => t.id === role.tenureId);
              const occupants = occupantsOf(role);
              const count = occupants.length;
              const maxQ = Number(role.maxQuota ?? role.max ?? 0);
              const isFull = maxQ > 0 && count >= maxQ;
              return (
                <AdminRow key={role.id} actions={<>
                  <RowAction icon={<Edit2 size={14} aria-hidden="true" />} label={`Edit jabatan: ${role.name}`}
                    onClick={() => setEditingItem({ type: 'role', item: { ...role } })}>Edit</RowAction>
                  <RowAction danger icon={<Trash2 size={14} aria-hidden="true" />} label={`Hapus jabatan: ${role.name}`}
                    onClick={() => {
                      const check = canDeleteRole(role, role.tenureId, members);
                      setDeleteConfirm({
                        type: 'role', id: role.id, name: role.name, tenureId: role.tenureId,
                        isBlocked: !check.canDelete, dependentMembers: check.members, dependentCount: check.count, reason: check.reason
                      });
                    }}>Hapus</RowAction>
                </>}>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="m-0 text-[1rem] font-extrabold leading-snug text-ink">{role.name}</h4>
                    <StatusChip tone="navy">{tObj?.code || tObj?.title || 'Global'}</StatusChip>
                    <StatusChip tone="neutral">{levelInfo?.shortLabel || `Level ${role.level}`}</StatusChip>
                    {role.requiresDivision && <StatusChip tone="gold">Per divisi</StatusChip>}
                  </div>
                  <dl className="m-0 mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[0.86rem] sm:flex sm:flex-wrap sm:gap-x-6">
                    <div className="flex gap-1.5"><dt className="text-muted">Kuota</dt><dd className="m-0 font-bold text-ink">{maxQ > 0 ? `${maxQ} orang` : 'Tanpa batas'}</dd></div>
                    <div className="flex gap-1.5">
                      <dt className="text-muted">Terisi</dt>
                      <dd className={`m-0 font-bold text-ink`}>{count}{maxQ > 0 ? `/${maxQ}` : ''}{isFull ? ' · penuh' : ''}</dd>
                    </div>
                  </dl>
                  {count > 0 && <p className="m-0 mt-1 text-[0.84rem] text-muted">Dipegang oleh {occupants.map((m: any) => m.name).join(', ')}</p>}
                  {(role.updatedAt || role.createdAt) && <p className="m-0 mt-2 text-[0.78rem] text-dim">{formatLastUpdatedWib(role.updatedAt || role.createdAt)}</p>}
                </AdminRow>
              );
            })}
          </AdminList>
        )}
        <Pagination page={page} total={totalPages} count={filtered.length} perPage={PER_PAGE} noun="jabatan" label="Halaman jabatan" onChange={setRolePage} />
      </div>
    </AdminPanel>
  );
}
