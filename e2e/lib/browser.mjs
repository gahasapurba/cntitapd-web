// Browser + page helpers for the master-checklist runner (puppeteer-core, Chrome for Testing).
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { REPO } from './env.mjs';
import { guardStorage } from '../../scripts/ui/storageGuard.mjs';

const require = createRequire(REPO + '/');
const puppeteer = require('puppeteer-core');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ headed = false } = {}) {
  const executablePath = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await puppeteer.launch({ executablePath, headless: !headed, defaultViewport: null, args: ['--window-size=1440,1000'] });
  // No production photo downloads (Supabase Cached Egress), see scripts/ui/storageGuard.mjs; REAL_PHOTOS=1 to opt out
  browser.storageGuard = guardStorage(browser);
  return browser;
}

/**
 * New page for a matrix. Options:
 *  - writes: 'block' (default: any Supabase write is aborted and recorded) | 'allow'
 *  - override(table, rows, url): may return replacement rows for a Supabase REST read (in-memory only)
 *  - session: { key, value } localStorage entry for a signed-in admin
 *  - intercept: false leaves request handling to the caller (fake admin layer)
 * Returns { page, errors, writes, blocked, downloads(dir) }.
 */
export async function openPage(browser, matrix, { writes = 'block', override = null, session = null, downloadDir = null, intercept = true } = {}) {
  // Every page gets its own incognito context: data cached by earlier pages (HTTP cache, localStorage,
  // an admin session left by a portal page of an earlier case or matrix) would otherwise leak into it
  // (an overridden response not shown; a public page loaded as admin; the login form skipped).
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  page.once('close', () => { context.close().catch(() => {}); });
  await page.setViewport(matrix.viewport);
  if (matrix.userAgent) await page.setUserAgent(matrix.userAgent);
  await page.evaluateOnNewDocument((theme, s) => {
    try {
      localStorage.setItem('cnt_theme_choice', theme);
      if (s) localStorage.setItem(s.key, s.value);
    } catch { /* storage blocked */ }
  }, matrix.theme, session);

  const errors = [];
  const blocked = [];
  const writesSeen = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Native alert/confirm: dismissed, but their text is kept so a case can report it
  page.__dialogs = [];
  page.__consoleErrors = [];
  page.on('dialog', (d) => { page.__dialogs.push(d.message()); d.dismiss().catch(() => {}); });
  page.on('console', (m) => { if (m.type() === 'error') page.__consoleErrors.push(m.text().slice(0, 300)); });

  // Read overrides must see every request: a response cached by an earlier page would bypass interception
  if (override) await page.setCacheEnabled(false);
  if (intercept) await page.setRequestInterception(true);
  if (intercept) page.on('request', async (req) => {
    const url = req.url();
    const isSupabase = /\.supabase\.co\//.test(url);
    if (!isSupabase) return req.continue();
    const path = new URL(url).pathname;
    const method = req.method();
    const isRead = method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
    const isRpc = path.startsWith('/rest/v1/rpc/');
    const isWriteRpc = isRpc && /submit_|like_|pray_|check_in|undo_check|assign_|revoke_|delete_|reset_|draw/.test(path);
    const isAuth = path.startsWith('/auth/');
    const isWrite = !isRead && !isAuth && (!isRpc || isWriteRpc);
    if (isWrite) {
      writesSeen.push(`${method} ${path}`);
      if (writes !== 'allow') { blocked.push(`${method} ${path}`); return req.abort(); }
      return req.continue();
    }
    if (override && method === 'GET' && path.startsWith('/rest/v1/') && !isRpc) {
      const table = path.replace('/rest/v1/', '');
      try {
        const res = await fetch(url, { headers: req.headers() });
        const text = await res.text();
        let rows = null;
        try { rows = JSON.parse(text); } catch { /* not JSON */ }
        const next = Array.isArray(rows) ? override(table, rows, url) : null;
        return req.respond({
          status: res.status,
          contentType: res.headers.get('content-type') || 'application/json',
          headers: { 'access-control-allow-origin': '*', ...(res.headers.get('content-range') ? { 'content-range': res.headers.get('content-range') } : {}) },
          body: next ? JSON.stringify(next) : text
        });
      } catch {
        return req.continue();
      }
    }
    return req.continue();
  });

  let dl = null;
  if (downloadDir) {
    mkdirSync(downloadDir, { recursive: true });
    const cdp = await page.createCDPSession();
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir, eventsEnabled: true, browserContextId: context.id });
    const done = [];
    cdp.on('Browser.downloadWillBegin', (e) => done.push({ guid: e.guid, name: e.suggestedFilename, state: 'started' }));
    cdp.on('Browser.downloadProgress', (e) => { const d = done.find((x) => x.guid === e.guid); if (d) d.state = e.state; });
    dl = done;
  }
  return { page, errors, blocked, writes: writesSeen, downloads: dl, downloadDir };
}

/** Waits for the next finished download after `action()`; returns { name, size } or null. */
export async function expectDownload(ctx, action, timeoutMs = 20000) {
  const before = ctx.downloads.length;
  await action();
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const d = ctx.downloads.slice(before).find((x) => x.state === 'completed');
    if (d) {
      const file = readdirSync(ctx.downloadDir).find((f) => f === d.name) || d.name;
      let size = 0;
      try { size = statSync(join(ctx.downloadDir, file)).size; } catch { /* renamed on collision */ }
      return { name: d.name, size };
    }
    if (ctx.downloads.slice(before).some((x) => x.state === 'canceled')) return null;
    await sleep(250);
  }
  return null;
}

export async function goto(page, base, path, settle = 900) {
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(settle);
}

/** Clicks the first visible element (button/link/[role]) whose accessible name matches `re`. */
export async function clickByName(page, re, scope = 'body') {
  const ok = await page.evaluate((src, flags, s) => {
    const re = new RegExp(src, flags);
    // A scope may list several selectors ("[role=dialog], [role=alertdialog]"): prefix each one
    const sel = s.split(',').map((x) => x.trim()).filter(Boolean)
      .flatMap((x) => ['button', 'a', '[role=button]', '[role=tab]', 'summary'].map((t) => `${x} ${t}`)).join(', ');
    const els = [...document.querySelectorAll(sel)];
    const el = els.find((e) => {
      const r = e.getBoundingClientRect();
      const name = (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ');
      return r.width > 0 && r.height > 0 && re.test(name);
    });
    if (el) { el.scrollIntoView({ block: 'center' }); el.click(); }
    return Boolean(el);
  }, re.source, re.flags, scope);
  return ok;
}

export const bodyText = (page, sel = 'body') => page.$eval(sel, (e) => e.innerText).catch(() => '');

export async function setValue(page, sel, value) {
  await page.evaluate((s, v) => {
    const el = document.querySelector(s);
    if (!el) throw new Error(`field ${s} not found`);
    // React tracks the value setter of the element's own prototype chain
    let proto = Object.getPrototypeOf(el);
    while (proto && !Object.getOwnPropertyDescriptor(proto, 'value')) proto = Object.getPrototypeOf(proto);
    if (!proto) throw new Error(`field ${s} (${el.tagName}) has no value`);
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    if (el.tagName !== 'SELECT') el.dispatchEvent(new Event('change', { bubbles: true }));
  }, sel, value);
}
