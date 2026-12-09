import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { Baby, Cake, Download, Flower2, Heart, ImagePlus, RotateCcw, Share2, Trash2, type LucideIcon } from 'lucide-react';
import { Button, Notice, Segmented, cn } from '../../ui';
import { useAdminPortal } from '../AdminPortalContext';
import { currentUserId, logWellbeingCard } from '../../lib/supabase';
import { LOG_WAIT_MS, flushPending, recordCard, within, type CardInputs, type LogDeps } from '../wellbeing/wellbeingLog';
import { AdminField, AdminFilePick, AdminPanel, fieldProps } from '../AdminUi';
import {
  DEFAULT_PHOTO, buildLayout, canvasToPngBlob, clampPhoto, dragToOffset, photoBounds, preloadLayout, renderWellbeing,
  type PhotoTransform, type WellbeingInput
} from '../wellbeing/wellbeingRender';
import { NAME_MAX_LENGTH, cleanName, wellbeingFileName, type BirthdayRole, type Gender, type WellbeingKind } from '../wellbeing/wellbeingText';

const KINDS: { id: WellbeingKind; label: string; hint: string; icon: LucideIcon }[] = [
  { id: 'condolence', label: 'Ucapan duka cita', hint: 'Orang tua pegawai', icon: Flower2 },
  { id: 'wedding', label: 'Happy Wedding', hint: 'Pegawai menikah', icon: Heart },
  { id: 'baby', label: 'New Baby Born', hint: 'Kelahiran anak', icon: Baby },
  { id: 'birthday', label: 'Happy Birthday', hint: 'Group Head / Dept. Head', icon: Cake }
];
const OTHER_DEPT = '__other__';
const MAX_PHOTO_BYTES = 20 * 1024 * 1024;

type Fields = Required<Omit<WellbeingInput, 'kind'>> & { departmentChoice: string };
interface PhotoState { img: HTMLImageElement; name: string; transform: PhotoTransform }
const EMPTY: Fields = {
  parentName: '', parentGender: 'P', employee: '', department: '', departmentChoice: '', spouse: '',
  babyName: '', babyGender: 'L', role: 'GH', leaderName: ''
};

/** Required fields per greeting type, with the message shown when one is empty. */
function validate(kind: WellbeingKind, f: Fields, hasPhoto: boolean): Record<string, string> {
  const e: Record<string, string> = {};
  const need = (key: keyof Fields, msg: string) => { if (!cleanName(f[key])) e[key] = msg; };
  if (kind === 'condolence') {
    need('parentName', 'Isi nama orang tua pegawai.');
    need('employee', 'Isi nama pegawai.');
    if (!cleanName(f.department)) e.departmentChoice = 'Pilih departemen.';
  } else if (kind === 'wedding') {
    need('employee', 'Isi nama pegawai yang menikah.');
    need('spouse', 'Isi nama pasangan.');
    if (!hasPhoto) e.photo = 'Unggah foto pasangan pengantin.';
  } else if (kind === 'baby') {
    need('babyName', 'Isi nama bayi.');
    need('employee', 'Isi nama pegawai.');
  } else {
    need('leaderName', `Isi nama ${f.role === 'GH' ? 'Group Head' : 'Department Head'}.`);
    if (f.role === 'DH' && !cleanName(f.department)) e.departmentChoice = 'Pilih departemen.';
    if (!hasPhoto) e.photo = 'Unggah foto yang berulang tahun.';
  }
  return e;
}

/** The text printed on the card, for the activity log (never the photo). */
function cardInputs(kind: WellbeingKind, f: Fields): CardInputs {
  const pick: Record<WellbeingKind, (keyof Fields)[]> = {
    condolence: ['parentName', 'parentGender', 'employee', 'department'],
    wedding: ['employee', 'spouse'],
    baby: ['babyName', 'babyGender', 'employee'],
    birthday: f.role === 'DH' ? ['role', 'leaderName', 'department'] : ['role', 'leaderName']
  };
  const out: CardInputs = {};
  for (const k of pick[kind]) { const v = cleanName(String(f[k] ?? '')); if (v) out[k] = v; }
  return out;
}

function canShareFiles(): boolean {
  if (typeof navigator === 'undefined' || !navigator.canShare) return false;
  try {
    return navigator.canShare({ files: [new File([new Uint8Array(1)], 'x.png', { type: 'image/png' })] });
  } catch { return false; }
}

