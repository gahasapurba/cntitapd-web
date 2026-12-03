import { Copy, Download, MessageCircle, Paperclip, Trash2 } from 'lucide-react';
import { formatWibTimestamp } from '../../utils/dateUtils';
import { formatWaPhone } from '../adminShared';
import { Button, Pagination, Segmented } from '../../ui';
import type { ChipTone } from '../../ui';
import { useAdminPortal } from '../AdminPortalContext';
import { AdminEmpty, AdminField, AdminPanel, AdminSearch, AdminSelect, RowAction, StatusChip, fieldProps } from '../AdminUi';
import { storageDownloadUrl } from '../../utils/urlUtils';
import { PRIVACY_CONSENT_KEY, PRIVACY_CONSENT_LABEL } from '../../components/dynamic-form/dynamicFormShared';

const STATUS_META: Record<string, { label: string; tone: ChipTone }> = {
  Submitted: { label: 'Baru masuk', tone: 'navy' },
  Reviewed: { label: 'Direview', tone: 'gold' },
  Interview: { label: 'Wawancara', tone: 'kolaboratif' },
  Accepted: { label: 'Diterima', tone: 'success' },
  Rejected: { label: 'Ditolak / arsip', tone: 'danger' }
};
const STATUS_ORDER = ['Submitted', 'Reviewed', 'Interview', 'Accepted', 'Rejected'];
const PER_PAGE = 3;

const extractApplicantPhone = (dataObj: Record<string, any> = {}) => {
  for (const [k, v] of Object.entries(dataObj)) {
    if (/wa|whatsapp|phone|telp|hp/i.test(k) && v) return formatWaPhone(v);
  }
  return '';
};
const extractApplicantName = (sub: any) => {
  const d = sub?.data || {};
  return d['f-fullName'] || d['f-teamName'] || d['f-name'] || d['f-captainName'] || d.fullName || 'Peserta';
};

