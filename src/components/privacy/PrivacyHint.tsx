import { cn } from '../../ui';

/** One-line notice under a public form that sends personal data, linking to the privacy notice (UU PDP). */
export default function PrivacyHint({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <p className={cn('m-0 text-[0.82rem] leading-relaxed text-muted', className)}>
      {children ?? 'Data yang Anda kirim diproses sesuai'}{' '}
      <a href="/#privasi" target="_blank" rel="noopener noreferrer" className="font-semibold text-navy-ink underline underline-offset-2">Pemberitahuan Privasi</a>.
    </p>
  );
}
