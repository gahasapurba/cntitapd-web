// Admin-portal scenarios (master checklist 1–36). Every row created is named "UJI OTOMATIS …" and
// deleted again by the same scenario. Actions that would change real data (switching the active
// tenure, restoring a backup) always run on a fake-mode page, even in a real run.
import { expectDownload } from '../lib/browser.mjs';
import {
  openTab, switchTab, fill, pickOption, submit, invalidIds, toast, rowText, rowAction, dialogText, confirmIfNamed, closeDialog,
  saveEdit, dbRows, labels, sleep, clickByName, bodyText, setValue, goto, waitSynced
} from './adminKit.mjs';
import { FAKE_PASSWORD } from '../lib/admin.mjs';
import { adminCredentials } from '../lib/session.mjs';

/** Unique test label for this matrix and moment. */
const mk = (t, what = '') => `UJI OTOMATIS ${what ? what + ' ' : ''}${new Date().toLocaleTimeString('sv-SE', { timeZone: 'Asia/Jakarta' })} ${t.matrix.id}`;

/** Replaces an input's text by typing (select-all first; works for password fields too). */
async function retype(page, sel, text) {
  await page.focus(sel);
  await page.$eval(sel, (e) => e.select());
  await page.keyboard.press('Backspace');
  await page.type(sel, text);
}

/** Reads a downloaded CSV (BOM stripped) → { header, rows }. */
async function readCsv(ctx, file) {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(`${ctx.downloadDir}/${file.name}`, 'utf8').replace(/^﻿/, '');
  const lines = text.split(/\r?\n/).filter(Boolean);
  return { header: lines[0] || '', rows: lines.slice(1), text };
}

/** Clicks "Ekspor CSV" in `scope` and checks the file name and contents. */
async function exportCsv(t, ctx, scope, nameRe, { minRows = 1, contains = null } = {}) {
  const file = await expectDownload(ctx, () => clickByName(ctx.page, /^Ekspor CSV/, scope), 20000);
  if (!t.check(file && nameRe.test(file.name), `CSV tidak terunduh / nama salah (${file?.name})`)) return null;
  const csv = await readCsv(ctx, file);
  t.check(csv.rows.length >= minRows, `CSV hanya ${csv.rows.length} baris data`);
  t.check(!/undefined|\[object Object\]|NaN/.test(csv.text), 'CSV memuat undefined/[object Object]/NaN');
  if (contains) t.check(csv.text.includes(contains), `CSV tidak memuat "${contains.slice(0, 40)}"`);
  return { file, csv };
}

/** Count of visible rows in a list and whether all contain `text`. */
const listState = (page, scope, text) => page.evaluate((s, x) => {
  const lis = [...document.querySelectorAll(`${s} ul[aria-label^="Daftar"] > li`)];
  return { n: lis.length, all: lis.every((li) => li.innerText.includes(x)) };
}, scope, text);

/** Pagination: "Halaman x dari y" / number of pages, from the Pagination nav in scope. */
const pageInfo = (page, scope) => page.evaluate((s) => {
  const nav = document.querySelector(`${s} nav[aria-label^="Halaman"]`);
  return nav ? nav.innerText.replace(/\s+/g, ' ') : '';
}, scope);

