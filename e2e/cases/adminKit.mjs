// Helpers for the admin-portal scenarios: open a tab, fill/submit a form, read toasts, act on rows,
// confirm deletes and check the database (real mode) or the in-browser overlay (fake mode).
import { goto, sleep, setValue, clickByName, bodyText } from '../lib/browser.mjs';
import { sql } from '../lib/env.mjs';

/** Opens /admin signed in and switches to `tab` (sidebar on desktop, menu sheet on phones). */
export async function openTab(t, tab, opts = {}) {
  const ctx = await t.openAdmin(opts);
  await goto(ctx.page, t.base, '/admin', 600);
  await ctx.page.waitForSelector('[data-admin-tab], [data-admin-menu-toggle]', { timeout: 30000 });
  await waitSynced(ctx.page);
  if (tab) await switchTab(ctx.page, tab);
  return ctx;
}

/** Waits until the portal finished its initial load ("Tersinkron"). */
export async function waitSynced(page, timeout = 30000) {
  await page.waitForFunction(() => /Tersinkron|Sebagian data gagal/.test(document.querySelector('main header')?.innerText || ''), { timeout }).catch(() => {});
  await sleep(300);
}

export async function switchTab(page, tab) {
  const desktop = await page.$(`aside [data-admin-tab="${tab}"]`);
  const visible = desktop && await desktop.evaluate((e) => e.getBoundingClientRect().width > 0);
  if (visible) await desktop.click();
  else {
    await page.click('[data-admin-menu-toggle]');
    await page.waitForSelector(`[role=dialog] [data-admin-tab="${tab}"]`, { timeout: 5000 });
    await page.click(`[role=dialog] [data-admin-tab="${tab}"]`);
  }
  await sleep(450);
}

/** Sets several fields by id: { 'admin-faq-question': 'x', ... } (selects by value). */
export async function fill(page, values) {
  for (const [id, v] of Object.entries(values)) {
    await page.waitForSelector(`#${id}`, { timeout: 8000 });
    const kind = await page.$eval(`#${id}`, (el) => (el.type === 'checkbox' ? 'checkbox' : el.tagName));
    if (kind === 'checkbox') {
      const checked = await page.$eval(`#${id}`, (el) => el.checked);
      if (checked !== Boolean(v)) await page.click(`#${id}`);
    } else await setValue(page, `#${id}`, String(v));
    await sleep(60);
  }
}

/** Selects the option whose label matches `re` (first non-empty if omitted); returns its value. */
export async function pickOption(page, id, re = null) {
  return page.$eval(`#${id}`, (el, src) => {
    const r = src ? new RegExp(src, 'i') : null;
    const opt = [...el.options].find((o) => o.value && (!r || r.test(o.textContent)));
    if (!opt) return null;
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, opt.value);
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return opt.value;
  }, re ? re.source : null);
}

/** Clicks a submit button by its text inside the panel `scope` (e.g. '#admin-faqs'). */
export async function submit(page, scope, textRe) {
  const ok = await page.evaluate((s, src) => {
    const b = [...document.querySelectorAll(`${s} button[type=submit]`)].find((x) => new RegExp(src, 'i').test(x.textContent));
    if (b) { b.scrollIntoView({ block: 'center' }); b.click(); }
    return Boolean(b);
  }, scope, textRe.source);
  if (!ok) throw new Error(`tombol ${textRe} tidak ada di ${scope}`);
  await sleep(500);
}

export const invalidIds = (page) => page.$$eval('[aria-invalid="true"]', (els) => els.map((e) => e.id));

/** Text of the current toast (waits up to `timeout` for one matching `re`). */
export async function toast(page, re = /./, timeout = 8000) {
  const t0 = Date.now();
  let text = '';
  while (Date.now() - t0 < timeout) {
    text = await page.$eval('[role=status][aria-live]', (e) => e.innerText.trim()).catch(() => '');
    if (text && re.test(text)) return text;
    await sleep(150);
  }
  return text;
}

/** The list row (li) whose text contains `text`; returns its innerText or null. */
export const rowText = (page, scope, text) => page.evaluate((s, x) => [...document.querySelectorAll(`${s} li`)].find((li) => li.innerText.includes(x))?.innerText || null, scope, text);

