// Form and list pieces for CertificatesTab in this site's style. bapekkris-web has its own kit.tsx with the same names.
import { useState, type ChangeEvent, type ReactNode } from 'react';
import { Button, Dialog, Notice, fieldClass } from '../../ui';
import { AdminEmpty, AdminField, AdminFilePick, AdminPanel, StatusChip, fieldProps } from '../AdminUi';
export { formatWaPhone } from '../adminShared';
export { Button, ButtonLink, cn } from '../../ui';
export { AdminEmpty as Empty };

export const STRONG = 'font-extrabold';
export const BOX = 'rounded-2xl';

export function Panel({ id, title, description, actions, children }: { id: string; title: string; description: string; actions: ReactNode; children: ReactNode }) {
  return <AdminPanel id={id} title={title} description={description} actions={actions}>{children}</AdminPanel>;
}

interface FieldProps { id: string; label: string; hint?: ReactNode; required?: boolean; value: string; onChange: (v: string) => void; maxLength?: number; placeholder?: string; className?: string }
export function TextField({ id, label, hint, required, value, onChange, className, ...rest }: FieldProps) {
  return <AdminField id={id} label={label} hint={hint} required={required} className={className}><input {...fieldProps(id)} value={value} onChange={(e) => onChange(e.target.value)} {...rest} /></AdminField>;
}
export function AreaField({ id, label, hint, required, value, onChange, rows = 2, className, ...rest }: FieldProps & { rows?: number }) {
  return <AdminField id={id} label={label} hint={hint} required={required} className={className}><textarea {...fieldProps(id, null, 'py-3')} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} {...rest} /></AdminField>;
}
export function SelectField({ id, label, hint, value, onChange, children, className }: Pick<FieldProps, 'id' | 'label' | 'hint' | 'value' | 'onChange' | 'className'> & { children: ReactNode }) {
  return <AdminField id={id} label={label} hint={hint} className={className}><select {...fieldProps(id)} value={value} onChange={(e) => onChange(e.target.value)}>{children}</select></AdminField>;
}
/** Input inside a list row, named for screen readers only. */
export function RowInput({ label, value, onChange, maxLength, disabled }: { label: string; value: string; onChange: (v: string) => void; maxLength: number; disabled?: boolean }) {
  return <input aria-label={label} value={value} maxLength={maxLength} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={fieldClass(false, 'min-w-0 text-[0.9rem] disabled:opacity-55')} />;
}
export function FilePick({ label, icon, onChange }: { label: string; icon: ReactNode; onChange: (e: ChangeEvent<HTMLInputElement>) => void }) {
  return <AdminFilePick label={label} icon={icon} accept="image/png,image/jpeg,image/webp" onChange={onChange} />;
}
export function Tag({ tone, children }: { tone: 'success' | 'neutral' | 'danger'; children: ReactNode }) {
  return <StatusChip tone={tone}>{children}</StatusChip>;
}
export function ErrorNote({ children }: { children: ReactNode }) {
  return <Notice tone="danger"><span role="alert">{children}</span></Notice>;
}

interface Ask { title: string; message: string; confirmLabel: string; danger?: boolean }
/** Promise-based confirmation; render the second value once. */
export function useConfirm(): [(ask: Ask) => Promise<boolean>, ReactNode] {
  const [pending, setPending] = useState<(Ask & { resolve: (ok: boolean) => void }) | null>(null);
  const settle = (ok: boolean) => { pending?.resolve(ok); setPending(null); };
  return [
    (ask) => new Promise<boolean>((resolve) => setPending({ ...ask, resolve })),
    <Dialog key="confirm" open={pending !== null} onClose={() => settle(false)} title={pending?.title || ''} size="sm" role="alertdialog"
      footer={<><Button variant="secondary" onClick={() => settle(false)}>Batal</Button><Button variant={pending?.danger ? 'danger' : 'primary'} onClick={() => settle(true)} data-autofocus>{pending?.confirmLabel}</Button></>}>
      <p className="m-0 text-[0.95rem] leading-relaxed text-muted">{pending?.message}</p>
    </Dialog>
  ];
}