export default [
  // ───────────────────────────── Login ─────────────────────────────
  {
    no: 1, admin: true, run: async (t) => {
      const ctx = await t.openAdmin({ signedIn: false });
      const { page } = ctx;
      await goto(page, t.base, '/admin');
      await page.waitForSelector('#admin-email', { timeout: 20000 });
      t.check((await page.$eval('#admin-login-title', (e) => e.textContent).catch(() => '')) === 'Masuk admin portal', 'judul login salah');
      const lbls = await page.$$eval('form label', (ls) => ls.map((l) => l.innerText.replace(/\s+/g, ' ').trim()));
      t.check(lbls.some((l) => /^Email Admin/.test(l)) && lbls.some((l) => /^Password/.test(l)), `label login: ${lbls.join(', ')}`);
      // Show/hide password toggles the input type and its pressed state
      await page.type('#admin-password', 'rahasia');
      await page.click('[aria-label="Tampilkan password"]');
      t.check((await page.$eval('#admin-password', (e) => e.type)) === 'text', 'tampilkan password tidak bekerja');
      await page.click('[aria-label="Sembunyikan password"]');
      t.check((await page.$eval('#admin-password', (e) => e.type)) === 'password', 'sembunyikan password tidak bekerja');
      await t.visual(page, 'login');
      await t.shot(page, 'login');
      // "Kembali" returns to the public site
      const back = await clickByName(page, /Kembali/, 'body');
      await sleep(800);
      t.check(back && !/\/admin/.test(new URL(page.url()).pathname), `tombol kembali tidak ke situs (${page.url()})`);
      return { note: 'Judul, label, toggle password, tombol kembali.' };
    }
  },
  {
    no: 2, admin: true, run: async (t) => {
      const ctx = await t.openAdmin({ signedIn: false });
      const { page } = ctx;
      await goto(page, t.base, '/admin');
      await page.waitForSelector('#admin-email', { timeout: 20000 });
      // Required
      await clickByName(page, /^Masuk$/, 'form');
      await sleep(300);
      const inv = await invalidIds(page);
      t.check(inv.includes('admin-email') && inv.includes('admin-password'), `kolom wajib tidak ditandai (${inv})`);
      t.check(/wajib|diisi/i.test(await bodyText(page, 'form')), 'pesan wajib tidak tampil');
      // Email format
      await page.type('#admin-email', 'bukan-email');
      await page.type('#admin-password', 'x');
      await clickByName(page, /^Masuk$/, 'form');
      await sleep(300);
      t.check((await invalidIds(page)).includes('admin-email'), 'format email salah tidak ditolak');
      // Wrong password → loading state, then an error alert

      const email = ctx.mode === 'real' ? adminCredentials().email : 'admin.uji@example.invalid';
      await retype(page, '#admin-email', email);
      await retype(page, '#admin-password', 'password-salah-UJI');
      await clickByName(page, /^Masuk$/, 'form');
      const loading = await page.waitForFunction(() => /Memverifikasi/.test(document.querySelector('form button[type=submit]')?.textContent || ''), { timeout: 3000 }).then(() => true).catch(() => false);
      t.check(loading, 'status loading "Memverifikasi…" tidak tampil');
      const alert = await page.waitForSelector('form [role=alert]', { timeout: 10000 }).then((h) => h.evaluate((e) => e.textContent)).catch(() => '');
      t.check(/salah|tidak valid|gagal|invalid/i.test(alert), `pesan password salah: "${alert}"`);
      // Correct password → success toast and the portal
      await retype(page, '#admin-password', ctx.mode === 'real' ? adminCredentials().password : FAKE_PASSWORD);
      await clickByName(page, /^Masuk$/, 'form');
      const ok = await toast(page, /Berhasil masuk/, 12000);
      t.check(/Berhasil masuk/.test(ok), `notif berhasil masuk tidak tampil ("${ok}")`);
      t.check(await page.waitForSelector('[data-admin-tab], [data-admin-menu-toggle]', { timeout: 15000 }).then(() => true).catch(() => false), 'portal tidak terbuka setelah login');
      return { note: 'Wajib, format email, loading, password salah, berhasil masuk.' };
    }
  },

  // ───────────────────────────── Periode ─────────────────────────────
  {
    no: 3, admin: true, run: async (t) => {
      const ctx = await openTab(t, 'tenure');
      const { page } = ctx;
      const P = '#admin-tenures';
      await submit(page, P, /Tambah periode/);
      const inv = await invalidIds(page);
      t.check(inv.includes('admin-tenure-code') && inv.includes('admin-tenure-title'), `wajib tidak ditandai (${inv})`);
      t.check(/Kode Tahun|wajib/i.test(await toast(page, /wajib|lengkapi/i)), 'toast wajib tidak tampil');
      const name = mk(t, 'Kabinet');
      const code = `UJI${Date.now().toString().slice(-6)}`;
      await fill(page, {
        'admin-tenure-code': code, 'admin-tenure-title': name, 'admin-tenure-tagline': 'Tagline uji', 'admin-tenure-headline': 'Judul uji',
        'admin-tenure-highlight': 'uji', 'admin-tenure-visi': 'Visi uji', 'admin-tenure-misi': 'Misi satu\nMisi dua'
      });
      await submit(page, P, /Tambah periode/);
      t.check(/berhasil/i.test(await toast(page, /berhasil/i)), 'toast sukses tidak tampil');
      await sleep(800);
      t.check(Boolean(await rowText(page, P, name)), 'periode baru tidak muncul di daftar');
      const rows = await dbRows(t, ctx, 'tenures', 'title', name);
      t.check(rows.length === 1, `di database ${rows.length} baris`);
      const r = rows[0] || {};
      t.check(r.code === code && r.theme_tagline === 'Tagline uji' && r.hero_headline === 'Judul uji' && r.hero_highlight === 'uji' && r.visi === 'Visi uji'
        && JSON.stringify(r.misi) === JSON.stringify(['Misi satu', 'Misi dua']) && r.is_active === false,
        `kolom tersimpan tidak lengkap: ${JSON.stringify({ code: r.code, visi: r.visi, misi: r.misi, active: r.is_active })}`);
      t.shared.tenure = { name, code, id: r.id || `tenure-${code}` };
      await t.visual(page, 'periode');
      return { note: `Periode uji ${code} tersimpan (arsip, bukan aktif: periode aktif nyata tidak diganti).` };
    }
  },
  {
    no: 4, admin: true, run: async (t) => {
      const ctx = await openTab(t, 'tenure');
      const { page } = ctx;
      const P = '#admin-tenures';
      const name = mk(t, 'Arsip');
      const code = `UJA${Date.now().toString().slice(-6)}`;
      await fill(page, { 'admin-tenure-code': code, 'admin-tenure-title': name });
      await submit(page, P, /Tambah periode/);
      await sleep(900);
      const row = await rowText(page, P, name);
      t.check(Boolean(row) && !/Aktif\b(?! )/.test(row.split('\n')[0]), 'periode arsip tidak muncul / ditandai aktif');
      const rows = await dbRows(t, ctx, 'tenures', 'title', name);
      t.check(rows.length === 1 && rows[0].is_active === false, `arsip di database: ${rows.length} baris, aktif=${rows[0]?.is_active}`);
      // Clean up straight away (inactive, no data → deletable)
      await rowAction(page, P, name, /^Hapus periode/);
      await confirmIfNamed(page, name);
      await sleep(800);
      t.check(!(await rowText(page, P, name)), 'periode arsip uji tidak terhapus');
      t.check((await dbRows(t, ctx, 'tenures', 'title', name)).length === 0, 'periode arsip uji masih di database');
      return { note: 'Periode arsip tersimpan non-aktif, lalu dihapus (bersih).' };
    }
  },
  {
    no: 5, admin: true, run: async (t) => {
      const ctx = await openTab(t, 'tenure');
      const { page } = ctx;
      const P = '#admin-tenures';
      let ten = t.shared.tenure;
      if (!ten || ctx.mode === 'fake') {
        const name = mk(t, 'Kabinet'); const code = `UJE${Date.now().toString().slice(-6)}`;
        await fill(page, { 'admin-tenure-code': code, 'admin-tenure-title': name });
        await submit(page, P, /Tambah periode/); await sleep(800);
        ten = { name, code };
        if (ctx.mode !== 'fake') t.shared.tenure = ten;
      }
      const addLabels = await labels(page, `${P} form`);
      await rowAction(page, P, ten.name, /^Edit periode/);
      const editLabels = await labels(page, '[role=dialog]');
      // Checklist: add and edit forms use the same labels, 1:1 ("Nama periode" is the tenure's name label)
      t.check(JSON.stringify(addLabels) === JSON.stringify(editLabels), `label tambah ≠ edit: [${addLabels.join(' | ')}] vs [${editLabels.join(' | ')}]`);
      const titleId = 'edit-tenure-title';
      await setValue(page, `#${titleId}`, '');
      await saveEdit(page);
      t.check(/wajib|lengkapi/i.test(await toast(page, /wajib|lengkapi/i)), 'toast wajib di edit tidak tampil');
      const edited = `${ten.name} (edit)`;
      await setValue(page, `#${titleId}`, edited);
      await saveEdit(page);
      t.check(/berhasil/i.test(await toast(page, /berhasil/i)), 'toast sukses edit tidak tampil');
      await sleep(700);
      t.check(Boolean(await rowText(page, P, edited)), 'perubahan tidak tampil di daftar');
      const rows = await dbRows(t, ctx, 'tenures', 'title', edited);
      t.check(rows.length === 1 && rows[0].is_active === false, `database setelah edit: ${rows.length} baris, aktif=${rows[0]?.is_active}`);
      if (ctx.mode !== 'fake') t.shared.tenure = { ...ten, name: edited };
      return { note: 'Label tambah = edit 1:1 (nama periode berlabel "Nama periode"), wajib, edit tersimpan tanpa mengubah status.' };
    }
  },
  {
    no: 6, admin: true, run: async (t) => {
      // Switching the active tenure changes the live site: always on a fake-mode page.
      const ctx = await openTab(t, 'tenure', { mode: 'fake' });
      const { page } = ctx;
      const P = '#admin-tenures';
      const name = mk(t, 'Switch');
      await fill(page, { 'admin-tenure-code': `UJS${Date.now().toString().slice(-6)}`, 'admin-tenure-title': name });
      await submit(page, P, /Tambah periode/); await sleep(800);
      const activeBefore = await page.$$eval(`${P} li`, (lis) => lis.filter((li) => !li.querySelector('button[aria-label^="Jadikan aktif"]')).map((li) => li.innerText.split('\n')[0]));
      t.check(activeBefore.length === 1, `periode aktif sebelum: ${activeBefore.length}`);
      await rowAction(page, P, name, /^Jadikan aktif/);
      await sleep(1000);
      const activeAfter = await page.$$eval(`${P} li`, (lis) => lis.filter((li) => !li.querySelector('button[aria-label^="Jadikan aktif"]')).map((li) => li.innerText));
      t.check(activeAfter.length === 1 && activeAfter[0].includes(name), 'setelah "Jadikan aktif" bukan tepat satu periode aktif (yang baru)');
      // Active tenure cannot be deleted
      await rowAction(page, P, name, /^Hapus periode/);
      const d = await dialogText(page);
      t.check(/sedang aktif|Proteksi periode aktif/i.test(d), 'hapus periode aktif tidak diblokir');
      await t.visual(page, 'dialog hapus periode aktif');
      await closeDialog(page);
      // Switch back, then the test tenure is deletable
      const original = activeBefore[0];
      await page.evaluate((s, x) => { const li = [...document.querySelectorAll(`${s} li`)].find((l) => l.innerText.startsWith(x)); li?.querySelector('button[aria-label^="Jadikan aktif"]')?.click(); }, P, original.slice(0, 20));
      await sleep(1000);
      await rowAction(page, P, name, /^Hapus periode/);
      await confirmIfNamed(page, name);
      t.check(!(await rowText(page, P, name)), 'periode uji tidak terhapus');
      // A tenure with data (the real active one) shows the dependency list instead of deleting
      return { note: '[selalu mode palsu] satu aktif, switch dua arah, proteksi hapus periode aktif, hapus periode kosong.' };
    }
  },
  {
    no: 7, admin: true, run: async (t) => {
      const ctx = await openTab(t, 'roles');
      const { page } = ctx;
      const P = '#admin-roles';
      t.check(Boolean(await page.$('#admin-role-name')), 'form jabatan tidak ada');
      // Quotas are per tenure: add a role with quota 2 to the test tenure (or the active one in fake mode)
      const name = mk(t, 'Sekretaris');
      if (await page.$('#admin-role-tenure')) await pickOption(page, 'admin-role-tenure', t.shared.tenure && ctx.mode === 'real' ? new RegExp(t.shared.tenure.name.slice(0, 30)) : null);
      await fill(page, { 'admin-role-name': name, 'admin-role-max': '2' });
      if (await page.$('#admin-role-level')) await pickOption(page, 'admin-role-level');
      await submit(page, P, /Tambah jabatan/);
      t.check(/berhasil/i.test(await toast(page, /berhasil/i)), 'toast sukses jabatan tidak tampil');
      await sleep(800);
      const row = await rowText(page, P, name);
      t.check(Boolean(row) && /2/.test(row), 'jabatan baru / kuota 2 tidak tampil');
      const rows = await dbRows(t, ctx, 'tenure_roles', 'name', name);
      t.check(rows.length === 1 && Number(rows[0].max_quota ?? rows[0].quota ?? rows[0].max) === 2, `database jabatan: ${JSON.stringify(rows[0] || {}).slice(0, 160)}`);
      // Duplicate name in the same tenure is rejected
      await fill(page, { 'admin-role-name': name, 'admin-role-max': '1' });
      await submit(page, P, /Tambah jabatan/);
      t.check((await invalidIds(page)).includes('admin-role-name'), 'nama jabatan ganda tidak ditolak');
      // Clean up
      await rowAction(page, P, name, /^Hapus jabatan/);
      await confirmIfNamed(page, name);
      t.check((await dbRows(t, ctx, 'tenure_roles', 'name', name)).length === 0, 'jabatan uji masih di database');
      return { note: 'Kuota per periode tersimpan, nama ganda ditolak, jabatan uji dihapus.' };
    }
  },
  {
    no: 8, admin: true, run: async (t) => {
      const ctx = await openTab(t, 'tenure');
      const { page } = ctx;
      const P = '#admin-tenures';
      const all = await listState(page, P, '');
      await setValue(page, '#admin-tenure-search', 'zzqxj-tidak-ada');
      await sleep(300);
      t.check(/Tidak ada periode/.test(await bodyText(page, P)), 'pencarian tanpa hasil tidak memberi pesan');
      await setValue(page, '#admin-tenure-search', '');
      await setValue(page, '#admin-tenure-filter', 'active');
      await sleep(300);
      t.check((await listState(page, P, '')).n === 1, 'filter "Periode aktif" tidak menyisakan 1 periode');
      await setValue(page, '#admin-tenure-filter', 'all');
      await sleep(300);
      t.check(all.n <= 6, `lebih dari 6 periode per halaman (${all.n})`);
      const out = await exportCsv(t, ctx, P, /^daftar_periode_cnt_it_apd_\d+\.csv$/);
      return { note: `${all.n} periode tampil; ${out ? out.file.name : ''}` };
    }
  },

  // ───────────────────────────── FAQ ─────────────────────────────
  {
    no: 29, admin: true, run: async (t) => {
      const ctx = await openTab(t, 'faqs');
      const { page } = ctx;
      const P = '#admin-faqs';
      await submit(page, P, /Tambah pertanyaan/);
      const inv = await invalidIds(page);
      t.check(['admin-faq-category', 'admin-faq-question', 'admin-faq-answer'].every((id) => inv.includes(id)), `wajib tidak ditandai (${inv})`);
      const q = mk(t, 'Bagaimana cara mendaftar?');
      await fill(page, { 'admin-faq-category': 'Pendaftaran & Oprec', 'admin-faq-question': q, 'admin-faq-answer': 'Jawaban uji otomatis.' });
      await submit(page, P, /Tambah pertanyaan/);
      t.check(/berhasil/i.test(await toast(page, /berhasil/i)), 'toast sukses FAQ tidak tampil');
      await sleep(800);
      t.check(Boolean(await rowText(page, P, q)), 'FAQ baru tidak muncul');
      const rows = await dbRows(t, ctx, 'faqs', 'question', q);
      t.check(rows.length === 1 && rows[0].category === 'Pendaftaran & Oprec' && rows[0].answer === 'Jawaban uji otomatis.', `database FAQ: ${rows.length} baris`);
      // Edit form has the same fields
      const addL = await labels(page, `${P} form`);
      await rowAction(page, P, q, /^Edit$/);
      const editL = await labels(page, '[role=dialog]');
      t.check(addL.every((l) => editL.includes(l)), `label edit ≠ tambah: [${addL}] vs [${editL}]`);
      await setValue(page, '#edit-faq-answer', 'Jawaban uji diperbarui.');
      await saveEdit(page);
      await sleep(600);
      t.check(/diperbarui/.test(await rowText(page, P, q) || ''), 'edit FAQ tidak tampil');
      // Search + category filter
      await setValue(page, '#admin-faq-search', q.slice(0, 40));
      await sleep(300);
      t.check((await listState(page, P, q)).all, 'pencarian FAQ menampilkan baris lain');
      await setValue(page, '#admin-faq-filter', 'Umum');
      await sleep(300);
      t.check(!(await rowText(page, P, q)), 'filter kategori tidak menyaring');
      await setValue(page, '#admin-faq-filter', 'all');
      await sleep(300);
      await rowAction(page, P, q, /^Hapus FAQ/);
      await confirmIfNamed(page, q);
      // A visitor question from the public FAQ page (#44) arrives as a draft; it is removed too
      const asked = t.shared.faqQuestion;
      if (asked) {
        await setValue(page, '#admin-faq-search', asked.slice(0, 40));
        await sleep(300);
        const row = await rowText(page, P, asked);
        t.check(Boolean(row) && /Draf/.test(row), 'pertanyaan pengunjung (#44) tidak masuk sebagai draf');
        if (row) { await rowAction(page, P, asked, /^Hapus FAQ/); await confirmIfNamed(page, asked); }
        t.check((await dbRows(t, ctx, 'faqs', 'question', asked)).length === 0, 'pertanyaan pengunjung uji masih di database');
      }
      t.check((await dbRows(t, ctx, 'faqs', 'question', q)).length === 0, 'FAQ uji masih di database');
      return { note: 'Wajib, tambah, edit 1:1, cari, saring, hapus.' };
    }
  }
];
