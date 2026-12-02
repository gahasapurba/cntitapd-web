import { useState, type ChangeEvent } from 'react';
import { ArrowLeft, ClipboardList, Cloud, Download, KeyRound, LogOut, RefreshCw, Upload } from 'lucide-react';
import { Button, Chip, cn } from '../ui';
import { useAdminPortal } from './AdminPortalContext';
import ChangePasswordDialog from './ChangePasswordDialog';

const SYNC_UI: Record<string, { label: string; tone: 'success' | 'gold' | 'danger' }> = {
  syncing: { label: 'Menyinkronkan…', tone: 'gold' },
  synced: { label: 'Tersinkron', tone: 'success' },
  error: { label: 'Sebagian data gagal dimuat', tone: 'danger' }
};

/** Title, signed-in account, sync state and portal actions (report, backup, restore, refresh, sign out). */
export default function AdminHeaderBar() {
  const {
    activeTenure, adminProfile, announcementBar, aspirasiList, brandAssets, divisions, eventRsvps, events, faqs, forms, galleries, isSuperAdmin,
    kudosList, luckyDraws, members, onAdminLogout, onBack, onResetDefault, onRestoreBackup, pageVisibility, roleQuotas, setDeleteConfirm,
    setShowExecutiveReportModal, showToast, submissions, syncStatus, tenureRoles, tenures
  } = useAdminPortal();
  const sync = SYNC_UI[syncStatus] || SYNC_UI.synced;
  const [passwordOpen, setPasswordOpen] = useState(false);
  const divisionName = adminProfile?.divisionId ? divisions.find((d: any) => d.id === adminProfile.divisionId)?.name : null;

  const downloadBackup = () => {
    const snapshot = {
      meta: { app: 'CNT IT APD Portal', exportedAt: new Date().toISOString(), activeTenureId: activeTenure?.id || '' },
      tenures, divisions, members, events, galleries, kudosList, aspirasiList, forms, submissions, brandAssets, eventRsvps, luckyDraws,
      tenureRoles, roleQuotas, faqs, pageVisibility, announcementBar
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Backup_CNT_IT_APD_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Snapshot Backup Penuh (.json) seluruh 13 tabel berhasil diunduh!');
  };

  const restoreFromFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const parsed = JSON.parse(String(evt.target?.result || '{}'));
        if (!parsed || typeof parsed !== 'object' || (!Array.isArray(parsed.members) && !Array.isArray(parsed.events))) {
          showToast('Format file Backup (.json) tidak valid', 'error');
          return;
        }
        await onRestoreBackup(parsed);
        showToast('Seluruh data berhasil dipulihkan dari file Backup & disinkronkan ke Cloud!');
      } catch (err: any) {
        showToast('Gagal membaca file Backup (.json)', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <header className="flex flex-col gap-4 rounded-[20px] border border-line bg-surface p-5 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 flex-col gap-2">
        <Button variant="ghost" size="sm" className="self-start px-2" onClick={onBack} icon={<ArrowLeft size={16} aria-hidden="true" />}>Kembali ke situs</Button>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="m-0 text-[1.55rem] font-extrabold tracking-[-0.01em] text-ink">Admin portal</h1>
          <Chip tone={sync.tone} title="Perubahan otomatis tersimpan di database sehingga sama di semua perangkat"><Cloud size={13} aria-hidden="true" />{sync.label}</Chip>
        </div>
        {adminProfile && (
          <p className="m-0 text-[0.88rem] text-muted">
            Masuk sebagai <strong className="text-ink">{adminProfile.displayName || adminProfile.email}</strong>
            {' · '}{isSuperAdmin ? 'Super admin' : `Admin divisi${divisionName ? ` ${divisionName}` : ''}`}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2 lg:justify-end">
        <Button size="sm" variant="gold" onClick={() => setShowExecutiveReportModal(true)} icon={<ClipboardList size={15} aria-hidden="true" />}
          title="Buka dan cetak laporan eksekutif / LPJ periode kepengurusan">Laporan LPJ</Button>
        <Button size="sm" variant="secondary" onClick={downloadBackup} icon={<Download size={15} aria-hidden="true" />}
          title="Unduh backup penuh (.json) seluruh data">Backup</Button>
        {onRestoreBackup && (
          <label title="Pulihkan seluruh data dari file backup (.json)"
            className={cn('inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-[0.82rem] font-bold text-ink hover:border-line-strong',
              'focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-navy')}>
            <Upload size={15} aria-hidden="true" /> Pulihkan
            <input type="file" accept=".json,application/json" className="sr-only" onChange={restoreFromFile} />
          </label>
        )}
        {onResetDefault && (
          <Button size="sm" variant="secondary" onClick={() => setDeleteConfirm({ type: 'reset_all', id: 'reset', name: 'Sync Data' })}
            icon={<RefreshCw size={15} aria-hidden="true" />} title="Muat ulang data terbaru dari database">Sinkron ulang</Button>
        )}
        <Button size="sm" variant="secondary" onClick={() => setPasswordOpen(true)} icon={<KeyRound size={15} aria-hidden="true" />}>Ganti password</Button>
        <Button size="sm" variant="ghost" icon={<LogOut size={15} aria-hidden="true" />}
          onClick={async () => { try { await onAdminLogout(); } catch (err: any) { showToast(err.message || 'Gagal keluar dari sesi admin', 'error'); } }}>
          Keluar
        </Button>
      </div>
      <ChangePasswordDialog open={passwordOpen} onClose={() => setPasswordOpen(false)} email={adminProfile?.email} showToast={showToast} />
    </header>
  );
}
