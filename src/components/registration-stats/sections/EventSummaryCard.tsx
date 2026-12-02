import type { ReactNode } from 'react';
import { CalendarDays, Clock, Link2, MapPin } from 'lucide-react';
import { formatToIndonesianDate, formatWibEventRange, getDeadlineStatus } from '../../../utils/dateUtils';
import { AkhlakBand, Container } from '../../../ui';
import { useRegistrationStats } from '../RegistrationStatsContext';

type Ev = Record<string, any>;

/** Date and time text for the event (logic unchanged from the previous card). */
function eventWhen(event: Ev): { date: string; time: string | null } {
  const s = event?.startDate || event?.date || '';
  const e = event?.endDate || s;
  const sRawDate = s.slice(0, 10);
  const eRawDate = e.slice(0, 10);
  let date = 'Tanggal agenda';
  if (/^\d{4}-\d{2}-\d{2}$/.test(sRawDate) && /^\d{4}-\d{2}-\d{2}$/.test(eRawDate)) {
    date = sRawDate === eRawDate ? formatToIndonesianDate(sRawDate) : formatWibEventRange(sRawDate, eRawDate);
  } else if (s || e) {
    date = formatWibEventRange(s, e, event?.date || 'Tanggal agenda');
  }
  let time: string | null = null;
  if (event?.time && event.time !== 'WIB') {
    time = event.time;
  } else if (s.includes('T') || /\d{2}:\d{2}/.test(s)) {
    const sTime = s.includes('T') ? s.split('T')[1]?.slice(0, 5) : s.match(/\d{2}:\d{2}/)?.[0];
    const eTime = e.includes('T') ? e.split('T')[1]?.slice(0, 5) : e.match(/\d{2}:\d{2}/)?.[0];
    if (sTime && eTime && sTime !== eTime) time = `${sTime} - ${eTime} WIB`;
    else if (sTime) time = `${sTime} WIB`;
  }
  return { date, time };
}

function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-2xl bg-hero-tile p-4">
      <p className="m-0 text-[0.78rem] font-bold uppercase tracking-[0.06em] text-hero-muted">{label}</p>
      {children}
    </div>
  );
}

/** Navy hero: event, registration count, participation and the connected form's status. */
export default function EventSummaryCard() {
  const { connectedForm, effectiveIsLimited, effectiveMaxQuota, event, isFormClosed, isLuckyDrawEnabled, participationRate, totalPendaftar } = useRegistrationStats();
  const { date, time } = eventWhen(event);
  const limited = effectiveIsLimited && effectiveMaxQuota > 0;
  const isQuotaFull = limited && totalPendaftar >= effectiveMaxQuota;
  const formStatus = !connectedForm ? null
    : isFormClosed ? (connectedForm.deadline && getDeadlineStatus(connectedForm.deadline)?.isExpired ? 'Ditutup · tenggat berakhir' : 'Ditutup')
    : isQuotaFull ? 'Kuota penuh' : 'Pendaftaran dibuka';

  return (
    <Container>
      <section aria-labelledby="stats-title" className="overflow-hidden rounded-[24px] bg-hero text-hero-ink">
        <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-end">
          <div className="flex min-w-0 flex-col gap-3">
            <p className="m-0 text-[0.78rem] font-bold uppercase tracking-[0.08em] text-gold">
              {isLuckyDrawEnabled ? 'Statistik & undian acara' : 'Statistik acara'} · khusus admin
            </p>
            <h1 id="stats-title" className="m-0 text-[clamp(1.6rem,3.6vw,2.4rem)] font-extrabold leading-tight tracking-[-0.02em]">{event.title}</h1>
            <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0 text-[0.92rem] text-hero-muted">
              <li className="inline-flex items-center gap-1.5"><CalendarDays size={15} aria-hidden="true" />{date}</li>
              {time && <li className="inline-flex items-center gap-1.5"><Clock size={15} aria-hidden="true" />{time}</li>}
              <li className="inline-flex items-center gap-1.5"><MapPin size={15} aria-hidden="true" />{event.location || 'Direktorat IT Bank Mandiri'}</li>
            </ul>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Tile label="Peserta terdaftar">
              <p className="m-0 text-[2.2rem] font-extrabold leading-none tabular-nums">
                {totalPendaftar}{limited && <span className="text-[1rem] font-bold text-hero-muted"> / {effectiveMaxQuota}</span>}
              </p>
              {limited ? (
                <div className="mt-2">
                  <div className="h-2 overflow-hidden rounded-full bg-hero" role="progressbar" aria-label="Tingkat partisipasi" aria-valuemin={0} aria-valuemax={100} aria-valuenow={participationRate}>
                    <div className="h-full rounded-full bg-gold" style={{ width: `${Math.min(100, participationRate)}%` }} />
                  </div>
                  <p className="m-0 mt-1.5 text-[0.84rem] font-bold">{participationRate}% dari kuota</p>
                </div>
              ) : <p className="m-0 mt-1 text-[0.84rem] text-hero-muted">Tanpa batas kuota</p>}
            </Tile>
            <Tile label="Formulir terhubung">
              {connectedForm ? (
                <>
                  <p className="m-0 line-clamp-2 font-extrabold leading-snug"><Link2 size={14} className="mr-1 inline align-[-2px]" aria-hidden="true" />{connectedForm.title}</p>
                  <p className={isFormClosed || isQuotaFull ? 'm-0 text-[0.86rem] font-bold text-[#ffb4ae]' : 'm-0 text-[0.86rem] font-bold text-[#8ee6b0]'}>{formStatus}</p>
                </>
              ) : <p className="m-0 text-[0.9rem] font-bold">Belum terhubung ke formulir pendaftaran</p>}
            </Tile>
          </div>
        </div>
        <AkhlakBand thickness={5} />
      </section>
    </Container>
  );
}
