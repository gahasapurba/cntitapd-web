import { CalendarDays, Download, Edit2, Eye, EyeOff, Filter, LayoutGrid, MapPin, Plus, Trash2, Users, Wallet } from 'lucide-react';
import EventCalendarView from '../../components/EventCalendarView';
import { formatLastUpdatedWib, formatWibEventRange, formatWibTimestamp, toDatetimeLocalValue } from '../../utils/dateUtils';
import { getUnifiedEventAttendees } from '../../utils/quotaUtils';
import { Button, Notice, Pagination, Segmented } from '../../ui';
import { useAdminPortal } from '../AdminPortalContext';
import {
  AdminEmpty, AdminField, AdminFormBox, AdminList, AdminListHeader, AdminPanel, AdminRow, AdminSearch, AdminSelect, RowAction, StatusChip, Switch, fieldProps
} from '../AdminUi';

export const EVENT_CATEGORIES = [
  'Program Budaya', 'Workshop & Sharing Session', 'Social & Engagement', 'Olahraga & Well-being',
  'Kompetisi & Inovasi', 'Apresiasi & Rekognisi', 'Townhall & Perayaan'
];
const EVENT_STATUSES = [
  { value: 'Upcoming', label: 'Akan datang' },
  { value: 'Ongoing', label: 'Sedang berjalan' },
  { value: 'Completed', label: 'Selesai' }
];
const statusLabel = (s: string) => EVENT_STATUSES.find((x) => x.value === s)?.label || s || '—';
const EVENTS_PER_PAGE = 8;
const RSVPS_PER_PAGE = 10;
const isHex = (c: any) => typeof c === 'string' && /^#[0-9a-f]{3,8}$/i.test(c);

