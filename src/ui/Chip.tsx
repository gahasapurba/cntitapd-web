import type { HTMLAttributes } from 'react';
import { cn } from './cn';
import { coreValueTone } from '../utils/coreValues';

export type ChipTone = 'neutral' | 'navy' | 'gold' | 'success' | 'danger' | 'blue' | 'teal' | 'amber' | 'red' | 'violet' | 'green';

const tones: Record<ChipTone, string> = {
  neutral: 'bg-subtle text-muted border border-line',
  navy: 'bg-pill text-pill-ink',
  gold: 'bg-amber-tint text-amber-ink',
  success: 'bg-green-tint text-green-ink',
  danger: 'bg-red-tint text-red-ink',
  blue: 'bg-blue-tint text-blue-ink',
  teal: 'bg-teal-tint text-teal-ink',
  amber: 'bg-amber-tint text-amber-ink',
  red: 'bg-red-tint text-red-ink',
  violet: 'bg-violet-tint text-violet-ink',
  green: 'bg-green-tint text-green-ink'
};

export function Chip({ tone = 'neutral', className, ...rest }: HTMLAttributes<HTMLSpanElement> & { tone?: ChipTone }) {
  return <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.8rem] font-bold leading-none', tones[tone], className)} {...rest} />;
}

/** Chip tone for a kudos value name ("Kompak" -> 'teal'); neutral for anything else. */
export function valueTone(value: string | null | undefined): ChipTone {
  return coreValueTone(value) ?? 'neutral';
}
