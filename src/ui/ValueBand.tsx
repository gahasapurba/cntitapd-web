import { cn } from './cn';
import { CORE_VALUES } from '../utils/coreValues';

const BAND: Record<string, string> = { blue: 'bg-blue', teal: 'bg-teal', amber: 'bg-amber' };

/** The motto colours (Akrab, Kompak, Melesat) as a horizontal band (decorative). */
export function ValueBand({ className, thickness = 4 }: { className?: string; thickness?: number }) {
  return (
    <div aria-hidden="true" className={cn('grid grid-cols-3 w-full', className)} style={{ height: thickness }}>
      {CORE_VALUES.map((v) => <span key={v.value} className={BAND[v.tone]} />)}
    </div>
  );
}
