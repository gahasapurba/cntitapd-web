import { AlertCircle } from 'lucide-react';
import { useAppNavigate } from '../../lib/appNavigation';
import { Button, Container, EmptyState } from '../../ui';
import { useEventRegistrationStats } from './useEventRegistrationStats';
import { RegistrationStatsContext } from './RegistrationStatsContext';
import StatsHeader from './sections/StatsHeader';
import EventSummaryCard from './sections/EventSummaryCard';
import ViewSwitcher from './sections/ViewSwitcher';
import StatsView from './sections/StatsView';
import LuckyDrawView from './sections/LuckyDrawView';
import CheckInView from './checkin/CheckInView';
import LatestWinnersModal from './sections/LatestWinnersModal';
import ResetDrawModal from './sections/ResetDrawModal';
import DeleteWinnerModal from './sections/DeleteWinnerModal';
import PosterModal from './sections/PosterModal';
import StatsAlert from './sections/StatsAlert';

/** Admin-only statistics and lucky draw for one event (/?stats=<eventId>). */
export default function EventStatsPage(props: Record<string, any>) {
  const state = useEventRegistrationStats(props as any) as Record<string, any>;
  const navigateTo = useAppNavigate();

  if (!state.event) {
    return (
      <Container className="py-10">
        <EmptyState icon={<AlertCircle size={22} aria-hidden="true" />} title="Statistik acara tidak ditemukan"
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="primary" onClick={() => navigateTo('/#home')}>Kembali ke Beranda</Button>
              {props.onBack && <Button variant="secondary" onClick={props.onBack}>Kembali ke daftar acara</Button>}
            </div>
          }>
          Acara yang Anda tuju mungkin sudah dihapus atau dipindahkan, atau tautan statistiknya tidak valid.
        </EmptyState>
      </Container>
    );
  }

  return (
    <RegistrationStatsContext.Provider value={state}>
      <div className="flex flex-col gap-6 pb-20 pt-6">
        <StatsHeader />
        <EventSummaryCard />
        <ViewSwitcher />
        <StatsView />
        <CheckInView />
        <LuckyDrawView />
      </div>
      <LatestWinnersModal />
      <ResetDrawModal />
      <DeleteWinnerModal />
      <PosterModal />
      <StatsAlert />
    </RegistrationStatsContext.Provider>
  );
}
