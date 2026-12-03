import { Check, Download, Edit2, Eye, EyeOff, Heart, Lightbulb, Trash2 } from 'lucide-react';
import { AKHLAK_VALUES } from '../../utils/akhlak';
import { formatLastUpdatedWib, formatWibTimestamp } from '../../utils/dateUtils';
import { useState } from 'react';
import { Button, Pagination, Segmented, akhlakTone, type ChipTone } from '../../ui';
import { kudosStatusOf, type KudosStatus } from '../../components/kudos/kudosStatus';
import { ASPIRASI_CATEGORIES, ASPIRASI_STATUSES, isPrivateAspirasi, normalizeAspirasiStatus } from '../../components/aspirasi/useAspirasi';
import { useAdminPortal } from '../AdminPortalContext';
import { AdminEmpty, AdminList, AdminListHeader, AdminPanel, AdminRow, AdminSearch, AdminSelect, RowAction, StatusChip, Switch, fieldProps } from '../AdminUi';

const PER_PAGE = 10;
const STATUS_UI: Record<string, { label: string; tone: ChipTone }> = {
  'Menunggu Review': { label: 'Menunggu tinjauan', tone: 'amanah' },
  'Masuk Rencana Event': { label: 'Masuk rencana acara', tone: 'gold' },
  'Sudah Direalisasikan': { label: 'Sudah direalisasikan', tone: 'success' }
};

