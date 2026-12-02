import type { ChipTone } from '../../../ui';

/** Label and chip tone for a submission status (values stored by the admin portal). */
export function submissionStatus(status: string | null | undefined): { label: string; tone: ChipTone } {
  switch (status) {
    case 'Accepted':
    case 'Diterima':
    case 'Diterima ✓':
      return { label: 'Diterima', tone: 'success' };
    case 'Interview':
    case 'Wawancara':
      return { label: 'Wawancara', tone: 'adaptif' };
    case 'Reviewed':
    case 'Direview':
      return { label: 'Sedang ditinjau', tone: 'gold' };
    case 'Rejected':
    case 'Ditolak':
      return { label: 'Belum lolos', tone: 'danger' };
    default:
      return { label: 'Baru masuk', tone: 'amanah' };
  }
}
