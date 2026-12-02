import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Eye, EyeOff, KeyRound } from 'lucide-react';
import { Button, fieldClass } from '../ui';
import { loginSchema, type LoginValues } from './validation/schemas';

interface AdminLoginFormProps {
  /** Signs in with Supabase Auth; rejects with a user-facing message. */
  onLogin: (email: string, password: string) => Promise<unknown>;
  showToast: (message: string, type?: string) => void;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return <p id={id} className="m-0 mt-1.5 flex items-center gap-1.5 text-[0.84rem] font-semibold text-loyal-ink"><AlertCircle size={14} aria-hidden="true" />{message}</p>;
}

/**
 * Admin sign-in form (react-hook-form + zod). Errors appear on submit and a field's error clears
 * as soon as it is edited.
 */
export default function AdminLoginForm({ onLogin, showToast }: AdminLoginFormProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const { register, handleSubmit, clearErrors, resetField, formState: { errors, isSubmitting } } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { loginEmail: '', loginPassword: '' },
    mode: 'onSubmit',
    reValidateMode: 'onSubmit'
  });

  const submit = handleSubmit(async ({ loginEmail, loginPassword }) => {
    setLoginError('');
    try {
      await onLogin(loginEmail, loginPassword);
      resetField('loginPassword');
      showToast('Berhasil masuk! Selamat datang di Admin Portal', 'success');
    } catch (err) {
      setLoginError((err as Error)?.message || 'Gagal memverifikasi kredensial');
    }
  });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {loginError && <p role="alert" className="m-0 rounded-xl bg-loyal-tint px-4 py-3 text-[0.9rem] font-semibold text-loyal-ink">{loginError}</p>}
      <div>
        <label htmlFor="admin-email" className="mb-2 block text-[0.9rem] font-bold text-ink">Email Admin <span className="text-loyal-ink" aria-hidden="true">*</span></label>
        <input id="admin-email" type="email" autoComplete="username" placeholder="nama@bankmandiri.co.id" disabled={isSubmitting}
          aria-invalid={Boolean(errors.loginEmail) || undefined} aria-describedby={errors.loginEmail ? 'admin-email-err' : undefined}
          className={fieldClass(Boolean(errors.loginEmail))} {...register('loginEmail', { onChange: () => clearErrors('loginEmail') })} />
        <FieldError id="admin-email-err" message={errors.loginEmail?.message} />
      </div>
      <div>
        <label htmlFor="admin-password" className="mb-2 block text-[0.9rem] font-bold text-ink">Password <span className="text-loyal-ink" aria-hidden="true">*</span></label>
        <div className="relative">
          <input id="admin-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Masukkan password" disabled={isSubmitting}
            aria-invalid={Boolean(errors.loginPassword) || undefined} aria-describedby={errors.loginPassword ? 'admin-password-err' : undefined}
            className={fieldClass(Boolean(errors.loginPassword), 'pr-12')} {...register('loginPassword', { onChange: () => clearErrors('loginPassword') })} />
          <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'} aria-pressed={showPassword}
            className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 cursor-pointer place-items-center rounded-lg border-0 bg-transparent text-muted hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-navy">
            {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
        <FieldError id="admin-password-err" message={errors.loginPassword?.message} />
      </div>
      <Button type="submit" variant="primary" size="lg" className="mt-1 w-full" loading={isSubmitting} icon={<KeyRound size={17} aria-hidden="true" />}>
        {isSubmitting ? 'Memverifikasi…' : 'Masuk'}
      </Button>
    </form>
  );
}
