import { cn } from '../../ui';
import type { Attendee } from './checkin/attendance';
import { useRegistrationStats } from './RegistrationStatsContext';

/**
 * Three separate numbers instead of "80 / 120", which people read as a target: registered but not
 * present yet, present, and the target set on the event ("Target jumlah hadir"). With auto check-in "Kapan pun
 * mendaftar" nobody is waiting, so that row only shows when someone really is (e.g. registered earlier).
 */
export default function AttendanceCounts({ onHero = false }: { onHero?: boolean }) {
  const { attendees, connectedForm, event } = useRegistrationStats();
  const present = attendees.filter((a: Attendee) => a.checkedInAt).length;
  const waiting = attendees.length - present;
  const target = event.attendanceTarget ? String(event.attendanceTarget) : '';
  const rows = [
    ...(waiting > 0 || !(connectedForm?.autoCheckIn && connectedForm?.autoCheckInAnytime) ? [{ key: 'waiting', label: 'Peserta terdaftar (belum hadir)', value: String(waiting) }] : []),
    { key: 'present', label: 'Peserta yang sudah hadir', value: String(present) },
    { key: 'target', label: 'Target peserta yang hadir', value: target || 'Belum diisi' }
  ];
  return (
    <dl className="m-0 flex flex-col gap-2" data-attendance>
      {rows.map((r) => (
        <div key={r.key} className="flex items-baseline justify-between gap-4">
          <dt className={cn('text-[0.9rem]', onHero ? 'text-hero-muted' : 'text-muted')}>{r.label}</dt>
          <dd data-count={r.key} className={cn('m-0 break-words text-right font-extrabold leading-tight tabular-nums', r.value.length > 6 ? 'text-[0.95rem]' : 'text-[1.5rem]', !onHero && 'text-ink')}>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}
