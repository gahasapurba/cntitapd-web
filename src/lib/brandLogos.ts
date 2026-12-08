// Logos shown in the header and footer, resized to twice their display height and served as WebP
// (as in Bapekkris). The original PNGs in public/assets stay for link previews (Open Graph), the
// PDF/PNG exports and the asset kit.

export interface LogoImage { src: string; width: number; height: number }

const logo = (file: string, width: number, height: number): LogoImage => ({ src: `/assets/web/${file}`, width, height });

export const APD_LOGO = { light: logo('apd-logo.webp', 217, 80), dark: logo('apd-logo-white.webp', 217, 80) };
export const MANDIRI_LOGO = { light: logo('mandiri-logo.webp', 121, 48), dark: logo('mandiri-logo-white.webp', 121, 48) };

/** The logo variant for the current theme, ready to spread onto an <img>. */
export const logoFor = (set: { light: LogoImage; dark: LogoImage }, isDark: boolean): LogoImage => (isDark ? set.dark : set.light);
