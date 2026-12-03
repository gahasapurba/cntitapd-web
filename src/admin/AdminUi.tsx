import type { ChangeEvent, FormEvent, ReactNode } from 'react';
import { Search } from 'lucide-react';
import { Card, Chip, cn, fieldClass, type ChipTone } from '../ui';

// Shared building blocks for the Admin Portal tabs (dashboard concept B).

/** A tab's main card: title, short description, optional actions on the right. */
export function AdminPanel({ title, description, actions, children, id }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; id?: string }) {
  const titleId = id ? `${id}-title` : undefined;
  return (
    <Card as="section" id={id} padding="lg" aria-labelledby={titleId} className="flex min-w-0 scroll-mt-24 flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={titleId} className="m-0 text-[1.3rem] font-extrabold leading-tight text-ink">{title}</h2>
          {description && <p className="m-0 mt-1 max-w-[70ch] text-[0.9rem] leading-relaxed text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </Card>
  );
}

/** Tinted box that holds a create form. */
export function AdminFormBox({ title, children, onSubmit }: { title?: ReactNode; children: ReactNode; onSubmit?: (e: FormEvent<HTMLFormElement>) => void }) {
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4 rounded-2xl border border-line bg-subtle p-4 sm:p-5">
      {title && <h3 className="m-0 text-[1rem] font-extrabold text-ink">{title}</h3>}
      {children}
    </form>
  );
}

/** Label + control + error/hint. Pass the control's id so the label and messages are linked. */
export function AdminField({ id, label, required, error, hint, children, className }: { id: string; label: ReactNode; required?: boolean; error?: string | null; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className="mb-1.5 block text-[0.86rem] font-bold text-ink">
        {label}{required && <span className="text-loyal-ink" aria-hidden="true"> *</span>}
      </label>
      {children}
      {error ? <p id={`${id}-error`} className="m-0 mt-1.5 text-[0.82rem] font-semibold text-loyal-ink">{error}</p>
        : hint ? <p id={`${id}-hint`} className="m-0 mt-1.5 text-[0.8rem] text-muted">{hint}</p> : null}
    </div>
  );
}

/** Props for an input inside AdminField: id, aria-invalid/aria-describedby and the field classes. */
export function fieldProps(id: string, error?: string | null, extra?: string) {
  return {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : undefined,
    className: fieldClass(Boolean(error), extra)
  } as const;
}