function downloadCsv(header: string[], rows: unknown[][], fileName: string) {
  const esc = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const csv = '﻿' + [header.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const KUDOS_STATUS_UI: Record<KudosStatus, { label: string; tone: ChipTone }> = {
  pending: { label: 'Menunggu tinjauan', tone: 'gold' },
  published: { label: 'Tayang', tone: 'success' },
  hidden: { label: 'Disembunyikan', tone: 'neutral' }
};

function KudosSection() {
  const {
    adminKudosPage, kudosCatFilter, kudosList, kudosModeration, kudosSearchQuery, onSetKudosModeration, onSetKudosStatus, setAdminKudosPage, setDeleteConfirm,
    setEditingItem, setKudosCatFilter, setKudosSearchQuery, showToast
  } = useAdminPortal();
  const [statusFilter, setStatusFilter] = useState<KudosStatus | 'all'>('all');
  const countOf = (st: KudosStatus) => kudosList.filter((k: any) => kudosStatusOf(k) === st).length;
  const filtered = kudosList.filter((k: any) => {
    const q = kudosSearchQuery.trim().toLowerCase();
    const matchesSearch = !q || [k.sender, k.recipient, k.message].some((v) => String(v || '').toLowerCase().includes(q));
    return matchesSearch && (kudosCatFilter === 'all' || k.category === kudosCatFilter) && (statusFilter === 'all' || kudosStatusOf(k) === statusFilter);
  });
  const moderate = async (k: any, status: KudosStatus) => {
    const ok = await onSetKudosStatus?.([k.id], status);
    if (ok === false) return;
    showToast(status === 'published' ? `Kudos untuk ${k.recipient} kini tayang.` : `Kudos untuk ${k.recipient} disembunyikan dari situs.`);
  };
  const toggleModeration = async (pre: boolean) => {
    const ok = await onSetKudosModeration?.(pre ? 'pre' : 'post');
    if (ok !== false) showToast(pre ? 'Kudos baru kini menunggu persetujuan sebelum tayang.' : 'Kudos baru kini langsung tayang.');
  };
  const totalPages = Math.ceil(filtered.length / PER_PAGE) || 1;
  const page = Math.min(Math.max(1, adminKudosPage), totalPages);
  const items = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const exportCsv = () => {
    if (kudosList.length === 0) { showToast('Belum ada data Kudos untuk diexport.', 'error'); return; }
    downloadCsv(['ID', 'Status', 'Kategori Nilai Budaya', 'Pengirim', 'Penerima', 'Pesan Apresiasi', 'Likes', 'Waktu Kirim'],
      kudosList.map((k: any) => [k.id, KUDOS_STATUS_UI[kudosStatusOf(k)].label, k.category, k.sender, k.recipient, k.message, k.likes || 1, formatWibTimestamp(k.createdAt || k.created_at || k.exactTimestamp).full]),
      `laporan_kudos_cnt_it_apd_${Date.now()}.csv`);
    showToast(`Berhasil mengunduh ${kudosList.length} kiriman Kudos ke CSV!`);
  };
  return (
    <section aria-labelledby="admin-kudos-list" className="flex flex-col gap-4">
      <Switch checked={kudosModeration === 'pre'} onChange={toggleModeration} label="Tinjau kudos sebelum tayang"
        description={kudosModeration === 'pre'
          ? 'Kudos baru masuk antrean "Menunggu tinjauan" dan baru tampil di situs setelah disetujui.'
          : 'Kudos baru langsung tampil di situs. Kudos yang tidak pantas bisa disembunyikan kapan saja.'} />
      <AdminListHeader title={<span id="admin-kudos-list" className="inline-flex items-center gap-2"><Heart size={17} aria-hidden="true" /> Kudos ({filtered.length} dari {kudosList.length})</span>}>
        <AdminSearch id="admin-kudos-search" label="Cari kudos" value={kudosSearchQuery} placeholder="Cari pengirim, penerima, atau pesan" onChange={(v) => { setKudosSearchQuery(v); setAdminKudosPage(1); }} />
        <AdminSelect id="admin-kudos-filter" label="Saring nilai AKHLAK" value={kudosCatFilter} onChange={(v) => { setKudosCatFilter(v); setAdminKudosPage(1); }}>
          <option value="all">Semua nilai</option>
          {AKHLAK_VALUES.map((v) => <option key={v.value} value={v.value}>{v.value}</option>)}
        </AdminSelect>
        <Button size="sm" variant="secondary" onClick={exportCsv} icon={<Download size={15} aria-hidden="true" />}>Ekspor CSV</Button>
      </AdminListHeader>
      <Segmented label="Saring status kudos" options={(['all', 'pending', 'published', 'hidden'] as const).map((st) => ({
        key: st, label: st === 'all' ? `Semua (${kudosList.length})` : `${KUDOS_STATUS_UI[st].label} (${countOf(st)})`,
        active: statusFilter === st, onClick: () => { setStatusFilter(st); setAdminKudosPage(1); }
      }))} />
      {filtered.length === 0 ? <AdminEmpty>{statusFilter === 'pending' ? 'Tidak ada kudos yang menunggu tinjauan.' : 'Tidak ada kudos yang cocok dengan pencarian atau filter.'}</AdminEmpty> : (
        <AdminList label="Daftar kudos">
          {items.map((k: any) => {
            const st = kudosStatusOf(k);
            const who = `dari ${k.sender} untuk ${k.recipient}`;
            return (
            <AdminRow key={k.id} actions={<>
              {st !== 'published' && <RowAction onClick={() => moderate(k, 'published')} icon={<Check size={14} aria-hidden="true" />}
                label={`${st === 'pending' ? 'Setujui' : 'Tayangkan lagi'} kudos ${who}`}>{st === 'pending' ? 'Setujui' : 'Tayangkan lagi'}</RowAction>}
              {st !== 'hidden' && <RowAction onClick={() => moderate(k, 'hidden')} icon={<EyeOff size={14} aria-hidden="true" />}
                label={`Sembunyikan kudos ${who}`}>Sembunyikan</RowAction>}
              <RowAction onClick={() => setEditingItem({ type: 'kudos', item: { ...k } })} icon={<Edit2 size={14} aria-hidden="true" />}>Edit</RowAction>
              <RowAction danger onClick={() => setDeleteConfirm({ type: 'kudos', id: k.id, name: `Apresiasi dari ${k.sender} untuk ${k.recipient}` })}
                icon={<Trash2 size={14} aria-hidden="true" />} label={`Hapus kudos dari ${k.sender} untuk ${k.recipient}`}>Hapus</RowAction>
            </>}>
              <div className="flex flex-wrap items-center gap-2 text-[0.92rem]">
                <StatusChip tone={akhlakTone(k.category)}>{k.category}</StatusChip>
                {st !== 'published' && <StatusChip tone={KUDOS_STATUS_UI[st].tone}>{KUDOS_STATUS_UI[st].label}</StatusChip>}
                <span className="text-muted"><strong className="text-ink">{k.sender}</strong> untuk <strong className="text-ink">{k.recipient}</strong></span>
              </div>
              <p className="m-0 mt-2 whitespace-pre-line text-[0.92rem] italic leading-relaxed text-ink">"{k.message}"</p>
              <p className="m-0 mt-2 text-[0.8rem] text-muted">
                {formatWibTimestamp(k.createdAt || k.created_at || k.exactTimestamp).full} · {k.likes || 1} apresiasi
                {k.moderatedAt && <> · dimoderasi {formatWibTimestamp(k.moderatedAt).exact}</>}
                {k.updatedAt && <span className="block text-dim">{formatLastUpdatedWib(k.updatedAt)}</span>}
              </p>
            </AdminRow>
            );
          })}
        </AdminList>
      )}
      <Pagination page={page} total={totalPages} count={filtered.length} perPage={PER_PAGE} noun="kudos" label="Halaman kudos" onChange={setAdminKudosPage} />
    </section>
  );
}

function AspirasiSection() {
  const {
    adminAspirasiPage, aspirasiAdminCatFilter, aspirasiAdminStatusFilter, aspirasiList, aspirasiSearchQuery, onDeleteAspirasi, onUpdateAspirasi, setAdminAspirasiPage,
    setAspirasiAdminCatFilter, setAspirasiAdminStatusFilter, setAspirasiSearchQuery, setDeleteConfirm, showToast
  } = useAdminPortal();
  const filtered = aspirasiList.filter((a: any) => {
    const q = aspirasiSearchQuery.trim().toLowerCase();
    const matchesSearch = !q || [a.title, a.description, a.sender, a.category, a.adminReply].some((v) => String(v || '').toLowerCase().includes(q));
    const matchesCat = aspirasiAdminCatFilter === 'all' || (a.category || 'Usulan Budaya') === aspirasiAdminCatFilter;
    const matchesStatus = aspirasiAdminStatusFilter === 'all' || normalizeAspirasiStatus(a.status) === aspirasiAdminStatusFilter;
    return matchesSearch && matchesCat && matchesStatus;
  });
  const totalPages = Math.ceil(filtered.length / PER_PAGE) || 1;
  const page = Math.min(Math.max(1, adminAspirasiPage), totalPages);
  const items = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const exportCsv = () => {
    downloadCsv(['ID', 'Pengusul', 'Kategori', 'Judul Usulan', 'Deskripsi', 'Status Tindak Lanjut', 'Tanggapan Pengurus', 'Publik', 'Waktu Kirim'],
      filtered.map((a: any) => [a.id, a.sender || 'Anonim', a.category || 'Usulan Budaya', a.title || a.text || '', a.description || a.text || '', a.status || 'Menunggu Review',
        a.adminReply || '', a.isPublic !== false ? 'Ya' : 'Tidak', formatWibTimestamp(a.createdAt || a.submittedAt).exact || a.submittedAt || a.createdAt || '']),
      `laporan_aspirasi_cnt_it_apd_${Date.now()}.csv`);
    showToast(`Berhasil mengunduh ${filtered.length} data Aspirasi ke CSV!`);
  };
  return (
    <section aria-labelledby="admin-aspirasi-list" className="flex flex-col gap-4 border-t border-line pt-6">
      <div>
        <h3 id="admin-aspirasi-list" className="m-0 inline-flex items-center gap-2 text-[1.02rem] font-extrabold text-ink"><Lightbulb size={17} aria-hidden="true" /> Aspirasi ({filtered.length} dari {aspirasiList.length})</h3>
        <p className="m-0 mt-1 text-[0.86rem] text-muted">Ubah status tindak lanjut dan tulis tanggapan resmi; keduanya tampil di papan aspirasi publik.</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <AdminSearch id="admin-asp-search" label="Cari aspirasi" value={aspirasiSearchQuery} placeholder="Cari judul, isi, atau pengusul" onChange={(v) => { setAspirasiSearchQuery(v); setAdminAspirasiPage(1); }} />
        <AdminSelect id="admin-asp-cat" label="Saring kategori" value={aspirasiAdminCatFilter} onChange={(v) => { setAspirasiAdminCatFilter(v); setAdminAspirasiPage(1); }}>
          <option value="all">Semua kategori</option>
          {ASPIRASI_CATEGORIES.map((c: any) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </AdminSelect>
        <AdminSelect id="admin-asp-status" label="Saring status" value={aspirasiAdminStatusFilter} onChange={(v) => { setAspirasiAdminStatusFilter(v); setAdminAspirasiPage(1); }}>
          <option value="all">Semua status</option>
          {ASPIRASI_STATUSES.map((s: string) => <option key={s} value={s}>{STATUS_UI[s].label}</option>)}
        </AdminSelect>
        {filtered.length > 0 && <Button size="sm" variant="secondary" onClick={exportCsv} icon={<Download size={15} aria-hidden="true" />}>Ekspor CSV</Button>}
      </div>
      {filtered.length === 0 ? (
        <AdminEmpty>{aspirasiList.length === 0 ? 'Belum ada aspirasi dari pengunjung.' : 'Tidak ada aspirasi yang cocok dengan pencarian atau filter.'}</AdminEmpty>
      ) : (
        <AdminList label="Daftar aspirasi">
          {items.map((a: any) => {
            const status = normalizeAspirasiStatus(a.status);
            // Personal-data requests are private by design: they cannot be put on the public board
            const isPrivateRequest = isPrivateAspirasi(a);
            const isPub = a.isPublic !== false && !isPrivateRequest;
            const ui = STATUS_UI[status] || STATUS_UI['Menunggu Review'];
            return (
              <AdminRow key={a.id} muted={!isPub} actions={<>
                <label className="sr-only" htmlFor={`asp-status-${a.id}`}>Status tindak lanjut</label>
                <select id={`asp-status-${a.id}`} value={status} className={fieldProps(`asp-status-${a.id}`, null, 'min-h-9 w-auto cursor-pointer py-1 text-[0.84rem] font-semibold').className}
                  onChange={(e) => { if (onUpdateAspirasi) { onUpdateAspirasi({ ...a, status: e.target.value }); showToast(`Status aspirasi diubah menjadi "${e.target.value}"`); } }}>
                  {ASPIRASI_STATUSES.map((s: string) => <option key={s} value={s}>{STATUS_UI[s].label}</option>)}
                </select>
                {!isPrivateRequest && (
                  <RowAction onClick={() => { if (onUpdateAspirasi) { onUpdateAspirasi({ ...a, isPublic: !isPub }); showToast(!isPub ? 'Aspirasi ditampilkan di Papan Publik' : 'Aspirasi disembunyikan dari publik'); } }}
                    icon={isPub ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}>{isPub ? 'Sembunyikan' : 'Tampilkan'}</RowAction>
                )}
                {onDeleteAspirasi && (
                  <RowAction danger onClick={() => setDeleteConfirm({ type: 'aspirasi', id: a.id, name: `Aspirasi "${a.title || a.description || 'Kotak Saran'}" dari ${a.sender || 'Anonim'}` })}
                    icon={<Trash2 size={14} aria-hidden="true" />} label={`Hapus aspirasi: ${a.title || a.description}`}>Hapus</RowAction>
                )}
              </>}>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusChip tone="neutral">{ASPIRASI_CATEGORIES.find((c: any) => c.value === a.category)?.label || a.category || 'Usulan budaya'}</StatusChip>
                  <StatusChip tone={ui.tone}>{ui.label}</StatusChip>
                  {isPrivateRequest
                    ? <StatusChip tone="danger">Privat · tanggapi ≤ 3 × 24 jam</StatusChip>
                    : !isPub && <StatusChip tone="danger">Disembunyikan</StatusChip>}
                </div>
                <h4 className="m-0 mt-2 text-[1rem] font-extrabold leading-snug text-ink">{a.title || a.description}</h4>
                {a.description && a.description !== a.title && <p className="m-0 mt-1 whitespace-pre-line text-[0.9rem] leading-relaxed text-muted">{a.description}</p>}
                <p className="m-0 mt-1.5 text-[0.8rem] text-muted">
                  {a.sender || 'Anonim'} · {formatWibTimestamp(a.submittedAt || a.createdAt).exact || a.submittedAt}
                  {a.updatedAt && <span className="block text-dim">{formatLastUpdatedWib(a.updatedAt)}</span>}
                </p>
                <div className="mt-3">
                  <label htmlFor={`asp-reply-${a.id}`} className="mb-1.5 block text-[0.84rem] font-bold text-ink">Tanggapan pengurus</label>
                  <textarea id={`asp-reply-${a.id}`} rows={2} defaultValue={a.adminReply || ''} aria-describedby={`asp-reply-hint-${a.id}`}
                    placeholder="Tanggapan resmi atau tindak lanjut pengurus"
                    className={fieldProps(`asp-reply-${a.id}`, null, 'resize-y text-[0.9rem] leading-relaxed').className}
                    onBlur={(e) => {
                      const val = e.target.value.trim();
                      if (val !== (a.adminReply || '') && onUpdateAspirasi) { onUpdateAspirasi({ ...a, adminReply: val }); showToast('Tanggapan pengurus untuk aspirasi berhasil disimpan!'); }
                    }} />
                  <p id={`asp-reply-hint-${a.id}`} className="m-0 mt-1 text-[0.78rem] text-muted">Tersimpan otomatis saat kolom ditinggalkan.</p>
                </div>
              </AdminRow>
            );
          })}
        </AdminList>
      )}
      <Pagination page={page} total={totalPages} count={filtered.length} perPage={PER_PAGE} noun="aspirasi" label="Halaman aspirasi" onChange={setAdminAspirasiPage} />
    </section>
  );
}

export default function KudosTab() {
  const { activeTab, kudosList, aspirasiList } = useAdminPortal();
  if (activeTab !== 'kudos') return null;
  return (
    <AdminPanel id="admin-kudos" title={`Kudos (${kudosList.length}) & aspirasi (${aspirasiList.length})`}
      description="Moderasi kudos dan tindak lanjut aspirasi. Semua data bisa diunduh sebagai CSV untuk laporan.">
      <KudosSection />
      <AspirasiSection />
    </AdminPanel>
  );
}
