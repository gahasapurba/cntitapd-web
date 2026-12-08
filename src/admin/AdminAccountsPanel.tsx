import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ShieldCheck, Trash2 } from 'lucide-react';
import { listAdminProfiles, assignAdminRole, revokeAdminRole, type AdminProfile, type AppItem } from '../lib/supabase';
import { adminAccountSchema, type AdminAccountValues } from './validation/schemas';
import { Button, Dialog, Notice } from '../ui';
import { AdminEmpty, AdminField, AdminFormBox, AdminList, AdminListHeader, AdminPanel, AdminRow, RowAction, StatusChip, fieldProps } from './AdminUi';

const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super Admin',
  division_admin: 'Admin Divisi'
};

/**
 * Super admin panel to grant or revoke admin access. Accounts themselves are created in
 * Supabase Authentication; this panel attaches a role (and division for division admins).
 */
interface AdminAccountsPanelProps {
  divisions?: AppItem[];
  currentUserId?: string;
  showToast?: (message: string, type?: string) => void;
}

export default function AdminAccountsPanel({ divisions = [], currentUserId, showToast }: AdminAccountsPanelProps) {
  const [admins, setAdmins] = useState<AdminProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // Server-side failure (validation messages come from the form below).
  const [error, setError] = useState('');
  const [revoking, setRevoking] = useState<AdminProfile | null>(null);
  const [isRevoking, setIsRevoking] = useState(false);
  const {
    register,
    handleSubmit,
    watch,
    resetField,
    formState: { errors, isSubmitting: isSaving }
  } = useForm<AdminAccountValues>({
    resolver: zodResolver(adminAccountSchema),
    defaultValues: { email: '', displayName: '', role: 'division_admin', divisionId: '' },
    // Like before: a message stays until the form is submitted again.
    reValidateMode: 'onSubmit'
  });
  const role = watch('role');
  const emailError = errors.email?.message || null;
  const divisionError = errors.divisionId?.message || null;

  const loadAdmins = useCallback(async () => {
    setIsLoading(true);
    try {
      setAdmins(await listAdminProfiles());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdmins();
  }, [loadAdmins]);

  const divisionName = (id: string | null) => divisions.find(d => d.id === id)?.name || '-';
  // The database enforces the same rules (migration 20261209000000); this only hides buttons that would be refused.
  const iAmOwner = admins.some(a => a.userId === currentUserId && a.isOwner);
  const canRevoke = (admin: AdminProfile) => admin.userId !== currentUserId && !admin.isOwner && (admin.role !== 'super_admin' || iAmOwner);

  const handleAssign = handleSubmit(
    async ({ email, displayName, role: selectedRole, divisionId }) => {
      setError('');
      try {
        await assignAdminRole(email.trim(), selectedRole, selectedRole === 'division_admin' ? divisionId : null, displayName.trim());
        showToast?.(`Akses ${ROLE_LABELS[selectedRole]} diberikan ke ${email.trim()}`);
        resetField('email');
        resetField('displayName');
        await loadAdmins();
      } catch (err) {
        setError((err as Error).message);
      }
    },
    () => setError('')
  );

  const confirmRevoke = async () => {
    const admin = revoking;
    if (!admin) return;
    setIsRevoking(true);
    try {
      await revokeAdminRole(admin.userId);
      showToast?.(`Akses admin ${admin.email} dicabut`);
      setRevoking(null);
      await loadAdmins();
    } catch (err) {
      showToast?.((err as Error).message, 'error');
    } finally {
      setIsRevoking(false);
    }
  };

  return (
    <AdminPanel id="admin-accounts" title="Kelola admin"
      description="Buat akun terlebih dahulu di Supabase → Authentication → Users, lalu berikan perannya di sini. Admin Divisi hanya dapat mengelola pengurus, acara, formulir, pendaftaran, dan galeri divisinya. Akun Pemilik tidak dapat dicabut, dan hanya Pemilik yang dapat mencabut atau menurunkan Super Admin lain.">
      <AdminFormBox title="Beri akses admin" onSubmit={handleAssign}>
        <div className="grid gap-4 md:grid-cols-2">
          <AdminField id="admin-acc-email" label="Email akun" required error={emailError}>
            <input {...fieldProps('admin-acc-email', emailError)} type="email" {...register('email')} placeholder="nama@bankmandiri.co.id" autoComplete="off" />
          </AdminField>
          <AdminField id="admin-acc-name" label="Nama tampilan" hint="Opsional">
            <input {...fieldProps('admin-acc-name')} type="text" {...register('displayName')} autoComplete="off" />
          </AdminField>
          <AdminField id="admin-acc-role" label="Peran" required>
            <select {...fieldProps('admin-acc-role', null, 'cursor-pointer')} {...register('role')}>
              <option value="division_admin">{ROLE_LABELS.division_admin}</option>
              <option value="super_admin">{ROLE_LABELS.super_admin}</option>
            </select>
          </AdminField>
          {role === 'division_admin' && (
            <AdminField id="admin-acc-division" label="Divisi" required error={divisionError}>
              <select {...fieldProps('admin-acc-division', divisionError, 'cursor-pointer')} {...register('divisionId')}>
                <option value="">Pilih divisi…</option>
                {divisions.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </AdminField>
          )}
        </div>
        {error && <Notice tone="danger" title="Akses belum tersimpan"><span role="alert">{error}</span></Notice>}
        <Button type="submit" variant="gold" className="self-end" loading={isSaving} icon={<ShieldCheck size={16} aria-hidden="true" />}>Simpan akses</Button>
      </AdminFormBox>

      <div className="flex flex-col gap-4">
        <AdminListHeader title={`Daftar admin (${admins.length})`} />
        {isLoading ? <AdminEmpty>Memuat daftar admin…</AdminEmpty> : admins.length === 0 ? <AdminEmpty>Belum ada admin.</AdminEmpty> : (
          <AdminList label="Daftar admin">
            {admins.map(admin => (
              <AdminRow key={admin.userId} actions={canRevoke(admin) && (
                <RowAction danger icon={<Trash2 size={14} aria-hidden="true" />} label={`Cabut akses ${admin.email}`} onClick={() => setRevoking(admin)}>Cabut akses</RowAction>
              )}>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="m-0 text-[1rem] font-extrabold leading-snug text-ink">{admin.displayName || admin.email}</h4>
                  <StatusChip tone={admin.role === 'super_admin' ? 'gold' : 'navy'}>{ROLE_LABELS[admin.role] || admin.role}</StatusChip>
                  {admin.isOwner && <StatusChip tone="success">Pemilik</StatusChip>}
                  {admin.userId === currentUserId && <StatusChip tone="neutral">Anda</StatusChip>}
                </div>
                <p className="m-0 mt-1 break-all text-[0.9rem] text-muted">
                  {admin.email}{admin.role === 'division_admin' && ` · ${divisionName(admin.divisionId)}`}
                </p>
              </AdminRow>
            ))}
          </AdminList>
        )}
      </div>

      <Dialog open={Boolean(revoking)} onClose={() => !isRevoking && setRevoking(null)} role="alertdialog" size="sm"
        title="Cabut akses admin?"
        description={revoking ? <>Akun <strong>{revoking.email}</strong> tidak lagi bisa masuk ke portal admin. Akunnya sendiri tetap ada di Supabase dan aksesnya bisa diberikan lagi.</> : null}
        footer={<>
          <Button variant="secondary" onClick={() => setRevoking(null)} disabled={isRevoking} data-autofocus>Batal</Button>
          <Button variant="danger" onClick={confirmRevoke} loading={isRevoking} icon={<Trash2 size={15} aria-hidden="true" />}>Cabut akses</Button>
        </>}>
        {null}
      </Dialog>
    </AdminPanel>
  );
}
