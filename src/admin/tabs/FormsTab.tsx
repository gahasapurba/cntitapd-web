import type { FormEvent } from 'react';
import { AUTO_CHECK_IN_MODES, autoCheckInDescription, autoCheckInFields, type AutoCheckInMode } from '../../utils/eventDay';
import { Edit2, Link2, Lock, LockOpen, Megaphone, MessageCircle, Plus, Trash2 } from 'lucide-react';
import { formatDeadlineWib, formatLastUpdatedWib, formatToIndonesianDate, getDeadlineStatus, toDatetimeLocalSecondsValue } from '../../utils/dateUtils';
import { getPublicBaseUrl } from '../../utils/urlUtils';
import { prepareWaShareImage, shareToWhatsApp } from '../../utils/shareWa';
import { formShare } from '../../utils/shareTargets';
import { collectFieldErrors, formCreateSchema } from '../validation/schemas';
import { Button, Notice, Pagination } from '../../ui';
import { useAdminPortal } from '../AdminPortalContext';
import {
  AdminEmpty, AdminField, AdminFormBox, AdminList, AdminListHeader, AdminPanel, AdminRow, AdminSearch, AdminSelect, RowAction, StatusChip, Switch, fieldProps
} from '../AdminUi';

export const FORM_CATEGORIES = [
  { value: 'Kegiatan & Event', label: 'Kegiatan & Event' },
  { value: 'Rekrutmen', label: 'Rekrutmen & Oprec' },
  { value: 'Turnamen & Olahraga', label: 'Turnamen & Olahraga' },
  { value: 'Survei & Aspirasi', label: 'Survei & Aspirasi' },
  { value: 'Workshop & Sharing', label: 'Workshop & Sharing' }
];
const PER_PAGE = 6;

const formUrl = (f: any) => `${getPublicBaseUrl()}/?form=${encodeURIComponent(f.id)}#form`;
const connectedFormFor = (forms: any[], eventId: string) => (forms || []).find((f: any) =>
  (f.isEventConnected || f.fields?.[0]?._isEventConnected) && String(f.eventId || f.fields?.[0]?._eventId) === String(eventId));

export default function FormsTab() {
  const ctx = useAdminPortal();
  if (ctx.activeTab !== 'forms') return null;
  return (
    <AdminPanel id="admin-forms" title={`Formulir (${ctx.forms.length})`}
      description="Buat formulir pendaftaran, atur tenggat dan kuota, buka atau tutup dari situs, serta kelola pertanyaan lewat tombol Edit.">
      <FormCreator />
      <FormList />
    </AdminPanel>
  );
}

