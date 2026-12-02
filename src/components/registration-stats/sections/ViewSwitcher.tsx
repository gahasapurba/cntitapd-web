import { BarChart3, Trophy } from 'lucide-react';
import { Container, Segmented } from '../../../ui';
import { useRegistrationStats } from '../RegistrationStatsContext';

export default function ViewSwitcher() {
  const { activeView, eventWinners, isLuckyDrawEnabled, setActiveView } = useRegistrationStats();
  if (!isLuckyDrawEnabled) return null;
  return (
    <Container>
      <Segmented label="Tampilan" options={[
        { key: 'stats', label: <><BarChart3 size={16} aria-hidden="true" /> Statistik pendaftar</>, active: activeView === 'stats', onClick: () => setActiveView('stats') },
        { key: 'luckydraw', label: <><Trophy size={16} aria-hidden="true" /> Undian ({eventWinners.length})</>, active: activeView === 'luckydraw', onClick: () => setActiveView('luckydraw') }
      ]} />
    </Container>
  );
}
