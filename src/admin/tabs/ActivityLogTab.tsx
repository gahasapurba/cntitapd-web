import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Download, History, RefreshCw } from 'lucide-react';
import { fetchActivityDetail, fetchActivityLog, type ActivityDetail, type ActivityEntry } from '../../lib/supabase';
import { Button, Notice, type ChipTone } from '../../ui';
import { useAdminPortal } from '../AdminPortalContext';
import { AdminEmpty, AdminListHeader, AdminPanel, AdminSearch, AdminSelect, StatusChip } from '../AdminUi';
import { ACTION_LABELS, ACTIVITY_RANGES, TABLE_LABELS, detailRows, fieldLabel, filterActivity, formatLogValue, groupByWibDay, rangeStart } from '../activity/activityLog';

const PAGE = 500;
const ACTION_TONE: Record<ActivityEntry['action'], ChipTone> = { insert: 'success', update: 'navy', delete: 'danger', generate: 'gold' };
const dayLabel = (day: string) => new Date(`${day}T12:00:00+07:00`).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });
const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).replace('.', ':');

/** Before/after values of one entry, loaded when the row is expanded. */
function EntryDetail({ entry }: { entry: ActivityEntry }) {
  const [detail, setDetail] = useState<ActivityDetail | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    fetchActivityDetail(entry.id).then((d) => { if (alive) setDetail(d); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [entry.id]);
  if (failed) return <p role="alert" className="m-0 text-[0.84rem] text-danger">Rincian perubahan gagal dimuat.</p>;
  if (!detail) return <p className="m-0 text-[0.84rem] text-muted">Memuat rincian…</p>;
  if (!detail.oldData && !detail.newData) {
    return <p className="m-0 text-[0.84rem] text-muted">{entry.action === 'generate'
      ? 'Isian kartu tidak tersedia: catatan ini dibuat sebelum log menyimpan isian kartu (9 Des 2026).'
      : 'Nilai tidak tersedia: catatan ini dibuat sebelum log menyimpan nilai (8 Des 2026).'}</p>;
  }
  const rows = detailRows(entry, detail);
  if (!rows.length) return <p className="m-0 text-[0.84rem] text-muted">Tidak ada kolom berisi.</p>;
  const beforeLabel = entry.action === 'update' ? 'Sebelum' : 'Data yang dihapus';
  const afterLabel = entry.action === 'update' ? 'Sesudah' : entry.action === 'generate' ? 'Isian kartu' : 'Data baru';
  const showBefore = entry.action === 'update' || entry.action === 'delete';
  const showAfter = entry.action !== 'delete';
  return (
    <div>
      {/* Phones: stacked (three table columns would split words at 390px) */}
      <dl className="m-0 text-[0.82rem] sm:hidden" data-activity-detail-stacked>
        {rows.map((r) => (
          <div key={r.column} className="border-t border-line py-2 first:border-t-0 first:pt-0">
            <dt className="font-semibold text-muted">{fieldLabel(r.column)}</dt>
            <dd className="m-0 mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1">
              {showBefore && <><span className="text-[0.72rem] font-bold uppercase tracking-[0.06em] text-muted">{beforeLabel}</span><span className="[overflow-wrap:anywhere] text-ink">{formatLogValue(r.before)}</span></>}
              {showAfter && <><span className="text-[0.72rem] font-bold uppercase tracking-[0.06em] text-muted">{afterLabel}</span><span className="[overflow-wrap:anywhere] text-ink">{formatLogValue(r.after)}</span></>}
            </dd>
          </div>
        ))}
      </dl>
      <table className="hidden w-full border-collapse text-[0.82rem] sm:table">
        <caption className="sr-only">{entry.action === 'generate' ? 'Isian kartu' : 'Rincian perubahan'} {TABLE_LABELS[entry.table] || entry.table} {entry.label}</caption>
        <thead>
          <tr className="text-left text-[0.72rem] uppercase tracking-[0.06em] text-muted">
            <th scope="col" className="w-40 pb-1.5 pr-3 font-bold">Kolom</th>
            {showBefore && <th scope="col" className="pb-1.5 pr-3 font-bold">{beforeLabel}</th>}
            {showAfter && <th scope="col" className="pb-1.5 font-bold">{afterLabel}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.column} className="border-t border-line align-top">
              <th scope="row" className="py-1.5 pr-3 text-left font-semibold text-muted">{fieldLabel(r.column)}</th>
              {showBefore && <td className="[overflow-wrap:anywhere] py-1.5 pr-3 text-ink">{formatLogValue(r.before)}</td>}
              {showAfter && <td className="[overflow-wrap:anywhere] py-1.5 text-ink">{formatLogValue(r.after)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Who changed what and when (super admins only). Entries are written by database triggers. */
export default function ActivityLogTab() {
  const { activeTab, isSuperAdmin, showToast } = useAdminPortal();
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [error, setError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [table, setTable] = useState('all');
  const [action, setAction] = useState('all');
  const [actor, setActor] = useState('all');
  const [query, setQuery] = useState('');
  const [days, setDays] = useState(30);
  const [expanded, setExpanded] = useState<number | null>(null);
  const open = activeTab === 'activity' && isSuperAdmin;

  const load = useCallback(async (offset: number) => {
    setState('loading');
    setError('');
    try {
      const rows = await fetchActivityLog(offset, PAGE, rangeStart(days));
      setEntries((prev) => (offset === 0 ? rows : [...prev, ...rows.filter((r) => !prev.some((p) => p.id === r.id))]));
      setHasMore(rows.length === PAGE);
      setState('idle');
    } catch (err) {
      setError((err as Error).message);
      setState('error');
    }
  }, [days]);
  useEffect(() => { if (open) load(0); }, [open, load]);

  const actors = useMemo(() => [...new Set(entries.map((e) => e.actorEmail).filter(Boolean))].sort(), [entries]);
  const filtered = useMemo(() => filterActivity(entries, { table, action, actor, query }), [entries, table, action, actor, query]);
  const groups = useMemo(() => groupByWibDay(filtered), [filtered]);
  if (!open) return null;

  const exportCsv = () => {
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [['Waktu (WIB)', 'Admin', 'Aksi', 'Bagian', 'Data', 'ID', 'Kolom diubah'].map(q).join(','),
      ...filtered.map((e) => [new Date(e.createdAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }), e.actorEmail, ACTION_LABELS[e.action], TABLE_LABELS[e.table] || e.table, e.label, e.rowId, e.changedFields.map(fieldLabel).join('; ')].map(q).join(','))];
    const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `log-aktivitas-admin-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Berhasil mengunduh ${filtered.length} catatan aktivitas.`);
  };

  return (
    <AdminPanel id="admin-activity" title="Log aktivitas"
      description="Catatan otomatis setiap perubahan data oleh admin: siapa, kapan, bagian apa, serta nilai sebelum dan sesudahnya (buka rincian di tiap catatan). Log tidak bisa diubah atau dihapus dan disimpan selama satu tahun."
      actions={<div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => load(0)} loading={state === 'loading'} icon={<RefreshCw size={15} aria-hidden="true" />}>Muat ulang</Button>
        <Button size="sm" variant="secondary" onClick={exportCsv} disabled={!filtered.length} icon={<Download size={15} aria-hidden="true" />}>Ekspor CSV</Button>
      </div>}>
      <AdminListHeader title={<span id="admin-activity-list" className="inline-flex items-center gap-2"><History size={17} aria-hidden="true" /> {filtered.length} dari {entries.length} catatan</span>}>
        <AdminSearch id="admin-activity-search" label="Cari di log aktivitas" value={query} placeholder="Cari data, ID, atau admin" onChange={setQuery} />
        <AdminSelect id="admin-activity-range" label="Rentang waktu" value={String(days)} onChange={(v) => { setDays(Number(v)); setExpanded(null); }}>
          {ACTIVITY_RANGES.map((r) => <option key={r.days} value={r.days}>{r.label}</option>)}
        </AdminSelect>
        <AdminSelect id="admin-activity-table" label="Saring bagian" value={table} onChange={setTable}>
          <option value="all">Semua bagian</option>
          {Object.entries(TABLE_LABELS).sort((a, b) => a[1].localeCompare(b[1], 'id')).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </AdminSelect>
        <AdminSelect id="admin-activity-action" label="Saring aksi" value={action} onChange={setAction}>
          <option value="all">Semua aksi</option>
          {Object.entries(ACTION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </AdminSelect>
        <AdminSelect id="admin-activity-actor" label="Saring admin" value={actor} onChange={setActor}>
          <option value="all">Semua admin</option>
          {actors.map((a) => <option key={a} value={a}>{a}</option>)}
        </AdminSelect>
      </AdminListHeader>

      {state === 'error' && <Notice tone="danger" title="Log aktivitas belum bisa dimuat"><span role="alert">{error}</span></Notice>}
      {state !== 'error' && groups.length === 0 && (
        <AdminEmpty>{state === 'loading' ? 'Memuat log aktivitas…' : entries.length ? 'Tidak ada catatan yang cocok dengan pencarian atau filter.' : 'Belum ada aktivitas admin yang tercatat. Perubahan berikutnya akan muncul di sini.'}</AdminEmpty>
      )}
      {groups.map((g) => (
        <section key={g.day} aria-label={dayLabel(g.day)} className="flex flex-col gap-2">
          <h3 className="m-0 text-[0.82rem] font-bold uppercase tracking-[0.06em] text-muted">{dayLabel(g.day)}</h3>
          <ol className="m-0 flex list-none flex-col divide-y divide-line rounded-2xl border border-line p-0">
            {g.items.map((e) => (
              <li key={e.id} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 px-4 py-3 sm:grid-cols-[3.5rem_5.5rem_minmax(0,1fr)]">
                <time dateTime={e.createdAt} className="pt-0.5 text-[0.86rem] font-bold tabular-nums text-ink">{timeLabel(e.createdAt)}</time>
                <span className="sm:pt-0.5"><StatusChip tone={ACTION_TONE[e.action]}>{ACTION_LABELS[e.action]}</StatusChip></span>
                <div className="col-span-2 min-w-0 sm:col-span-1">
                  <p className="m-0 text-[0.92rem] text-ink">
                    <strong>{TABLE_LABELS[e.table] || e.table}</strong>{e.label ? <> · <span className="break-words">{e.label}</span></> : null}
                  </p>
                  <p className="m-0 mt-0.5 text-[0.8rem] text-muted">
                    oleh {e.actorEmail || 'akun tanpa profil'}
                    {e.changedFields.length > 0 && <> · mengubah {e.changedFields.map(fieldLabel).join(', ')}</>}
                  </p>
                  <button type="button" aria-expanded={expanded === e.id} aria-controls={`admin-activity-detail-${e.id}`}
                    onClick={() => setExpanded(expanded === e.id ? null : e.id)}
                    className="mt-1 inline-flex cursor-pointer items-center gap-1 rounded-md border-0 bg-transparent p-0 [font:inherit] text-[0.8rem] font-bold text-navy-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy">
                    {expanded === e.id ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
                    {expanded === e.id ? 'Tutup rincian' : 'Lihat rincian'}
                  </button>
                  {expanded === e.id && <div id={`admin-activity-detail-${e.id}`} className="mt-2 rounded-xl border border-line bg-subtle p-3"><EntryDetail entry={e} /></div>}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
      {hasMore && <Button variant="secondary" className="self-center" loading={state === 'loading'} onClick={() => load(entries.length)}>Muat catatan lebih lama</Button>}
    </AdminPanel>
  );
}
