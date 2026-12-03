// Closing loop (master checklist 81–87): what visitors send arrives in the portal, exports stay intact,
// related data is protected, the test tenure is torn down cleanly through the UI, and a fresh browser
// shows database data (no mock/fallback).
import { expectDownload, launch } from '../lib/browser.mjs';
import { anonGet } from '../lib/env.mjs';
import { openTab, switchTab, rowText, rowAction, dialogText, closeDialog, dbRows, sleep, clickByName, bodyText, setValue, goto, toast } from './adminKit.mjs';

const listTexts = (page, scope) => page.$$eval(`${scope} li`, (lis) => lis.map((l) => l.innerText));

/**
 * Deletes, through the UI, every row in `scope` whose text has "UJI OTOMATIS" and this matrix's id.
 * Confirms only dialogs that name a test row. Returns how many were deleted.
 */
async function deleteTestRows(t, page, { scope, search, actionRe, confirmRe = /^Ya, /, max = 12 }) {
  const needle = t.matrix.id;
  let n = 0;
  if (search) { await setValue(page, `#${search}`, 'UJI OTOMATIS'); await sleep(350); }
  for (let i = 0; i < max; i++) {
    const target = await page.evaluate((s, x) => {
      const li = [...document.querySelectorAll(`${s} li`)].find((l) => l.innerText.includes('UJI OTOMATIS') && l.innerText.includes(x));
      return li ? li.innerText.split('\n').find((line) => line.includes('UJI OTOMATIS')) : null;
    }, scope, needle);
    if (!target) break;
    await rowAction(page, scope, target, actionRe);
    await page.waitForSelector('[role=alertdialog]', { timeout: 6000 });
    const d = await dialogText(page);
    if (!/UJI OTOMATIS/.test(d)) throw new Error(`dialog hapus tidak menyebut baris uji: ${d.slice(0, 80)}`);
    if (!(await clickByName(page, confirmRe, '[role=alertdialog]'))) {
      // Blocked (still has dependants): report it, close, stop this list
      await closeDialog(page);
      throw new Error(`hapus diblokir: ${d.replace(/\s+/g, ' ').slice(0, 140)}`);
    }
    await sleep(900);
    n++;
  }
  return n;
}

