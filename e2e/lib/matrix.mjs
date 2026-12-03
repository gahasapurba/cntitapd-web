// The four test matrices of the master checklist (column D..G of the spreadsheet).
// Mobile = iPhone 17 Pro Max (the owner's phone): 440×956 CSS px, DPR 3, touch, Safari UA.
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1';

export const MATRICES = [
  { id: 'web-light', column: 'D', label: 'Web (Light Theme)', theme: 'light', mobile: false, viewport: { width: 1366, height: 900 } },
  { id: 'web-dark', column: 'E', label: 'Web (Dark Theme)', theme: 'dark', mobile: false, viewport: { width: 1366, height: 900 } },
  { id: 'mobile-light', column: 'F', label: 'Mobile (Light Theme)', theme: 'light', mobile: true, viewport: { width: 440, height: 956, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, userAgent: IPHONE_UA },
  { id: 'mobile-dark', column: 'G', label: 'Mobile (Dark Theme)', theme: 'dark', mobile: true, viewport: { width: 440, height: 956, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, userAgent: IPHONE_UA }
];

export function pickMatrices(arg) {
  if (!arg || arg === 'all') return MATRICES;
  const ids = arg.split(',').map((s) => s.trim());
  const out = MATRICES.filter((m) => ids.includes(m.id));
  if (!out.length) throw new Error(`Unknown matrix "${arg}". Use: ${MATRICES.map((m) => m.id).join(', ')}`);
  return out;
}