function FormCreator() {
  const {
    activeTenure, clearFieldError, divisions, events, formErrors, forms, newFormCategory, newFormDeadline, newFormEventId, newFormIsEventConnected,
    newFormIsLimited, newFormIsLuckyDraw, newFormAutoCheckIn, newFormMaxQuota, newFormNotes, newFormRequiresTracking, newFormShowAnnouncement, newFormSubtitle, newFormTenureId,
    newFormTitle, onAddForm, setFormErrors, setNewFormCategory, setNewFormDeadline, setNewFormEventId, setNewFormIsEventConnected, setNewFormIsLimited,
    setNewFormIsLuckyDraw, setNewFormAutoCheckIn, setNewFormMaxQuota, setNewFormNotes, setNewFormRequiresTracking, setNewFormShowAnnouncement, setNewFormSubtitle,
    setNewFormTenureId, setNewFormTitle, showToast, tenures
  } = useAdminPortal();
  const err = (k: string) => formErrors?.[k] || null;
  const tenureId = newFormTenureId || activeTenure?.id || tenures[0]?.id || '';
  const targetTenure = newFormTenureId || activeTenure?.id;
  const eventOptions = (events || []).filter((evt: any) => {
    const evtTenure = evt.tenureId || divisions.find((d: any) => d.id === evt.divisionId)?.tenureId;
    return !targetTenure || !evtTenure || evtTenure === targetTenure;
  });
  const conflictForm = newFormEventId ? connectedFormFor(forms, newFormEventId) : null;

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const errs = collectFieldErrors(formCreateSchema, {
      newFormTitle, newFormCategory, newFormDeadline, newFormIsLimited, newFormMaxQuota, newFormIsEventConnected, newFormEventId
    });
    if (Object.keys(errs).length > 0) {
      setFormErrors((prev: any) => ({ ...prev, ...errs }));
      showToast('Mohon lengkapi kolom wajib pada form Formulir', 'error');
      return;
    }
    const targetTenureId = newFormTenureId || activeTenure?.id || tenures[0]?.id || '';
    const newForm = {
      id: 'form-' + Date.now(),
      title: newFormTitle.trim(),
      subtitle: newFormSubtitle.trim() || '',
      notes: newFormNotes.trim() || '',
      category: newFormCategory.trim(),
      deadline: toDatetimeLocalSecondsValue(newFormDeadline.trim()) || '',
      isOpen: true,
      requiresTracking: newFormRequiresTracking,
      showAnnouncement: newFormShowAnnouncement,
      isLimited: newFormIsLimited,
      tenureId: targetTenureId,
      isEventConnected: newFormIsEventConnected,
      eventId: newFormIsEventConnected ? newFormEventId : '',
      isLuckyDraw: newFormIsEventConnected && newFormIsLuckyDraw,
      ...autoCheckInFields(newFormIsEventConnected ? newFormAutoCheckIn : 'off'),
      fields: newFormRequiresTracking ? [
        { id: 'f-name', label: 'Nama Lengkap (HCM Mandiri)', type: 'text', placeholder: 'Nama sesuai HCM Mandiri', required: true, isSearchIndex: false, isUnique: false },
        { id: 'f-nip', label: 'NIP / Employee ID', type: 'text', placeholder: 'NIP Mandiri', required: true, isSearchIndex: true, isUnique: true },
        { id: 'f-squad', label: 'Departemen', type: 'select', source: 'departments', required: true, isSearchIndex: false, isUnique: false },
        { id: 'f-wa', label: 'Nomor WhatsApp Aktif', type: 'text', placeholder: '0812xxxxxxxx', required: true, isSearchIndex: false, isUnique: false },
        { id: 'f-divisi', label: 'Pilihan Divisi Terkait', type: 'select', source: 'divisions', required: true, isSearchIndex: false, isUnique: false },
        { id: 'f-notes', label: 'Catatan / Alasan Pendaftaran', type: 'textarea', placeholder: 'Tuliskan keterangan pendukung...', required: true, isSearchIndex: false, isUnique: false },
        { id: 'f-doc', label: 'Upload Dokumen / File Pendukung', type: 'file', accept: '.pdf,.png,.jpg,.jpeg', required: false, isSearchIndex: false, isUnique: false }
      ] : [
        { id: 'f-name', label: 'Nama Lengkap', type: 'text', placeholder: 'Nama pengisi formulir', required: true, isSearchIndex: false, isUnique: false },
        { id: 'f-unit', label: 'Departemen', type: 'select', source: 'departments', required: true, isSearchIndex: false, isUnique: false },
        { id: 'f-feedback', label: 'Tanggapan / Isian', type: 'textarea', placeholder: 'Tuliskan respon Anda...', required: true, isSearchIndex: false, isUnique: false }
      ]
    };
    if (onAddForm) onAddForm(newForm);
    setNewFormTitle('');
    setNewFormSubtitle('');
    setNewFormNotes('');
    setNewFormDeadline('');
    setNewFormCategory('');
    setNewFormRequiresTracking(true);
    setNewFormShowAnnouncement(false);
    setNewFormIsLimited(false);
    setNewFormMaxQuota('');
    setNewFormIsEventConnected(false);
    setNewFormEventId('');
    setNewFormIsLuckyDraw(false);
    setNewFormAutoCheckIn('off');
    showToast(`Formulir "${newForm.title}" berhasil dibuat & dipublikasikan!`);
  };

  const changeTenure = (newT: string) => {
    setNewFormTenureId(newT);
    if (newFormEventId) {
      const ev = (events || []).find((x: any) => x.id === newFormEventId);
      const evTenure = ev?.tenureId || divisions.find((d: any) => d.id === ev?.divisionId)?.tenureId;
      if (evTenure && evTenure !== newT) {
        setNewFormEventId('');
        showToast('Periode form diubah. Pilihan acara di-reset agar sesuai periode baru.', 'info');
      }
    }
  };

  return (
    <AdminFormBox title="Buat formulir" onSubmit={submit}>
      <div className="grid gap-4 md:grid-cols-2">
        <AdminField id="admin-form-title" label="Judul formulir" required error={err('newFormTitle')}>
          <input {...fieldProps('admin-form-title', err('newFormTitle'))} type="text" value={newFormTitle} placeholder="Mis. Pendaftaran Workshop AI Agent"
            onChange={(e) => { setNewFormTitle(e.target.value); clearFieldError('newFormTitle'); }} />
        </AdminField>
        <AdminField id="admin-form-tenure" label="Periode kepengurusan" required>
          <select {...fieldProps('admin-form-tenure', null, 'cursor-pointer')} value={tenureId} onChange={(e) => changeTenure(e.target.value)}>
            {tenures.map((t: any) => <option key={t.id} value={t.id}>{t.title || `Kepengurusan CNT ${t.code}`}{t.id === activeTenure?.id ? ' (aktif)' : ''}</option>)}
          </select>
        </AdminField>
        <AdminField id="admin-form-category" label="Kategori" required error={err('newFormCategory')}>
          <select {...fieldProps('admin-form-category', err('newFormCategory'), 'cursor-pointer')} value={newFormCategory}
            onChange={(e) => { setNewFormCategory(e.target.value); clearFieldError('newFormCategory'); }}>
            <option value="">Pilih kategori…</option>
            {FORM_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </AdminField>
        <AdminField id="admin-form-deadline" label="Tenggat (WIB)" required error={err('newFormDeadline')}
          hint={newFormDeadline ? `Tampil di situs: ${formatDeadlineWib(newFormDeadline)}` : 'Tanggal dan jam penutupan'}>
          <div className="flex gap-2">
            <input {...fieldProps('admin-form-deadline', err('newFormDeadline'))} type="datetime-local" step="1" value={toDatetimeLocalSecondsValue(newFormDeadline)}
              onChange={(e) => { setNewFormDeadline(e.target.value); setFormErrors((prev: any) => ({ ...prev, newFormDeadline: undefined })); }} />
            {newFormDeadline && <Button size="sm" variant="ghost" onClick={() => setNewFormDeadline('')}>Kosongkan</Button>}
          </div>
        </AdminField>
      </div>
      <AdminField id="admin-form-subtitle" label="Deskripsi singkat">
        <input {...fieldProps('admin-form-subtitle')} type="text" value={newFormSubtitle} placeholder="Tujuan singkat pendaftaran" onChange={(e) => setNewFormSubtitle(e.target.value)} />
      </AdminField>
      <AdminField id="admin-form-notes" label="Pesan setelah mengirim" hint="Opsional; ditampilkan ke peserta setelah berhasil mengirim (mis. tautan grup WhatsApp). Tautan bisa diklik.">
        <textarea {...fieldProps('admin-form-notes', null, 'resize-y leading-relaxed')} rows={3} value={newFormNotes}
          placeholder="Mis. Terima kasih sudah mendaftar! Gabung grup koordinasi: https://chat.whatsapp.com/…" onChange={(e) => setNewFormNotes(e.target.value)} />
      </AdminField>

      <div className="grid gap-3 md:grid-cols-2">
        <Switch checked={newFormRequiresTracking} onChange={setNewFormRequiresTracking} label="Pelacakan status pendaftaran"
          description={newFormRequiresTracking
            ? 'Peserta mendapat ID pendaftaran dan bisa memantau status seleksi di situs.'
            : 'Formulir biasa (kuesioner, absensi, survei) tanpa pelacakan status.'} />
        <Switch checked={newFormShowAnnouncement} onChange={setNewFormShowAnnouncement} label="Umumkan peserta diterima"
          description={newFormShowAnnouncement
            ? 'Peserta berstatus Diterima ditampilkan di papan pengumuman halaman formulir.'
            : 'Hasil seleksi tidak dipublikasikan di halaman formulir.'} />
        <div className="flex flex-col gap-3">
          <Switch checked={newFormIsLimited} label="Batasi kuota responden"
            onChange={(next) => { setNewFormIsLimited(next); if (!next) { setNewFormMaxQuota(''); clearFieldError('newFormMaxQuota'); } }}
            description={newFormIsLimited ? 'Formulir tertutup otomatis saat kuota terpenuhi.' : 'Tanpa batas kuota; hanya dibatasi tenggat.'} />
          {newFormIsLimited && (
            <AdminField id="admin-form-quota" label="Kuota maksimal" required error={err('newFormMaxQuota')}>
              <input {...fieldProps('admin-form-quota', err('newFormMaxQuota'))} type="number" min="1" inputMode="numeric" value={newFormMaxQuota} placeholder="Mis. 100"
                onChange={(e) => { setNewFormMaxQuota(e.target.value); clearFieldError('newFormMaxQuota'); }} />
            </AdminField>
          )}
        </div>
        <div className="flex flex-col gap-3">
          <Switch checked={newFormIsEventConnected} label="Hubungkan ke acara"
            onChange={(next) => { setNewFormIsEventConnected(next); if (!next) { setNewFormEventId(''); clearFieldError('newFormEventId'); } }}
            description={newFormIsEventConnected
              ? 'Menggantikan RSVP standar di acara terkait; pendaftar masuk statistik dan undian acara.'
              : 'Formulir mandiri, tidak terikat ke acara di kalender.'} />
          {newFormIsEventConnected && <>
            <AdminField id="admin-form-event" label="Acara terhubung" required error={err('newFormEventId')}>
              <select {...fieldProps('admin-form-event', err('newFormEventId'), 'cursor-pointer')} value={newFormEventId} disabled={eventOptions.length === 0}
                onChange={(e) => { setNewFormEventId(e.target.value); clearFieldError('newFormEventId'); }}>
                {eventOptions.length === 0 ? <option value="">Belum ada acara di periode ini</option> : <>
                  <option value="">Pilih acara…</option>
                  {eventOptions.map((evt: any) => {
                    const existing = connectedFormFor(forms, evt.id);
                    return (
                      <option key={evt.id} value={evt.id}>
                        {evt.title} ({evt.startDate ? formatToIndonesianDate(evt.startDate.split('T')[0]) : (evt.date || 'tanpa tanggal')}){existing ? ` · terhubung ke “${existing.title}”` : ''}
                      </option>
                    );
                  })}
                </>}
              </select>
            </AdminField>
            {conflictForm && (
              <Notice tone="warning" title="Koneksi acara akan dialihkan">
                Acara ini sedang terhubung ke formulir <strong>“{conflictForm.title}”</strong>. Menyimpan formulir baru akan mengalihkan koneksi ke formulir ini;
                formulir lama kembali menjadi formulir mandiri tanpa menghapus data pendaftarnya.
              </Notice>
            )}
            <Switch checked={newFormIsLuckyDraw} onChange={setNewFormIsLuckyDraw} label="Undian doorprize"
              description={newFormIsLuckyDraw ? 'Halaman statistik acara memuat modul undian.' : 'Hanya statistik pendaftar; modul undian disembunyikan.'} />
            <AdminField id="admin-form-auto-checkin" label="Absen otomatis" hint={autoCheckInDescription(newFormAutoCheckIn)}>
              <select {...fieldProps('admin-form-auto-checkin', null, 'cursor-pointer')} value={newFormAutoCheckIn} onChange={(e) => setNewFormAutoCheckIn(e.target.value as AutoCheckInMode)}>
                {AUTO_CHECK_IN_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </AdminField>
          </>}
        </div>
      </div>
      <Button type="submit" variant="gold" className="self-end" icon={<Plus size={16} aria-hidden="true" />}>Terbitkan formulir</Button>
    </AdminFormBox>
  );
}

function FormList() {
  const {
    formCatFilter, formPage, formSearchQuery, formStatusFilter, formTenureFilter, forms, handleDeleteFormClick, onUpdateForm, setEditingItem, setFormCatFilter,
    setFormPage, setFormSearchQuery, setFormStatusFilter, setFormTenureFilter, showToast, submissions, tenures, events
  } = useAdminPortal();
  const shareOf = (f: any) => formShare(f, (events || []).find((e: any) => f.eventId && String(e.id) === String(f.eventId)));

  const filtered = forms.filter((f: any) => {
    const q = formSearchQuery.trim().toLowerCase();
    const matchesSearch = !q || [f.title, f.subtitle, f.category].some((v) => String(v || '').toLowerCase().includes(q));
    const fTenure = f.tenureId || f.tenure_id || (f.fields?.[0]?._tenureId) || '';
    const matchesTenure = formTenureFilter === 'all' || fTenure === formTenureFilter;
    const matchesCat = formCatFilter === 'all' || f.category === formCatFilter;
    const matchesStat = formStatusFilter === 'all' || (formStatusFilter === 'open' && Boolean(f.isOpen)) || (formStatusFilter === 'closed' && !f.isOpen);
    return matchesSearch && matchesTenure && matchesCat && matchesStat;
  });
  const totalPages = Math.ceil(filtered.length / PER_PAGE) || 1;
  const page = Math.min(Math.max(1, formPage), totalPages);
  const items = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  return (
    <div className="flex flex-col gap-4">
      <AdminListHeader title={`Daftar formulir (${filtered.length} dari ${forms.length})`}>
        <AdminSearch id="admin-form-search" label="Cari formulir" value={formSearchQuery} placeholder="Cari judul atau kategori"
          onChange={(v) => { setFormSearchQuery(v); setFormPage(1); }} />
        <AdminSelect id="admin-form-tenure-filter" label="Saring periode" value={formTenureFilter} onChange={(v) => { setFormTenureFilter(v); setFormPage(1); }}>
          <option value="all">Semua periode</option>
          {tenures.map((t: any) => <option key={t.id} value={t.id}>Periode {t.code || t.title}{t.isActive ? ' (aktif)' : ''}</option>)}
        </AdminSelect>
        <AdminSelect id="admin-form-cat-filter" label="Saring kategori" value={formCatFilter} onChange={(v) => { setFormCatFilter(v); setFormPage(1); }}>
          <option value="all">Semua kategori</option>
          {FORM_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </AdminSelect>
        <AdminSelect id="admin-form-status-filter" label="Saring status" value={formStatusFilter} onChange={(v) => { setFormStatusFilter(v); setFormPage(1); }}>
          <option value="all">Semua status</option>
          <option value="open">Dibuka</option>
          <option value="closed">Ditutup</option>
        </AdminSelect>
      </AdminListHeader>
      {filtered.length === 0 ? <AdminEmpty>Tidak ada formulir yang cocok dengan pencarian atau filter.</AdminEmpty> : (
        <AdminList label="Daftar formulir">
          {items.map((f: any) => {
            const subCount = submissions.filter((s: any) => s.formId === f.id).length;
            const formTenure = tenures.find((t: any) => t.id === f.tenureId);
            const uniqueCount = (f.fields || []).filter((fld: any) => fld.isUnique).length;
            const dl = getDeadlineStatus(f.deadline);
            const quotaFull = f.isLimited && subCount >= (f.maxQuota || 0);
            return (
              <AdminRow key={f.id} muted={!f.isOpen} actionsBelow actions={<>
                <RowAction icon={<Link2 size={14} aria-hidden="true" />} label={`Salin tautan formulir: ${f.title}`}
                  onClick={() => { navigator.clipboard?.writeText(formUrl(f)); showToast(`Link langsung formulir "${f.title}" berhasil disalin!`); }}>Salin tautan</RowAction>
                <RowAction icon={<MessageCircle size={14} aria-hidden="true" />} label={`Bagikan ke WhatsApp: ${f.title}`}
                  onWarm={() => prepareWaShareImage(shareOf(f))}
                  onClick={() => {
                    shareToWhatsApp(shareOf(f));
                  }}>WhatsApp</RowAction>
                {onUpdateForm && <>
                  <RowAction icon={f.isOpen ? <Lock size={14} aria-hidden="true" /> : <LockOpen size={14} aria-hidden="true" />}
                    label={`${f.isOpen ? 'Tutup' : 'Buka'} formulir: ${f.title}`}
                    onClick={() => onUpdateForm({ ...f, isOpen: !f.isOpen })}>{f.isOpen ? 'Tutup' : 'Buka'}</RowAction>
                  <RowAction icon={<Megaphone size={14} aria-hidden="true" />} label={`${f.showAnnouncement ? 'Sembunyikan pengumuman' : 'Umumkan hasil seleksi'}: ${f.title}`}
                    onClick={() => {
                      const nextShow = !f.showAnnouncement;
                      onUpdateForm({ ...f, showAnnouncement: nextShow });
                      showToast(nextShow ? `Papan pengumuman terpilih untuk "${f.title}" diaktifkan!` : `Papan pengumuman terpilih untuk "${f.title}" disembunyikan.`);
                    }}>{f.showAnnouncement ? 'Sembunyikan pengumuman' : 'Umumkan'}</RowAction>
                </>}
                <RowAction icon={<Edit2 size={14} aria-hidden="true" />} label={`Edit formulir: ${f.title}`}
                  onClick={() => setEditingItem({ type: 'form', item: { ...f } })}>Edit</RowAction>
                <RowAction danger icon={<Trash2 size={14} aria-hidden="true" />} label={`Hapus formulir: ${f.title}`} onClick={() => handleDeleteFormClick(f)}>Hapus</RowAction>
              </>}>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusChip tone={f.isOpen ? 'success' : 'neutral'}>{f.isOpen ? 'Dibuka' : 'Ditutup'}</StatusChip>
                  <StatusChip tone="navy">{f.category || 'Formulir'}</StatusChip>
                  {formTenure && <StatusChip tone="neutral">{formTenure.code || formTenure.title}</StatusChip>}
                  {dl.isExpired && <StatusChip tone="danger">Lewat tenggat</StatusChip>}
                  {!dl.isExpired && dl.isToday && <StatusChip tone="gold">Hari terakhir</StatusChip>}
                </div>
                <h4 className="m-0 mt-2 text-[1rem] font-extrabold leading-snug text-ink">{f.title}</h4>
                <p className="m-0 mt-1 text-[0.86rem] text-muted">
                  Tenggat {f.deadline ? formatDeadlineWib(f.deadline) : 'tanpa batas waktu'} · {f.fields?.length || 0} pertanyaan · <strong className="text-ink">{subCount} isian</strong>
                  {f.isLimited ? <> · kuota <strong className="text-ink">{subCount}/{f.maxQuota}</strong>{quotaFull ? ' (penuh)' : ''}</> : null}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <StatusChip tone={f.requiresTracking !== false ? 'gold' : 'neutral'}>{f.requiresTracking !== false ? 'Pelacakan status' : 'Formulir biasa'}</StatusChip>
                  <StatusChip tone={f.showAnnouncement ? 'success' : 'neutral'}>{f.showAnnouncement ? 'Pengumuman tampil' : 'Pengumuman tertutup'}</StatusChip>
                  {uniqueCount > 0 && <StatusChip tone="neutral">{uniqueCount} isian unik</StatusChip>}
                </div>
                {f.updatedAt && <p className="m-0 mt-2 text-[0.78rem] text-dim">{formatLastUpdatedWib(f.updatedAt)}</p>}
              </AdminRow>
            );
          })}
        </AdminList>
      )}
      <Pagination page={page} total={totalPages} count={filtered.length} perPage={PER_PAGE} noun="formulir" label="Halaman formulir" onChange={setFormPage} />
    </div>
  );
}
