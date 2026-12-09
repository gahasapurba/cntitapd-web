// Division accents follow the six-colour palette in a fixed order, so division 01–06 keeps the
// same colour on every page. Class names are written out in full for Tailwind's scanner.
export const DIVISION_ACCENTS = ['blue', 'red', 'violet', 'amber', 'teal', 'green'] as const;
export type DivisionAccent = (typeof DIVISION_ACCENTS)[number];

export const ACCENT_TEXT: Record<DivisionAccent, string> = {
  blue: 'text-blue-ink', red: 'text-red-ink', violet: 'text-violet-ink',
  amber: 'text-amber-ink', teal: 'text-teal-ink', green: 'text-green-ink'
};
export const ACCENT_BORDER: Record<DivisionAccent, string> = {
  blue: 'border-t-blue', red: 'border-t-red', violet: 'border-t-violet',
  amber: 'border-t-amber', teal: 'border-t-teal', green: 'border-t-green'
};
export const ACCENT_BG: Record<DivisionAccent, string> = {
  blue: 'bg-blue', red: 'bg-red', violet: 'bg-violet',
  amber: 'bg-amber', teal: 'bg-teal', green: 'bg-green'
};

export function divisionAccent(index: number): DivisionAccent {
  return DIVISION_ACCENTS[((index % DIVISION_ACCENTS.length) + DIVISION_ACCENTS.length) % DIVISION_ACCENTS.length];
}
