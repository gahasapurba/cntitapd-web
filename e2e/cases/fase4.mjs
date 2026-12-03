// Fase 4 of the checklist (rows 88–94): features and hardening added on 3 Dec 2026 after the owner's
// QuickDrop note and the security parity audit. Read-only: writes are blocked, admin steps use the fake
// session (in-memory overlay), navigator.share / window.open are stubbed so nothing is ever sent.
import { bodyText, clickByName, goto, sleep } from '../lib/browser.mjs';
import { anonGet } from '../lib/env.mjs';
import { openTab, rowAction, saveEdit } from './adminKit.mjs';

const FORM = 'form-1794929428146';
const EVENT = 'evt-1794928132198';
const SITE = /https:\/\/cntitapd\.netlify\.app\/\?/;
const FUTURE = '2030-12-31T23:59:00+00:00';
/** The real form's deadline has passed; open it in memory only so its fields render. */
const openForm = (r, extra = (x) => x) => (r.id === FORM ? extra({ ...r, deadline: FUTURE, is_open: true }) : r);

/** Records share-sheet calls and wa.me opens instead of performing them. */
async function stubShare(page) {
  await page.evaluateOnNewDocument(() => {
    window.__shares = []; window.__opens = [];
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: (d) => Boolean(d?.files?.length) });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (d) => { window.__shares.push({ text: d.text, files: (d.files || []).map((f) => ({ name: f.name, type: f.type, size: f.size })) }); } });
    window.open = (u) => { window.__opens.push(String(u)); return null; };
  });
}
const shareLog = (page) => page.evaluate(() => ({ shares: window.__shares.splice(0), opens: window.__opens.splice(0) }));
async function waitShare(page) {
  await page.waitForFunction(() => window.__shares.length + window.__opens.length > 0, { timeout: 15000 }).catch(() => {});
  return shareLog(page);
}

/** Checks one share: phone = one image + caption (title, link, no description); web = wa.me text. */
function checkShare(t, log, { what, title, description, imageType }) {
  const desc = String(description || '').trim().slice(0, 40);
  if (t.matrix.mobile) {
    const s = log.shares[0];
    t.check(log.shares.length === 1 && log.opens.length === 0, `${what}: share sheet tidak dipakai (${log.shares.length} share, ${log.opens.length} wa.me)`);
    t.check(s?.files?.length === 1 && s.files[0].type.startsWith(imageType) && s.files[0].size > 5000, `${what}: gambar tidak terlampir (${JSON.stringify(s?.files || [])})`);
    t.check(Boolean(s?.text?.includes(title)) && SITE.test(s?.text || ''), `${what}: keterangan tanpa judul/tautan`);
    t.check(!desc || !s?.text?.includes(desc), `${what}: keterangan masih memuat deskripsi`);
    return s ? `${what}: ${s.files[0]?.type} ${Math.round((s.files[0]?.size || 0) / 1024)} KB` : '';
  }
  const u = log.opens[0] || '';
  const text = decodeURIComponent(u.split('text=')[1] || '');
  t.check(log.opens.length === 1 && u.startsWith('https://wa.me/?text=') && log.shares.length === 0, `${what}: wa.me tidak terbuka`);
  t.check(text.includes(title) && SITE.test(text) && (!desc || !text.includes(desc)), `${what}: teks wa.me salah (judul/tautan/deskripsi)`);
  return `${what}: wa.me`;
}

