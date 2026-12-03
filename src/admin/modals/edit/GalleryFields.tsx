import { Link2, Plus, Trash2, Upload, X } from 'lucide-react';
import { buildFlexibleDate, formatWibDateTime, parseFlexibleDate } from '../../../utils/dateUtils';
import { soundFx } from '../../../utils/audio';
import { Button, Segmented } from '../../../ui';
import { AdminField, AdminFilePick, PendingFileNote, RowAction, fieldProps } from '../../AdminUi';
import { DATE_MODES, bgUrl } from '../../tabs/GalleryTab';
import { patcher } from './editKit';
import { galleryThumbUrl } from '../../../lib/supabase';

const BOX = 'm-0 flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-surface p-3 sm:p-4';
const LEGEND = 'inline-flex items-center gap-1.5 px-1 text-[0.9rem] font-bold text-ink';

export default function GalleryFields({ activeTenure, divisions, editingItem, events, handleAddPhotoLinkToEditModal, handlePhotoUpload, isUploadingMedia, setDeleteConfirm, setEditingItem, showToast, tenures }: { activeTenure: any; divisions: any; editingItem: any; events: any; handleAddPhotoLinkToEditModal: any; handlePhotoUpload: any; isDark?: any; isUploadingMedia: any; setDeleteConfirm: any; setEditingItem: any; showToast: any; tenures: any }) {
  if (editingItem.type !== 'gallery') return null;
  const set = patcher(editingItem, setEditingItem);
  const it = editingItem.item;
  const tenureId = it.tenureId || activeTenure?.id || '';
  const divs = divisions.filter((d: any) => d.tenureId === tenureId);
  const currentDivId = it.divisionId || divs.find((d: any) => d.name === it.division)?.id || '';
  const availableEvents = (events || []).filter((ev: any) => !tenureId || ev.tenureId === tenureId);

  // Date-mode logic kept verbatim from the previous modal.
  const currentParsed = parseFlexibleDate(it.date);
  const activeMode = it._dateMode || currentParsed.mode;
  const activeDates = it._dates || currentParsed.dates || [currentParsed.date, currentParsed.date];
  const pick = (k: string, fallback: any) => (it[k] !== undefined ? it[k] : fallback);
  const baseState = () => ({
    date: pick('_dateVal', currentParsed.date),
    startDate: pick('_startDate', currentParsed.startDate),
    endDate: pick('_endDate', currentParsed.endDate),
    month: pick('_month', currentParsed.month),
    year: pick('_year', currentParsed.year)
  });
  const setMode = (newMode: any) => {
    const newDateStr = buildFlexibleDate(newMode, { ...baseState(), dates: activeDates });
    set({ _dateMode: newMode, _dates: activeDates, date: newDateStr });
  };
  const updateField = (key: any, val: any) => {
    const nextDates = key === 'dates' ? val : (it._dates || currentParsed.dates || [currentParsed.date]);
    const newDateStr = buildFlexibleDate(activeMode, { ...baseState(), dates: nextDates, [key]: val });
    set({ [`_${key}`]: val, date: newDateStr });
  };

  const photos: string[] = it.photos || [];
  const docLinks: any[] = it.docLinks || [];
  const setLinks = (next: any[]) => set({ docLinks: next });
  const pending = editingItem.pendingPhotos || [];

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField id="edit-gal-title" label="Judul kegiatan" required>
          <input {...fieldProps('edit-gal-title')} type="text" value={it.title || ''} autoComplete="off" onChange={(e) => set({ title: e.target.value })} />
        </AdminField>
        <AdminField id="edit-gal-tenure" label="Periode kepengurusan" required>
          <select {...fieldProps('edit-gal-tenure', null, 'cursor-pointer')} value={tenureId}
            onChange={(e) => {
              const newTenure = e.target.value;
              const keepDiv = divisions.filter((d: any) => d.tenureId === newTenure).find((d: any) => d.id === it.divisionId || d.name === it.division);
              set({ tenureId: newTenure, divisionId: keepDiv ? keepDiv.id : '', division: keepDiv ? keepDiv.name : '', divisionName: keepDiv ? keepDiv.name : '' });
            }}>
            {tenures.map((t: any) => <option key={t.id} value={t.id}>{t.title || t.code} ({t.code})</option>)}
          </select>
        </AdminField>
      </div>

      <fieldset className={BOX}>
        <legend className={LEGEND}>Waktu pelaksanaan</legend>
        <Segmented label="Format waktu" className="self-start"
          options={DATE_MODES.map((m) => ({ key: m.id, label: m.label, active: activeMode === m.id, onClick: () => setMode(m.id) }))} />
        {activeMode === 'date' && (
          <AdminField id="edit-gal-date" label="Tanggal">
            <input {...fieldProps('edit-gal-date')} type="date" value={pick('_dateVal', currentParsed.date)} onChange={(e) => updateField('date', e.target.value)} />
          </AdminField>
        )}
        {activeMode === 'dates' && (
          <div className="flex flex-col gap-2">
            <p className="m-0 text-[0.84rem] text-muted">Pilih dua tanggal atau lebih; urutannya disusun otomatis.</p>
            {activeDates.map((dVal: string, i: number) => (
              <div key={i} className="flex items-end gap-2">
                <AdminField id={`edit-gal-dates-${i}`} label={`Hari ke-${i + 1}`} className="flex-1">
                  <input {...fieldProps(`edit-gal-dates-${i}`)} type="date" value={dVal}
                    onChange={(e) => { const next = [...activeDates]; next[i] = e.target.value; updateField('dates', next); }} />
                </AdminField>
                {activeDates.length > 1 && (
                  <RowAction danger icon={<Trash2 size={14} aria-hidden="true" />} label={`Hapus hari ke-${i + 1}`}
                    onClick={() => updateField('dates', activeDates.filter((_: any, j: number) => j !== i))}>Hapus</RowAction>
                )}
              </div>
            ))}
            <Button size="sm" variant="secondary" className="self-start" icon={<Plus size={15} aria-hidden="true" />}
              onClick={() => updateField('dates', [...activeDates, new Date().toISOString().split('T')[0]])}>Tambah tanggal</Button>
          </div>
        )}
        {activeMode === 'range' && (
          <div className="grid grid-cols-2 gap-3">
            <AdminField id="edit-gal-start" label="Mulai">
              <input {...fieldProps('edit-gal-start')} type="date" value={pick('_startDate', currentParsed.startDate)} onChange={(e) => updateField('startDate', e.target.value)} />
            </AdminField>
            <AdminField id="edit-gal-end" label="Selesai">
              <input {...fieldProps('edit-gal-end')} type="date" value={pick('_endDate', currentParsed.endDate)} onChange={(e) => updateField('endDate', e.target.value)} />
            </AdminField>
          </div>
        )}
        {activeMode === 'month' && (
          <AdminField id="edit-gal-month" label="Bulan">
            <input {...fieldProps('edit-gal-month')} type="month" value={pick('_month', currentParsed.month)} onChange={(e) => updateField('month', e.target.value)} />
          </AdminField>
        )}
        {activeMode === 'year' && (
          <AdminField id="edit-gal-year" label="Tahun">
            <input {...fieldProps('edit-gal-year')} type="number" min="2000" max="2099" inputMode="numeric" placeholder="Mis. 2026"
              value={pick('_year', currentParsed.year)} onChange={(e) => updateField('year', e.target.value)} />
          </AdminField>
        )}
        <p className="m-0 text-[0.86rem] text-muted" aria-live="polite">Tampil di situs: <strong className="text-ink">{formatWibDateTime(it.date)}</strong></p>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField id="edit-gal-division" label="Divisi penyelenggara" hint={divs.length === 0 ? 'Periode ini belum memiliki divisi; buat di tab Divisi' : undefined}>
          <select {...fieldProps('edit-gal-division', null, 'cursor-pointer')} value={currentDivId}
            onChange={(e) => {
              const selectedD = divs.find((d: any) => d.id === e.target.value);
              set({ divisionId: e.target.value, division: selectedD ? selectedD.name : '', divisionName: selectedD ? selectedD.name : '' });
            }}>
            {divs.length === 0 ? <option value="" disabled>Belum ada divisi</option> : <>
              <option value="">Pilih divisi…</option>
              {divs.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </>}
          </select>
        </AdminField>
        <AdminField id="edit-gal-event" label="Hubungkan ke acara" hint="Opsional">
          <select {...fieldProps('edit-gal-event', null, 'cursor-pointer')} value={it.eventId || ''} onChange={(e) => set({ eventId: e.target.value || null })}>
            <option value="">Tidak terhubung</option>
            {availableEvents.map((ev: any) => <option key={ev.id} value={ev.id}>{ev.title} ({ev.date || 'tanpa tanggal'})</option>)}
          </select>
        </AdminField>
      </div>
      <AdminField id="edit-gal-desc" label="Deskripsi singkat">
        <textarea {...fieldProps('edit-gal-desc', null, 'resize-y leading-relaxed')} rows={3} value={it.description || ''} onChange={(e) => set({ description: e.target.value })} />
      </AdminField>

      <fieldset className={BOX}>
        <legend className={LEGEND}>Foto ({photos.length})</legend>
        <p className="m-0 text-[0.84rem] text-muted">Album wajib memiliki minimal satu foto.</p>
        {photos.length > 0 && (
          <ul className="m-0 flex list-none flex-wrap gap-3 p-0" aria-label="Foto di album ini">
            {photos.map((photoUrl: string, pIdx: number) => {
              const isOnlyOne = photos.length <= 1;
              return (
                <li key={pIdx} className="relative">
                  <span aria-hidden="true" className="block h-14 w-[72px] rounded-xl border border-line bg-subtle bg-cover bg-center" style={bgUrl(galleryThumbUrl(photoUrl) as string)} />
                  <button type="button" aria-label={isOnlyOne ? 'Foto terakhir tidak dapat dihapus' : `Hapus foto ke-${pIdx + 1}`}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (isOnlyOne) {
                        soundFx?.playError?.();
                        showToast('Dokumentasi harus memiliki minimal 1 foto! Tidak dapat menghapus foto terakhir.', 'error');
                        return;
                      }
                      soundFx?.playClick?.();
                      setDeleteConfirm({ type: 'gallery_photo', id: photoUrl, photoIdx: pIdx, name: `Foto ke-${pIdx + 1}` });
                    }}
                    className="absolute -right-2 -top-2 grid size-7 cursor-pointer place-items-center rounded-full border border-line bg-surface text-ink shadow-card hover:text-[#c42b2b]">
                    <X size={14} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <AdminFilePick label="Pilih foto (bisa banyak)" icon={<Upload size={15} aria-hidden="true" />} accept="image/*" multiple onChange={(e) => handlePhotoUpload(e, true)} />
        {pending.length > 0 && (
          <PendingFileNote onCancel={() => {
            const currentPhotos = photos.filter((p: any) => typeof p === 'string' && !p.startsWith('blob:'));
            setEditingItem({ ...editingItem, pendingPhotos: [], item: { ...it, photos: currentPhotos } });
          }}>
            <strong>{pending.length} foto baru</strong> diunggah saat Anda menekan Simpan perubahan.
          </PendingFileNote>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <AdminField id="edit-gal-photo-links" label="Tautan foto" hint="Satu tautan per baris; diperiksa aktif sebelum ditambahkan" className="flex-1">
            <textarea {...fieldProps('edit-gal-photo-links', null, 'resize-y leading-relaxed')} rows={2} placeholder={'https://…/foto-1.jpg\nhttps://…/foto-2.png'}
              value={editingItem.photoUrlInput || ''} onChange={(e) => setEditingItem({ ...editingItem, photoUrlInput: e.target.value })} />
          </AdminField>
          <Button size="sm" variant="secondary" className="sm:mb-7" icon={<Plus size={15} aria-hidden="true" />}
            onClick={handleAddPhotoLinkToEditModal} disabled={isUploadingMedia || !(editingItem.photoUrlInput || '').trim()}>Tambah tautan</Button>
        </div>
      </fieldset>

      <fieldset className={BOX}>
        <legend className={LEGEND}><Link2 size={15} aria-hidden="true" /> Folder dokumentasi ({docLinks.length})</legend>
        {docLinks.length === 0 && <p className="m-0 text-[0.84rem] text-muted">Belum ada tautan folder.</p>}
        {docLinks.map((lnk: any, i: number) => (
          <div key={i} className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]">
            <AdminField id={`edit-gal-link-text-${i}`} label={`Teks tombol ${i + 1}`}>
              <input {...fieldProps(`edit-gal-link-text-${i}`)} type="text" value={lnk.text || ''} placeholder="Mis. Dokumentasi GDrive"
                onChange={(e) => setLinks(docLinks.map((x: any, j: number) => (j === i ? { ...x, text: e.target.value } : x)))} />
            </AdminField>
            <AdminField id={`edit-gal-link-url-${i}`} label={`URL ${i + 1}`}>
              <input {...fieldProps(`edit-gal-link-url-${i}`)} type="url" value={lnk.url || ''} placeholder="https://drive.google.com/…"
                onChange={(e) => setLinks(docLinks.map((x: any, j: number) => (j === i ? { ...x, url: e.target.value } : x)))} />
            </AdminField>
            <RowAction danger icon={<Trash2 size={14} aria-hidden="true" />} label={`Hapus tautan ${i + 1}`}
              onClick={() => setLinks(docLinks.filter((_: any, j: number) => j !== i))}>Hapus</RowAction>
          </div>
        ))}
        <Button size="sm" variant="secondary" className="self-start" icon={<Plus size={15} aria-hidden="true" />}
          onClick={() => setLinks([...docLinks, { text: 'Dokumentasi GDrive', url: '' }])}>Tambah tautan</Button>
      </fieldset>
    </>
  );
}
