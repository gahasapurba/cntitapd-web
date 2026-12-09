import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Clock, Info } from 'lucide-react';
import { cn } from './cn';

type NoticeTone = 'danger' | 'warning' | 'info' | 'success';

const noticeTones: Record<NoticeTone, string> = {
  danger: 'bg-red-tint text-red-ink',
  warning: 'bg-amber-tint text-amber-ink',
  info: 'bg-blue-tint text-blue-ink',
  success: 'bg-green-tint text-green-ink'
};

const noticeIcons: Record<NoticeTone, ReactNode> = {
  danger: <AlertCircle size={18} aria-hidden="true" />,
  warning: <Clock size={18} aria-hidden="true" />,
  info: <Info size={18} aria-hidden="true" />,
  success: <CheckCircle2 size={18} aria-hidden="true" />
};

/** Tinted message box (closed form, last day, privacy note…). */
export function Notice({ tone, title, children, className }: { tone: NoticeTone; title?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start gap-3 rounded-2xl px-4 py-3 text-left text-[0.9rem] leading-relaxed', noticeTones[tone], className)}>
      <span className="mt-0.5 shrink-0">{noticeIcons[tone]}</span>
      <div className="min-w-0">
        {title && <p className="m-0 font-bold">{title}</p>}
        <div className={title ? 'mt-0.5' : 'font-semibold'}>{children}</div>
      </div>
    </div>
  );
}

/** Classes for text inputs, selects and textareas on the public form. */
export function fieldClass(hasError: boolean, extra?: string) {
  return cn(
    'w-full min-h-11 rounded-xl border bg-field px-4 py-2.5 text-[0.95rem] text-ink placeholder:text-dim',
    'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-navy',
    hasError ? 'border-red' : 'border-field-line',
    extra
  );
}
