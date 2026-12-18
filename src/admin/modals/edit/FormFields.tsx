import { ArrowDown, ArrowUp, Building2, GripVertical, Layers, Plus, Trash2, X } from 'lucide-react';
import { AUTO_CHECK_IN_MODES, autoCheckInDescription, autoCheckInFields, autoCheckInMode, type AutoCheckInMode } from '../../../utils/eventDay';
import { formatDeadlineWib, formatToIndonesianDate, toDatetimeLocalSecondsValue } from '../../../utils/dateUtils';
import { cn } from '../../../ui/cn';
import { Button, Notice } from '../../../ui';
import { AdminField, RowAction, Switch, fieldProps } from '../../AdminUi';
import { FORM_CATEGORIES } from '../../tabs/FormsTab';
import { patcher } from './editKit';

const FIELD_TYPES = [
  { value: 'text', label: 'Teks singkat' },
  { value: 'textarea', label: 'Paragraf' },
  { value: 'radio', label: 'Pilihan ganda (1 jawaban)' },
  { value: 'select', label: 'Dropdown (opsi manual)' },
  { value: 'select_department', label: 'Dropdown departemen (otomatis)' },
  { value: 'select_division', label: 'Dropdown divisi (otomatis)' },
  { value: 'email', label: 'Email' },
  { value: 'number', label: 'Angka' },
  { value: 'file', label: 'Unggah berkas' }
];

const isConnectedTo = (f: any, selfId: any, eventId: any) => f.id !== selfId &&
  (f.isEventConnected || f.fields?.[0]?._isEventConnected) &&
  String(f.eventId || f.fields?.[0]?._eventId) === String(eventId);

const CHECK = 'inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-[0.84rem] font-semibold text-ink hover:bg-subtle [&>input]:size-4 [&>input]:accent-[#0b2b5c]';
const ICON_BTN = 'grid size-9 cursor-pointer place-items-center rounded-lg border border-line bg-surface text-ink hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-40';

