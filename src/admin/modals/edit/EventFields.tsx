import { formatWibEventRange, toDatetimeLocalValue } from '../../../utils/dateUtils';
import { useEffect, useMemo } from 'react';
import { ImageIcon, Trash2 } from 'lucide-react';
import { Button, Notice } from '../../../ui';
import { connectedEventOfForm } from '../../../utils/eventDay';
import { AdminField, AdminFilePick, Switch, fieldProps } from '../../AdminUi';
import { EVENT_CATEGORIES } from '../../tabs/EventsTab';
import { patcher } from './editKit';

const START_ERR = 'Tanggal & Jam Mulai tidak boleh melebihi Tanggal & Jam Berakhir';
const END_ERR = 'Tanggal & Jam Berakhir tidak boleh kurang dari Tanggal & Jam Mulai';

const SIGNATURE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const SIGNATURE_MAX_BYTES = 2 * 1024 * 1024;

/** "Pakai / tanpa tanda tangan" plus the optional signature image (uploaded when the event is saved). */
function SignatureFields({ editingItem, setEditModalError, setEditingItem }: { editingItem: any; setEditModalError: any; setEditingItem: any }) {
  const it = editingItem.item;
  const pending: File | null = editingItem.pendingSignature || null;
  const withSignature = it.certificateWithSignature !== false;
  const preview = useMemo(() => (pending ? URL.createObjectURL(pending) : ''), [pending]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const shown = preview || it.certificateSignatureUrl || '';
  const pick = (file: File | undefined) => {
    if (!file) return;
    if (!SIGNATURE_TYPES.includes(file.type)) { setEditModalError('Gambar tanda tangan harus PNG, JPG, atau WebP'); return; }
    if (file.size > SIGNATURE_MAX_BYTES) { setEditModalError('Gambar tanda tangan maksimal 2 MB'); return; }
    setEditModalError('');
    setEditingItem((prev: any) => (prev ? { ...prev, pendingSignature: file } : prev));
  };
  const clear = () => setEditingItem((prev: any) => (prev ? { ...prev, pendingSignature: null, item: { ...prev.item, certificateSignatureUrl: prev.pendingSignature ? prev.item.certificateSignatureUrl : '' } } : prev));

  return (
    <>
      <AdminField id="edit-ev-cert-mode" label="Tanda tangan di sertifikat"
        hint={withSignature ? 'Gambar tanda tangan dicetak di atas garis. Tanpa gambar, garis dibiarkan kosong untuk ditandatangani manual.' : 'Tanpa garis tanda tangan. Keaslian dibuktikan lewat QR verifikasi.'}>
        <select {...fieldProps('edit-ev-cert-mode')} value={withSignature ? 'with' : 'without'}
          onChange={(ev) => setEditingItem((prev: any) => (prev ? { ...prev, item: { ...prev.item, certificateWithSignature: ev.target.value === 'with' } } : prev))}>
          <option value="with">Pakai tanda tangan</option>
          <option value="without">Tanpa tanda tangan</option>
        </select>
      </AdminField>
      {withSignature && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            {shown && <img src={shown} alt="Pratinjau tanda tangan" className="h-16 w-40 rounded-xl border border-line bg-[#ffffff] object-contain p-1" />}
            <AdminFilePick label={shown ? 'Ganti gambar tanda tangan' : 'Unggah gambar tanda tangan'} icon={<ImageIcon size={15} aria-hidden="true" />}
              accept={SIGNATURE_TYPES.join(',')} onChange={(ev) => { pick(ev.target.files?.[0]); ev.target.value = ''; }} />
            {shown && <Button size="sm" variant="ghost" onClick={clear} icon={<Trash2 size={15} aria-hidden="true" />}>{pending ? 'Batalkan gambar baru' : 'Hapus gambar'}</Button>}
          </div>
          <p className="m-0 text-[0.82rem] text-muted">
            {pending ? <>Gambar baru <strong>{pending.name}</strong> diunggah saat Anda menekan Simpan perubahan. </> : null}
            PNG, JPG, atau WebP, maksimal 2 MB. Pakai hanya dengan izin pemilik tanda tangan, karena gambarnya bisa dilihat siapa pun yang membuka sertifikat.
          </p>
        </div>
      )}
    </>
  );
}

