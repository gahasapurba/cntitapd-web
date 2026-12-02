import { BarChart3, Trophy, UserCheck } from 'lucide-react';
import { Container, Segmented } from '../../../ui';
import { useRegistrationStats } from '../RegistrationStatsContext';

/** Statistics / check-in / lucky draw (the last only when the connected form has the draw on). */
export default function ViewSwitcher() {
  const { activeView, eventWinners, isLuckyDrawEnabled, setActiveView } = useRegistrationStats();
  const options = [
    { key: 'stats', label: <><BarChart3 size={16} aria-hidden="true" /> Statistik pendaftar</>, active: activeView === 'stats', onClick: () => setActiveView('stats') },
    { key: 'checkin', label: <><UserCheck size={16} aria-hidden="true" /> Check-in</>, active: activeView === 'checkin', onClick: () => setActiveView('checkin') }
  ];
  if (isLuckyDrawEnabled) {
    options.push({ key: 'luckydraw', label: <><Trophy size={16} aria-hidden="true" /> Undian ({eventWinners.length})</>, active: activeView === 'luckydraw', onClick: () => setActiveView('luckydraw') });
  }
  return (
    <Container>
      <Segmented label="Tampilan" options={options} />
    </Container>
  );
}