function downloadCsv(header: string[], rows: any[][], filename: string) {
  const escapeCsv = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const csv = '﻿' + [header.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function EventsTab() {
  const ctx = useAdminPortal();
  if (ctx.activeTab !== 'events') return null;
  return (
    <div className="flex flex-col gap-6">
      <EventsPanel />
      <RsvpPanel />
    </div>
  );
}

function EventForm() {
  const {
    activeTenure, clearFieldError, divisions, eventCategory, eventDesc, eventDivId, eventEndDate, eventIsLimited, eventIsPublic, eventKpi, eventLocation,
    eventMaxQuota, eventRab, eventStartDate, eventStatus, eventTarget, eventTenureId, eventTitle, formErrors, handleCreateEvent, setEventCategory, setEventDesc,
    setEventDivId, setEventEndDate, setEventIsLimited, setEventIsPublic, setEventKpi, setEventLocation, setEventMaxQuota, setEventRab, setEventStartDate, setEventTarget,
    setEventStatus, setEventTenureId, setEventTitle, setFormErrors, tenures
  } = useAdminPortal();
  const err = (k: string) => formErrors?.[k] || null;
  const tenureId = eventTenureId || activeTenure?.id || '';
  const divs = divisions.filter((d: any) => d.tenureId === tenureId);

  const onStart = (val: string) => {
    setEventStartDate(val);
    const s = toDatetimeLocalValue(val); const e = toDatetimeLocalValue(eventEndDate);
    if (s && e && s > e) setFormErrors((prev: any) => ({ ...prev, eventStartDate: 'Tanggal & Jam Mulai tidak boleh melebihi Tanggal & Jam Berakhir' }));
    else { clearFieldError('eventStartDate'); clearFieldError('eventEndDate'); }
  };
  const onEnd = (val: string) => {
    setEventEndDate(val);
    const s = toDatetimeLocalValue(eventStartDate); const e = toDatetimeLocalValue(val);
    if (s && e && e < s) setFormErrors((prev: any) => ({ ...prev, eventEndDate: 'Tanggal & Jam Berakhir tidak boleh kurang dari Tanggal & Jam Mulai' }));
    else { clearFieldError('eventEndDate'); clearFieldError('eventStartDate'); }
  };

  return (
    <AdminFormBox title="Tambah acara" onSubmit={handleCreateEvent}>
      <AdminField id="admin-evt-title" label="Nama acara" required error={err('eventTitle')}>
        <input {...fieldProps('admin-evt-title', err('eventTitle'))} type="text" value={eventTitle} placeholder="Mis. APD E-Sports Championship"
          onChange={(e) => { setEventTitle(e.target.value); clearFieldError('eventTitle'); }} />
      </AdminField>
      <div className="grid gap-4 md:grid-cols-2">
        <AdminField id="admin-evt-tenure" label="Periode kepengurusan" required>
          <select {...fieldProps('admin-evt-tenure', null, 'cursor-pointer')} value={tenureId}
            onChange={(e) => { setEventTenureId(e.target.value); setEventDivId(''); clearFieldError('eventDivId'); }}>
            {tenures.map((t: any) => <option key={t.id} value={t.id}>{t.title || t.code} ({t.code})</option>)}
          </select>
        </AdminField>
        <AdminField id="admin-evt-div" label="Divisi penyelenggara" required error={err('eventDivId')}>
          <select {...fieldProps('admin-evt-div', err('eventDivId'), 'cursor-pointer')} value={eventDivId} disabled={divs.length === 0}
            onChange={(e) => { setEventDivId(e.target.value); clearFieldError('eventDivId'); }}>
            {divs.length === 0 ? <option value="">Belum ada divisi di periode ini</option> : <>
              <option value="">Pilih divisi…</option>
              {divs.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </>}
          </select>
        </AdminField>
        <AdminField id="admin-evt-start" label="Mulai (WIB)" required error={err('eventStartDate')}>
          <input {...fieldProps('admin-evt-start', err('eventStartDate'))} type="datetime-local" value={toDatetimeLocalValue(eventStartDate)}
            max={eventEndDate ? toDatetimeLocalValue(eventEndDate) : undefined} onChange={(e) => onStart(e.target.value)} />
        </AdminField>
        <AdminField id="admin-evt-end" label="Berakhir (WIB)" required error={err('eventEndDate')}>
          <input {...fieldProps('admin-evt-end', err('eventEndDate'))} type="datetime-local" value={toDatetimeLocalValue(eventEndDate)}
            min={eventStartDate ? toDatetimeLocalValue(eventStartDate) : undefined} onChange={(e) => onEnd(e.target.value)} />
        </AdminField>
        <AdminField id="admin-evt-location" label="Lokasi">
          <input {...fieldProps('admin-evt-location')} type="text" value={eventLocation} placeholder="Mis. Plaza Mandiri Lt. 3 / Online"
            onChange={(e) => setEventLocation(e.target.value)} />
        </AdminField>
        <AdminField id="admin-evt-kpi" label="Sasaran peserta">
          <input {...fieldProps('admin-evt-kpi')} type="text" value={eventKpi} placeholder="Mis. Seluruh pegawai IT APD" onChange={(e) => setEventKpi(e.target.value)} />
        </AdminField>
        <AdminField id="admin-evt-target" label="Target jumlah hadir (orang)" hint="Opsional; tampil di statistik acara">
          <input {...fieldProps('admin-evt-target')} type="number" min="1" inputMode="numeric" value={eventTarget} placeholder="Mis. 150" onChange={(e) => setEventTarget(e.target.value)} />
        </AdminField>
        <AdminField id="admin-evt-rab" label="Estimasi RAB (Rp)" required error={err('eventRab')} hint="Angka saja, tanpa titik">
          <input {...fieldProps('admin-evt-rab', err('eventRab'))} type="number" min="0" inputMode="numeric" value={eventRab} placeholder="Mis. 15000000"
            onChange={(e) => { setEventRab(e.target.value); clearFieldError('eventRab'); }} />
        </AdminField>
        <AdminField id="admin-evt-category" label="Kategori" required error={err('eventCategory')}>
          <select {...fieldProps('admin-evt-category', err('eventCategory'), 'cursor-pointer')} value={eventCategory}
            onChange={(e) => { setEventCategory(e.target.value); clearFieldError('eventCategory'); }}>
            <option value="">Pilih kategori…</option>
            {EVENT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </AdminField>
        <AdminField id="admin-evt-status" label="Status pelaksanaan">
          <select {...fieldProps('admin-evt-status', null, 'cursor-pointer')} value={eventStatus} onChange={(e) => setEventStatus(e.target.value)}>
            {EVENT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </AdminField>
      </div>
      {divs.length === 0 && <Notice tone="warning" title="Divisi masih kosong">Buat divisi untuk periode ini terlebih dahulu di tab <strong>Divisi</strong>.</Notice>}

      <div className="grid gap-3 md:grid-cols-2">
        <div className="flex flex-col gap-3">
          <Switch checked={eventIsLimited} onChange={setEventIsLimited} label="Batasi kuota RSVP"
            description="RSVP ditutup otomatis saat jumlah pendaftar mencapai batas." />
          {eventIsLimited && (
            <AdminField id="admin-evt-quota" label="Kuota maksimal (orang)" required error={err('eventMaxQuota')}>
              <input {...fieldProps('admin-evt-quota', err('eventMaxQuota'))} type="number" min="1" inputMode="numeric" value={eventMaxQuota} placeholder="Mis. 100"
                onChange={(e) => { setEventMaxQuota(e.target.value); clearFieldError('eventMaxQuota'); }} />
            </AdminField>
          )}
        </div>
        <Switch checked={eventIsPublic} onChange={setEventIsPublic} label={eventIsPublic ? 'Tampil di situs publik' : 'Draf (hanya admin)'}
          description="Bawaan draf, agar acara tidak langsung muncul sebelum siap." />
      </div>

      <AdminField id="admin-evt-desc" label="Deskripsi" required error={err('eventDesc')}>
        <textarea {...fieldProps('admin-evt-desc', err('eventDesc'), 'resize-y leading-relaxed')} rows={3} value={eventDesc}
          placeholder="Tujuan dan gambaran pelaksanaan acara" onChange={(e) => { setEventDesc(e.target.value); clearFieldError('eventDesc'); }} />
      </AdminField>
      <Button type="submit" variant="gold" className="self-end" icon={<Plus size={16} aria-hidden="true" />}>Simpan acara</Button>
    </AdminFormBox>
  );
}

function EventsPanel() {
  const {
    activeTenure, adminEventPage, adminEventViewMode, divisions, eventCatFilter, eventDivFilter, eventPublicFilter, eventSearchQuery, eventStatusFilter,
    eventTenureFilter, events, forms, handleDeleteEventClick, onDeleteEvent, onUpdateEvent, registrationCounts, setAdminEventPage, setAdminEventViewMode,
    setAdminRsvpPage, setEditingItem, setEventCatFilter, setEventDivFilter, setEventPublicFilter, setEventSearchQuery, setEventStatusFilter,
    setEventTenureFilter, setRsvpEventFilter, showToast, tenures, theme
  } = useAdminPortal();

  const tenureOf = (evt: any) => evt.tenureId || divisions.find((d: any) => d.id === evt.divisionId)?.tenureId;
  const filtered = events.filter((evt: any) => {
    const q = eventSearchQuery.trim().toLowerCase();
    const matchesSearch = !q || [evt.title, evt.location, evt.description, evt.category || evt.badge].some((v) => String(v || '').toLowerCase().includes(q));
    const matchesTenure = eventTenureFilter === 'all' || tenureOf(evt) === eventTenureFilter;
    const matchesCat = eventCatFilter === 'all' || (evt.category || evt.badge) === eventCatFilter;
    const matchesDiv = eventDivFilter === 'all' || evt.divisionId === eventDivFilter;
    const matchesStat = eventStatusFilter === 'all' || evt.status === eventStatusFilter;
    const matchesPublic = eventPublicFilter === 'all' || (eventPublicFilter === 'public' && evt.isPublic === true) || (eventPublicFilter === 'draft' && !evt.isPublic);
    return matchesSearch && matchesTenure && matchesCat && matchesDiv && matchesStat && matchesPublic;
  });
  const totalPages = Math.ceil(filtered.length / EVENTS_PER_PAGE) || 1;
  const page = Math.min(Math.max(1, adminEventPage), totalPages);
  const items = filtered.slice((page - 1) * EVENTS_PER_PAGE, page * EVENTS_PER_PAGE);
  const publicCount = events.filter((e: any) => e.isPublic === true).length;

  return (
    <AdminPanel id="admin-events" title={`Acara (${events.length})`}
      description="Setiap acara punya waktu mulai dan berakhir agar tampil rapi di kalender bulanan. Acara baru tersimpan sebagai draf sampai diterbitkan.">
      <EventForm />

      <div className="flex flex-col gap-4">
        <AdminListHeader title={`Daftar acara (${filtered.length} dari ${events.length})`}>
          <Segmented label="Tampilan daftar acara" options={[
            { key: 'list', label: <><LayoutGrid size={15} aria-hidden="true" /> Daftar</>, active: adminEventViewMode !== 'calendar', onClick: () => setAdminEventViewMode('list') },
            { key: 'calendar', label: <><CalendarDays size={15} aria-hidden="true" /> Kalender</>, active: adminEventViewMode === 'calendar', onClick: () => setAdminEventViewMode('calendar') }
          ]} />
        </AdminListHeader>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <AdminSearch id="admin-evt-search" label="Cari acara" value={eventSearchQuery} placeholder="Cari nama atau lokasi"
            onChange={(v) => { setEventSearchQuery(v); setAdminEventPage(1); }} />
          <AdminSelect id="admin-evt-public-filter" label="Saring publikasi" value={eventPublicFilter} onChange={(v) => { setEventPublicFilter(v); setAdminEventPage(1); }}>
            <option value="all">Semua publikasi</option>
            <option value="public">Tampil di publik ({publicCount})</option>
            <option value="draft">Draf ({events.length - publicCount})</option>
          </AdminSelect>
          <AdminSelect id="admin-evt-tenure-filter" label="Saring periode" value={eventTenureFilter}
            onChange={(v) => { setEventTenureFilter(v); setEventDivFilter('all'); setAdminEventPage(1); setAdminRsvpPage(1); }}>
            <option value="all">Semua periode</option>
            {tenures.map((t: any) => <option key={t.id} value={t.id}>Periode {t.code || t.title}</option>)}
          </AdminSelect>
          <AdminSelect id="admin-evt-cat-filter" label="Saring kategori" value={eventCatFilter} onChange={(v) => { setEventCatFilter(v); setAdminEventPage(1); }}>
            <option value="all">Semua kategori</option>
            {EVENT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </AdminSelect>
          <AdminSelect id="admin-evt-div-filter" label="Saring divisi" value={eventDivFilter} onChange={(v) => { setEventDivFilter(v); setAdminEventPage(1); }}>
            <option value="all">Semua divisi</option>
            {(eventTenureFilter === 'all' ? divisions : divisions.filter((d: any) => d.tenureId === eventTenureFilter)).map((d: any) => {
              const t = tenures.find((x: any) => x.id === d.tenureId);
              return <option key={d.id} value={d.id}>{d.name}{t ? ` (${t.code || t.title})` : ''}</option>;
            })}
          </AdminSelect>
          <AdminSelect id="admin-evt-status-filter" label="Saring status" value={eventStatusFilter} onChange={(v) => { setEventStatusFilter(v); setAdminEventPage(1); }}>
            <option value="all">Semua status</option>
            {EVENT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </AdminSelect>
        </div>

        {adminEventViewMode === 'calendar' ? (
          <EventCalendarView events={filtered} divisions={divisions} forms={forms} registrationCounts={registrationCounts} theme={theme}
            activeTenure={eventTenureFilter !== 'all' ? tenures.find((t: any) => t.id === eventTenureFilter) : activeTenure}
            onSelectEvent={(evt: any) => setEditingItem({ type: 'event', item: { ...evt } })}
            onEditEvent={(evt: any) => setEditingItem({ type: 'event', item: { ...evt } })} isAdmin />
        ) : filtered.length === 0 ? <AdminEmpty>Tidak ada acara yang cocok dengan pencarian atau filter.</AdminEmpty> : (
          <>
            <AdminList label="Daftar acara">
              {items.map((evt: any) => {
                const divObj = divisions.find((d: any) => d.id === evt.divisionId);
                const attendee = getUnifiedEventAttendees(evt, forms, registrationCounts);
                const isPublic = evt.isPublic === true;
                const limited = evt.isLimited && Number(evt.maxQuota) > 0;
                return (
                  <AdminRow key={evt.id} muted={!isPublic} actions={<>
                    {onUpdateEvent && (
                      <RowAction icon={isPublic ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                        label={`${isPublic ? 'Jadikan draf' : 'Terbitkan'}: ${evt.title}`}
                        onClick={() => {
                          onUpdateEvent({ ...evt, isPublic: !evt.isPublic });
                          showToast(`Status "${evt.title}" diubah menjadi ${!evt.isPublic ? 'Publik' : 'Draft / Privat'}`);
                        }}>{isPublic ? 'Jadikan draf' : 'Terbitkan'}</RowAction>
                    )}
                    <RowAction icon={<Edit2 size={14} aria-hidden="true" />} label={`Edit acara: ${evt.title}`}
                      onClick={() => setEditingItem({ type: 'event', item: { ...evt } })}>Edit</RowAction>
                    {onDeleteEvent && (
                      <RowAction danger icon={<Trash2 size={14} aria-hidden="true" />} label={`Hapus acara: ${evt.title}`}
                        onClick={() => handleDeleteEventClick(evt)}>Hapus</RowAction>
                    )}
                  </>}>
                    <div className="flex flex-wrap items-center gap-2">
                      {isHex(divObj?.color) && <span aria-hidden="true" className="size-3 shrink-0 rounded-full" style={{ background: divObj.color }} />}
                      <span className="text-[0.8rem] font-bold uppercase tracking-wide text-muted">{evt.divisionName || divObj?.name || 'Tanpa divisi'}</span>
                      <StatusChip tone={isPublic ? 'success' : 'gold'}>{isPublic ? 'Publik' : 'Draf'}</StatusChip>
                      <StatusChip tone="navy">{statusLabel(evt.status)}</StatusChip>
                      {(evt.category || evt.badge) && <StatusChip tone="neutral">{evt.category || evt.badge}</StatusChip>}
                    </div>
                    <h4 className="m-0 mt-2 text-[1rem] font-extrabold leading-snug text-ink">{evt.title}</h4>
                    <p className="m-0 mt-1 inline-flex items-center gap-1.5 text-[0.88rem] font-semibold text-ink">
                      <CalendarDays size={15} className="shrink-0 text-muted" aria-hidden="true" /> {formatWibEventRange(evt.startDate, evt.endDate, evt.date)}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-[0.86rem] text-muted">
                      {evt.location && <span className="inline-flex items-center gap-1.5"><MapPin size={14} aria-hidden="true" /> {evt.location}</span>}
                      <span className="inline-flex items-center gap-1.5"><Wallet size={14} aria-hidden="true" /> Rp {Number(evt.totalRab || 0).toLocaleString('id-ID')}</span>
                      <span className={`inline-flex items-center gap-1.5 ${attendee.isFull ? 'font-bold text-ink' : ''}`}>
                        <Users size={14} aria-hidden="true" />
                        {attendee.isConnected ? 'Pendaftar' : 'RSVP'}: {attendee.count}{limited ? ` / ${evt.maxQuota}${attendee.isFull ? ' · penuh' : ''}` : ' · tanpa batas'}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <button type="button" className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-[0.84rem] font-bold text-navy-ink hover:underline"
                        onClick={() => {
                          setRsvpEventFilter(evt.id);
                          setAdminRsvpPage(1);
                          showToast(`Filter RSVP disetel ke "${evt.title}"`);
                          document.getElementById('admin-rsvps')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}>
                        <Filter size={14} aria-hidden="true" /> Lihat RSVP acara ini
                      </button>
                      {evt.updatedAt && <span className="text-[0.78rem] text-dim">{formatLastUpdatedWib(evt.updatedAt)}</span>}
                    </div>
                  </AdminRow>
                );
              })}
            </AdminList>
            <Pagination page={page} total={totalPages} count={filtered.length} perPage={EVENTS_PER_PAGE} noun="acara" label="Halaman acara" onChange={setAdminEventPage} />
          </>
        )}
      </div>
    </AdminPanel>
  );
}

function RsvpPanel() {
  const {
    adminRsvpPage, departments, divisions, eventRsvps, eventTenureFilter, events, onDeleteEventRsvp, rsvpEventFilter, rsvpModeFilter, rsvpSearchQuery,
    setAdminRsvpPage, setDeleteConfirm, setRsvpEventFilter, setRsvpModeFilter, setRsvpSearchQuery, showToast, tenures
  } = useAdminPortal();

  const tenureObj = eventTenureFilter !== 'all' ? tenures.find((t: any) => t.id === eventTenureFilter) : null;
  const tenureOf = (evt: any) => evt.tenureId || divisions.find((d: any) => d.id === evt.divisionId)?.tenureId || '';
  const availableEvents = events.filter((e: any) => eventTenureFilter === 'all' || tenureOf(e) === eventTenureFilter);
  const deptNameOf = (r: any) => {
    const d = departments.find((x: any) => x.id === r.departmentId || x.id === r.department || (x.name && x.name === r.department));
    return d ? d.name : (r.department || r.squadUnit || '-');
  };
  const eventTitleOf = (r: any) => events.find((e: any) => e.id === r.eventId)?.title || r.eventTitle || 'Kegiatan';

  const filtered = eventRsvps.filter((rsvp: any) => {
    const evt = events.find((e: any) => e.id === rsvp.eventId);
    if (eventTenureFilter !== 'all' && (!evt || tenureOf(evt) !== eventTenureFilter)) return false;
    if (rsvpEventFilter !== 'all' && rsvp.eventId !== rsvpEventFilter) return false;
    if (rsvpModeFilter !== 'all') {
      const mode = String(rsvp.attendanceMode || '').toLowerCase();
      if (rsvpModeFilter === 'onsite' && !mode.includes('onsite')) return false;
      if (rsvpModeFilter === 'online' && !mode.includes('online')) return false;
    }
    if (rsvpSearchQuery.trim()) {
      const q = rsvpSearchQuery.toLowerCase();
      const hay = [rsvp.attendeeName, rsvp.notes, evt?.title || rsvp.eventTitle, deptNameOf(rsvp)].map((v) => String(v || '').toLowerCase());
      if (!hay.some((v) => v.includes(q))) return false;
    }
    return true;
  });
  const totalPages = Math.ceil(filtered.length / RSVPS_PER_PAGE) || 1;
  const page = Math.min(Math.max(1, adminRsvpPage), totalPages);
  const items = filtered.slice((page - 1) * RSVPS_PER_PAGE, page * RSVPS_PER_PAGE);
  const filtering = Boolean(rsvpSearchQuery || rsvpEventFilter !== 'all' || rsvpModeFilter !== 'all');

  const exportCsv = () => {
    downloadCsv(
      ['ID RSVP', 'ID Event', 'Nama Kegiatan', 'Nama Peserta', 'Departemen', 'Mode Kehadiran', 'Catatan', 'Waktu Konfirmasi'],
      filtered.map((r: any) => [r.id, r.eventId, eventTitleOf(r), r.attendeeName, deptNameOf(r), r.attendanceMode, r.notes || '',
        formatWibTimestamp(r.createdAt || r.submittedAt).exact || r.submittedAt || r.createdAt || '']),
      `daftar_hadir_rsvp_cnt_it_apd_${Date.now()}.csv`
    );
    showToast(`Berhasil mengunduh ${filtered.length} data RSVP ke CSV!`);
  };

  return (
    <AdminPanel id="admin-rsvps"
      title={`Daftar hadir RSVP (${filtered.length}${eventTenureFilter !== 'all' || filtering ? ` dari ${eventRsvps.length}` : ''})`}
      description={`Konfirmasi kehadiran dari formulir RSVP cepat di kartu acara${tenureObj ? `, periode ${tenureObj.code || tenureObj.title}` : ''}.`}
      actions={filtered.length > 0 && <Button size="sm" variant="secondary" onClick={exportCsv} icon={<Download size={15} aria-hidden="true" />}>Ekspor CSV ({filtered.length})</Button>}>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <AdminSearch id="admin-rsvp-search" label="Cari RSVP" value={rsvpSearchQuery} placeholder="Cari peserta, catatan, departemen"
          onChange={(v) => { setRsvpSearchQuery(v); setAdminRsvpPage(1); }} />
        <AdminSelect id="admin-rsvp-event-filter" label="Saring acara" value={rsvpEventFilter} onChange={(v) => { setRsvpEventFilter(v); setAdminRsvpPage(1); }}>
          <option value="all">Semua acara ({availableEvents.length})</option>
          {availableEvents.map((ev: any) => <option key={ev.id} value={ev.id}>{ev.title}</option>)}
        </AdminSelect>
        <AdminSelect id="admin-rsvp-mode-filter" label="Saring mode hadir" value={rsvpModeFilter} onChange={(v) => { setRsvpModeFilter(v); setAdminRsvpPage(1); }}>
          <option value="all">Semua mode hadir</option>
          <option value="onsite">Hadir di lokasi</option>
          <option value="online">Hadir daring</option>
        </AdminSelect>
        {filtering && (
          <Button size="sm" variant="ghost" onClick={() => { setRsvpSearchQuery(''); setRsvpEventFilter('all'); setRsvpModeFilter('all'); setAdminRsvpPage(1); }}>Atur ulang filter</Button>
        )}
      </div>
      {filtered.length === 0 ? (
        <AdminEmpty>
          {eventTenureFilter !== 'all'
            ? `Belum ada konfirmasi RSVP pada acara di periode ${tenureObj?.code || tenureObj?.title || 'terpilih'}.`
            : filtering ? 'Tidak ada RSVP yang cocok dengan pencarian atau filter.' : 'Belum ada konfirmasi RSVP pada acara.'}
        </AdminEmpty>
      ) : (
        <>
          <AdminList label="Daftar RSVP">
            {items.map((rsvp: any) => {
              const dept = deptNameOf(rsvp);
              return (
                <AdminRow key={rsvp.id} actions={onDeleteEventRsvp && (
                  <RowAction danger icon={<Trash2 size={14} aria-hidden="true" />} label={`Hapus RSVP: ${rsvp.attendeeName}`}
                    onClick={() => setDeleteConfirm({ type: 'event_rsvp', id: rsvp.id, name: `Data RSVP "${rsvp.attendeeName}" (${dept})` })}>Hapus</RowAction>
                )}>
                  <p className="m-0 truncate text-[0.8rem] font-bold text-navy-ink">{eventTitleOf(rsvp)}</p>
                  <h4 className="m-0 mt-0.5 text-[0.96rem] font-extrabold text-ink">{rsvp.attendeeName} <span className="font-semibold text-muted">· {dept}</span></h4>
                  <p className="m-0 mt-1 text-[0.84rem] text-muted">
                    {[rsvp.attendanceMode, rsvp.notes ? `“${rsvp.notes}”` : '', formatWibTimestamp(rsvp.submittedAt || rsvp.createdAt).exact || rsvp.submittedAt].filter(Boolean).join(' · ')}
                  </p>
                </AdminRow>
              );
            })}
          </AdminList>
          <Pagination page={page} total={totalPages} count={filtered.length} perPage={RSVPS_PER_PAGE} noun="RSVP" label="Halaman RSVP" onChange={setAdminRsvpPage} />
        </>
      )}
    </AdminPanel>
  );
}
