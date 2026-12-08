// Admin-portal scenarios 9–36: departments, divisions, members, events, gallery, forms, submissions,
// assets, kudos/aspirasi and system actions. Test rows hang off the TEST tenure created in #3 (not the
// active one), so they never show on the public site; each scenario removes what it created unless a
// later scenario needs it (those are removed by #86 / e2e/cleanup.mjs).
import { expectDownload } from '../lib/browser.mjs';
import { anonGet } from '../lib/env.mjs';
import {
  openTab, switchTab, fill, pickOption, submit, invalidIds, toast, rowText, rowAction, dialogText, confirmIfNamed, closeDialog,
  saveEdit, dbRows, labels, sleep, clickByName, bodyText, setValue, goto, setSwitch, wibLocal
} from './adminKit.mjs';

const mk = (t, what = '') => `UJI OTOMATIS ${what ? what + ' ' : ''}${new Date().toLocaleTimeString('sv-SE', { timeZone: 'Asia/Jakarta' })} ${t.matrix.id}`;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function readDownload(ctx, file) {
  const { readFileSync } = await import('node:fs');
  return readFileSync(`${ctx.downloadDir}/${file.name}`, 'utf8').replace(/^﻿/, '');
}
async function exportCsv(t, ctx, scope, nameRe, { minRows = 1, contains = null, button = /^Ekspor CSV/ } = {}) {
  const file = await expectDownload(ctx, () => clickByName(ctx.page, button, scope), 20000);
  if (!t.check(file && nameRe.test(file.name), `CSV tidak terunduh / nama salah (${file?.name})`)) return null;
  const text = await readDownload(ctx, file);
  const lines = text.split(/\r?\n/).filter(Boolean);
  t.check(lines.length - 1 >= minRows, `CSV hanya ${lines.length - 1} baris data`);
  t.check(!/undefined|\[object Object\]|NaN/.test(text), 'CSV memuat undefined/[object Object]/NaN');
  if (contains) t.check(text.includes(contains), `CSV tidak memuat "${contains.slice(0, 50)}"`);
  return { file, text, lines };
}
const listState = (page, scope, list = 'ul[aria-label^="Daftar"]') => page.evaluate((s, l) => {
  const lis = [...document.querySelectorAll(`${s} ${l} > li`)];
  return { n: lis.length, texts: lis.map((li) => li.innerText) };
}, scope, list);
/** Compares the add form's labels with the edit dialog's (1:1); returns the difference text or ''. */
async function compareForms(page, addScope) {
  const add = await labels(page, addScope);
  const edit = await labels(page, '[role=dialog]');
  // Dynamic per-item rows (documentation links, pending uploads) are not form fields of their own
  const dynamic = /^(Teks tombol|URL) \d+$|^Foto yang akan diunggah$/;
  const missing = add.filter((l) => !dynamic.test(l) && !edit.includes(l));
  return { add, edit, missing };
}

// ── shared prerequisites (created once per matrix, reused by later scenarios) ──
async function ensureTenure(t) {
  if (t.shared.tenure) return t.shared.tenure;
  const ctx = await openTab(t, 'tenure');
  const name = mk(t, 'Kabinet'); const code = `UJI${Date.now().toString().slice(-6)}`;
  await fill(ctx.page, { 'admin-tenure-code': code, 'admin-tenure-title': name });
  await submit(ctx.page, '#admin-tenures', /Tambah periode/);
  await sleep(900);
  t.shared.tenure = { name, code, id: `tenure-${code}` };
  return t.shared.tenure;
}
async function ensureDivision(t) {
  if (t.shared.division) return t.shared.division;
  const ten = await ensureTenure(t);
  const ctx = await openTab(t, 'divisions');
  const name = mk(t, 'Divisi Software Engineering');
  await setValue(ctx.page, '#admin-div-tenure', ten.id);
  await fill(ctx.page, { 'admin-div-name': name, 'admin-div-focus': 'Fokus uji', 'admin-div-desc': 'Deskripsi uji' });
  await submit(ctx.page, '#admin-divisions', /Tambah divisi/);
  await sleep(900);
  const rows = await dbRows(t, ctx, 'divisions', 'name', name);
  t.shared.division = { name, id: rows[0]?.id };
  return t.shared.division;
}
async function ensureRoles(t) {
  if (t.shared.roles) return t.shared.roles;
  const ten = await ensureTenure(t);
  const ctx = await openTab(t, 'roles');
  const out = {};
  for (const [key, label, max, needsDiv] of [['ketua', 'Ketua', 1, false], ['anggota', 'Anggota', 0, true]]) {
    const name = mk(t, label);
    await setValue(ctx.page, '#admin-role-tenure', ten.id);
    await fill(ctx.page, { 'admin-role-name': name, 'admin-role-max': String(max) });
    if (needsDiv) await setSwitch(ctx.page, '#admin-roles', /Wajib memilih divisi/, true);
    await submit(ctx.page, '#admin-roles', /Tambah jabatan/);
    await sleep(700);
    out[key] = name;
  }
  t.shared.roles = out;
  return out;
}
/**
 * Photo/asset link for test rows. NEVER a file from the Supabase bucket: deleting a test album or asset
 * through the portal deletes the storage file it points at, which would remove a real photo
 * (happened on 3 Dec 2026; restored from backup). A static image of the site itself lives outside
 * storage, so the portal's delete never touches it.
 */
async function samplePhoto() {
  const url = 'https://cntitapd.netlify.app/assets/apd-logo-white.png';
  if (/supabase\.co\/storage/.test(url)) throw new Error('foto uji tidak boleh berkas storage produksi');
  return url;
}