export default [
  {
    no: 81, admin: true, realOnly: true, run: async (t) => {
      const name = t.shared.rsvpName;
      if (!name) return { status: 'Manual', note: 'Butuh RSVP uji dari #57 di run yang sama.' };
      const ctx = await openTab(t, 'events');
      await setValue(ctx.page, '#admin-rsvp-search', name);
      await sleep(400);
      const row = await rowText(ctx.page, '#admin-rsvps', name);
      t.check(Boolean(row), 'RSVP dari halaman publik tidak masuk ke portal');
      t.check(row && /Hadir|lokasi|daring/i.test(row), 'baris RSVP tanpa mode hadir');
      return { note: 'RSVP publik #57 tampil di tab RSVP portal lengkap (nama, departemen, mode).' };
    }
  },
  {
    no: 82, admin: true, realOnly: true, run: async (t) => {
      const name = t.shared.rsvpName;
      if (!name) return { status: 'Manual', note: 'Butuh RSVP uji dari #57 di run yang sama.' };
      const ctx = await openTab(t, 'events');
      const file = await expectDownload(ctx, () => clickByName(ctx.page, /^Ekspor CSV/, '#admin-rsvps'), 20000);
      t.check(file && /^daftar_hadir_rsvp_cnt_it_apd_.*\.csv$/.test(file.name), `CSV RSVP: ${file?.name}`);
      if (file) {
        const { readFileSync } = await import('node:fs');
        const raw = readFileSync(`${ctx.downloadDir}/${file.name}`);
        t.check(raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf, 'CSV tanpa BOM UTF-8 (Excel bisa merusak huruf)');
        const text = raw.toString('utf8');
        t.check(text.includes(name), 'nama peserta uji tidak utuh di CSV');
        t.check(!/�/.test(text), 'CSV memuat karakter rusak');
      }
      return { note: 'BOM UTF-8, nama utuh, tanpa karakter rusak (isi peserta nyata tidak dicetak).' };
    }
  },
  {
    no: 83, admin: true, realOnly: true, run: async (t) => {
      const sub = t.shared.attachmentSubmission;
      if (!sub) return { status: 'Manual', note: 'Butuh isian berlampiran dari #79 di run yang sama.' };
      const ctx = await openTab(t, 'submissions');
      await setValue(ctx.page, '#admin-sub-search', sub.name);
      await sleep(500);
      const text = await bodyText(ctx.page, '#admin-submissions');
      t.check(text.includes(sub.name), 'isian formulir publik tidak masuk ke tab Submissions');
      t.check(/lampiran-uji|\.pdf|Unduh/i.test(text), 'lampiran isian tidak ditampilkan');
      return { note: `Isian ${sub.id} lengkap dengan lampiran.` };
    }
  },
  {
    no: 84, admin: true, realOnly: true, run: async (t) => {
      const r = t.shared.kudosRecipient;
      if (!r) return { status: 'Manual', note: 'Butuh kudos uji dari #71 di run yang sama (mis. ditolak rate limit harian).' };
      const ctx = await openTab(t, 'kudos');
      await setValue(ctx.page, '#admin-kudos-search', r);
      await sleep(400);
      t.check(Boolean(await rowText(ctx.page, 'section[aria-labelledby="admin-kudos-list"]', r)), 'kudos dari halaman publik tidak masuk ke portal');
      return { note: 'Kudos publik #71 tampil di tab Kudos (dihapus di #30).' };
    }
  },
  {
    no: 85, admin: true, run: async (t) => {
      const ten = t.shared.tenure;
      const div = t.shared.division;
      if (!ten || !div) return { status: 'Fail', note: 'butuh periode & divisi uji (#3, #11) di run yang sama' };
      const ctx = await openTab(t, 'tenure');
      const { page } = ctx;
      await setValue(page, '#admin-tenure-search', ten.name.slice(0, 40));
      await sleep(300);
      await rowAction(page, '#admin-tenures', ten.name.slice(0, 40), /^Hapus periode/);
      const d = await dialogText(page);
      t.check(/masih menaungi/i.test(d), 'hapus periode uji yang berisi data tidak diblokir');
      t.check(!(await page.$$eval('[role=alertdialog] button', (b) => b.some((x) => /^Ya, hapus/.test(x.textContent.trim())))), 'periode berisi data masih punya tombol "Ya, hapus"');
      await closeDialog(page);
      await switchTab(page, 'divisions');
      await setValue(page, '#admin-div-search', div.name);
      await sleep(300);
      await rowAction(page, '#admin-divisions', div.name, /^Hapus divisi/);
      const d2 = await dialogText(page);
      t.check(/masih menaungi/i.test(d2), 'hapus divisi uji yang berisi anggota/acara tidak diblokir');
      await closeDialog(page);
      t.check((await dbRows(t, ctx, 'tenures', 'title', ten.name.slice(0, 40))).length === 1, 'periode uji hilang padahal diblokir');
      return { note: 'Periode & divisi uji yang berisi data ditolak dihapus (daftar ketergantungan tampil).' };
    }
  },
  {
    no: 86, admin: true, run: async (t) => {
      const ten = t.shared.tenure;
      if (!ten) return { status: 'Fail', note: 'butuh periode uji (#3) di run yang sama' };
      const ctx = await openTab(t, 'submissions');
      const { page } = ctx;
      const done = {};
      const steps = [
        ['submissions', 'submissions', { scope: '#admin-submissions', search: 'admin-sub-search', actionRe: /^Hapus berkas/ }],
        ['rsvp', 'events', { scope: '#admin-rsvps', search: 'admin-rsvp-search', actionRe: /^Hapus RSVP/ }],
        ['formulir', 'forms', { scope: '#admin-forms', search: 'admin-form-search', actionRe: /^Hapus formulir/ }],
        ['album', 'gallery', { scope: '#admin-gallery', search: 'admin-gal-search', actionRe: /^Hapus album/ }],
        ['acara', 'events', { scope: '#admin-events', search: 'admin-evt-search', actionRe: /^Hapus acara/ }],
        ['personel', 'members', { scope: '#admin-members', search: 'admin-mem-search', actionRe: /^Hapus personel/ }],
        ['jabatan', 'roles', { scope: '#admin-roles', search: 'admin-role-search', actionRe: /^Hapus jabatan/ }],
        ['divisi', 'divisions', { scope: '#admin-divisions', search: 'admin-div-search', actionRe: /^Hapus divisi/ }],
        ['periode', 'tenure', { scope: '#admin-tenures', search: 'admin-tenure-search', actionRe: /^Hapus periode/ }]
      ];
      for (const [label, tab, opts] of steps) {
        await switchTab(page, tab);
        try { done[label] = await deleteTestRows(t, page, opts); } catch (e) { t.check(false, `${label}: ${e.message}`); }
      }
      // Nothing of this matrix's test data is left
      const left = {};
      for (const [table, col] of [['tenures', 'title'], ['divisions', 'name'], ['members', 'name'], ['events', 'title'], ['galleries', 'title'], ['forms', 'title'], ['tenure_roles', 'name']]) {
        const rows = (await dbRows(t, ctx, table, col, 'UJI OTOMATIS')).filter((r) => String(r[col]).includes(t.matrix.id));
        if (rows.length) left[table] = rows.length;
      }
      t.check(Object.keys(left).length === 0, `sisa data uji: ${JSON.stringify(left)}`);
      return { note: `Dihapus lewat UI: ${Object.entries(done).map(([k, v]) => `${k} ${v}`).join(', ')}; periode uji terhapus dari database & portal.` };
    }
  },
  {
    no: 87, run: async (t) => {
      // A brand-new incognito context, cache disabled: every number shown must come from the database
      const context = await t.browser.createBrowserContext();
      const page = await context.newPage();
      try {
        await page.setViewport(t.matrix.viewport);
        if (t.matrix.userAgent) await page.setUserAgent(t.matrix.userAgent);
        await page.setCacheEnabled(false);
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        const active = (await anonGet('tenures?select=id,title&is_active=eq.true'))[0];
        const members = await anonGet(`members?select=name&tenure_id=eq.${active.id}`);
        const events = await anonGet('events?select=title&is_public=eq.true');
        await goto(page, t.base, '/#organisasi', 1500);
        const org = await bodyText(page, 'main');
        const shown = members.filter((m) => org.includes(m.name)).length;
        t.check(shown === members.length, `organisasi menampilkan ${shown}/${members.length} anggota database`);
        await goto(page, t.base, '/#event', 1500);
        await clickByName(page, /^Semua \(/, 'main');
        await clickByName(page, /^Lintas tahun/, 'main');
        await sleep(500);
        const ev = await bodyText(page, 'main');
        const evShown = events.filter((e) => ev.includes(e.title)).length;
        t.check(evShown === events.length, `acara menampilkan ${evShown}/${events.length} acara publik database`);
        t.check(!/lorem ipsum|mock|dummy|contoh data/i.test(org + ev), 'teks mock/fallback terlihat');
        // Hard refresh keeps the same data
        await page.reload({ waitUntil: 'networkidle2' });
        await sleep(1200);
        await clickByName(page, /^Semua \(/, 'main');
        await clickByName(page, /^Lintas tahun/, 'main');
        await sleep(500);
        const again = await bodyText(page, 'main');
        t.check(events.every((e) => again.includes(e.title)) || evShown === 0, 'data berubah/hilang setelah hard refresh');
        t.check(errors.length === 0, `error JS: ${errors.slice(0, 2).join(' | ')}`);
        return { note: `Incognito tanpa cache: ${shown} anggota & ${evShown} acara sama dengan database; hard refresh konsisten.` };
      } finally {
        await context.close();
      }
    }
  }
];
