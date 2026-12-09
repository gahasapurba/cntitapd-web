// Egress guard for UI/e2e runs against production Supabase.
// Dec 2026: test runs downloaded thousands of storage photos (every page opens in a fresh incognito context
// with the HTTP cache off), pushing the free plan's Cached Egress to 156 % (7.8 / 5 GB).
// With the guard on, every GET of a *public storage object* (photos, thumbnails, brand assets) is answered
// inside the browser with a small grey JPEG, so nothing is downloaded from Supabase. Uploads, signed URLs,
// REST/RPC and auth are not touched. The pages still see a loaded image (naturalWidth > 0).
//
//   import { guardStorage } from './storageGuard.mjs';
//   const browser = await puppeteer.launch(...); guardStorage(browser);
//
// Set REAL_PHOTOS=1 to download the real files (only when a test really needs them; costs egress).
// guardStorage(browser) returns live stats: { served } = storage requests answered with the placeholder.
const PATTERN = '*.supabase.co/storage/v1/object/public/*';
const RENDER_PATTERN = '*.supabase.co/storage/v1/render/image/public/*';
// 16x16 grey JPEG (sharp, 267 bytes)
const PLACEHOLDER = '/9j/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAQABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAv/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AKIBi//Z';

export function guardStorage(browser, { log = false } = {}) {
  const stats = { served: 0, passed: 0 };
  if (process.env.REAL_PHOTOS === '1') {
    console.log('storageGuard: REAL_PHOTOS=1, real storage files are downloaded (uses Supabase egress)');
    return stats;
  }
  if (browser.__pw) { browser.__guard = true; browser.__guardStats = stats; return stats; } // Playwright (browserLaunch.mjs): routed per context
  const attach = async (target) => {
    if (target.type() !== 'page') return;
    let cdp;
    try { cdp = await target.createCDPSession(); } catch { return; }
    cdp.on('Fetch.requestPaused', async (e) => {
      try {
        if (e.request.method === 'GET' || e.request.method === 'HEAD') {
          stats.served++;
          if (log) console.log('storageGuard: placeholder for', e.request.url.split('/public/')[1]);
          await cdp.send('Fetch.fulfillRequest', {
            requestId: e.requestId,
            responseCode: 200,
            responseHeaders: [
              { name: 'Content-Type', value: 'image/jpeg' },
              { name: 'Access-Control-Allow-Origin', value: '*' },
              { name: 'Cache-Control', value: 'no-store' }
            ],
            body: e.request.method === 'HEAD' ? '' : PLACEHOLDER
          });
        } else {
          stats.passed++;
          await cdp.send('Fetch.continueRequest', { requestId: e.requestId });
        }
      } catch { /* page closed */ }
    });
    try {
      await cdp.send('Fetch.enable', { patterns: [{ urlPattern: PATTERN, requestStage: 'Request' }, { urlPattern: RENDER_PATTERN, requestStage: 'Request' }] });
    } catch { /* target gone */ }
  };
  browser.on('targetcreated', attach);
  // Pages that already exist (e.g. the default tab)
  browser.targets().forEach(attach);
  return stats;
}
