import { certificateUrl } from '../lib/appNavigation';
import { getPublicBaseUrl } from './urlUtils';

/** Full public address of one registration's certificate (also its verification page). */
export const verificationUrl = (registrationId: string) => `${getPublicBaseUrl().replace(/\/+$/, '')}${certificateUrl(registrationId)}`;