export default function FormFields({ activeTenure, departments, divisions, dragOverFieldIndex, draggedFieldIndex, editingItem, events, forms, handleMoveField, setDragOverFieldIndex, setDraggedFieldIndex, setEditingItem, showToast, submissions, tenures }: { activeTenure: any; departments: any; divisions: any; dragOverFieldIndex: any; draggedFieldIndex: any; editingItem: any; events: any; forms: any; handleMoveField: any; setDragOverFieldIndex: any; setDraggedFieldIndex: any; setEditingItem: any; showToast: any; submissions: any; tenures: any }) {
  if (editingItem.type !== 'form') return null;
  const set = patcher(editingItem, setEditingItem);
  const it = editingItem.item;
  const fields: any[] = it.fields || [];
  const setFields = (next: any[]) => set({ fields: next });
  const patchField = (idx: number, patch: Record<string, any>) => setFields(fields.map((f: any, i: number) => (i === idx ? { ...f, ...patch } : f)));
  const tracking = it.requiresTracking !== false;
  const formTenure = it.tenureId || activeTenure?.id;
  const evtTenureOf = (evt: any) => evt.tenureId || divisions.find((d: any) => d.id === evt.divisionId)?.tenureId;
  const filteredEvents = (events || []).filter((evt: any) => {
    const t = evtTenureOf(evt);
    return !formTenure || !t || t === formTenure || evt.id === it.eventId;
  });
  const conflictForm = it.eventId ? (forms || []).find((f: any) => isConnectedTo(f, it.id, it.eventId)) : null;
  const subCount = submissions.filter((s: any) => s.formId === it.id).length;

  return (
    <>
      <AdminField id="edit-form-title" label="Judul formulir" required>
        <input {...fieldProps('edit-form-title')} type="text" value={it.title || ''} autoComplete="off" onChange={(e) => set({ title: e.target.value })} />
      </AdminField>
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField id="edit-form-category" label="Kategori" required>
          <select {...fieldProps('edit-form-category', null, 'cursor-pointer')} value={it.category || 'Kegiatan & Event'} onChange={(e) => set({ category: e.target.value })}>
            {FORM_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </AdminField>
        <AdminField id="edit-form-deadline" label="Tenggat (WIB)" required hint={it.deadline ? `Tampil di situs: ${formatDeadlineWib(it.deadline)}` : undefined}>
          <div className="flex gap-2">
            <input {...fieldProps('edit-form-deadline')} type="datetime-local" step="1" value={toDatetimeLocalSecondsValue(it.deadline || '')}
              onChange={(e) => set({ deadline: e.target.value })} />
            {it.deadline && <Button size="sm" variant="secondary" icon={<X size={14} aria-hidden="true" />} onClick={() => set({ deadline: '' })} aria-label="Hapus tenggat">Hapus</Button>}
          </div>
        </AdminField>
      </div>
      <AdminField id="edit-form-subtitle" label="Deskripsi singkat">
        <textarea {...fieldProps('edit-form-subtitle', null, 'resize-y leading-relaxed')} rows={2} value={it.subtitle || ''} onChange={(e) => set({ subtitle: e.target.value })} />
      </AdminField>
      <AdminField id="edit-form-notes" label="Pesan setelah mengirim" hint="Ditampilkan ke peserta tepat setelah berhasil mengirim; tautan otomatis bisa diklik">
        <textarea {...fieldProps('edit-form-notes', null, 'resize-y leading-relaxed')} rows={3} value={it.notes || ''}
          placeholder="Mis. Terima kasih sudah mendaftar! Gabung grup koordinasi: https://chat.whatsapp.com/…" onChange={(e) => set({ notes: e.target.value })} />
      </AdminField>
      <AdminField id="edit-form-tenure" label="Periode kepengurusan" required hint="Pertanyaan “Dropdown divisi” mengambil divisi dari periode ini">
        <select {...fieldProps('edit-form-tenure', null, 'cursor-pointer')} value={it.tenureId || activeTenure?.id || tenures[0]?.id || ''}
          onChange={(e) => {
            const newTenure = e.target.value;
            const currentEvt = (events || []).find((ev: any) => ev.id === it.eventId);
            const currentEvtTenure = currentEvt ? evtTenureOf(currentEvt) : null;
            const match = currentEvtTenure === newTenure;
            set({ tenureId: newTenure, eventId: match ? it.eventId : '', isEventConnected: match ? Boolean(it.isEventConnected) : false });
            if (!match && it.eventId) showToast('Periode form diubah. Tautan acara lama dilepas otomatis agar sesuai periode baru.', 'info');
          }}>
          {tenures.map((t: any) => <option key={t.id} value={t.id}>{t.title || `Kepengurusan CNT ${t.code}`}{t.id === activeTenure?.id ? ' (aktif)' : ''}</option>)}
        </select>
      </AdminField>

      <div className="grid gap-3 md:grid-cols-2">
        <Switch checked={tracking} onChange={(v: boolean) => set({ requiresTracking: v })} label="Pelacakan status pendaftaran"
          description={tracking ? 'Peserta bisa memantau status lewat ID pendaftaran atau pertanyaan indeks pencarian.' : 'Formulir biasa tanpa pelacakan status; indeks pencarian dinonaktifkan.'} />
        <Switch checked={!!it.showAnnouncement} onChange={(v: boolean) => set({ showAnnouncement: v })} label="Umumkan peserta diterima"
          description={it.showAnnouncement ? 'Peserta berstatus Diterima ditampilkan di papan pengumuman halaman formulir.' : 'Hasil seleksi tidak dipublikasikan di halaman formulir.'} />
        <div className="flex flex-col gap-3">
          <Switch checked={!!it.isLimited} label="Batasi kuota responden"
            onChange={(v: boolean) => set({ isLimited: v, maxQuota: v ? (it.maxQuota || 50) : 0 })}
            description={it.isLimited ? 'Formulir tertutup otomatis saat kuota terpenuhi.' : 'Tanpa batas kuota; hanya dibatasi tenggat.'} />
          {it.isLimited && (
            <AdminField id="edit-form-quota" label="Kuota maksimal" required>
              <input {...fieldProps('edit-form-quota')} type="number" min="1" inputMode="numeric" placeholder="Mis. 100" value={it.maxQuota || ''}
                onChange={(e) => { const v = e.target.value; set({ maxQuota: v === '' ? '' : parseInt(v, 10) || 0 }); }} />
            </AdminField>
          )}
        </div>
        <div className="flex flex-col gap-3">
          <Switch checked={!!it.isEventConnected} label="Hubungkan ke acara"
            onChange={(v: boolean) => set({ isEventConnected: v, eventId: v ? (it.eventId || '') : '' })}
            description={it.isEventConnected ? 'Menggantikan RSVP standar di acara terkait; pendaftar masuk statistik dan undian acara.' : 'Formulir mandiri, tidak terikat ke acara di kalender.'} />
          {it.isEventConnected && <>
            <AdminField id="edit-form-event" label="Acara terhubung" required>
              <select {...fieldProps('edit-form-event', null, 'cursor-pointer')} value={it.eventId || ''} onChange={(e) => set({ eventId: e.target.value })}>
                <option value="">Pilih acara…</option>
                {filteredEvents.length === 0 ? <option value="" disabled>Belum ada acara di periode ini</option> : filteredEvents.map((evt: any) => {
                  const existing = (forms || []).find((f: any) => isConnectedTo(f, it.id, evt.id));
                  return (
                    <option key={evt.id} value={evt.id}>
                      {evt.title} ({evt.startDate ? formatToIndonesianDate(evt.startDate.split('T')[0]) : (evt.date || 'tanpa tanggal')}){existing ? ` · terhubung ke “${existing.title}”` : ''}
                    </option>
                  );
                })}
              </select>
            </AdminField>
            {conflictForm && (
              <Notice tone="warning" title="Koneksi acara akan dialihkan">
                Acara ini sedang terhubung ke formulir <strong>“{conflictForm.title}”</strong>. Menyimpan perubahan akan mengalihkan koneksi ke formulir ini;
                formulir lama kembali menjadi formulir mandiri tanpa menghapus data pendaftarnya.
              </Notice>
            )}
            <Switch checked={it.isLuckyDraw === true} onChange={(v: boolean) => set({ isLuckyDraw: v })} label="Undian doorprize"
              description={it.isLuckyDraw === true ? 'Halaman statistik acara memuat modul undian.' : 'Hanya statistik pendaftar; modul undian disembunyikan.'} />
            <AdminField id="edit-form-auto-checkin" label="Absen otomatis" hint={autoCheckInDescription(autoCheckInMode(it))}>
              <select {...fieldProps('edit-form-auto-checkin', null, 'cursor-pointer')} value={autoCheckInMode(it)} onChange={(e) => set(autoCheckInFields(e.target.value as AutoCheckInMode))}>
                {AUTO_CHECK_IN_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </AdminField>
          </>}
        </div>
      </div>

      <section aria-labelledby="edit-form-fields-title" className="flex flex-col gap-3 border-t border-line pt-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 id="edit-form-fields-title" className="m-0 text-[1rem] font-extrabold text-ink">Pertanyaan ({fields.length})</h3>
            <p className="m-0 text-[0.84rem] text-muted">Seret pegangan atau pakai tombol panah untuk mengubah urutan.</p>
          </div>
          <Button size="sm" variant="secondary" icon={<Plus size={15} aria-hidden="true" />}
            onClick={() => setFields([...fields, { id: 'f-custom-' + Date.now(), label: 'Pertanyaan Baru', type: 'text', placeholder: 'Masukkan jawaban...', required: false, isSearchIndex: false, isUnique: false }])}>
            Tambah pertanyaan
          </Button>
        </div>
        <ol className="m-0 flex list-none flex-col gap-3 p-0">
          {fields.map((fld: any, idx: number) => {
            const typeVal = fld.type === 'select' && fld.source === 'departments' ? 'select_department'
              : (fld.type === 'select' && fld.source === 'divisions' ? 'select_division' : (fld.type || 'text'));
            const pid = `edit-form-q${idx}`;
            const tenureDivs = (divisions || []).filter((d: any) => !formTenure || d.tenureId === formTenure);
            const currentTenure = tenures.find((t: any) => t.id === formTenure) || activeTenure;
            return (
              <li key={fld.id || idx} draggable
                onDragStart={(e) => { setDraggedFieldIndex(idx); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(idx)); }}
                onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (dragOverFieldIndex !== idx) setDragOverFieldIndex(idx); }}
                onDragLeave={() => { if (dragOverFieldIndex === idx) setDragOverFieldIndex(null); }}
                onDrop={(e) => {
                  e.preventDefault();
                  const fromIdx = draggedFieldIndex !== null ? draggedFieldIndex : Number(e.dataTransfer.getData('text/plain'));
                  handleMoveField(fromIdx, idx);
                  setDraggedFieldIndex(null);
                  setDragOverFieldIndex(null);
                }}
                onDragEnd={() => { setDraggedFieldIndex(null); setDragOverFieldIndex(null); }}
                className={cn('flex flex-col gap-3 rounded-2xl border bg-surface p-3 sm:p-4',
                  dragOverFieldIndex === idx && draggedFieldIndex !== idx ? 'border-2 border-dashed border-navy bg-subtle'
                    : draggedFieldIndex === idx ? 'border-dashed border-gold opacity-70' : 'border-line')}>
                <div className="flex items-end gap-2">
                  <span className="flex min-h-11 cursor-grab items-center gap-1 text-muted" title="Tahan dan geser untuk mengubah urutan" aria-hidden="true">
                    <GripVertical size={16} /><span className="min-w-6 text-[0.82rem] font-extrabold text-ink">{idx + 1}</span>
                  </span>
                  <AdminField id={`${pid}-label`} label={`Pertanyaan ${idx + 1}`} className="min-w-0 flex-1">
                    <input {...fieldProps(`${pid}-label`)} type="text" value={fld.label || ''} placeholder="Label pertanyaan" onChange={(e) => patchField(idx, { label: e.target.value })} />
                  </AdminField>
                  <div className="flex gap-1 pb-1">
                    <button type="button" className={ICON_BTN} disabled={idx === 0} onClick={() => handleMoveField(idx, idx - 1)} aria-label={`Naikkan pertanyaan ${idx + 1}`}><ArrowUp size={15} aria-hidden="true" /></button>
                    <button type="button" className={ICON_BTN} disabled={idx === fields.length - 1} onClick={() => handleMoveField(idx, idx + 1)} aria-label={`Turunkan pertanyaan ${idx + 1}`}><ArrowDown size={15} aria-hidden="true" /></button>
                  </div>
                </div>
                <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
                  <AdminField id={`${pid}-type`} label="Jenis jawaban" className="min-w-[200px] flex-1">
                    <select {...fieldProps(`${pid}-type`, null, 'cursor-pointer')} value={typeVal}
                      onChange={(e) => {
                        const selectedVal = e.target.value;
                        if (selectedVal === 'select_department') return patchField(idx, { type: 'select', source: 'departments', options: [], rawOptions: undefined });
                        if (selectedVal === 'select_division') return patchField(idx, { type: 'select', source: 'divisions', options: [], rawOptions: undefined });
                        const updated: any = { type: selectedVal, source: undefined };
                        if (selectedVal === 'radio' && (!fld.options || fld.options.length === 0)) {
                          updated.options = ['Pilihan 1', 'Pilihan 2', 'Pilihan 3'];
                          updated.rawOptions = 'Pilihan 1, Pilihan 2, Pilihan 3';
                        } else if (selectedVal === 'select' && (!fld.options || fld.options.length === 0)) {
                          updated.options = ['Opsi 1', 'Opsi 2', 'Opsi 3'];
                          updated.rawOptions = 'Opsi 1, Opsi 2, Opsi 3';
                        }
                        patchField(idx, updated);
                      }}>
                      {FIELD_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                  </AdminField>
                  <div className="flex flex-wrap items-center gap-1 pb-1">
                    <label className={CHECK}>
                      <input type="checkbox" checked={Boolean(fld.required)} onChange={(e) => patchField(idx, { required: e.target.checked })} /> Wajib
                    </label>
                    {tracking && (
                      <label className={CHECK} title="Jawaban pertanyaan ini dipakai peserta untuk mencari status pendaftaran. Bila tidak ada yang dicentang, pencarian memakai ID pendaftaran.">
                        <input type="checkbox" checked={Boolean(fld.isSearchIndex)} onChange={(e) => patchField(idx, { isSearchIndex: e.target.checked })} /> Indeks pencarian
                      </label>
                    )}
                    <label className={CHECK} title="Setiap jawaban harus berbeda antarpendaftar (mis. NIP, nomor HP, email).">
                      <input type="checkbox" checked={Boolean(fld.isUnique)}
                        onChange={(e) => {
                          const nextVal = e.target.checked;
                          if (nextVal) {
                            // Check existing submissions for duplicate answers on this field
                            const formSubs = submissions.filter((s: any) => s.formId === it.id);
                            const valCounts: Record<string, any> = {};
                            formSubs.forEach((s: any) => {
                              const rawVal = s.data?.[fld.id] ?? s[fld.id] ?? s.answers?.[fld.id];
                              if (rawVal !== undefined && rawVal !== null && String(rawVal).trim() !== '') {
                                const normVal = String(rawVal).trim().toLowerCase();
                                valCounts[normVal] = (valCounts[normVal] || 0) + 1;
                              }
                            });
                            const duplicates = Object.entries(valCounts).filter(([_, count]) => count > 1);
                            if (duplicates.length > 0) {
                              const dupListStr = duplicates.map(([val, count]) => `• "${val}" (${count} responden)`).join('\n');
                              alert(
                                `⚠️ Tidak dapat mengaktifkan "Validasi Unique" pada field "${fld.label}"!\n\n` +
                                `Ditemukan ${duplicates.length} data duplikat pada pengisian responden sebelumnya:\n` +
                                dupListStr +
                                `\n\nUntuk menerapkan validasi unik, silakan buka tab Responden lalu hapus data duplikat hingga setiap nilai hanya tersisa 1 responden saja.`
                              );
                              return;
                            }
                          }
                          patchField(idx, { isUnique: nextVal });
                        }} /> Jawaban unik
                    </label>
                    <RowAction danger icon={<Trash2 size={14} aria-hidden="true" />} label={`Hapus pertanyaan ${idx + 1}`}
                      onClick={() => {
                        if (subCount > 0) {
                          const ok = window.confirm(
                            `Formulir ini sudah memiliki ${subCount} berkas pendaftar.\n\n` +
                            `Menghapus field "${fld.label}" TIDAK AKAN MENGHAPUS data pendaftar yang sudah ada di database, namun pertanyaan ini tidak akan muncul lagi bagi pendaftar baru.\n\n` +
                            `Lanjutkan menghapus pertanyaan ini?`
                          );
                          if (!ok) return;
                        }
                        setFields(fields.filter((_: any, i: number) => i !== idx));
                      }}>Hapus</RowAction>
                  </div>
                </div>
                {(fld.type === 'select' || fld.type === 'radio') && fld.source !== 'divisions' && fld.source !== 'departments' && (
                  <AdminField id={`${pid}-options`} label="Pilihan jawaban"
                    hint={Array.isArray(fld.options) && fld.options.length > 0 ? `${fld.options.length} opsi aktif: ${fld.options.join(' · ')}` : 'Pisahkan dengan koma, mis. Opsi 1, Opsi 2, Opsi 3'}>
                    <input {...fieldProps(`${pid}-options`)} type="text" placeholder="Opsi 1, Opsi 2, Opsi 3"
                      value={fld.rawOptions !== undefined ? fld.rawOptions : (Array.isArray(fld.options) ? fld.options.join(', ') : '')}
                      onChange={(e) => {
                        const textVal = e.target.value;
                        patchField(idx, { options: textVal.split(',').map((s) => s.trim()).filter(Boolean), rawOptions: textVal });
                      }} />
                  </AdminField>
                )}
                <AdminField id={`${pid}-notes`} label="Catatan untuk pendaftar (opsional)" hint="Tampil sebagai teks kecil di bawah pertanyaan, mis. format pengisian atau contoh jawaban.">
                  <input {...fieldProps(`${pid}-notes`)} type="text" maxLength={300} value={fld.notes || ''} placeholder="mis. Gunakan NIP 7 digit tanpa spasi"
                    onChange={(e) => patchField(idx, { notes: e.target.value })} />
                </AdminField>
                {fld.type === 'select' && fld.source === 'departments' && (
                  <p className="m-0 flex items-start gap-2 rounded-xl bg-subtle px-3 py-2 text-[0.84rem] text-muted">
                    <Building2 size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <span>Opsi diambil otomatis dari <strong className="text-ink">{departments.length} departemen</strong> di tab Departemen.</span>
                  </p>
                )}
                {fld.type === 'select' && fld.source === 'divisions' && (
                  <p className="m-0 flex items-start gap-2 rounded-xl bg-subtle px-3 py-2 text-[0.84rem] text-muted">
                    <Layers size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <span>Opsi diambil otomatis dari <strong className="text-ink">{tenureDivs.length} divisi</strong> periode <strong className="text-ink">{currentTenure?.title || currentTenure?.code || 'aktif'}</strong>.</span>
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}