export default function EventFields({ activeTenure, divisions, editingItem, forms, setEditModalError, setEditingItem, tenures }: { activeTenure: any; divisions: any; editingItem: any; forms: any; setEditModalError: any; setEditingItem: any; tenures: any }) {
  if (editingItem.type !== 'event') return null;
  const set = patcher(editingItem, setEditingItem);
  const it = editingItem.item;
  const s = toDatetimeLocalValue(it.startDate);
  const e = toDatetimeLocalValue(it.endDate);
  const rangeBad = Boolean(it.startDate && it.endDate && s > e);
  const tenureId = it.tenureId || activeTenure?.id || '';
  const divs = divisions.filter((d: any) => d.tenureId === tenureId);
  const currentCat = it.kategori || it.category || it.badge || '';
  const untrackedForm = (forms || []).find((f: any) => f.requiresTracking === false && connectedEventOfForm(f, [it]));
  const hasCustomCat = currentCat && !EVENT_CATEGORIES.includes(currentCat);

  return (
    <>
      <AdminField id="edit-ev-title" label="Nama acara" required>
        <input {...fieldProps('edit-ev-title')} type="text" value={it.title || ''} autoComplete="off" onChange={(ev) => set({ title: ev.target.value })} />
      </AdminField>
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField id="edit-ev-start" label="Mulai (WIB)" required error={rangeBad ? START_ERR : null}>
          <input {...fieldProps('edit-ev-start', rangeBad ? START_ERR : null)} type="datetime-local" value={s} max={it.endDate ? e : undefined}
            onChange={(ev) => {
              const sVal = ev.target.value;
              const eVal = it.endDate || sVal;
              const nS = toDatetimeLocalValue(sVal);
              setEditModalError(nS && e && nS > e ? START_ERR : '');
              set({ startDate: sVal, date: formatWibEventRange(sVal, eVal) });
            }} />
        </AdminField>
        <AdminField id="edit-ev-end" label="Berakhir (WIB)" required error={rangeBad ? END_ERR : null}>
          <input {...fieldProps('edit-ev-end', rangeBad ? END_ERR : null)} type="datetime-local" value={e} min={it.startDate ? s : undefined}
            onChange={(ev) => {
              const eVal = ev.target.value;
              const sVal = it.startDate || eVal;
              const nE = toDatetimeLocalValue(eVal);
              setEditModalError(s && nE && nE < s ? END_ERR : '');
              set({ endDate: eVal, date: formatWibEventRange(sVal, eVal) });
            }} />
        </AdminField>
      </div>
      <p className="m-0 rounded-xl bg-subtle px-3.5 py-2.5 text-[0.85rem] text-muted">
        Tampil di situs sebagai: <strong className="text-ink">{formatWibEventRange(it.startDate, it.endDate, it.date || 'TBD')}</strong>
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField id="edit-ev-tenure" label="Periode kepengurusan" required>
          <select {...fieldProps('edit-ev-tenure', null, 'cursor-pointer')} value={tenureId}
            onChange={(ev) => {
              const newTenure = ev.target.value;
              const keepDiv = divisions.filter((d: any) => d.tenureId === newTenure).some((d: any) => d.id === it.divisionId);
              set({ tenureId: newTenure, divisionId: keepDiv ? it.divisionId : '', divisionName: keepDiv ? it.divisionName : '' });
            }}>
            {tenures.map((t: any) => <option key={t.id} value={t.id}>{t.title || t.code} ({t.code})</option>)}
          </select>
        </AdminField>
        <AdminField id="edit-ev-division" label="Divisi penyelenggara" hint={divs.length === 0 ? 'Periode ini belum memiliki divisi; buat di tab Divisi' : undefined}>
          <select {...fieldProps('edit-ev-division', null, 'cursor-pointer')} value={it.divisionId || ''}
            onChange={(ev) => {
              const selDiv = divs.find((d: any) => d.id === ev.target.value);
              set({ divisionId: ev.target.value, divisionName: selDiv?.name || it.divisionName || '' });
            }}>
            {divs.length === 0 ? <option value="" disabled>Belum ada divisi</option> : <>
              <option value="">Pilih divisi…</option>
              {divs.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </>}
          </select>
        </AdminField>
        <AdminField id="edit-ev-status" label="Status pelaksanaan">
          <select {...fieldProps('edit-ev-status', null, 'cursor-pointer')} value={it.status || 'Upcoming'} onChange={(ev) => set({ status: ev.target.value })}>
            <option value="Upcoming">Akan datang</option>
            <option value="Ongoing">Sedang berjalan</option>
            <option value="Completed">Selesai</option>
          </select>
        </AdminField>
        <AdminField id="edit-ev-rab" label="Estimasi RAB (Rp)" required>
          <input {...fieldProps('edit-ev-rab')} type="number" min="0" inputMode="numeric" placeholder="Mis. 15000000"
            value={it.totalRab !== undefined && it.totalRab !== null ? it.totalRab : ''}
            onChange={(ev) => { const v = ev.target.value; set({ totalRab: v === '' ? '' : Number(v) }); }} />
        </AdminField>
        <AdminField id="edit-ev-location" label="Lokasi">
          <input {...fieldProps('edit-ev-location')} type="text" value={it.location || ''} onChange={(ev) => set({ location: ev.target.value })} />
        </AdminField>
        <AdminField id="edit-ev-peserta" label="Sasaran peserta">
          <input {...fieldProps('edit-ev-peserta')} type="text" placeholder="Mis. 150+ peserta" value={it.peserta !== undefined ? it.peserta : (it.kpi || '')}
            onChange={(ev) => set({ peserta: ev.target.value, kpi: ev.target.value })} />
        </AdminField>
      </div>
      <AdminField id="edit-ev-category" label="Kategori" required>
        <select {...fieldProps('edit-ev-category', null, 'cursor-pointer')} value={currentCat}
          onChange={(ev) => { const v = ev.target.value; set({ kategori: v, category: v, badge: v }); }}>
          <option value="">Pilih kategori…</option>
          {EVENT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          {hasCustomCat && <option value={currentCat}>{currentCat}</option>}
        </select>
      </AdminField>
      <AdminField id="edit-ev-target" label="Target jumlah hadir (orang)" hint="Opsional; tampil di statistik acara">
        <input {...fieldProps('edit-ev-target')} type="number" min="1" inputMode="numeric" placeholder="Mis. 150" value={it.attendanceTarget ?? ''}
          onChange={(ev) => set({ attendanceTarget: ev.target.value === '' ? null : Number(ev.target.value) })} />
      </AdminField>
      <AdminField id="edit-ev-desc" label="Deskripsi">
        <textarea {...fieldProps('edit-ev-desc', null, 'resize-y leading-relaxed')} rows={3} value={it.description || ''} onChange={(ev) => set({ description: ev.target.value })} />
      </AdminField>
      <div className="flex flex-col gap-3">
        <Switch checked={Boolean(it.isLimited)} onChange={(v: boolean) => set({ isLimited: v })} label="Batasi kuota RSVP"
          description="RSVP ditutup otomatis saat jumlah pendaftar mencapai kuota." />
        {it.isLimited && (
          <AdminField id="edit-ev-quota" label="Kuota maksimal (orang)" required>
            <input {...fieldProps('edit-ev-quota')} type="number" min="1" inputMode="numeric" placeholder="Mis. 100"
              value={it.maxQuota !== undefined && it.maxQuota !== null ? it.maxQuota : ''}
              onChange={(ev) => { const v = ev.target.value; set({ maxQuota: v === '' ? '' : Number(v) }); }} />
          </AdminField>
        )}
        <Switch checked={Boolean(it.isPublic)} onChange={(v: boolean) => set({ isPublic: v })} label="Tampilkan di situs publik"
          description="Jika mati, acara berstatus draf dan hanya terlihat di portal admin." />
      </div>
      <fieldset className="m-0 flex flex-col gap-3 rounded-2xl border border-line p-4">
        <legend className="px-1 text-[0.9rem] font-bold text-ink">E-sertifikat kehadiran</legend>
        <Switch checked={Boolean(it.certificateEnabled)} onChange={(v: boolean) => set({ certificateEnabled: v })} label="Terbitkan e-sertifikat"
          description="Peserta yang sudah check-in di lokasi bisa mengunduh sertifikat (PDF/PNG) dari Cek status pendaftaran. Sertifikat memuat QR verifikasi." />
        {it.certificateEnabled && (
          <>
            {untrackedForm && (
              <Notice tone="warning" title="Pelacakan status formulir dimatikan">
                Peserta “{untrackedForm.title}” tidak bisa mencari sertifikatnya lewat Cek status. Tautan sertifikat hanya tampil sekali setelah mendaftar; bila hilang, kirimkan dari daftar Check-in. Nyalakan “Pelacakan status pendaftaran” di formulir agar peserta bisa mencarinya sendiri.
              </Notice>
            )}
            <SignatureFields editingItem={editingItem} setEditModalError={setEditModalError} setEditingItem={setEditingItem} />
            <div className="grid gap-4 sm:grid-cols-2">
              <AdminField id="edit-ev-cert-signer" label={it.certificateWithSignature !== false ? 'Nama penanda tangan' : 'Nama penerbit'} hint="Kosongkan untuk memakai “Culture Network Team”">
                <input {...fieldProps('edit-ev-cert-signer')} type="text" maxLength={80} value={it.certificateSignerName || ''} onChange={(ev) => set({ certificateSignerName: ev.target.value })} />
              </AdminField>
              <AdminField id="edit-ev-cert-title" label={it.certificateWithSignature !== false ? 'Jabatan penanda tangan' : 'Jabatan atau unit penerbit'} hint="Mis. Ketua Culture Network Team">
                <input {...fieldProps('edit-ev-cert-title')} type="text" maxLength={80} value={it.certificateSignerTitle || ''} onChange={(ev) => set({ certificateSignerTitle: ev.target.value })} />
              </AdminField>
            </div>
          </>
        )}
      </fieldset>
    </>
  );
}