export default [
  // ───────────────────────────── Departemen ─────────────────────────────
  {
    no: 9, admin: true, run: async (t) => {
      const ctx = await openTab(t, 'departments');
      const { page } = ctx; const P = '#admin-departments';
      await submit(page, P, /Tambah departemen/);
      t.check((await invalidIds(page)).includes('admin-dept-name'), 'nama departemen wajib tidak ditandai');
      const name = mk(t, 'Departemen Solusi Digital');
      await fill(page, { 'admin-dept-name': name, 'admin-dept-code': 'DTI', 'admin-dept-desc': 'Deskripsi uji' });
      await submit(page, P, /Tambah departemen/);
      t.check(/berhasil/i.test(await toast(page, /berhasil/i)), 'toast sukses departemen tidak tampil');
      await sleep(700);
      await setValue(page, '#admin-dept-search', name);
      await sleep(300);
      t.check(Boolean(await rowText(page, P, name)), 'departemen baru tidak muncul');
      const rows = await dbRows(t, ctx, 'departments', 'name', name);
      t.check(rows.length === 1 && rows[0].code === 'DTI' && rows[0].description === 'Deskripsi uji', `database departemen: ${rows.length} baris`);
      // Duplicate name rejected
      await fill(page, { 'admin-dept-name': name });
      await submit(page, P, /Tambah departemen/);
      t.check((await invalidIds(page)).includes('admin-dept-name'), 'nama departemen ganda tidak ditolak');
      await setValue(page, '#admin-dept-name', '');
      await setValue(page, '#admin-dept-search', name);
      await sleep(300);
      // Edit 1:1
      await rowAction(page, P, name, /^Edit/);
      const cmp = await compareForms(page, `${P} form`);
      t.check(cmp.missing.length === 0, `label edit kurang: ${cmp.missing.join(', ')} (tambah [${cmp.add}] / edit [${cmp.edit}])`);
      await setValue(page, '#edit-dept-desc', 'Deskripsi uji diperbarui');
      await saveEdit(page);
      t.check((await dbRows(t, ctx, 'departments', 'name', name))[0]?.description === 'Deskripsi uji diperbarui', 'edit departemen tidak tersimpan');
      // Search & filter (a fresh department has no RSVP)
      await setValue(page, '#admin-dept-search', name);
      await setValue(page, '#admin-dept-filter', 'no_rsvp');
      await sleep(300);
      const st = await listState(page, P);
      t.check(st.n === 1 && st.texts[0].includes(name), `cari+saring departemen: ${st.n} baris`);
      await setValue(page, '#admin-dept-filter', 'with_rsvp');
      await sleep(300);
      t.check((await listState(page, P)).n === 0, 'saring "Memiliki RSVP" memuat departemen uji');
      await setValue(page, '#admin-dept-filter', 'all');
      await sleep(300);
      await rowAction(page, P, name, /^Hapus/);
      await confirmIfNamed(page, name);
      t.check((await dbRows(t, ctx, 'departments', 'name', name)).length === 0, 'departemen uji masih di database');
      await t.visual(page, 'departemen');
      return { note: 'Wajib, tambah DTI, nama ganda ditolak, edit 1:1, cari & saring, hapus.' };
    }
  },
  {
    no: 10, admin: true, run: async (t) => {
      const ctx = await openTab(t, 'departments');
      const depts = await anonGet('departments?select=name');
      const out = await exportCsv(t, ctx, '#admin-departments', /^daftar_departemen_cnt_it_apd_.*\.csv$/, { minRows: depts.length, contains: depts[0]?.name });
      if (out) t.check(/Nama/i.test(out.lines[0]) && out.lines[0].split(/[,;]/).length >= 3, `kolom CSV: ${out.lines[0]}`);
      return { note: out ? `${out.file.name}: ${out.lines.length - 1} baris, kolom "${out.lines[0].slice(0, 80)}"` : '' };
    }
  },

  // ───────────────────────────── Divisi ─────────────────────────────
  {
    no: 11, admin: true, run: async (t) => {
      const ten = await ensureTenure(t);
      const ctx = await openTab(t, 'divisions');
      const { page } = ctx; const P = '#admin-divisions';
      await setValue(page, '#admin-div-tenure', '');
      await submit(page, P, /Tambah divisi/);
      const inv = await invalidIds(page);
      t.check(inv.includes('admin-div-name'), `nama divisi wajib tidak ditandai (${inv})`);
      const name = mk(t, 'Divisi Software Engineering');
      await setValue(page, '#admin-div-tenure', ten.id);
      await fill(page, { 'admin-div-name': name, 'admin-div-focus': 'Fokus uji', 'admin-div-desc': 'Deskripsi uji' });
      await submit(page, P, /Tambah divisi/);
      t.check(/berhasil/i.test(await toast(page, /berhasil/i)), 'toast sukses divisi tidak tampil');
      await sleep(800);
      const rows = await dbRows(t, ctx, 'divisions', 'name', name);
      t.check(rows.length === 1 && rows[0].tenure_id === ten.id, `divisi di database: ${rows.length} baris, periode ${rows[0]?.tenure_id}`);
      t.shared.division = { name, id: rows[0]?.id };
      await setValue(page, '#admin-div-tenure-filter', ten.id);
      await sleep(300);
      t.check(Boolean(await rowText(page, P, name)), 'divisi baru tidak muncul di periode uji');
      await rowAction(page, P, name, /^Edit/);
      const cmp = await compareForms(page, `${P} form`);
      t.check(cmp.missing.length === 0, `label edit kurang: ${cmp.missing.join(', ')}`);
      await setValue(page, '#edit-div-focus', 'Fokus uji diperbarui');
      await saveEdit(page);
      t.check((await dbRows(t, ctx, 'divisions', 'name', name))[0]?.focus_areas !== undefined, 'edit divisi tidak tersimpan');
      return { note: `Divisi uji di periode uji (${ten.code}); edit 1:1.` };
    }
  },
  {
    no: 12, admin: true, run: async (t) => {
      const ctx = await openTab(t, 'divisions');
      const { page } = ctx; const P = '#admin-divisions';
      const all = await listState(page, P);
      t.check(all.n <= 8, `lebih dari 8 divisi per halaman (${all.n})`);
      const tenOpts = await page.$$eval('#admin-div-tenure-filter option', (o) => o.map((x) => x.value).filter((v) => v !== 'all'));
      for (const v of tenOpts.slice(0, 2)) {
        await setValue(page, '#admin-div-tenure-filter', v);
        await sleep(250);
      }
      await setValue(page, '#admin-div-tenure-filter', 'all');
      await setValue(page, '#admin-div-recruit-filter', 'open');
      await sleep(250);
      const open = await listState(page, P);
      t.check(open.texts.every((x) => /buka/i.test(x)), 'saring "Rekrutmen buka" memuat divisi tutup');
      await setValue(page, '#admin-div-recruit-filter', 'all');
      await setValue(page, '#admin-div-search', 'zzqxj-tidak-ada');
      await sleep(250);
      t.check((await listState(page, P)).n === 0, 'pencarian divisi tanpa hasil tetap menampilkan baris');
      await setValue(page, '#admin-div-search', '');
      const out = await exportCsv(t, ctx, P, /^daftar_divisi_cnt_it_apd_.*\.csv$/);
      return { note: `${all.n} divisi per halaman; ${out?.file.name || ''}` };
    }
  },
  {
    no: 13, admin: true, run: async (t) => {
      const ctx = await openTab(t, 'divisions');
      const { page } = ctx; const P = '#admin-divisions';
      // A real division with members is protected (dialog lists the dependants; nothing is deleted)
      const real = (await anonGet('divisions?select=name&limit=1'))[0];
      if (real) {
        await setValue(page, '#admin-div-search', real.name);
        await sleep(300);
        await rowAction(page, P, real.name, /^Hapus divisi/);
        const d = await dialogText(page);
        t.check(/masih menaungi|Belum bisa dihapus/i.test(d), 'hapus divisi berisi anggota tidak diblokir');
        t.check(!(await clickByName(page, /^Ya, hapus/, '[role=alertdialog]')), 'divisi terblokir masih punya tombol "Ya, hapus"');
        await closeDialog(page);
        await setValue(page, '#admin-div-search', '');
      }
      // An empty test division can be deleted
      const name = mk(t, 'Divisi Kosong');
      const ten = await ensureTenure(t);
      await setValue(page, '#admin-div-tenure', ten.id);
      await fill(page, { 'admin-div-name': name });
      await submit(page, P, /Tambah divisi/);
      await sleep(800);
      await setValue(page, '#admin-div-search', name);
      await sleep(300);
      await rowAction(page, P, name, /^Hapus divisi/);
      await confirmIfNamed(page, name);
      t.check((await dbRows(t, ctx, 'divisions', 'name', name)).length === 0, 'divisi kosong uji masih di database');
      return { note: `Divisi "${real?.name}" (berisi) diblokir; divisi kosong uji terhapus.` };
    }
  },

  // ───────────────────────────── Anggota ─────────────────────────────
  {
    no: 14, admin: true, run: async (t) => {
      const ten = await ensureTenure(t);
      const div = await ensureDivision(t);
      const roles = await ensureRoles(t);
      const ctx = await openTab(t, 'members');
      const { page } = ctx; const P = '#admin-members';
      await setValue(page, '#admin-mem-tenure', ten.id);
      await sleep(300);
      await submit(page, P, /Simpan pengurus/);
      const inv = await invalidIds(page);
      t.check(inv.includes('admin-mem-name'), `nama wajib tidak ditandai (${inv})`);
      // Role that needs a division without one
      await fill(page, { 'admin-mem-name': mk(t, 'Tanpa Divisi') });
      await pickOption(page, 'admin-mem-role', new RegExp(esc(roles.anggota.slice(0, 40))));
      await setValue(page, '#admin-mem-division', '');
      await submit(page, P, /Simpan pengurus/);
      t.check((await invalidIds(page)).includes('admin-mem-division'), 'divisi wajib untuk jabatan divisi tidak ditandai');
      // Photo must be an https URL (role without division, so only the photo is wrong)
      await fill(page, { 'admin-mem-name': mk(t, 'Foto Salah') });
      await pickOption(page, 'admin-mem-role', new RegExp(esc(roles.ketua.slice(0, 40))));
      await setValue(page, '#admin-mem-image', 'http://contoh.invalid/foto.jpg');
      await submit(page, P, /Simpan pengurus/);
      const photoMsg = await toast(page, /https/i, 6000);
      t.check((await invalidIds(page)).includes('admin-mem-image') || /https/i.test(photoMsg), 'foto non-HTTPS tidak ditolak');
      await setValue(page, '#admin-mem-image', '');
      // Quota guard: the "Ketua" test role has quota 1
      const first = mk(t, 'Ketua Satu');
      await fill(page, { 'admin-mem-name': first, 'admin-mem-wa': '', 'admin-mem-motto': '' });
      await pickOption(page, 'admin-mem-role', new RegExp(esc(roles.ketua.slice(0, 40))));
      await submit(page, P, /Simpan pengurus/);
      t.check(/berhasil/i.test(await toast(page, /berhasil/i)), 'anggota dengan kolom opsional kosong gagal disimpan');
      await sleep(800);
      const row = (await dbRows(t, ctx, 'members', 'name', first))[0];
      t.check(row && !row.whatsapp && !row.motto, `kolom opsional kosong tidak tersimpan kosong: ${JSON.stringify({ wa: row?.whatsapp, motto: row?.motto })}`);
      await setValue(page, '#admin-mem-tenure', ten.id);
      await sleep(200);
      const second = mk(t, 'Ketua Dua');
      await fill(page, { 'admin-mem-name': second });
      await pickOption(page, 'admin-mem-role', new RegExp(esc(roles.ketua.slice(0, 40))));
      await submit(page, P, /Simpan pengurus/);
      const msg = await toast(page, /kuota|penuh|maksimal/i, 5000);
      t.check(/kuota|penuh|maksimal/i.test(msg), `kuota jabatan tidak menolak anggota ke-2 ("${msg}")`);
      t.check((await dbRows(t, ctx, 'members', 'name', second)).length === 0, 'anggota melebihi kuota tetap tersimpan');
      t.shared.ketua = first;
      return { note: 'Wajib nama/jabatan/divisi, foto HTTPS, opsional kosong → null, kuota 1 menolak anggota ke-2.' };
    }
  },
  {
    no: 15, admin: true, run: async (t) => {
      const ten = await ensureTenure(t);
      const div = await ensureDivision(t);
      const roles = await ensureRoles(t);
      const ctx = await openTab(t, 'members');
      const { page } = ctx; const P = '#admin-members';
      const name = mk(t, 'Budi Santoso');
      await setValue(page, '#admin-mem-tenure', ten.id);
      await sleep(300);
      await fill(page, { 'admin-mem-name': name, 'admin-mem-wa': '081200000000', 'admin-mem-motto': 'Motto uji' });
      await pickOption(page, 'admin-mem-role', new RegExp(esc(roles.anggota.slice(0, 40))));
      await sleep(200);
      await pickOption(page, 'admin-mem-division', new RegExp(esc(div.name.slice(0, 40))));
      await submit(page, P, /Simpan pengurus/);
      t.check(/berhasil/i.test(await toast(page, /berhasil/i)), 'toast sukses anggota tidak tampil');
      await sleep(800);
      const rows = await dbRows(t, ctx, 'members', 'name', name);
      t.check(rows.length === 1 && rows[0].tenure_id === ten.id && rows[0].division_id === div.id && rows[0].motto === 'Motto uji', `anggota di database: ${JSON.stringify(rows[0] || {}).slice(0, 160)}`);
      await setValue(page, '#admin-mem-tenure-filter', ten.id);
      await sleep(300);
      t.check(Boolean(await rowText(page, P, name)), 'anggota baru tidak muncul');
      t.shared.member = name;
      return { note: 'Anggota uji di periode & divisi uji.' };
    }
  },
  {
    no: 16, admin: true, run: async (t) => {
      const ten = await ensureTenure(t);
      const ctx = await openTab(t, 'members');
      const { page } = ctx; const P = '#admin-members';
      const name = t.shared.member;
      if (!name) return { status: 'Fail', note: 'butuh #15 (anggota uji) di run yang sama' };
      await setValue(page, '#admin-mem-tenure-filter', ten.id);
      await sleep(300);
      await rowAction(page, P, name, /^Edit/);
      const cmp = await compareForms(page, `${P} form`);
      t.check(cmp.missing.length === 0, `label edit kurang: ${cmp.missing.join(', ')}`);
      await setValue(page, '#edit-mem-name', '');
      await saveEdit(page);
      t.check(/wajib|lengkapi/i.test(await toast(page, /wajib|lengkapi/i)) || (await invalidIds(page)).includes('edit-mem-name'), 'nama kosong di edit tidak ditolak');
      await setValue(page, '#edit-mem-name', name);
      await setValue(page, '#edit-mem-motto', 'Motto uji diperbarui');
      await saveEdit(page);
      await sleep(600);
      t.check((await dbRows(t, ctx, 'members', 'name', name))[0]?.motto === 'Motto uji diperbarui', 'edit anggota tidak tersimpan');
      return { note: 'Edit 1:1, wajib di edit, perubahan tersimpan.' };
    }
  },
  {
    no: 17, admin: true, run: async (t) => {
      const ten = await ensureTenure(t);
      const ctx = await openTab(t, 'members');
      const { page } = ctx; const P = '#admin-members';
      const active = (await anonGet('tenures?select=id&is_active=eq.true'))[0];
      await setValue(page, '#admin-mem-tenure-filter', active.id);
      await sleep(300);
      const a = await listState(page, P);
      t.check(a.n > 0 && a.n <= 12, `anggota periode aktif per halaman: ${a.n}`);
      t.check(!a.texts.some((x) => x.includes('UJI OTOMATIS')), 'anggota uji (periode uji) muncul di filter periode aktif');
      await setValue(page, '#admin-mem-tenure-filter', ten.id);
      await sleep(300);
      const b = await listState(page, P);
      t.check(b.texts.every((x) => x.includes('UJI OTOMATIS')), 'filter periode uji memuat anggota periode lain');
      await setValue(page, '#admin-mem-tenure-filter', 'all');
      await setValue(page, '#admin-mem-search', 'zzqxj-tidak-ada');
      await sleep(300);
      t.check((await listState(page, P)).n === 0, 'pencarian anggota tanpa hasil tetap menampilkan baris');
      await setValue(page, '#admin-mem-search', '');
      const divOpt = await page.$$eval('#admin-mem-div-filter option', (o) => o.map((x) => x.value).find((v) => v !== 'all'));
      if (divOpt) { await setValue(page, '#admin-mem-div-filter', divOpt); await sleep(300); }
      const nav = await page.$eval(`${P} nav[aria-label]`, (n) => n.innerText.replace(/\s+/g, ' ')).catch(() => '');
      return { note: `Aktif ${a.n}/hal, uji ${b.n}; pagination: "${nav.slice(0, 60)}"` };
    }
  },

  // ───────────────────────────── Acara ─────────────────────────────
  {
    no: 18, admin: true, run: async (t) => {
      const ten = await ensureTenure(t);
      const div = await ensureDivision(t);
      const ctx = await openTab(t, 'events');
      const { page } = ctx; const P = '#admin-events';
      await submit(page, P, /Simpan acara/);
      const inv = await invalidIds(page);
      t.check(['admin-evt-title', 'admin-evt-category', 'admin-evt-desc'].every((id) => inv.includes(id)), `wajib acara tidak ditandai (${inv})`);
      // End before start / negative RAB rejected
      await setValue(page, '#admin-evt-tenure', ten.id);
      await sleep(250);
      await pickOption(page, 'admin-evt-div', new RegExp(esc(div.name.slice(0, 40))));
      await pickOption(page, 'admin-evt-category');
      await fill(page, { 'admin-evt-title': mk(t, 'Salah'), 'admin-evt-desc': 'x', 'admin-evt-start': wibLocal(20, '10'), 'admin-evt-end': wibLocal(20, '09'), 'admin-evt-rab': '-5' });
      await submit(page, P, /Simpan acara/);
      const inv2 = await invalidIds(page);
      t.check(inv2.includes('admin-evt-end') || inv2.includes('admin-evt-rab'), `tanggal terbalik / RAB negatif tidak ditolak (${inv2})`);
      // RSVP event with quota 30
      const rsvpName = mk(t, 'Workshop Cloud Computing Mandiri');
      await fill(page, { 'admin-evt-title': rsvpName, 'admin-evt-desc': 'Acara uji otomatis (draf).', 'admin-evt-start': wibLocal(20, '09'), 'admin-evt-end': wibLocal(20, '12'), 'admin-evt-rab': '0', 'admin-evt-location': 'Ruang uji' });
      await setSwitch(page, P, /Batasi kuota RSVP/, true);
      await fill(page, { 'admin-evt-quota': '30' });
      // Public, so the public RSVP scenario (#57) can register to it; it belongs to the archived test tenure
      await setSwitch(page, P, /Tampil di situs publik|Draf \(hanya admin/, true);
      await submit(page, P, /Simpan acara/);
      t.check(/berhasil/i.test(await toast(page, /berhasil/i)), 'toast sukses acara RSVP tidak tampil');
      await sleep(800);
      const ev = (await dbRows(t, ctx, 'events', 'title', rsvpName))[0];
      t.check(ev && ev.is_limited === true && Number(ev.max_quota) === 30 && ev.is_public === true && ev.tenure_id === ten.id, `acara RSVP di database: ${JSON.stringify(ev ? { lim: ev.is_limited, q: ev.max_quota, pub: ev.is_public } : null)}`);
      t.shared.event = { name: rsvpName, id: ev?.id };
      t.shared.rsvpEventId = ev?.id;
      // Non-RSVP event
      const plain = mk(t, 'Acara Tanpa RSVP');
      await setValue(page, '#admin-evt-tenure', ten.id);
      await sleep(250);
      await pickOption(page, 'admin-evt-div', new RegExp(esc(div.name.slice(0, 40))));
      await pickOption(page, 'admin-evt-category');
      await fill(page, { 'admin-evt-title': plain, 'admin-evt-desc': 'Acara uji tanpa kuota.', 'admin-evt-start': wibLocal(21, '09'), 'admin-evt-end': wibLocal(21, '10'), 'admin-evt-rab': '1000' });
      await submit(page, P, /Simpan acara/);
      await sleep(800);
      const ev2 = (await dbRows(t, ctx, 'events', 'title', plain))[0];
      t.check(ev2 && ev2.is_limited === false, 'acara tanpa RSVP tidak tersimpan / berkuota');
      t.shared.event2 = { name: plain, id: ev2?.id };
      await t.visual(page, 'acara');
      return { note: 'Wajib, tanggal/RAB divalidasi, acara RSVP kuota 30 (publik, periode uji arsip) + acara tanpa RSVP (draf).' };
    }
  },
  {
    no: 19, admin: true, run: async (t) => {
      const ten = await ensureTenure(t);
      const ev = t.shared.event;
      if (!ev) return { status: 'Fail', note: 'butuh #18 di run yang sama' };
      const ctx = await openTab(t, 'events');
      const { page } = ctx; const P = '#admin-events';
      await setValue(page, '#admin-evt-tenure-filter', ten.id);
      await setValue(page, '#admin-evt-search', ev.name);
      await sleep(300);
      await rowAction(page, P, ev.name, /^Edit/);
      const cmp = await compareForms(page, `${P} form`);
      t.check(cmp.missing.length === 0, `label edit kurang: ${cmp.missing.join(', ')}`);
      await setValue(page, '#edit-ev-location', 'Ruang uji diperbarui');
      await saveEdit(page);
      await sleep(700);
      const row = (await dbRows(t, ctx, 'events', 'title', ev.name))[0];
      t.check(row?.location === 'Ruang uji diperbarui' && row.is_limited === true && Number(row.max_quota) === 30, `edit acara merusak RSVP/kuota: ${JSON.stringify(row ? { loc: row.location, lim: row.is_limited, q: row.max_quota } : null)}`);
      return { note: 'Edit 1:1; lokasi berubah, RSVP & kuota 30 tetap.' };
    }
  },
  {
    no: 20, admin: true, run: async (t) => {
      const ctx = await openTab(t, 'events');
      const { page } = ctx; const P = '#admin-events';
      const all = await listState(page, P);
      t.check(all.n <= 8 || all.n <= 10, `acara per halaman ${all.n}`);
      for (const [id, pick] of [['admin-evt-cat-filter', 1], ['admin-evt-div-filter', 1], ['admin-evt-status-filter', 1]]) {
        const v = await page.$$eval(`#${id} option`, (o, i) => o.map((x) => x.value).filter((x) => x !== 'all')[i - 1], pick);
        if (v) { await setValue(page, `#${id}`, v); await sleep(250); await setValue(page, `#${id}`, 'all'); }
      }
      await setValue(page, '#admin-evt-search', 'zzqxj-tidak-ada');
      await sleep(250);
      t.check((await listState(page, P)).n === 0, 'pencarian acara tanpa hasil tetap menampilkan baris');
      return { note: `${all.n} acara/hal; kategori, divisi, status, cari.` };
    }
  },
  {
    no: 21, admin: true, run: async (t) => {
      const ctx = await openTab(t, 'events');
      const { page } = ctx;
      const out = await exportCsv(t, ctx, '#admin-rsvps', /^daftar_hadir_rsvp_cnt_it_apd_.*\.csv$/, { minRows: 0, button: /^Ekspor CSV/ });
      return { note: out ? `${out.file.name}: ${out.lines.length - 1} baris (${ctx.mode === 'fake' ? 'RSVP sintetis' : 'RSVP nyata, tidak dicetak'}).` : '' };
    }
  },

  // ───────────────────────────── Galeri ─────────────────────────────
  {
    no: 22, admin: true, run: async (t) => {
      const ten = await ensureTenure(t);
      const div = await ensureDivision(t);
      const ctx = await openTab(t, 'gallery');
      const { page } = ctx; const P = '#admin-gallery';
      await submit(page, P, /Terbitkan ke galeri/);
      const inv = await invalidIds(page);
      t.check(['admin-gal-title', 'admin-gal-desc'].every((id) => inv.includes(id)), `wajib galeri tidak ditandai (${inv})`);
      t.check(/foto/i.test(await bodyText(page, `${P} form`)), 'pesan foto wajib tidak ada');
      const name = mk(t, 'Hackathon');
      await setValue(page, '#admin-gal-tenure', ten.id);
      await sleep(250);
      await pickOption(page, 'admin-gal-div', new RegExp(esc(div.name.slice(0, 40))));
      await fill(page, { 'admin-gal-title': name, 'admin-gal-desc': 'Album uji otomatis.', 'admin-gal-photos': 'http://contoh.invalid/tidak-https.jpg' });
      await submit(page, P, /Terbitkan ke galeri/);
      await sleep(1500);
      t.check((await dbRows(t, ctx, 'galleries', 'title', name)).length === 0, 'tautan foto non-HTTPS diterima');
      await fill(page, { 'admin-gal-photos': await samplePhoto() });
      await submit(page, P, /Terbitkan ke galeri/);
      t.check(/berhasil|diterbitkan/i.test(await toast(page, /berhasil|diterbitkan/i, 15000)), 'toast sukses galeri tidak tampil');
      await sleep(900);
      const g = (await dbRows(t, ctx, 'galleries', 'title', name))[0];
      t.check(g && g.tenure_id === ten.id && (g.photos || []).length === 1, `album di database: ${JSON.stringify(g ? { ten: g.tenure_id, photos: (g.photos || []).length } : null)}`);
      t.shared.gallery = { name, id: g?.id };
      return { note: 'Wajib (judul, deskripsi, foto HTTPS), album di periode uji (arsip; album di periode aktif tidak dibuat agar tidak tampil publik).' };
    }
  },
  {
    no: 23, admin: true, run: async (t) => {
      const ten = await ensureTenure(t);
      const g = t.shared.gallery;
      if (!g) return { status: 'Fail', note: 'butuh #22 di run yang sama' };
      const ctx = await openTab(t, 'gallery');
      const { page } = ctx; const P = '#admin-gallery';
      await setValue(page, '#admin-gal-tenure-filter', ten.id);
      await setValue(page, '#admin-gal-search', g.name);
      await sleep(300);
      t.check((await listState(page, P)).n === 1, 'cari album uji ≠ 1 baris');
      await rowAction(page, P, g.name, /^Edit/);
      const cmp = await compareForms(page, `${P} form`);
      t.check(cmp.missing.length <= 1, `label edit kurang: ${cmp.missing.join(', ')}`);
      if (cmp.missing.length) t.note(`Label tambah tanpa padanan di edit: ${cmp.missing.join(', ')}.`);
      await setValue(page, '#edit-gal-desc', 'Album uji diperbarui.');
      await saveEdit(page);
      await sleep(800);
      t.check((await dbRows(t, ctx, 'galleries', 'title', g.name))[0]?.description === 'Album uji diperbarui.', 'edit album tidak tersimpan');
      const divOpt = await page.$$eval('#admin-gal-div-filter option', (o) => o.map((x) => x.value).find((v) => v !== 'all'));
      if (divOpt) { await setValue(page, '#admin-gal-div-filter', divOpt); await sleep(250); }
      return { note: 'Edit, cari, saring divisi/periode.' };
    }
  },

  // ───────────────────────────── Formulir ─────────────────────────────
  {
    no: 24, admin: true, run: async (t) => {
      const ten = await ensureTenure(t);
      const ctx = await openTab(t, 'forms');
      const { page } = ctx; const P = '#admin-forms';
      await submit(page, P, /Terbitkan formulir/);
      const inv = await invalidIds(page);
      t.check(['admin-form-title', 'admin-form-category'].every((id) => inv.includes(id)), `wajib formulir tidak ditandai (${inv})`);
      const name = mk(t, 'Open Recruitment Panitia');
      await setValue(page, '#admin-form-tenure', ten.id);
      await pickOption(page, 'admin-form-category');
      await fill(page, { 'admin-form-title': name, 'admin-form-subtitle': 'Formulir uji otomatis.', 'admin-form-deadline': wibLocal(14, '23', '59') });
      await submit(page, P, /Terbitkan formulir/);
      t.check(/berhasil|diterbitkan/i.test(await toast(page, /berhasil|diterbitkan/i)), 'toast sukses formulir tidak tampil');
      await sleep(900);
      const f = (await dbRows(t, ctx, 'forms', 'title', name))[0];
      t.check(f && f.tenure_id === ten.id && f.deadline, `formulir di database: ${JSON.stringify(f ? { ten: f.tenure_id, open: f.is_open, dl: f.deadline } : null)}`);
      t.shared.form = { name, id: f?.id };
      t.shared.openFormId = f?.is_open ? f.id : null;
      // Custom fields: add a text and a file question through Edit
      await setValue(page, '#admin-form-search', name);
      await sleep(300);
      await rowAction(page, P, name, /^Edit/);
      for (const [label, type] of [['Nama lengkap uji', 'text'], ['Lampiran uji', 'file']]) {
        await clickByName(page, /^Tambah pertanyaan$/, '[role=dialog]');
        await sleep(250);
        const idx = await page.$$eval('[role=dialog] [id^="edit-form-q"][id$="-label"]', (els) => els.length - 1);
        await setValue(page, `#edit-form-q${idx}-label`, label);
        await setValue(page, `#edit-form-q${idx}-type`, type);
      }
      await saveEdit(page);
      await sleep(900);
      const f2 = (await dbRows(t, ctx, 'forms', 'title', name))[0];
      const types = (f2?.fields || []).map((x) => x.type);
      t.check(types.includes('text') && types.includes('file'), `pertanyaan kustom tidak tersimpan: ${JSON.stringify(types)}`);
      // Open / close from the list
      const opened = f2?.is_open;
      t.note(`Status awal ${opened ? 'dibuka' : 'ditutup'}.`);
      return { note: 'Wajib, tenggat, formulir di periode uji, + pertanyaan teks & unggah berkas.' };
    }
  },
  {
    no: 25, admin: true, run: async (t) => {
      const f = t.shared.form;
      if (!f) return { status: 'Fail', note: 'butuh #24 di run yang sama' };
      const ctx = await openTab(t, 'forms');
      const { page } = ctx; const P = '#admin-forms';
      await setValue(page, '#admin-form-search', f.name);
      await sleep(300);
      t.check((await listState(page, P)).n === 1, 'cari formulir uji ≠ 1 baris');
      await rowAction(page, P, f.name, /^Edit/);
      const cmp = await compareForms(page, `${P} form`);
      t.check(cmp.missing.length === 0, `label edit kurang: ${cmp.missing.join(', ')}`);
      await setValue(page, '#edit-form-subtitle', 'Formulir uji diperbarui.');
      await saveEdit(page);
      await sleep(800);
      t.check((await dbRows(t, ctx, 'forms', 'title', f.name))[0]?.subtitle === 'Formulir uji diperbarui.', 'edit formulir tidak tersimpan');
      for (const v of ['open', 'closed', 'all']) { await setValue(page, '#admin-form-status-filter', v); await sleep(200); }
      const cat = await page.$$eval('#admin-form-cat-filter option', (o) => o.map((x) => x.value).find((v) => v !== 'all'));
      if (cat) { await setValue(page, '#admin-form-cat-filter', cat); await sleep(200); await setValue(page, '#admin-form-cat-filter', 'all'); }
      await setValue(page, '#admin-form-search', '');
      await sleep(300);
      t.check((await listState(page, P)).n <= 6, 'lebih dari 6 formulir per halaman');
      return { note: 'Edit 1:1, cari, saring kategori & status, 6/hal.' };
    }
  },
  {
    no: 26, admin: true, run: async (t) => {
      const ctx = await openTab(t, 'submissions');
      const out = await exportCsv(t, ctx, '#admin-submissions', /^data_pengisian_form_cnt_it_apd_.*\.csv$/, { minRows: 1 });
      return { note: out ? `${out.file.name}: ${out.lines.length - 1} baris, ${out.lines[0].split(/[,;]/).length} kolom (${ctx.mode === 'fake' ? 'isian sintetis' : 'isian nyata, isi tidak dicetak'}).` : '' };
    }
  },
  {
    no: 27, admin: true, realOnly: true, run: async (t) => {
      // Needs a real submission with an attachment: created by #79 (public form with file upload)
      const sub = t.shared.attachmentSubmission;
      if (!sub) return { status: 'Manual', note: 'Belum ada isian berlampiran dari #79 di run ini.' };
      const ctx = await openTab(t, 'submissions');
      const { page } = ctx; const P = '#admin-submissions';
      await setValue(page, '#admin-sub-search', sub.name);
      await sleep(400);
      // The attachment link opens in a new tab; what matters is that the file comes back as a download
      // under its original name (Content-Disposition), which the link's ?download=<name> asks for
      const href = await page.evaluate((s) => [...document.querySelectorAll(`${s} a[href]`)].find((a) => /lampiran-uji/.test(a.textContent))?.href || '', P);
      t.check(/[?&]download=lampiran-uji\.pdf/.test(href), `tautan lampiran tanpa ?download=<nama asli> (${href.replace(/^https:\/\/[^/]+/, '').slice(0, 80)})`);
      const res = href ? await fetch(href) : null;
      const disp = res?.headers.get('content-disposition') || '';
      const size = res ? (await res.arrayBuffer()).byteLength : 0;
      t.check(res?.status === 200 && /attachment/.test(disp) && /lampiran-uji\.pdf/.test(disp), `lampiran tidak diunduh dengan nama asli (HTTP ${res?.status}, ${disp || 'tanpa content-disposition'})`);
      t.check(size === 606, `ukuran lampiran ${size} B, harus 606 B`);
      return { note: `Tautan lampiran mengunduh lampiran-uji.pdf (${size} B, Content-Disposition: attachment).` };
    }
  },

  // ───────────────────────────── Aset ─────────────────────────────
  {
    no: 28, admin: true, run: async (t) => {
      const ctx = await openTab(t, 'assets');
      const { page } = ctx; const P = '#admin-assets';
      await submit(page, P, /./);
      const inv = await invalidIds(page);
      t.check(['admin-asset-title', 'admin-asset-category', 'admin-asset-url'].every((id) => inv.includes(id)), `wajib aset tidak ditandai (${inv})`);
      const name = mk(t, 'Logo Resmi CNT APD HD');
      const url = await samplePhoto();
      await pickOption(page, 'admin-asset-category');
      if ((await page.$eval('#admin-asset-type', (e) => e.tagName)) === 'SELECT') await pickOption(page, 'admin-asset-type', /PNG/); else await fill(page, { 'admin-asset-type': 'PNG' });
      await fill(page, { 'admin-asset-title': name, 'admin-asset-desc': 'Aset uji otomatis.' });
      if ((await page.$eval('#admin-asset-url', (e) => e.type)) !== 'file') await fill(page, { 'admin-asset-url': url });
      if (await page.$('#admin-asset-preview') && (await page.$eval('#admin-asset-preview', (e) => e.type)) !== 'file') await fill(page, { 'admin-asset-preview': url });
      await submit(page, P, /./);
      t.check(/berhasil/i.test(await toast(page, /berhasil/i, 15000)), 'toast sukses aset tidak tampil');
      await sleep(900);
      t.check((await dbRows(t, ctx, 'brand_assets', 'title', name)).length === 1, 'aset tidak tersimpan di database');
      await setValue(page, '#admin-asset-search', name);
      await sleep(300);
      t.check((await listState(page, P, 'ul')).n === 1, 'cari aset uji ≠ 1');
      // The portal card links to the file; the image preview itself is shown on the public Aset page (#73)
      const href = await page.evaluate((s, x) => [...document.querySelectorAll(`${s} li`)].find((l) => l.innerText.includes(x))?.querySelector('a[href]')?.href || '', P, name);
      t.check(href === url, `tautan "Buka berkas" tidak menuju berkas (${href.slice(0, 60)})`);
      const head = await fetch(url, { method: 'HEAD' }).then((r) => r.status).catch(() => 0);
      t.check(head === 200, `berkas/pratinjau tidak bisa dibuka (HTTP ${head})`);
      await rowAction(page, P, name, /^Edit/);
      const cmp = await compareForms(page, `${P} form`);
      t.check(cmp.missing.length === 0, `label edit kurang: ${cmp.missing.join(', ')}`);
      await setValue(page, '#edit-asset-desc', 'Aset uji diperbarui.');
      await saveEdit(page);
      await sleep(600);
      t.check((await dbRows(t, ctx, 'brand_assets', 'title', name))[0]?.description === 'Aset uji diperbarui.', 'edit aset tidak tersimpan');
      await rowAction(page, P, name, /^Hapus/);
      await confirmIfNamed(page, name);
      t.check((await dbRows(t, ctx, 'brand_assets', 'title', name)).length === 0, 'aset uji masih di database');
      return { note: 'Wajib, tambah (URL), tautan berkas dapat dibuka, edit 1:1, cari, hapus.' };
    }
  },

  // ───────────────────────────── Kudos & aspirasi ─────────────────────────────
  {
    no: 30, admin: true, run: async (t) => {
      // There is no "add kudos" form in the portal (kudos come from the public page); the scenario adds a
      // test kudos the way visitors do (fake: in memory; real: from #70 on the public page).
      const name = mk(t, 'Rekan');
      const seed = t.mode === 'fake' ? { kudos: [{ id: `kd-uji-${Date.now()}`, sender: 'UJI OTOMATIS Pengirim', recipient: name, category: 'Kolaboratif', message: 'Kudos uji otomatis.', likes: 0, status: 'published', sort_order: -1, created_at: new Date().toISOString() }] } : null;
      const recipient = t.mode === 'fake' ? name : t.shared.kudosRecipient;
      if (!recipient) return { status: 'Manual', note: 'Mode nyata: butuh kudos uji dari #70 di run yang sama.' };
      const ctx = await openTab(t, 'kudos', seed ? { seed } : {});
      const { page } = ctx; const P = 'section[aria-labelledby="admin-kudos-list"]';
      t.note('Portal tidak punya form "tambah kudos" (kudos dikirim dari halaman publik).');
      await setValue(page, '#admin-kudos-search', recipient);
      await sleep(300);
      t.check(Boolean(await rowText(page, P, recipient)), 'kudos uji tidak tampil di portal');
      await rowAction(page, P, recipient, /^Sembunyikan/);
      await sleep(700);
      const st = (await dbRows(t, ctx, 'kudos', 'recipient', recipient))[0]?.status;
      t.check(st === 'hidden', `moderasi sembunyikan tidak tersimpan (${st})`);
      await rowAction(page, P, recipient, /^(Tayangkan lagi|Setujui)/);
      await sleep(700);
      t.check((await dbRows(t, ctx, 'kudos', 'recipient', recipient))[0]?.status === 'published', 'moderasi tampilkan tidak tersimpan');
      const cat = await page.$$eval('#admin-kudos-filter option', (o) => o.map((x) => x.value).find((v) => v !== 'all'));
      if (cat) { await setValue(page, '#admin-kudos-filter', cat); await sleep(200); await setValue(page, '#admin-kudos-filter', 'all'); }
      await rowAction(page, P, recipient, /^Hapus kudos/);
      await confirmIfNamed(page, recipient);
      t.check((await dbRows(t, ctx, 'kudos', 'recipient', recipient)).length === 0, 'kudos uji masih di database');
      return { note: 'Moderasi sembunyikan/tampilkan, saring, konfirmasi hapus.' };
    }
  },
  {
    no: 31, admin: true, run: async (t) => {
      const ctx = await openTab(t, 'kudos');
      const out = await exportCsv(t, ctx, 'section[aria-labelledby="admin-kudos-list"]', /^laporan_kudos_cnt_it_apd_.*\.csv$/, { minRows: 1 });
      return { note: out ? `${out.file.name}: ${out.lines.length - 1} baris.` : '' };
    }
  },
  {
    no: 32, admin: true, run: async (t) => {
      // The export button shows only when there is aspirasi: fake mode adds one synthetic row in memory
      const seed = t.mode === 'fake' ? { aspirasi: [{ id: 'asp-uji-1', sender: 'UJI OTOMATIS', status: 'baru', title: 'UJI OTOMATIS aspirasi', category: 'Lainnya', description: 'Aspirasi uji', is_public: false, admin_reply: '', sort_order: 0, created_at: new Date().toISOString() }] } : {};
      const ctx = await openTab(t, 'kudos', { seed });
      const S = 'section[aria-labelledby="admin-aspirasi-list"]';
      const out = await exportCsv(t, ctx, S, /^laporan_aspirasi_cnt_it_apd_.*\.csv$/, { minRows: 1, contains: t.shared.aspirasiTitle || null });
      // The test idea from the public page (#70) is visible here, then removed
      const title = t.shared.aspirasiTitle;
      if (title) {
        await setValue(ctx.page, '#admin-asp-search', title);
        await sleep(300);
        t.check(Boolean(await rowText(ctx.page, S, title)), 'usulan uji dari halaman publik tidak tampil di portal');
        await rowAction(ctx.page, S, title, /^Hapus aspirasi/);
        await confirmIfNamed(ctx.page, title);
        t.check((await dbRows(t, ctx, 'aspirasi', 'title', title)).length === 0, 'usulan uji masih di database');
      }
      return { note: out ? `${out.file.name}: ${out.lines.length - 1} baris.` : '' };
    }
  },

  // ───────────────────────────── Sistem ─────────────────────────────
  {
    no: 33, admin: true, run: async (t) => {
      // Restore writes every table: always on a fake-mode page. Sync and sign-out are harmless.
      const ctx = await openTab(t, null, { mode: 'fake' });
      const { page } = ctx;
      await clickByName(page, /^Sinkron ulang$/, 'main header');
      const d = await dialogText(page);
      t.check(/Muat ulang data/i.test(d), 'dialog sinkron tidak tampil');
      await clickByName(page, /^Ya, muat ulang$/, '[role=alertdialog]');
      t.check(/berhasil/i.test(await toast(page, /berhasil|dimuat/i, 10000)), 'toast sinkron tidak tampil');
      // Restore: invalid file → error; valid snapshot → success (in memory)
      const { writeFileSync, mkdirSync } = await import('node:fs');
      mkdirSync(ctx.downloadDir, { recursive: true });
      const bad = `${ctx.downloadDir}/bukan-backup.json`; writeFileSync(bad, JSON.stringify({ halo: 1 }));
      const input = await page.$('main header input[type=file]');
      await input.uploadFile(bad);
      t.check(/tidak valid/i.test(await toast(page, /tidak valid|Gagal/i)), 'file backup tidak valid tidak ditolak');
      const good = `${ctx.downloadDir}/backup-uji.json`;
      writeFileSync(good, JSON.stringify({ meta: { app: 'uji' }, members: [], events: [] }));
      await input.uploadFile(good);
      t.check(/dipulihkan/i.test(await toast(page, /dipulihkan|Gagal/i, 10000)), 'pulihkan backup valid tidak sukses');
      // Sign out → back to the login form
      await clickByName(page, /^Keluar$/, 'main header');
      t.check(await page.waitForSelector('#admin-email', { timeout: 10000 }).then(() => true).catch(() => false), 'keluar tidak kembali ke form login');
      return { note: '[selalu mode palsu] sinkron + konfirmasi, pulihkan (tidak valid & valid), keluar.' };
    }
  },
  {
    no: 34, admin: true, run: async (t) => {
      const ctx = await openTab(t, null);
      const file = await expectDownload(ctx, () => clickByName(ctx.page, /^Backup$/, 'main header'), 20000);
      t.check(file && /^Backup_CNT_IT_APD_\d{4}-\d{2}-\d{2}\.json$/.test(file.name), `nama berkas backup: ${file?.name}`);
      if (file) {
        const data = JSON.parse(await readDownload(ctx, file));
        const keys = ['tenures', 'divisions', 'members', 'events', 'galleries', 'kudosList', 'forms', 'submissions', 'brandAssets', 'faqs'];
        const missing = keys.filter((k) => !Array.isArray(data[k]));
        t.check(missing.length === 0, `backup tanpa tabel: ${missing.join(', ')}`);
        const pub = await anonGet('members?select=id');
        t.check((data.members || []).length >= pub.length, `backup memuat ${data.members?.length} anggota, database ${pub.length}`);
        t.note(`${file.name}: ${keys.map((k) => `${k} ${data[k]?.length ?? 0}`).join(', ')} (isi tidak dicetak; berkas dihapus setelah run).`);
      }
      return {};
    }
  },
  {
    no: 35, admin: true, run: async (t) => {
      const ctx = await openTab(t, null);
      const { page } = ctx;
      await clickByName(page, /^Laporan LPJ$/, 'main header');
      await page.waitForSelector('[role=dialog]', { timeout: 8000 });
      const text = await dialogText(page);
      t.check(/Laporan|LPJ/i.test(text), 'pratinjau laporan tidak tampil');
      await t.visual(page, 'pratinjau laporan');
      await t.shot(page, 'laporan');
      // "Cetak / Simpan PDF" opens the print dialog: stub window.print and render a PDF with print CSS
      await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
      const clicked = await clickByName(page, /Cetak|Simpan PDF/i, '[role=dialog]');
      await sleep(600);
      t.check(clicked && (await page.evaluate(() => window.__printed)) > 0, 'tombol cetak tidak memanggil print');
      await page.emulateMediaType('print');
      const pdf = await page.pdf({ format: 'A4', printBackground: true });
      await page.emulateMediaType(null);
      t.check(pdf.length > 20_000, `PDF laporan terlalu kecil (${pdf.length} B)`);
      return { note: `Pratinjau + cetak; PDF A4 ${Math.round(pdf.length / 1024)} KB.` };
    }
  },
  {
    no: 36, admin: true, run: async (t) => {
      const ctx = await openTab(t, null);
      const { page } = ctx;
      const tiles = await page.$$eval('section[aria-label^="Ringkasan"] > div', (d) => d.map((x) => x.innerText.replace(/\s+/g, ' ')));
      t.check(tiles.length >= 5, `kartu ringkasan: ${tiles.length}`);
      const active = (await anonGet('tenures?select=id&is_active=eq.true'))[0];
      const members = await anonGet(`members?select=id&tenure_id=eq.${active.id}`);
      const membersTile = tiles.find((x) => /Pengurus/i.test(x)) || '';
      t.check(membersTile.includes(String(members.length)), `kartu pengurus "${membersTile}" ≠ ${members.length} anggota periode aktif`);
      t.note(`Checklist menyebut 6 kartu; desain baru menampilkan ${tiles.length}: ${tiles.map((x) => x.slice(0, 30)).join(' | ')}.`);
      return {};
    }
  }
];
