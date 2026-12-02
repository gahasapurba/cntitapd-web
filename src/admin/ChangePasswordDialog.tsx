import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { changeOwnPassword } from '../lib/supabase';
import { Button, Dialog, Notice } from '../ui';
import { AdminField, fieldProps } from './AdminUi';
import { PASSWORD_MIN, passwordChangeSchema, type PasswordChangeValues } from './validation/schemas';

const EMPTY: PasswordChangeValues = { currentPassword: '', newPassword: '', confirmPassword: '' };

/** Lets a signed-in admin change their own password (current password required). */
export default function ChangePasswordDialog({ open, onClose, email, showToast }: {
  open: boolean; onClose: () => void; email?: string; showToast: (message: string, type?: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  const [serverError, setServerError] = useState('');
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<PasswordChangeValues>({
    resolver: zodResolver(passwordChangeSchema), defaultValues: EMPTY, reValidateMode: 'onSubmit'
  });

  useEffect(() => {
    if (open) { reset(EMPTY); setServerError(''); setVisible(false); }
  }, [open, reset]);

  const submit = handleSubmit(async ({ currentPassword, newPassword }) => {
    setServerError('');
    try {
      await changeOwnPassword(currentPassword, newPassword);
      showToast('Password berhasil diganti. Gunakan password baru saat masuk berikutnya.');
      onClose();
    } catch (err) {
      setServerError((err as Error).message);
    }
  });

  const type = visible ? 'text' : 'password';
  const e = (k: keyof PasswordChangeValues) => errors[k]?.message || null;
  return (
    <Dialog open={open} onClose={() => !isSubmitting && onClose()} size="sm" eyebrow="Akun admin" title="Ganti password"
      description={email ? <>Untuk akun <strong className="text-ink">{email}</strong>.</> : undefined}
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>Batal</Button>
        <Button variant="gold" type="submit" form="change-password-form" loading={isSubmitting} icon={<KeyRound size={16} aria-hidden="true" />}>Simpan password</Button>
      </>}>
      <form id="change-password-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        {/* Lets password managers attach the new password to the right account. */}
        <input type="text" name="username" autoComplete="username" value={email || ''} readOnly hidden />
        <AdminField id="pw-current" label="Password saat ini" required error={e('currentPassword')}>
          <input {...fieldProps('pw-current', e('currentPassword'))} type={type} autoComplete="current-password" {...register('currentPassword')} />
        </AdminField>
        <AdminField id="pw-new" label="Password baru" required error={e('newPassword')} hint={`Minimal ${PASSWORD_MIN} karakter, kombinasi huruf dan angka`}>
          <input {...fieldProps('pw-new', e('newPassword'))} type={type} autoComplete="new-password" {...register('newPassword')} />
        </AdminField>
        <AdminField id="pw-confirm" label="Ulangi password baru" required error={e('confirmPassword')}>
          <input {...fieldProps('pw-confirm', e('confirmPassword'))} type={type} autoComplete="new-password" {...register('confirmPassword')} />
        </AdminField>
        <Button size="sm" variant="ghost" className="self-start" aria-pressed={visible} onClick={() => setVisible((v) => !v)}
          icon={visible ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}>
          {visible ? 'Sembunyikan password' : 'Tampilkan password'}
        </Button>
        {serverError && <Notice tone="danger" title="Password belum diganti"><span role="alert">{serverError}</span></Notice>}
      </form>
    </Dialog>
  );
}
