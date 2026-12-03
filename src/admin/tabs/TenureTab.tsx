import { CheckCircle2, Download, Edit2, Plus, Trash2 } from 'lucide-react';
import { formatLastUpdatedWib } from '../../utils/dateUtils';
import { Button, Pagination } from '../../ui';
import { useAdminPortal } from '../AdminPortalContext';
import {
  AdminEmpty, AdminField, AdminFormBox, AdminList, AdminListHeader, AdminPanel, AdminRow, AdminSearch, AdminSelect, RowAction, StatusChip, fieldProps
} from '../AdminUi';

const PER_PAGE = 6;

export default function TenureTab() {
  const {
    activeTab, activeTenure, clearFieldError, formErrors, handleCreateTenure, handleDeleteTenureClick, newTenureCode, newTenureHeadline,
    newTenureHighlight, newTenureMisi, newTenureTagline, newTenureTitle, newTenureVisi, onSelectTenure, onUpdateTenure, setEditingItem,
    setNewTenureCode, setNewTenureHeadline, setNewTenureHighlight, setNewTenureMisi, setNewTenureTagline, setNewTenureTitle, setNewTenureVisi,
    setTenurePage, setTenureSearchQuery, setTenureStatusFilter, showToast, tenurePage, tenureSearchQuery, tenureStatusFilter, tenures
  } = useAdminPortal();
  if (activeTab !== 'tenure') return null;

  const all = tenures || [];
  const isActiveTenure = (t: any) => activeTenure?.id === t.id || Boolean(t.isActive);
  const filtered = all.filter((t: any) => {
    const q = tenureSearchQuery.toLowerCase().trim();
    const matchesSearch = !q || [t.code, t.title, t.themeTagline, t.heroHeadline].some((v) => String(v || '').toLowerCase().includes(q));
    const active = isActiveTenure(t);
    const matchesStatus = tenureStatusFilter === 'all' || (tenureStatusFilter === 'active' && active) || (tenureStatusFilter === 'archived' && !active);
    return matchesSearch && matchesStatus;
  });
  const totalPages = Math.ceil(filtered.length / PER_PAGE) || 1;
  const page = Math.min(Math.max(1, tenurePage), totalPages);
  const items = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const err = (k: string) => formErrors?.[k] || null;

  const exportCsv = () => {
    const escapeCsv = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const header = ['ID Periode', 'Kode Tahun', 'Nama Kabinet / Periode', 'Tagline', 'Headline Hero', 'Status Aktif'].map(escapeCsv).join(',');
    const rows = all.map((t: any) => [t.id, t.code || '', t.title || '', t.themeTagline || '', t.heroHeadline || '', isActiveTenure(t) ? 'Aktif' : 'Arsip'].map(escapeCsv).join(','));
    const blob = new Blob(['﻿' + [header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `daftar_periode_cnt_it_apd_${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Berhasil mengunduh data periode ke CSV!');
  };

  return (
    <AdminPanel id="admin-tenures" title={`Periode kepengurusan (${all.length})`}
      description="Ganti tahun kepengurusan tanpa menghapus sejarah pengurus lama. Periode aktif menentukan tema, visi, misi, dan bagan yang tampil di situs."
      actions={all.length > 0 && <Button size="sm" variant="secondary" onClick={exportCsv} icon={<Download size={15} aria-hidden="true" />}>Ekspor CSV</Button>}>
      <AdminFormBox title="Tambah periode" onSubmit={handleCreateTenure}>
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <AdminField id="admin-tenure-code" label="Kode tahun" required error={err('newTenureCode')}>
            <input {...fieldProps('admin-tenure-code', err('newTenureCode'))} type="text" value={newTenureCode} placeholder="Mis. 2027"
              onChange={(e) => { setNewTenureCode(e.target.value); clearFieldError('newTenureCode'); }} />
          </AdminField>
          <AdminField id="admin-tenure-title" label="Nama periode" required error={err('newTenureTitle')}>
            <input {...fieldProps('admin-tenure-title', err('newTenureTitle'))} type="text" value={newTenureTitle} placeholder="Mis. Kepengurusan CNT IT APD 2027"
              onChange={(e) => { setNewTenureTitle(e.target.value); clearFieldError('newTenureTitle'); }} />
          </AdminField>
        </div>
        <AdminField id="admin-tenure-tagline" label="Motto / tagline tema budaya">
          <input {...fieldProps('admin-tenure-tagline')} type="text" value={newTenureTagline} placeholder="Mis. Elevating Culture, Tech Synergy & Human Excellence"
            onChange={(e) => setNewTenureTagline(e.target.value)} />
        </AdminField>
        <div className="grid gap-4 md:grid-cols-2">
          <AdminField id="admin-tenure-headline" label="Judul beranda" hint="Baris besar di hero Beranda">
            <input {...fieldProps('admin-tenure-headline')} type="text" value={newTenureHeadline} placeholder="Mis. COMMITTED TO CULTIVATE"
              onChange={(e) => setNewTenureHeadline(e.target.value)} />
          </AdminField>
          <AdminField id="admin-tenure-highlight" label="Sorotan judul" hint="Bagian judul yang diberi warna aksen">
            <input {...fieldProps('admin-tenure-highlight')} type="text" value={newTenureHighlight} placeholder="Mis. EXCELLENCE & SYNERGY"
              onChange={(e) => setNewTenureHighlight(e.target.value)} />
          </AdminField>
        </div>
        <AdminField id="admin-tenure-visi" label="Visi budaya periode ini">
          <textarea {...fieldProps('admin-tenure-visi', null, 'resize-y leading-relaxed')} rows={2} value={newTenureVisi}
            placeholder="Menjadi akselerator budaya kerja kolaboratif, agile, dan profesional…" onChange={(e) => setNewTenureVisi(e.target.value)} />
        </AdminField>
        <AdminField id="admin-tenure-misi" label="Misi budaya" hint="Satu butir misi per baris">
          <textarea {...fieldProps('admin-tenure-misi', null, 'resize-y leading-relaxed')} rows={3} value={newTenureMisi}
            placeholder={'Memperkuat sinergi dan komunikasi terbuka\nMenumbuhkan wellbeing jasmani dan rohani\nMenyediakan panggung apresiasi prestasi'}
            onChange={(e) => setNewTenureMisi(e.target.value)} />
        </AdminField>
        <Button type="submit" variant="gold" className="self-end" icon={<Plus size={16} aria-hidden="true" />}>Tambah periode</Button>
      </AdminFormBox>

      <div className="flex flex-col gap-4">
        <AdminListHeader title={`Daftar periode (${filtered.length} dari ${all.length})`}>
          <AdminSearch id="admin-tenure-search" label="Cari periode" value={tenureSearchQuery} placeholder="Cari tahun, nama, atau tagline"
            onChange={(v) => { setTenureSearchQuery(v); setTenurePage(1); }} />
          <AdminSelect id="admin-tenure-filter" label="Saring status" value={tenureStatusFilter} onChange={(v) => { setTenureStatusFilter(v); setTenurePage(1); }}>
            <option value="all">Semua status</option>
            <option value="active">Periode aktif</option>
            <option value="archived">Arsip</option>
          </AdminSelect>
        </AdminListHeader>
        {filtered.length === 0 ? <AdminEmpty>Tidak ada periode yang cocok dengan pencarian atau filter.</AdminEmpty> : (
          <AdminList label="Daftar periode">
            {items.map((t: any) => {
              const current = activeTenure?.id === t.id;
              return (
                <AdminRow key={t.id} muted={!current} actions={<>
                  {!current && (
                    <RowAction icon={<CheckCircle2 size={14} aria-hidden="true" />} label={`Jadikan aktif: ${t.title}`}
                      onClick={() => {
                        if (onSelectTenure) onSelectTenure(t);
                        if (onUpdateTenure) onUpdateTenure({ ...t, isActive: true });
                        showToast(`Periode "${t.title}" dijadikan periode aktif!`);
                      }}>Jadikan aktif</RowAction>
                  )}
                  <RowAction icon={<Edit2 size={14} aria-hidden="true" />} label={`Edit periode: ${t.title}`}
                    onClick={() => setEditingItem({ type: 'tenure', item: { ...t, rawMisi: Array.isArray(t.misi) ? t.misi.join('\n') : (t.misi || '') } })}>Edit</RowAction>
                  <RowAction danger icon={<Trash2 size={14} aria-hidden="true" />} label={`Hapus periode: ${t.title}`}
                    onClick={() => handleDeleteTenureClick(t)}>Hapus</RowAction>
                </>}>
                  <div className="flex flex-wrap items-center gap-2">
                    {t.code && <StatusChip tone="navy">{t.code}</StatusChip>}
                    <StatusChip tone={current ? 'success' : 'neutral'}>{current ? 'Periode aktif' : 'Arsip'}</StatusChip>
                  </div>
                  <h4 className="m-0 mt-2 text-[1rem] font-extrabold leading-snug text-ink">{t.title}</h4>
                  {t.themeTagline && <p className="m-0 mt-1 text-[0.9rem] italic leading-relaxed text-muted">“{t.themeTagline}”</p>}
                  {t.updatedAt && <p className="m-0 mt-2 text-[0.78rem] text-dim">{formatLastUpdatedWib(t.updatedAt)}</p>}
                </AdminRow>
              );
            })}
          </AdminList>
        )}
        <Pagination page={page} total={totalPages} count={filtered.length} perPage={PER_PAGE} noun="periode" label="Halaman periode" onChange={setTenurePage} />
      </div>
    </AdminPanel>
  );
}