/** Heading of a list ("Daftar FAQ (5 dari 7)") with filters on the right. */
export function AdminListHeader({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <h3 className="m-0 text-[1.02rem] font-extrabold text-ink lg:shrink-0 lg:whitespace-nowrap">{title}</h3>
      {children && <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">{children}</div>}
    </div>
  );
}

export function AdminSearch({ id, label, value, onChange, placeholder }: { id: string; label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative sm:w-64">
      <label htmlFor={id} className="sr-only">{label}</label>
      <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-dim" aria-hidden="true" />
      <input id={id} type="search" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={fieldClass(false, 'min-h-10 pl-10 text-[0.9rem]')} />
    </div>
  );
}

export function AdminSelect({ id, label, value, onChange, children, className }: { id: string; label: string; value: string; onChange: (v: string) => void; children: ReactNode; className?: string }) {
  return (
    <div className={cn('sm:w-auto', className)}>
      <label htmlFor={id} className="sr-only">{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={fieldClass(false, 'min-h-10 cursor-pointer text-[0.9rem] font-semibold sm:w-auto sm:min-w-44')}>{children}</select>
    </div>
  );
}

export function AdminList({ children, label }: { children: ReactNode; label?: string }) {
  return <ul aria-label={label} className="m-0 flex list-none flex-col gap-3 p-0">{children}</ul>;
}

/** One record: content on the left, actions on the right (stacked on phones). */
export function AdminRow({ children, actions, muted, actionsBelow }: { children: ReactNode; actions?: ReactNode; muted?: boolean; actionsBelow?: boolean }) {
  return (
    <li className={cn('flex flex-col gap-3 rounded-2xl border border-line p-4', !actionsBelow && 'sm:flex-row sm:items-start sm:justify-between', muted ? 'border-dashed bg-subtle' : 'bg-surface')}>
      <div className="min-w-0 flex-1">{children}</div>
      {actions && <div className={cn('flex shrink-0 flex-wrap items-center gap-1.5', actionsBelow && 'border-t border-line pt-3')}>{actions}</div>}
    </li>
  );
}

/** Small labelled action button (Edit, Hapus…). `danger` for destructive actions. */
export function RowAction({ icon, children, onClick, onWarm, danger, label, disabled }: { icon?: ReactNode; children: ReactNode; onClick: () => void; /** Prepare work (e.g. a share image) on hover/press/focus. */ onWarm?: () => void; danger?: boolean; label?: string; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} onPointerEnter={onWarm} onPointerDown={onWarm} onFocus={onWarm} aria-label={label} disabled={disabled}
      className={cn(
        'inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[0.82rem] font-bold disabled:cursor-not-allowed disabled:opacity-55',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy',
        danger ? 'border-transparent bg-transparent text-loyal-ink hover:bg-loyal-tint' : 'border-line bg-surface text-ink hover:border-line-strong'
      )}>
      {icon}{children}
    </button>
  );
}

export function AdminEmpty({ children }: { children: ReactNode }) {
  return <p className="m-0 rounded-2xl border border-dashed border-line px-5 py-8 text-center text-[0.9rem] text-muted">{children}</p>;
}

/** Status pill used across tabs. */
export function StatusChip({ tone, children }: { tone: ChipTone; children: ReactNode }) {
  return <Chip tone={tone} className="py-1! text-[0.74rem]">{children}</Chip>;
}

/** Accessible on/off switch (role="switch"). */
export function Switch({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (next: boolean) => void; label: ReactNode; description?: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
      className="flex w-full cursor-pointer items-start justify-between gap-4 rounded-2xl border border-line bg-surface p-4 text-left [font:inherit] hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy">
      <span className="min-w-0">
        <span className="block font-bold text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-[0.84rem] leading-snug text-muted">{description}</span>}
      </span>
      <span aria-hidden="true" className={cn('relative mt-0.5 inline-flex h-6 w-11 shrink-0 rounded-full transition-colors', checked ? 'bg-kolaboratif' : 'bg-dim')}>
        <span className={cn('absolute top-0.5 size-5 rounded-full bg-white shadow-card transition-transform', checked ? 'translate-x-[22px]' : 'translate-x-0.5')} />
      </span>
    </button>
  );
}

/** "Pilih berkas" button (keyboard-focusable hidden input) that sits next to a URL field. */
export function AdminFilePick({ label, icon, accept, onChange, disabled, multiple }: { label: ReactNode; icon?: ReactNode; accept?: string; onChange: (e: ChangeEvent<HTMLInputElement>) => void; disabled?: boolean; multiple?: boolean }) {
  return (
    <label className={cn('inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-[0.86rem] font-bold text-ink hover:border-line-strong',
      'focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-navy', disabled && 'pointer-events-none opacity-55')}>
      {icon}{label}
      <input type="file" accept={accept} multiple={multiple} onChange={onChange} disabled={disabled} className="sr-only" />
    </label>
  );
}

/** Note under a file field: a local file waits to be uploaded on save; with a cancel button. */
export function PendingFileNote({ children, onCancel }: { children: ReactNode; onCancel: () => void }) {
  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amanah-tint px-3 py-2 text-[0.84rem] text-amanah-ink">
      <span className="min-w-0 break-words">{children}</span>
      <button type="button" onClick={onCancel} className="cursor-pointer rounded-lg border-0 bg-transparent px-2 py-1 text-[0.82rem] font-bold text-loyal-ink hover:bg-loyal-tint">Batalkan</button>
    </div>
  );
}
