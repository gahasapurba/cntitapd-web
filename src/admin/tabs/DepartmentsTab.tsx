import { Download, Edit2, Plus, Trash2 } from 'lucide-react';
import { formatLastUpdatedWib } from '../../utils/dateUtils';
import { Button, Pagination } from '../../ui';
import { useAdminPortal } from '../AdminPortalContext';
import {
  AdminEmpty, AdminField, AdminFormBox, AdminList, AdminListHeader, AdminPanel, AdminRow, AdminSearch, AdminSelect, RowAction, StatusChip, fieldProps
} from '../AdminUi';

const PER_PAGE = 10;

export default function DepartmentsTab() {
  const {
    activeTab, clearFieldError, departments, deptPage, deptRsvpFilter, deptSearchQuery, eventRsvps, formErrors, handleCreateDepartment,
    handleDeleteDepartmentClick, newDeptCode, newDeptDesc, newDeptName, setDeptPage, setDeptRsvpFilter, setDeptSearchQuery, setEditingItem,
    setNewDeptCode, setNewDeptDesc, setNewDeptName, showToast
  } = useAdminPortal();
  if (activeTab !== 'departments') return null;

  const all = departments || [];
  const rsvpCountOf = (d: any) => (eventRsvps || []).filter(
    (r: any) => r.departmentId === d.id || r.department === d.id || (d.name && r.department === d.name)
  ).length;
  const q = deptSearchQuery.toLowerCase();
  const filtered = all.filter((d: any) => {
    const matchesSearch = [d.name, d.code, d.description].some((v) => String(v || '').toLowerCase().includes(q));
    const count = rsvpCountOf(d);
    const matchesRsvp = deptRsvpFilter === 'all' || (deptRsvpFilter === 'with_rsvp' && count > 0) || (deptRsvpFilter === 'no_rsvp' && count === 0);
    return matchesSearch && matchesRsvp;
  });
  const totalPages = Math.ceil(filtered.length / PER_PAGE) || 1;
  const page = Math.min(Math.max(1, deptPage), totalPages);
  const items = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const err = (k: string) => formErrors?.[k] || null;

  const exportCsv = () => {
    const escapeCsv = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const header = ['ID Departemen', 'Nama Departemen', 'Kode', 'Deskripsi', 'Jumlah RSVP Terkait'].map(escapeCsv).join(',');
    const rows = all.map((d: any) => [d.id, d.name, d.code || '', d.description || '', rsvpCountOf(d)].map(escapeCsv).join(','));
    const blob = new Blob(['﻿' + [header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `daftar_departemen_cnt_it_apd_${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Berhasil mengunduh data departemen ke CSV!');
  };

  return (
    <AdminPanel id="admin-departments" title={`Departemen (${all.length})`}
      description="Daftar departemen atau unit kerja di IT Application Delivery. Daftar ini menjadi pilihan resmi saat peserta mengisi RSVP acara."
      actions={all.length > 0 && <Button size="sm" variant="secondary" onClick={exportCsv} icon={<Download size={15} aria-hidden="true" />}>Ekspor CSV</Button>}>
      <AdminFormBox title="Tambah departemen" onSubmit={handleCreateDepartment}>
        <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <AdminField id="admin-dept-name" label="Nama departemen" required error={err('newDeptName')}>
            <input {...fieldProps('admin-dept-name', err('newDeptName'))} type="text" value={newDeptName} placeholder="Mis. Core Banking Delivery"
              onChange={(e) => { setNewDeptName(e.target.value); clearFieldError('newDeptName'); }} />
          </AdminField>
          <AdminField id="admin-dept-code" label="Kode / singkatan" hint="Otomatis huruf kapital">
            <input {...fieldProps('admin-dept-code', null, 'uppercase')} type="text" value={newDeptCode} placeholder="Mis. CBD"
              onChange={(e) => setNewDeptCode(e.target.value.toUpperCase())} />
          </AdminField>
        </div>
        <AdminField id="admin-dept-desc" label="Deskripsi / tanggung jawab">
          <textarea {...fieldProps('admin-dept-desc', null, 'resize-y leading-relaxed')} rows={2} value={newDeptDesc} placeholder="Peran singkat departemen"
            onChange={(e) => setNewDeptDesc(e.target.value)} />
        </AdminField>
        <Button type="submit" variant="gold" className="self-end" icon={<Plus size={16} aria-hidden="true" />}>Tambah departemen</Button>
      </AdminFormBox>

      <div className="flex flex-col gap-4">
        <AdminListHeader title={`Daftar departemen (${filtered.length} dari ${all.length})`}>
          <AdminSearch id="admin-dept-search" label="Cari departemen" value={deptSearchQuery} placeholder="Cari nama atau kode"
            onChange={(v) => { setDeptSearchQuery(v); setDeptPage(1); }} />
          <AdminSelect id="admin-dept-filter" label="Saring RSVP" value={deptRsvpFilter} onChange={(v) => { setDeptRsvpFilter(v); setDeptPage(1); }}>
            <option value="all">Semua status RSVP</option>
            <option value="with_rsvp">Memiliki RSVP</option>
            <option value="no_rsvp">Belum ada RSVP (aman dihapus)</option>
          </AdminSelect>
        </AdminListHeader>
        {filtered.length === 0 ? <AdminEmpty>Tidak ada departemen yang cocok dengan pencarian atau filter.</AdminEmpty> : (
          <AdminList label="Daftar departemen">
            {items.map((d: any) => {
              const count = rsvpCountOf(d);
              const safe = count === 0;
              return (
                <AdminRow key={d.id} actions={<>
                  <RowAction onClick={() => setEditingItem({ type: 'department', item: { ...d } })} icon={<Edit2 size={14} aria-hidden="true" />}
                    label={`Edit departemen: ${d.name}`}>Edit</RowAction>
                  <RowAction danger icon={<Trash2 size={14} aria-hidden="true" />}
                    label={safe ? `Hapus departemen: ${d.name}` : `Hapus departemen: ${d.name} (tidak bisa, masih dipakai ${count} RSVP)`}
                    onClick={() => {
                      if (!safe) {
                        showToast(`Departemen "${d.name}" tidak dapat dihapus karena masih digunakan oleh ${count} data RSVP. Hapus data RSVP terkait terlebih dahulu.`, 'error');
                        return;
                      }
                      handleDeleteDepartmentClick(d);
                    }}>Hapus</RowAction>
                </>}>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="m-0 text-[1rem] font-extrabold leading-snug text-ink">{d.name}</h4>
                    {d.code && <StatusChip tone="gold">{d.code}</StatusChip>}
                    <StatusChip tone={safe ? 'neutral' : 'navy'}>{count} RSVP</StatusChip>
                  </div>
                  {d.description && <p className="m-0 mt-1 text-[0.9rem] leading-relaxed text-muted">{d.description}</p>}
                  {d.updatedAt && <p className="m-0 mt-2 text-[0.78rem] text-dim">{formatLastUpdatedWib(d.updatedAt)}</p>}
                </AdminRow>
              );
            })}
          </AdminList>
        )}
        <Pagination page={page} total={totalPages} count={filtered.length} perPage={PER_PAGE} noun="departemen" label="Halaman departemen" onChange={setDeptPage} />
      </div>
    </AdminPanel>
  );
}