export default [
  {
    no: 88, run: async (t) => {
      const [gal] = await anonGet('galleries?select=id,title,description,photos&order=date.desc&limit=1');
      const { page } = await t.open();
      await stubShare(page);
      await goto(page, t.base, `/?gallery=${gal.id}#galeri`, 1500);
      t.check(await clickByName(page, /^WhatsApp$/, '#gallery-viewer'), 'tombol WhatsApp album tidak ada');
      const n1 = checkShare(t, await waitShare(page), { what: 'album', title: gal.title, description: gal.description, imageType: 'image/' });
      await page.click('#gallery-viewer button[aria-label="Perbesar foto ke layar penuh"]');
      await page.waitForSelector('[role=dialog][aria-modal=true]', { timeout: 5000 });
      t.check(await clickByName(page, /WhatsApp/, '[role=dialog]'), 'tombol WhatsApp di lightbox tidak ada');
      const n2 = checkShare(t, await waitShare(page), { what: 'lightbox', title: gal.title, description: gal.description, imageType: 'image/' });
      await page.keyboard.press('Escape');
      await t.visual(page, 'galeri');
      return { note: `${n1}; ${n2}.` };
    }
  },
  {
    no: 89, run: async (t) => {
      const [evt] = await anonGet(`events?select=id,title,description&id=eq.${EVENT}`);
      const { page } = await t.open();
      await stubShare(page);
      await goto(page, t.base, `/?event=${EVENT}#event`, 1500);
      t.check(await clickByName(page, /^Bagikan ke WhatsApp$/, '[role=dialog]'), 'tombol Bagikan ke WhatsApp di detail acara tidak ada');
      const note = checkShare(t, await waitShare(page), { what: 'acara (poster agenda ber-QR)', title: evt.title, description: evt.description, imageType: 'image/png' });
      await t.visual(page, 'detail acara');
      return { note: `${note}.` };
    }
  },
  {
    no: 90, run: async (t) => {
      const [form] = await anonGet(`forms?select=id,title,subtitle&id=eq.${FORM}`);
      const { page } = await t.open();
      await stubShare(page);
      await goto(page, t.base, `/?form=${FORM}#form`, 1500);
      t.check(await clickByName(page, /^Bagikan ke WhatsApp$/, 'main'), 'tombol Bagikan ke WhatsApp di formulir tidak ada');
      const n1 = checkShare(t, await waitShare(page), { what: 'formulir publik (poster QR)', title: form.title, description: form.subtitle, imageType: 'image/png' });
      // Portal: Formulir tab row action
      const ctx = await t.openAdmin({ mode: 'fake' });
      await stubShare(ctx.page);
      await goto(ctx.page, t.base, '/admin', 600);
      await ctx.page.waitForSelector('[data-admin-tab], [data-admin-menu-toggle]', { timeout: 30000 });
      const { switchTab } = await import('./adminKit.mjs');
      await switchTab(ctx.page, 'forms');
      await rowAction(ctx.page, 'main', form.title, /^Bagikan ke WhatsApp/);
      const n2 = checkShare(t, await waitShare(ctx.page), { what: 'tab Formulir admin', title: form.title, description: form.subtitle, imageType: 'image/png' });
      await t.visual(ctx.page, 'tab Formulir');
      return { note: `${n1}; ${n2}.` };
    }
  },
  {
    no: 91, run: async (t) => {
      const NOTE = 'Catatan UJI OTOMATIS: tulis sesuai data HC.';
      const [form] = await anonGet(`forms?select=id,title&id=eq.${FORM}`);
      // Portal (fake session): type the note on question 1 and save; the saved row must carry it
      const ctx = await openTab(t, 'forms', { mode: 'fake' });
      await rowAction(ctx.page, 'main', form.title, /^Edit/);
      await ctx.page.waitForSelector('[role=dialog]', { timeout: 8000 });
      const input = await ctx.page.waitForSelector('#edit-form-q0-notes', { timeout: 8000 }).catch(() => null);
      t.check(Boolean(input), 'kolom "Catatan untuk pendaftar" tidak ada di editor pertanyaan');
      if (input) {
        const label = await ctx.page.$eval('label[for="edit-form-q0-notes"]', (l) => l.innerText).catch(() => '');
        t.check(/Catatan untuk pendaftar/.test(label), `label kolom catatan: "${label}"`);
        await input.click({ clickCount: 3 });
        await input.type(NOTE);
        await t.visual(ctx.page, 'editor formulir');
        await saveEdit(ctx.page);
        await sleep(800);
        const saved = ctx.overlay?.forms?.rows?.get(FORM);
        t.check(saved?.fields?.[0]?.notes === NOTE, `catatan tidak tersimpan di forms.fields[0].notes (${JSON.stringify(saved?.fields?.[0]?.notes)})`);
        t.check((saved?.fields || []).slice(1).every((f) => !('notes' in f) || String(f.notes).trim()), 'catatan kosong ikut tersimpan');
      }
      // Public form: the note shows under its field and is linked for screen readers
      const { page } = await t.open({ override: (table, rows) => (table === 'forms' ? rows.map((r) => openForm(r, (x) => ({ ...x, fields: x.fields.map((f, i) => (i === 0 ? { ...f, notes: NOTE } : f)) }))) : null) });
      await goto(page, t.base, `/?form=${FORM}#form`, 1500);
      const st = await page.evaluate((note) => {
        const p = [...document.querySelectorAll('form p[id$="-note"]')].find((x) => x.textContent.trim() === note);
        if (!p) return null;
        const owner = document.querySelector(`[aria-describedby~="${p.id}"]`);
        const fs = parseFloat(getComputedStyle(p).fontSize);
        return { linked: Boolean(owner), small: fs < parseFloat(getComputedStyle(owner || document.body).fontSize) + 0.01, below: owner ? p.getBoundingClientRect().top >= owner.getBoundingClientRect().bottom - 1 : false };
      }, NOTE);
      t.check(Boolean(st), 'catatan tidak tampil di formulir publik');
      t.check(st?.linked, 'catatan tidak ditautkan aria-describedby');
      t.check(st?.below, 'catatan tidak berada di bawah isian');
      const others = await page.$$eval('form p[id$="-note"]', (ps) => ps.length);
      t.check(others === 1, `isian tanpa catatan ikut menampilkan catatan (${others})`);
      await t.visual(page, 'formulir dengan catatan');
      return { note: 'Editor admin menyimpan catatan di forms.fields[].notes (kosong tidak disimpan); formulir publik menampilkannya kecil di bawah isian, ditautkan aria-describedby.' };
    }
  },
  {
    no: 92, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#privasi', 1200);
      const text = await bodyText(page, 'main');
      t.check(/Pemberitahuan privasi|Privasi/i.test(text) && /NIP/.test(text), 'halaman privasi tidak lengkap');
      t.check(await page.$('footer a[href="/#privasi"], footer a[href*="privasi"]').then(Boolean), 'footer tanpa tautan privasi');
      await t.visual(page, 'privasi');
      await goto(page, t.base, '/?kategori=data-pribadi#aspirasi', 1500);
      const cat = await page.evaluate(() => [...document.querySelectorAll('main select')].map((s) => s.options[s.selectedIndex]?.text || '').join('|'));
      t.check(/Permintaan Data Pribadi/i.test(cat) || /Permintaan data pribadi/i.test(await bodyText(page, 'main')), 'tautan ?kategori=data-pribadi tidak memilih kategori Permintaan Data Pribadi');
      const fp = (await t.open({ override: (table, rows) => (table === 'forms' ? rows.map((r) => openForm(r)) : null) })).page;
      await goto(fp, t.base, `/?form=${FORM}#form`, 1500);
      t.check(await fp.$('#form-privacy-consent').then(Boolean), 'formulir tanpa kotak persetujuan privasi');
      t.check(await fp.$('form a[href="/#privasi"]').then(Boolean), 'persetujuan tanpa tautan ke pemberitahuan privasi');
      // Anon may not read the aspirasi table at all (401) — or, if ever allowed, never the private category
      let leaked = false;
      try { const pub = await anonGet('aspirasi?select=id&category=eq.Permintaan%20Data%20Pribadi'); leaked = Array.isArray(pub) && pub.length > 0; } catch (e) { leaked = !/40[13]/.test(String(e.message)); }
      t.check(!leaked, 'aspirasi Permintaan Data Pribadi terbaca publik');
      return { note: 'Halaman /#privasi + tautan footer, kategori privat terpilih dari tautan, persetujuan wajib di formulir, kategori privat tidak terbaca anon.' };
    }
  },
  {
    no: 93, run: async (t) => {
      const { page } = await t.open({ override: () => [] });
      const bad = [];
      for (const [name, hash] of [['Beranda', '#home'], ['Organisasi', '#organisasi'], ['Acara', '#event'], ['Galeri', '#galeri'], ['Kudos', '#kudos'], ['Aspirasi', '#aspirasi'], ['FAQ', '#faq'], ['Aset', '#assets'], ['Formulir', '#form']]) {
        await goto(page, t.base, `/${hash}`, 1200);
        const txt = await bodyText(page, 'main');
        if (/\bundefined\b|\bNaN\b|\[object Object\]|\bnull\b/.test(txt)) bad.push(`${name}: teks undefined/NaN/null`);
        if (txt.trim().length < 40) bad.push(`${name}: halaman kosong`);
        const empties = await page.$$eval('main [class*="border-dashed"], main [role=status]', (e) => e.length);
        if (name === 'Galeri' && empties > 1 && /Belum ada album[\s\S]*Belum ada album/.test(txt)) bad.push('Galeri: pesan kosong ganda');
        await t.visual(page, `${name} (DB kosong)`);
      }
      t.check(bad.length === 0, bad.join(' · '));
      return { note: 'Semua bacaan tabel dijawab kosong: 9 halaman tetap tampil dengan keadaan kosong, tanpa undefined/NaN/error.' };
    }
  },
  {
    no: 94, run: async (t) => {
      const res = await fetch(`${t.base}/`, { redirect: 'manual' });
      const h = (k) => res.headers.get(k) || '';
      t.check(/script-src 'self'(;|$)/.test(h('content-security-policy')) && !/script-src[^;]*unsafe/.test(h('content-security-policy')), 'CSP tanpa script-src \'self\' ketat');
      t.check(/frame-ancestors 'self'/.test(h('content-security-policy')) && /SAMEORIGIN|DENY/i.test(h('x-frame-options')), 'perlindungan framing tidak ada');
      t.check(h('x-content-type-options') === 'nosniff', 'nosniff tidak ada');
      if (t.base.startsWith('https://')) {
        t.check(/max-age=\d{7,}/.test(h('strict-transport-security')), 'HSTS tidak ada');
        const http = await fetch(t.base.replace('https://', 'http://') + '/', { redirect: 'manual' });
        t.check(http.status === 301, `HTTP tidak dialihkan ke HTTPS (${http.status})`);
        for (const p of ['/.env', '/.git/config', '/src/App.jsx', '/supabase_schema.sql']) {
          const r = await fetch(t.base + p);
          const body = await r.text();
          t.check(!/VITE_SUPABASE|\[core\]|import React|CREATE TABLE/.test(body), `${p} terbuka`);
        }
      }
      // No CSP violation on any page in this matrix
      const { page } = await t.open();
      await page.evaluateOnNewDocument(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.effectiveDirective} ${e.blockedURI}`)); });
      const v = [];
      for (const hash of ['#home', '#organisasi', '#event', '#galeri', '#kudos', '#aspirasi', '#faq', '#assets', '#privasi', '#form']) {
        await goto(page, t.base, `/${hash}`, 1000);
        v.push(...(await page.evaluate(() => window.__csp.splice(0))));
      }
      await goto(page, t.base, '/admin', 1000);
      v.push(...(await page.evaluate(() => window.__csp.splice(0))));
      t.check(v.length === 0, `pelanggaran CSP: ${[...new Set(v)].slice(0, 4).join(', ')}`);
      return { note: 'CSP ketat (script-src \'self\'), frame-ancestors, nosniff, HSTS, HTTP→HTTPS 301, berkas repo tidak terbuka; 0 pelanggaran CSP di 11 halaman.' };
    }
  }
];
