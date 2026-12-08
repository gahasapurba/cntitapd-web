import { AkhlakBand, Container } from '../../ui';
import { APD_LOGO, MANDIRI_LOGO, logoFor } from '../../lib/brandLogos';

const CURRENT_YEAR_WIB = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', year: 'numeric' }).format(new Date());

export default function SiteFooter({ theme }: { theme: 'light' | 'dark' }) {
  const isDark = theme === 'dark';
  return (
    <footer className="mt-auto border-t border-line bg-surface">
      <AkhlakBand />
      <Container className="flex flex-col gap-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-3">
            <img
              {...logoFor(APD_LOGO, isDark)}
              alt="IT Application Delivery"
              className="h-9 w-auto"
            />
            <div>
              <p className="m-0 text-[0.95rem] font-extrabold text-ink">Culture Network Team</p>
              <p className="m-0 text-[0.8rem] text-muted">Group IT Application Delivery · Direktorat IT Bank Mandiri</p>
            </div>
          </div>
          <img
            {...logoFor(MANDIRI_LOGO, isDark)}
            alt="Bank Mandiri"
            className="h-6 w-auto"
          />
        </div>
        <div className="flex flex-wrap justify-between gap-3 border-t border-line pt-5 text-[0.82rem] text-muted">
          <span>© {CURRENT_YEAR_WIB} Culture Network Team · Group IT Application Delivery, Bank Mandiri</span>
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <a href="/#privasi" className="font-semibold text-navy-ink underline-offset-2 hover:underline">Pemberitahuan privasi</a>
            <span>Satu Hati, Satu Mandiri.</span>
          </span>
        </div>
      </Container>
    </footer>
  );
}