export default function SubmissionsTab() {
  const {
    activeTab, applications, forms, luckyDraws, onDeleteSubmission, onUpdateSubmission, selectedSubFilter, setDeleteConfirm, setSelectedSubFilter,
    setSubCurrentPage, setSubSearchQuery, setSubStatusFilter, setSubTenureFilter, showToast, subCurrentPage, subSearchQuery, subStatusFilter, subTenureFilter,
    submissions, tenures
  } = useAdminPortal();
  if (activeTab !== 'submissions') return null;

  const resolveFormTitle = (sub: any) => forms.find((f: any) => f.id === sub?.formId)?.title || sub?.formTitle || 'Formulir';
  const resolveFormTenure = (sub: any) => sub?.tenureId || forms.find((f: any) => f.id === sub?.formId)?.tenureId || '';
  const labelFromAnyForm = (k: string) => {
    if (k === PRIVACY_CONSENT_KEY) return PRIVACY_CONSENT_LABEL;
    for (const f of forms) {
      const m = f.fields?.find((fld: any) => fld.id === k || fld.id === `f-${k}`);
      if (m?.label) return m.label;
    }
    return null;
  };

  // The consent key holds an ISO time; show it as a WIB timestamp like the submit time
  const displayValue = (k: string, val: any) => (k === PRIVACY_CONSENT_KEY && typeof val === 'string'
    ? `Disetujui ${formatWibTimestamp(val).exact || val}` : val);

  const filtered = submissions.filter((s: any) => {
    const matchesTenure = subTenureFilter === 'all' || resolveFormTenure(s) === subTenureFilter;
    const matchesForm = selectedSubFilter === 'all' || s.formId === selectedSubFilter;
    const matchesStatus = subStatusFilter === 'all' || (s.status || 'Submitted') === subStatusFilter;
    const q = subSearchQuery.trim().toLowerCase();
    const matchesSearch = !q || (s.id || '').toLowerCase().includes(q) || JSON.stringify(s.data || {}).toLowerCase().includes(q) ||
      resolveFormTitle(s).toLowerCase().includes(q) || (s.adminNotes || '').toLowerCase().includes(q);
    return matchesTenure && matchesForm && matchesStatus && matchesSearch;
  });
  const totalPages = Math.ceil(filtered.length / PER_PAGE) || 1;
  const page = Math.min(Math.max(1, subCurrentPage), totalPages);
  const items = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const countOf = (st: string) => submissions.filter((s: any) => (s.status || 'Submitted') === st).length;

  const exportCsv = () => {
    if (filtered.length === 0) { showToast('Tidak ada data pengisian untuk diexport.', 'error'); return; }
    const dynamicKeys: string[] = Array.from(new Set<string>(
      filtered.flatMap((s: any) => s.data ? Object.keys(s.data) : ['fullName', 'nip', 'unitSquad', 'div1', 'div2', 'whatsapp', 'email', 'motivation'])
    ));
    const header = (k: string) => labelFromAnyForm(k) || k.replace(/^f-/, '').toUpperCase();
    const escapeCsv = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headerRow = ['ID Berkas', 'Judul Formulir', 'Status Seleksi', 'Catatan Admin', 'Waktu Submit', ...dynamicKeys.map(header), 'Lampiran File'].map(escapeCsv).join(',');
    const dataRows = filtered.map((s: any) => {
      const base = [s.id, resolveFormTitle(s), s.status || 'Submitted', s.adminNotes || '', formatWibTimestamp(s.createdAt || s.submittedAt).exact || s.submittedAt || s.createdAt || ''];
      const fieldCols = dynamicKeys.map((k) => (s.data ? displayValue(k, s.data[k] ?? '') : s[k] ?? ''));
      const fileCol = s.files ? Object.values(s.files as Record<string, any>).map((f) => f.name).join('; ') : '';
      return [...base, ...fieldCols, fileCol].map(escapeCsv).join(',');
    });
    const url = URL.createObjectURL(new Blob(['﻿' + [headerRow, ...dataRows].join('\n')], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `data_pengisian_form_cnt_it_apd_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Berhasil mengunduh ${filtered.length} data pengisian ke CSV!`);
  };

  return (
    <AdminPanel id="admin-submissions" title={`Data pendaftaran (${filtered.length} dari ${submissions.length + applications.length})`}
      description="Respons formulir: ubah status seleksi, tambahkan catatan, hubungi pendaftar lewat WhatsApp, atau unduh CSV sesuai filter."
      actions={<Button size="sm" variant="secondary" onClick={exportCsv} icon={<Download size={15} aria-hidden="true" />}>Ekspor CSV</Button>}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <AdminSearch id="admin-sub-search" label="Cari data pendaftaran" value={subSearchQuery} placeholder="Cari nama, ID, NIP, divisi"
            onChange={(v) => { setSubSearchQuery(v); setSubCurrentPage(1); }} />
          <AdminSelect id="admin-sub-tenure-filter" label="Saring periode" value={subTenureFilter}
            onChange={(v) => { setSubTenureFilter(v); setSelectedSubFilter('all'); setSubCurrentPage(1); }}>
            <option value="all">Semua periode</option>
            {tenures.map((t: any) => <option key={t.id} value={t.id}>Periode {t.code || t.title}</option>)}
          </AdminSelect>
          <AdminSelect id="admin-sub-form-filter" label="Saring formulir" value={selectedSubFilter} onChange={(v) => { setSelectedSubFilter(v); setSubCurrentPage(1); }}>
            <option value="all">Semua formulir</option>
            {(subTenureFilter === 'all' ? forms : forms.filter((f: any) => f.tenureId === subTenureFilter)).map((f: any) => <option key={f.id} value={f.id}>{f.title}</option>)}
          </AdminSelect>
        </div>
        <Segmented label="Saring status seleksi" options={[
          { key: 'all', label: `Semua (${submissions.length})`, active: subStatusFilter === 'all', onClick: () => { setSubStatusFilter('all'); setSubCurrentPage(1); } },
          ...STATUS_ORDER.map((st) => ({
            key: st, label: `${STATUS_META[st].label} (${countOf(st)})`, active: subStatusFilter === st,
            onClick: () => { setSubStatusFilter(st); setSubCurrentPage(1); }
          }))
        ]} />
      </div>

      {filtered.length === 0 ? <AdminEmpty>Tidak ada data pendaftaran yang cocok dengan filter.</AdminEmpty> : (
        <ul aria-label="Daftar data pendaftaran" className="m-0 flex list-none flex-col gap-4 p-0">
          {items.map((sub: any) => {
            const status = sub.status || 'Submitted';
            const meta = STATUS_META[status] || STATUS_META.Submitted;
            const name = extractApplicantName(sub);
            const wa = extractApplicantPhone(sub.data);
            const formTitle = resolveFormTitle(sub);
            const waMessage = encodeURIComponent(`Halo ${name}, kami dari Pengurus Culture Network Team (CNT) IT APD Bank Mandiri ingin menindaklanjuti pendaftaran Anda pada "${formTitle}".`);
            const schemaFields = forms.find((f: any) => f.id === sub.formId)?.fields || [];
            const getLabel = (k: string) => schemaFields.find((f: any) => f.id === k || f.id === `f-${k}`)?.label || labelFromAnyForm(k) ||
              k.replace(/^f-/, '').replace(/([A-Z])/g, ' $1').trim();
            const dataKeys = Object.keys(sub.data || {});
            const orderedKeys = [
              ...schemaFields.map((f: any) => f.id).filter((id: string) => dataKeys.includes(id)),
              ...dataKeys.filter((k) => !schemaFields.some((f: any) => f.id === k))
            ].filter((k) => { const v = sub.data?.[k]; return v !== undefined && v !== null && v !== ''; });
            const statusId = `admin-sub-status-${sub.id}`;
            const notesId = `admin-sub-notes-${sub.id}`;
            return (
              <li key={sub.id} className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
                      <StatusChip tone="neutral">{formTitle}</StatusChip>
                    </div>
                    <h4 className="m-0 mt-2 text-[1.05rem] font-extrabold text-ink">{name}</h4>
                    <p className="m-0 mt-0.5 flex flex-wrap items-center gap-x-2 text-[0.84rem] text-muted">
                      <span>{formatWibTimestamp(sub.submittedAt || sub.createdAt).exact || sub.submittedAt}</span>
                      <span aria-hidden="true">·</span>
                      <button type="button" aria-label={`Salin ID ${sub.id}`}
                        className="inline-flex min-h-8 cursor-pointer items-center gap-1 border-0 bg-transparent p-0 font-mono text-[0.82rem] font-bold text-navy-ink hover:underline"
                        onClick={() => { navigator.clipboard?.writeText(sub.id); showToast(`ID Submission "${sub.id}" berhasil disalin!`); }}>
                        <Copy size={13} aria-hidden="true" /> {sub.id}
                      </button>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <AdminField id={statusId} label="Status seleksi" className="w-48">
                      <select {...fieldProps(statusId, null, 'cursor-pointer')} value={status}
                        onChange={(e) => {
                          const next = e.target.value;
                          if (onUpdateSubmission) {
                            onUpdateSubmission({ ...sub, status: next });
                            showToast(`Status berkas "${name}" diubah menjadi ${STATUS_META[next]?.label || next}`);
                          }
                        }}>
                        {STATUS_ORDER.map((st) => <option key={st} value={st}>{STATUS_META[st].label}</option>)}
                      </select>
                    </AdminField>
                    {wa && (
                      <a href={`https://wa.me/${wa}?text=${waMessage}`} target="_blank" rel="noopener noreferrer" aria-label={`Hubungi ${name} lewat WhatsApp`}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-[0.86rem] font-bold text-navy-ink no-underline hover:border-line-strong">
                        <MessageCircle size={15} aria-hidden="true" /> WhatsApp
                      </a>
                    )}
                    {onDeleteSubmission && (
                      <RowAction danger icon={<Trash2 size={14} aria-hidden="true" />} label={`Hapus berkas: ${name}`}
                        onClick={() => {
                          const wonDraw = (luckyDraws || []).find((ld: any) => ld.submissionId === sub.id);
                          if (wonDraw) setDeleteConfirm({ type: 'submission', id: sub.id, name: `Berkas ${name}`, isBlocked: true, drawPrize: wonDraw.prizeName, drawnAt: wonDraw.drawnAt });
                          else setDeleteConfirm({ type: 'submission', id: sub.id, name: `Berkas ${name}` });
                        }}>Hapus</RowAction>
                    )}
                  </div>
                </div>

                <dl className="m-0 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {orderedKeys.map((key) => {
                    const val = displayValue(key, sub.data[key]);
                    return (
                      <div key={key} className="min-w-0 rounded-xl bg-subtle px-3 py-2">
                        <dt className="text-[0.76rem] font-semibold text-muted">{getLabel(key)}</dt>
                        <dd className="m-0 mt-0.5 break-words text-[0.9rem] font-semibold leading-snug text-ink">
                          {typeof val === 'object' && val !== null ? (val.name || JSON.stringify(val)) : String(val)}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
                {sub.files && Object.keys(sub.files).length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(sub.files as Record<string, any>).map(([key, fileObj]) => (
                      <a key={key} href={storageDownloadUrl(fileObj.dataUrl, fileObj.name)} download={fileObj.name} target="_blank" rel="noopener noreferrer"
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-[0.84rem] font-bold text-navy-ink no-underline hover:border-line-strong">
                        <Paperclip size={14} aria-hidden="true" /> {fileObj.name} ({fileObj.size})
                      </a>
                    ))}
                  </div>
                )}
                <AdminField id={notesId} label="Catatan pengurus" hint="Tersimpan saat kolom ditinggalkan">
                  <input {...fieldProps(notesId)} type="text" defaultValue={sub.adminNotes || ''} placeholder="Mis. Jadwal wawancara Kamis 14.00 WIB"
                    onBlur={(e) => {
                      const val = e.target.value.trim();
                      if (val !== (sub.adminNotes || '') && onUpdateSubmission) {
                        onUpdateSubmission({ ...sub, adminNotes: val });
                        showToast('Catatan seleksi berhasil disimpan!');
                      }
                    }} />
                </AdminField>
              </li>
            );
          })}
        </ul>
      )}
      <Pagination page={page} total={totalPages} count={filtered.length} perPage={PER_PAGE} noun="data" label="Halaman data pendaftaran" onChange={setSubCurrentPage} />
    </AdminPanel>
  );
}