export default function WellbeingTab() {
  const { activeTab, departments } = useAdminPortal();
  const [kind, setKind] = useState<WellbeingKind>('condolence');
  // Each greeting type keeps its own inputs and photo, so a wedding photo or a condolence name
  // never ends up on another card by accident.
  const [forms, setForms] = useState<Record<WellbeingKind, Fields>>({ condolence: EMPTY, wedding: EMPTY, baby: EMPTY, birthday: EMPTY });
  const [photos, setPhotos] = useState<Partial<Record<WellbeingKind, PhotoState>>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const f = forms[kind];
  const photo = photos[kind]?.img || null;
  const photoName = photos[kind]?.name || '';
  const transform = photos[kind]?.transform || DEFAULT_PHOTO;
  const setF = (update: (p: Fields) => Fields) => setForms((all) => ({ ...all, [kind]: update(all[kind]) }));
  const setTransform = (next: PhotoTransform | ((t: PhotoTransform) => PhotoTransform)) =>
    setPhotos((all) => {
      const cur = all[kind];
      if (!cur) return all;
      return { ...all, [kind]: { ...cur, transform: typeof next === 'function' ? next(cur.transform) : next } };
    });
  const [status, setStatus] = useState<{ tone: 'info' | 'danger' | 'success'; text: string } | null>(null);
  const [assetsError, setAssetsError] = useState('');
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shareBlob = useRef<Blob | null>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const shareSupported = useMemo(canShareFiles, []);

  const deptNames: string[] = useMemo(
    () => (departments || []).map((d: any) => cleanName(d?.name)).filter(Boolean).sort((a: string, b: string) => a.localeCompare(b, 'id')),
    [departments]
  );

  const input: WellbeingInput = useMemo(() => ({ kind, ...f }), [kind, f]);
  const layout = useMemo(() => buildLayout(input), [input]);
  const usesPhoto = Boolean(layout.photo);
  const open = activeTab === 'wellbeing';

  const set = <K extends keyof Fields>(key: K, value: Fields[K]) => {
    setF((p) => ({ ...p, [key]: value }));
    setErrors((p) => { if (!p[key as string]) return p; const n = { ...p }; delete n[key as string]; return n; });
    setStatus(null);
  };

  const pickDept = (choice: string) => {
    setF((p) => ({ ...p, departmentChoice: choice, department: choice === OTHER_DEPT ? '' : choice }));
    setErrors((p) => { const n = { ...p }; delete n.departmentChoice; return n; });
  };

  // Draw the preview whenever the inputs change (one frame later, so typing stays smooth).
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    shareBlob.current = null;
    const raf = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      preloadLayout(layout)
        .then(() => (cancelled ? undefined : renderWellbeing(canvas, layout, { photo, photoTransform: transform, placeholder: true })))
        .then(() => setAssetsError(''))
        .catch(() => { if (!cancelled) setAssetsError('Templat atau font gagal dimuat. Periksa koneksi lalu muat ulang halaman.'); });
    });
    return () => { cancelled = true; cancelAnimationFrame(raf); };
  }, [open, layout, photo, transform]);

  // Phones share with a file only right after a tap, so keep a finished PNG ready.
  useEffect(() => {
    if (!open || !shareSupported) return;
    const t = window.setTimeout(async () => {
      if (Object.keys(validate(kind, f, Boolean(photo))).length) return;
      try { shareBlob.current = await renderBlob(); } catch { shareBlob.current = null; }
    }, 500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, shareSupported, layout, photo, transform]);

  const renderBlob = useCallback(async () => {
    const out = document.createElement('canvas');
    await preloadLayout(layout);
    await renderWellbeing(out, layout, { photo, photoTransform: transform, placeholder: false });
    return canvasToPngBlob(out);
  }, [layout, photo, transform]);

  const mainName = kind === 'condolence' ? f.parentName : kind === 'wedding' ? `${f.employee} ${f.spouse}` : kind === 'baby' ? f.babyName : f.leaderName;
  const fileName = wellbeingFileName(kind, mainName);

  const checkReady = () => {
    const e = validate(kind, f, Boolean(photo));
    setErrors(e);
    if (Object.keys(e).length) {
      setStatus({ tone: 'danger', text: 'Lengkapi isian yang ditandai dulu.' });
      const first = Object.keys(e)[0];
      document.getElementById(first === 'photo' ? 'wb-photo-zoom' : `wb-${first}`)?.focus();
      return false;
    }
    return true;
  };

  // Log aktivitas: kirim sebelum dialog unduh (Safari iOS membatalkan permintaan saat halaman ditangguhkan),
  // dan kirim ulang catatan yang tertunda setiap kali halaman aktif kembali.
  const logDeps = useMemo<LogDeps>(() => ({
    send: logWellbeingCard,
    currentUid: currentUserId,
    storage: typeof window !== 'undefined' ? window.localStorage : null
  }), []);
  useEffect(() => {
    void flushPending(logDeps);
    const onVisible = () => { if (document.visibilityState === 'visible') void flushPending(logDeps); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onVisible);
    return () => { document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('pageshow', onVisible); };
  }, [logDeps]);

  const download = async () => {
    if (!checkReady()) return;
    setBusy(true);
    try {
      const blob = await renderBlob();
      await within(recordCard(logDeps, kind, 'download', cardInputs(kind, f)), LOG_WAIT_MS);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = fileName;
      document.body.appendChild(a); a.click(); a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setStatus({ tone: 'success', text: `Gambar diunduh: ${fileName} (1588 × 1119 px).` });
    } catch {
      setStatus({ tone: 'danger', text: 'Gambar gagal dibuat. Coba lagi.' });
    } finally { setBusy(false); }
  };

  const share = async () => {
    if (!checkReady()) return;
    const blob = shareBlob.current;
    if (!blob) { setStatus({ tone: 'info', text: 'Gambar sedang disiapkan, ketuk Bagikan sekali lagi.' }); renderBlob().then((b) => { shareBlob.current = b; }).catch(() => {}); return; }
    try {
      await navigator.share({ files: [new File([blob], fileName, { type: 'image/png' })] });
      setStatus({ tone: 'success', text: 'Gambar dikirim ke menu berbagi.' });
      void recordCard(logDeps, kind, 'share', cardInputs(kind, f));
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') setStatus({ tone: 'danger', text: 'Berbagi tidak tersedia, gunakan Unduh lalu kirim dari galeri.' });
    }
  };

  const onPhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setErrors((p) => ({ ...p, photo: 'Pilih berkas gambar (JPG, PNG, atau WebP).' })); return; }
    if (file.size > MAX_PHOTO_BYTES) { setErrors((p) => ({ ...p, photo: 'Ukuran foto maksimal 20 MB.' })); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      setPhotos((all) => ({ ...all, [kind]: { img, name: file.name, transform: DEFAULT_PHOTO } }));
      setErrors((p) => { const n = { ...p }; delete n.photo; return n; });
      setStatus(null);
    };
    img.onerror = () => { URL.revokeObjectURL(url); setErrors((p) => ({ ...p, photo: 'Foto tidak bisa dibaca peramban ini. Coba format JPG atau PNG.' })); };
    img.src = url;
  };

  const clearPhoto = () => setPhotos((all) => { const n = { ...all }; delete n[kind]; return n; });
  const updateTransform = (next: Partial<PhotoTransform>) => {
    if (!layout.photo || !photo) return;
    setTransform((t) => clampPhoto(layout.photo!, photo, { ...t, ...next }));
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!photo || !layout.photo) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !layout.photo || !photo) return;
    const { dx, dy } = dragToOffset(layout.photo, e.clientX - d.x, e.clientY - d.y, e.currentTarget.getBoundingClientRect().width);
    drag.current = { ...d, x: e.clientX, y: e.clientY };
    setTransform((t) => clampPhoto(layout.photo!, photo, { ...t, x: t.x + dx, y: t.y + dy }));
  };
  const onPointerUp = () => { drag.current = null; };

  if (!open) return null;

  const err = (k: string) => errors[k] || null;
  const textInput = (key: keyof Fields, label: string, placeholder: string, hint?: string) => (
    <AdminField id={`wb-${key}`} label={label} required error={err(key)} hint={hint}>
      <input {...fieldProps(`wb-${key}`, err(key))} type="text" autoComplete="off" maxLength={NAME_MAX_LENGTH} value={String(f[key])}
        placeholder={placeholder} onChange={(e) => set(key, e.target.value as never)} />
    </AdminField>
  );
  const genderPick = (key: 'parentGender' | 'babyGender', label: string, words: [string, string]) => (
    <div className="min-w-0">
      <p className="m-0 mb-1.5 text-[0.86rem] font-bold text-ink">{label}<span className="text-loyal-ink" aria-hidden="true"> *</span></p>
      <Segmented label={label} options={([['L', words[0]], ['P', words[1]]] as [Gender, string][]).map(([g, text]) => ({
        key: g, label: text, active: f[key] === g, onClick: () => set(key, g)
      }))} />
    </div>
  );
  const deptSelect = (label: string) => (
    <div className="flex flex-col gap-3">
      <AdminField id="wb-departmentChoice" label={label} required error={err('departmentChoice')}>
        <select {...fieldProps('wb-departmentChoice', err('departmentChoice'), 'cursor-pointer')} value={f.departmentChoice} onChange={(e) => pickDept(e.target.value)}>
          <option value="">Pilih departemen…</option>
          {deptNames.map((n) => <option key={n} value={n}>{n}</option>)}
          <option value={OTHER_DEPT}>Lainnya (ketik manual)</option>
        </select>
      </AdminField>
      {f.departmentChoice === OTHER_DEPT && (
        <AdminField id="wb-department" label="Nama departemen" required>
          <input {...fieldProps('wb-department', null)} type="text" autoComplete="off" maxLength={NAME_MAX_LENGTH} value={f.department}
            placeholder="Mis. IT Data Platform Development" onChange={(e) => set('department', e.target.value)} />
        </AdminField>
      )}
    </div>
  );

  const bounds = layout.photo && photo ? photoBounds(layout.photo, photo, transform.zoom) : null;

  return (
    <AdminPanel id="admin-wellbeing" title="Social Wellbeing Generator"
      description="Buat kartu ucapan duka cita, pernikahan, kelahiran, dan ulang tahun dari templat tim multimedia, lalu unduh PNG resolusi 2× (1588 × 1119 px) untuk dikirim ke grup WhatsApp.">
      <div role="radiogroup" aria-label="Jenis ucapan" className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {KINDS.map((k) => {
          const Icon = k.icon; const active = kind === k.id;
          return (
            <button key={k.id} type="button" role="radio" aria-checked={active} data-wellbeing-kind={k.id}
              onClick={() => { setKind(k.id); setErrors({}); setStatus(null); }}
              className={cn('flex min-h-[72px] cursor-pointer flex-col items-start justify-center gap-1 rounded-2xl border px-4 py-3 text-left [font:inherit]',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy',
                active ? 'border-navy bg-navy text-white' : 'border-line bg-surface text-ink hover:border-line-strong')}>
              <span className="inline-flex items-center gap-2 font-extrabold"><Icon size={18} aria-hidden="true" />{k.label}</span>
              <span className={cn('text-[0.8rem]', active ? 'text-white' : 'text-muted')}>{k.hint}</span>
            </button>
          );
        })}
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <form className="flex flex-col gap-4 rounded-2xl border border-line bg-subtle p-4 sm:p-5" noValidate
          onSubmit={(e) => { e.preventDefault(); download(); }} aria-label="Data ucapan">
          {kind === 'condolence' && (<>
            {textInput('parentName', 'Nama orang tua pegawai', 'Nama almarhum/almarhumah')}
            {genderPick('parentGender', 'Jenis kelamin orang tua', ['Laki-laki (Ayahanda)', 'Perempuan (Ibunda)'])}
            {textInput('employee', 'Nama pegawai', 'Nama rekan APD')}
            {deptSelect('Departemen')}
          </>)}
          {kind === 'wedding' && (<>
            {textInput('employee', 'Nama pegawai yang menikah', 'Ditulis di atas')}
            {textInput('spouse', 'Nama pasangan', 'Ditulis di bawah')}
          </>)}
          {kind === 'baby' && (<>
            {textInput('babyName', 'Nama bayi', 'Ditulis dengan huruf kapital')}
            {genderPick('babyGender', 'Jenis kelamin bayi', ['Laki-laki (biru)', 'Perempuan (merah muda)'])}
            {textInput('employee', 'Nama pegawai', 'Orang tua bayi')}
          </>)}
          {kind === 'birthday' && (<>
            <div className="min-w-0">
              <p className="m-0 mb-1.5 text-[0.86rem] font-bold text-ink">Jabatan<span className="text-loyal-ink" aria-hidden="true"> *</span></p>
              <Segmented label="Jabatan" options={(['GH', 'DH'] as BirthdayRole[]).map((r) => ({
                key: r, label: r === 'GH' ? 'Group Head' : 'Department Head', active: f.role === r, onClick: () => set('role', r)
              }))} />
            </div>
            {textInput('leaderName', `Nama ${f.role === 'GH' ? 'Group Head' : 'Department Head'}`, 'Nama lengkap')}
            {f.role === 'DH' ? deptSelect('Departemen') : <p className="m-0 text-[0.84rem] text-muted">Templat Group Head memakai nama grup tetap: IT Application Delivery.</p>}
          </>)}

          {usesPhoto && (
            <fieldset className="m-0 flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface p-3.5">
              <legend className="px-1 text-[0.86rem] font-bold text-ink">Foto<span className="text-loyal-ink" aria-hidden="true"> *</span></legend>
              <div className="flex flex-wrap items-center gap-2">
                <AdminFilePick label={photo ? 'Ganti foto' : 'Pilih foto'} icon={<ImagePlus size={16} aria-hidden="true" />} accept="image/jpeg,image/png,image/webp" onChange={onPhoto} />
                {photo && <Button variant="ghost" size="sm" icon={<Trash2 size={15} aria-hidden="true" />} onClick={clearPhoto}>Hapus foto</Button>}
              </div>
              {photoName && <p className="m-0 break-all text-[0.82rem] text-muted">{photoName}</p>}
              {err('photo') && <p className="m-0 text-[0.82rem] font-semibold text-loyal-ink" role="alert">{err('photo')}</p>}
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="flex flex-col gap-1 text-[0.82rem] font-bold text-ink" htmlFor="wb-photo-zoom">Perbesar
                  <input id="wb-photo-zoom" type="range" min={1} max={4} step={0.01} value={transform.zoom} disabled={!photo}
                    onChange={(e) => updateTransform({ zoom: Number(e.target.value) })} className="accent-navy" />
                </label>
                <label className="flex flex-col gap-1 text-[0.82rem] font-bold text-ink" htmlFor="wb-photo-x">Geser kiri–kanan
                  <input id="wb-photo-x" type="range" min={-(bounds?.maxX || 0)} max={bounds?.maxX || 0} step={0.001} value={transform.x}
                    disabled={!photo || !bounds?.maxX} onChange={(e) => updateTransform({ x: Number(e.target.value) })} className="accent-navy" />
                </label>
                <label className="flex flex-col gap-1 text-[0.82rem] font-bold text-ink" htmlFor="wb-photo-y">Geser atas–bawah
                  <input id="wb-photo-y" type="range" min={-(bounds?.maxY || 0)} max={bounds?.maxY || 0} step={0.001} value={transform.y}
                    disabled={!photo || !bounds?.maxY} onChange={(e) => updateTransform({ y: Number(e.target.value) })} className="accent-navy" />
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="m-0 text-[0.8rem] text-muted">Seret foto di pratinjau untuk mengatur posisi. Foto diproses di perangkat ini dan tidak diunggah ke server.</p>
                {photo && <Button variant="ghost" size="sm" icon={<RotateCcw size={15} aria-hidden="true" />} onClick={() => setTransform(DEFAULT_PHOTO)}>Atur ulang</Button>}
              </div>
            </fieldset>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="gold" loading={busy} icon={<Download size={16} aria-hidden="true" />}>Unduh PNG</Button>
            {shareSupported && <Button variant="secondary" icon={<Share2 size={16} aria-hidden="true" />} onClick={share}>Bagikan</Button>}
          </div>
          {status && <Notice tone={status.tone} className="py-2.5" >{status.text}</Notice>}
        </form>

        <div className="order-first flex min-w-0 flex-col gap-2 xl:sticky xl:top-24 xl:order-none">
          <p className="m-0 text-[0.86rem] font-bold text-ink">Pratinjau</p>
          {assetsError && <Notice tone="danger">{assetsError}</Notice>}
          <canvas ref={canvasRef} width={1588} height={1119} data-wellbeing-preview
            role="img" aria-label={`Pratinjau kartu ${KINDS.find((k) => k.id === kind)?.label || ''}`}
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
            className={cn('block h-auto w-full rounded-2xl border border-line bg-subtle shadow-card', usesPhoto && photo && 'cursor-grab touch-none active:cursor-grabbing')} />
          <p className="m-0 text-[0.8rem] text-muted">
            Data yang diketik tidak disimpan. Nama dan foto hanya dipakai untuk membuat gambar ini.
            {kind === 'baby' && ' Huruf nama bayi dan deskripsi memakai font pengganti yang mirip templat Canva.'}
          </p>
        </div>
      </div>
    </AdminPanel>
  );
}
