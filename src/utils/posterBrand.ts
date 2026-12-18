import { CORE_VALUE_HEX } from './coreValues';

/** Brand settings of the drawn documents (QR posters and certificate). */
export const POSTER_BRAND = {
  logo: '/assets/CNT_IT_APD_LOGO_SUITE/main-apd-delivery-horizontal-logo.png',
  logoHeight: 130,
  titleFont: "'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif",
  textFont: "'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif",
  navy: '#0a3e80',
  ink: '#16213a',
  muted: '#5b6478',
  gold: '#c8901a',
  goldInk: '#8a5f06',
  goldTint: '#fdf6e3',
  band: CORE_VALUE_HEX as readonly string[], // motto colours Akrab, Kompak, Melesat
  certificateLogoHeight: 170,
  certificateIssuer: 'Culture Network Team · Group IT Application Delivery',
  tenureOpening: 'atas dedikasi dan kontribusinya sebagai',
  defaultSigner: 'Culture Network Team',
  defaultSignerTitle: 'Group IT Application Delivery',
  organisation: 'Culture Network Team · Group IT Application Delivery · Bank Mandiri'
};
