import { DoorClosed, DoorOpen, Download, Edit2, Plus, Trash2 } from 'lucide-react';
import { formatLastUpdatedWib } from '../../utils/dateUtils';
import { getDivisionLead, getDivisionStructure } from '../../utils/memberQuotaUtils';
import { Button, Pagination } from '../../ui';
import { useAdminPortal } from '../AdminPortalContext';
import {
  AdminEmpty, AdminField, AdminFormBox, AdminList, AdminListHeader, AdminPanel, AdminRow, AdminSearch, AdminSelect, RowAction, StatusChip, fieldProps
} from '../AdminUi';

const PER_PAGE = 8;

export default function DivisionsTab() {
  const {
    activeTab, activeTenure, clearFieldError, divPage, divRecruitFilter, divSearchQuery, divTenureFilter, divisions, formErrors, handleCreateDivision,
    handleDeleteDivisionClick, members, newDivDesc, newDivFocus, newDivName, newDivTenureId, onUpdateDivision, setDivPage, setDivRecruitFilter,
    setDivSearchQuery, setDivTenureFilter, setEditingItem, setNewDivDesc, setNewDivFocus, setNewDivName, setNewDivTenureId, showToast, tenureRoles, tenures
  } = useAdminPortal();
  if (activeTab !== 'divisions') return null;

  const all = divisions || [];
  const tenureCode = (id: string) => { const t = tenures.find((x: any) => x.id === id); return t ? t.code || t.title : id; };
  const filtered = all.filter((d: any) => {
    const q = divSearchQuery.toLowerCase().trim();
    const lead = getDivisionLead(d, members, tenureRoles);
    const matchesSearch = !q || [d.name, d.description, lead.name].some((v) => String(v || '').toLowerCase().includes(q)) ||
      (Array.isArray(d.focusAreas) && d.focusAreas.some((fa: any) => (fa || '').toLowerCase().includes(q)));
    const matchesTenure = divTenureFilter === 'all' || d.tenureId === divTenureFilter;
    const recruiting = Boolean(d.isRecruiting);
    const matchesRecruit = divRecruitFilter === 'all' || (divRecruitFilter === 'open' && recruiting) || (divRecruitFilter === 'closed' && !recruiting);
    return matchesSearch && matchesTenure && matchesRecruit;
  });
  const totalPages = Math.ceil(filtered.length / PER_PAGE) || 1;
  const page = Math.min(Math.max(1, divPage), totalPages);
  const items = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const err = (k: string) => formErrors?.[k] || null;

  const exportCsv = () => {
    const escapeCsv = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const header = ['ID Divisi', 'Nama Divisi', 'Periode', 'Pimpinan', 'Fokus Area', 'Status Rekrutmen', 'Warna'].map(escapeCsv).join(',');
    const rows = all.map((d: any) => {
      const lead = getDivisionLead(d, members, tenureRoles);
      const fa = Array.isArray(d.focusAreas) ? d.focusAreas.join('; ') : (d.focusAreas || '');
      return [d.id, d.name, tenureCode(d.tenureId), lead.name || '-', fa, d.isRecruiting ? 'Buka' : 'Tutup', d.color || ''].map(escapeCsv).join(',');
    });
    const blob = new Blob(['﻿' + [header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `daftar_divisi_cnt_it_apd_${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Berhasil mengunduh data divisi ke CSV!');
  };

  const leadersOf = (d: any): { key: string; role: string; name: string }[] => {
    const { leaders } = getDivisionStructure(d, members, tenureRoles);
    if (leaders.length > 0) return leaders.map((l: any, i: number) => ({ key: l.id || String(i), role: l.role, name: l.name }));
    const lead = getDivisionLead(d, members, tenureRoles);
    return lead.name ? [{ key: 'lead', role: lead.roleName || 'Pimpinan', name: lead.name }] : [];
  };

  return (
    <AdminPanel id="admin-divisions" title={`Divisi (${all.length})`}
      description="Divisi atau bidang per periode kepengurusan. Bila ada restrukturisasi di periode berikutnya, tambahkan divisi baru di sini; divisi lama tetap tersimpan di periodenya."
      actions={all.length > 0 && <Button size="sm" variant="secondary" onClick={exportCsv} icon={<Download size={15} aria-hidden="true" />}>Ekspor CSV</Button>}>
      <AdminFormBox title="Tambah divisi" onSubmit={handleCreateDivision}>
        <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <AdminField id="admin-div-name" label="Nama divisi" required error={err('newDivName')}>
            <input {...fieldProps('admin-div-name', err('newDivName'))} type="text" value={newDivName} placeholder="Mis. Social Impact & Sustainability"
              onChange={(e) => { setNewDivName(e.target.value); clearFieldError('newDivName'); }} />
          </AdminField>
          <AdminField id="admin-div-tenure" label="Periode kepengurusan" required>
            <select {...fieldProps('admin-div-tenure', null, 'cursor-pointer')} value={newDivTenureId || activeTenure?.id || ''} onChange={(e) => setNewDivTenureId(e.target.value)}>
              {tenures.map((t: any) => <option key={t.id} value={t.id}>{t.title || t.code} ({t.code})</option>)}
            </select>
          </AdminField>
        </div>
        <AdminField id="admin-div-desc" label="Deskripsi tugas">
          <textarea {...fieldProps('admin-div-desc', null, 'resize-y leading-relaxed')} rows={2} value={newDivDesc} placeholder="Peran singkat divisi ini"
            onChange={(e) => setNewDivDesc(e.target.value)} />
        </AdminField>
        <AdminField id="admin-div-focus" label="Fokus program" hint="Pisahkan dengan koma">
          <input {...fieldProps('admin-div-focus')} type="text" value={newDivFocus} placeholder="Mis. CSR, Penghijauan, Pilah Sampah"
            onChange={(e) => setNewDivFocus(e.target.value)} />
        </AdminField>
        <Button type="submit" variant="gold" className="self-end" icon={<Plus size={16} aria-hidden="true" />}>Tambah divisi</Button>
      </AdminFormBox>

      <div className="flex flex-col gap-4">
        <AdminListHeader title={`Daftar divisi (${filtered.length} dari ${all.length})`}>
          <AdminSearch id="admin-div-search" label="Cari divisi" value={divSearchQuery} placeholder="Cari divisi, pimpinan, atau fokus"
            onChange={(v) => { setDivSearchQuery(v); setDivPage(1); }} />
          <AdminSelect id="admin-div-tenure-filter" label="Saring periode" value={divTenureFilter} onChange={(v) => { setDivTenureFilter(v); setDivPage(1); }}>
            <option value="all">Semua periode</option>
            {tenures.map((t: any) => <option key={t.id} value={t.id}>Periode {t.code || t.title}</option>)}
          </AdminSelect>
          <AdminSelect id="admin-div-recruit-filter" label="Saring rekrutmen" value={divRecruitFilter} onChange={(v) => { setDivRecruitFilter(v); setDivPage(1); }}>
            <option value="all">Semua status rekrutmen</option>
            <option value="open">Rekrutmen buka</option>
            <option value="closed">Rekrutmen tutup</option>
          </AdminSelect>
        </AdminListHeader>
        {filtered.length === 0 ? <AdminEmpty>Tidak ada divisi yang cocok dengan pencarian atau filter.</AdminEmpty> : (
          <AdminList label="Daftar divisi">
            {items.map((d: any) => {
              const recruiting = Boolean(d.isRecruiting);
              const leaders = leadersOf(d);
              return (
                <AdminRow key={d.id} actions={<>
                  <RowAction icon={recruiting ? <DoorClosed size={14} aria-hidden="true" /> : <DoorOpen size={14} aria-hidden="true" />}
                    label={`${recruiting ? 'Tutup' : 'Buka'} rekrutmen: ${d.name}`}
                    onClick={() => {
                      if (!onUpdateDivision) return;
                      const nextStatus = !recruiting;
                      onUpdateDivision({ ...d, isRecruiting: nextStatus });
                      showToast(`Status rekrutmen "${d.name}" diubah menjadi: ${nextStatus ? 'Rekrutmen Buka' : 'Rekrutmen Tutup'}`);
                    }}>{recruiting ? 'Tutup rekrutmen' : 'Buka rekrutmen'}</RowAction>
                  <RowAction icon={<Edit2 size={14} aria-hidden="true" />} label={`Edit divisi: ${d.name}`}
                    onClick={() => setEditingItem({ type: 'division', item: { ...d, rawFocusAreas: Array.isArray(d.focusAreas) ? d.focusAreas.join(', ') : (d.focusAreas || '') } })}>Edit</RowAction>
                  <RowAction danger icon={<Trash2 size={14} aria-hidden="true" />} label={`Hapus divisi: ${d.name}`} onClick={() => handleDeleteDivisionClick(d)}>Hapus</RowAction>
                </>}>
                  <div className="flex flex-wrap items-center gap-2">
                    {d.color && /^#[0-9a-f]{3,8}$/i.test(d.color) && <span aria-hidden="true" className="size-3 shrink-0 rounded-full" style={{ background: d.color }} />}
                    <h4 className="m-0 text-[1rem] font-extrabold leading-snug text-ink">{d.name}</h4>
                    {d.tenureId && <StatusChip tone="navy">{tenureCode(d.tenureId)}</StatusChip>}
                    <StatusChip tone={recruiting ? 'success' : 'neutral'}>{recruiting ? 'Rekrutmen buka' : 'Rekrutmen tutup'}</StatusChip>
                  </div>
                  {leaders.length > 0 && (
                    <p className="m-0 mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[0.86rem] text-muted">
                      {leaders.map((l) => <span key={l.key}>{l.role}: <strong className="text-ink">{l.name}</strong></span>)}
                    </p>
                  )}
                  {d.description && <p className="m-0 mt-1 text-[0.9rem] leading-relaxed text-muted">{d.description}</p>}
                  {Array.isArray(d.focusAreas) && d.focusAreas.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">{d.focusAreas.map((fa: string) => <StatusChip key={fa} tone="neutral">{fa}</StatusChip>)}</div>
                  )}
                  {d.updatedAt && <p className="m-0 mt-2 text-[0.78rem] text-dim">{formatLastUpdatedWib(d.updatedAt)}</p>}
                </AdminRow>
              );
            })}
          </AdminList>
        )}
        <Pagination page={page} total={totalPages} count={filtered.length} perPage={PER_PAGE} noun="divisi" label="Halaman divisi" onChange={setDivPage} />
      </div>
    </AdminPanel>
  );
}