/** Clicks a row action (Edit / Hapus / Jadikan aktif …) on the row containing `text`. */
export async function rowAction(page, scope, text, actionRe) {
  const ok = await page.evaluate((s, x, src) => {
    const li = [...document.querySelectorAll(`${s} li`)].find((l) => l.innerText.includes(x));
    const re = new RegExp(src, 'i');
    const b = li && [...li.querySelectorAll('button, a')].find((e) => re.test((e.getAttribute('aria-label') || '').trim()) || re.test(e.textContent.trim()));
    if (b) { b.scrollIntoView({ block: 'center' }); b.click(); }
    return Boolean(b);
  }, scope, text, actionRe.source);
  if (!ok) throw new Error(`aksi ${actionRe} untuk "${text.slice(0, 40)}" tidak ada`);
  await sleep(450);
}

/** Text of the open dialog / alertdialog. */
export const dialogText = (page) => page.$eval('[role=dialog], [role=alertdialog]', (d) => d.innerText).catch(() => '');

/** In the open alert dialog: accept only if it names `marker`; returns the dialog text. */
export async function confirmIfNamed(page, marker, confirmRe = /^Ya, /) {
  await page.waitForSelector('[role=alertdialog]', { timeout: 6000 });
  const text = await page.$eval('[role=alertdialog]', (d) => d.innerText);
  if (!text.includes(marker)) throw new Error(`dialog konfirmasi tidak menyebut baris uji: ${text.slice(0, 80)}`);
  if (!(await clickByName(page, confirmRe, '[role=alertdialog]'))) throw new Error('tombol konfirmasi tidak ada');
  await sleep(700);
  return text;
}

export async function closeDialog(page) {
  if (!(await clickByName(page, /^(Batal|Tutup|Periksa lagi)$/, '[role=dialog], [role=alertdialog]'))) await page.keyboard.press('Escape');
  await sleep(300);
}

/** Saves the edit dialog ("Simpan perubahan"). */
export async function saveEdit(page) {
  if (!(await clickByName(page, /^Simpan perubahan$/, '[role=dialog]'))) throw new Error('tombol Simpan perubahan tidak ada');
  await sleep(800);
}

/**
 * Rows of `table` whose `col` contains `marker`: real mode → SQL (id + the column only), fake mode →
 * rows written to the overlay (and not deleted since).
 */
export async function dbRows(t, ctx, table, col, marker) {
  if (ctx.mode === 'real') {
    const safe = marker.replace(/'/g, "''");
    return sql(`SELECT * FROM public.${table} WHERE ${col}::text LIKE '%${safe}%'`);
  }
  const o = ctx.overlay?.[table];
  return o ? [...o.rows.values()].filter((r) => String(r[col] ?? '').includes(marker)) : [];
}

/** Field labels of a form/dialog, in order (to compare add vs. edit forms "1:1"). */
export const labels = (page, scope) => page.$$eval(`${scope} label`, (ls) => ls.map((l) => l.innerText.replace(/\s*\*\s*$/, '').replace(/\s+/g, ' ').trim()).filter(Boolean));

/** Turns a role="switch" (by its visible label) on or off inside `scope`. */
export async function setSwitch(page, scope, labelRe, on) {
  const state = await page.evaluate((s, src, want) => {
    const sw = [...document.querySelectorAll(`${s} [role=switch]`)].find((b) => new RegExp(src, 'i').test(b.textContent));
    if (!sw) return 'missing';
    if ((sw.getAttribute('aria-checked') === 'true') !== want) sw.click();
    return 'ok';
  }, scope, labelRe.source, on);
  if (state === 'missing') throw new Error(`switch ${labelRe} tidak ada`);
  await sleep(250);
}

/** datetime-local value N days from now (WIB wall clock), at hh:mm. */
export function wibLocal(days, hh = '09', mm = '00') {
  const d = new Date(Date.now() + days * 86400_000);
  return `${d.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })}T${hh}:${mm}`;
}

export { sleep, clickByName, bodyText, setValue, goto };
