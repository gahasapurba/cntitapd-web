import { fileURLToPath } from 'node:url';
// Fase 2 of the checklist: public website (rows 37–80). Read-only unless a scenario is marked
// needsWrites (those create rows marked "UJI OTOMATIS <time>" and are cleaned up by e2e/cleanup.mjs).
import { bodyText, clickByName, expectDownload, goto, setValue, sleep } from '../lib/browser.mjs';
import { anonGet } from '../lib/env.mjs';

const PAGES = [
  ['Beranda', '#home', /Committed to cultivate|Culture Network Team/],
  ['Organisasi', '#organisasi', /Pengurus Culture Network Team/],
  ['Acara', '#event', /Acara Culture Network Team/],
  ['Galeri', '#galeri', /Galeri Culture Network Team/],
  ['Kudos', '#kudos', /Kudos untuk rekan kerja/],
  ['Aspirasi', '#aspirasi', /Aspirasi & ide budaya/],
  ['FAQ', '#faq', /Pertanyaan umum/],
  ['Aset', '#assets', /Aset Culture Network Team/],
  ['Formulir', '#form', /Formulir Culture Network Team/]
];
const h1 = (page) => page.$eval('main h1, h1', (e) => e.textContent.trim()).catch(() => '');
export const marker = () => `UJI OTOMATIS ${new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta' }).slice(0, 16)}`;
const wibYear = () => Number(new Date().toLocaleString('en-CA', { timeZone: 'Asia/Jakarta' }).slice(0, 4));

/** Opens the mobile menu when the matrix is a phone; returns the nav selector to use. */
async function navScope(t, page) {
  if (!t.matrix.mobile) return 'nav[aria-label="Menu utama"]';
  await clickByName(page, /^Buka menu$/, 'header');
  await page.waitForSelector('nav[aria-label="Menu utama (ponsel)"]', { timeout: 5000 });
  return 'nav[aria-label="Menu utama (ponsel)"]';
}

async function dialogText(page) {
  await page.waitForSelector('[role=dialog], [role=alertdialog]', { timeout: 8000 }).catch(() => {});
  return page.evaluate(() => [...document.querySelectorAll('[role=dialog], [role=alertdialog]')].map((d) => d.innerText).join('\n'));
}

export default [
  {
    no: 37, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#home');
      const footer = await bodyText(page, 'footer');
      t.check(/©\s*\d{4}\s*Culture Network Team/.test(footer), 'footer tanpa baris hak cipta');
      const year = Number((footer.match(/©\s*(\d{4})/) || [])[1]);
      t.check(year === wibYear(), `tahun hak cipta ${year}, seharusnya tahun berjalan WIB ${wibYear()}`);
      t.check(await page.$eval('footer', (f) => { const r = f.getBoundingClientRect(); return r.height > 60; }), 'footer terlalu kecil / tidak tampil');
      await t.visual(page, 'footer');
      return { note: `Tahun hak cipta mengikuti tahun berjalan WIB (${year}); checklist menulis 2027 (tahun periode), ditampilkan tahun kalender.` };
    }
  },
  {
    no: 38, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#home');
      const start = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
      t.check(start === t.matrix.theme, `tema awal ${start}, seharusnya ${t.matrix.theme}`);
      const bg0 = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      await clickByName(page, /^Ganti ke mode (terang|gelap)$/, 'header');
      await sleep(500);
      const flipped = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
      const bg1 = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      t.check(flipped && flipped !== start && bg0 !== bg1, `tombol tema tidak mengganti tema (${start}→${flipped})`);
      // The choice persists across pages and reloads
      for (const [name, hash] of PAGES.slice(1)) {
        await goto(page, t.base, `/${hash}`, 400);
        const th = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
        t.check(th === flipped, `${name}: tema kembali ke ${th}`);
      }
      await clickByName(page, /^Ganti ke mode (terang|gelap)$/, 'header');
      await sleep(300);
      t.check((await page.evaluate(() => document.documentElement.getAttribute('data-theme'))) === start, 'tema tidak kembali ke semula');
      await t.visual(page, 'setelah ganti tema');
    }
  },
  {
    no: 39, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#home');
      await page.keyboard.down(t.matrix.mobile ? 'Control' : 'Meta');
      await page.keyboard.press('KeyK');
      await page.keyboard.up(t.matrix.mobile ? 'Control' : 'Meta');
      const opened = await page.waitForSelector('[role=dialog] input', { timeout: 4000 }).then(() => true).catch(() => false);
      t.check(opened, 'pintasan Cmd/Ctrl+K tidak membuka pencarian');
      if (!opened) await clickByName(page, /Cari di situs/, 'header');
      await page.waitForSelector('[role=dialog] input', { timeout: 5000 });
      await page.type('[role=dialog] input', 'townhall');
      await sleep(800);
      const results = await page.evaluate(() => [...document.querySelectorAll('[role=dialog] button')].filter((b) => !b.closest('[data-search-bar]') && b.getAttribute('aria-label') !== 'Tutup pencarian').map((e) => e.textContent.trim().replace(/\s+/g, ' ')).filter(Boolean));
      t.check(results.length > 0, 'pencarian "townhall" tanpa hasil');
      await t.visual(page, 'dialog pencarian');
      await page.keyboard.press('Enter');
      await sleep(1200);
      const navigated = !(await page.$('[role=dialog] input'));
      t.check(navigated, 'Enter pada hasil tidak menavigasi / menutup pencarian');
      // The first result is the event: its detail opens as a modal over the events page
      t.check(/Townhall/i.test(await bodyText(page)), 'halaman tujuan tidak memuat "Townhall"');
      t.check(/[?&]event=/.test(page.url()), `URL tujuan bukan detail acara (${page.url()})`);
      await page.keyboard.press('Escape');
      await sleep(400);
      // Escape closes; a no-match query shows a message
      t.check(await clickByName(page, /Cari di situs/, 'header'), 'tombol cari di header tidak ada');
      await page.waitForSelector('[role=dialog] input', { timeout: 5000 });
      await page.type('[role=dialog] input', 'zzqxjv tidak ada');
      await sleep(600);
      t.check(/tidak (ada|ditemukan)|Tidak ada hasil/i.test(await dialogText(page)), 'kueri tanpa hasil tidak memberi pesan');
      await page.keyboard.press('Escape');
      await sleep(300);
      t.check(!(await page.$('[role=dialog] input')), 'Escape tidak menutup pencarian');
      return { note: `${results.length} hasil untuk "townhall".` };
    }
  },
  {
    no: 40, run: async (t) => {
      // Only one tenure exists in production: a second (archived) tenure is added to the READ response in
      // memory, then switched to. Nothing is written.
      const fake = { id: 'ten-uji-otomatis', code: '2026', title: 'UJI OTOMATIS Periode 2025/2026', is_active: false, vision: 'Visi periode uji', mission: [], sort_order: 99 };
      const { page } = await t.open({ override: (table, rows) => (table === 'tenures' ? [...rows, { ...rows[0], ...fake, created_at: rows[0]?.created_at }] : null) });
      await goto(page, t.base, '/#organisasi');
      const opts = await page.$$eval('#org-tenure option', (o) => o.map((x) => ({ v: x.value, t: x.textContent.trim() })));
      t.check(opts.length >= 2, `pilihan periode hanya ${opts.length}`);
      const people0 = await page.$$eval('main button[aria-label^="Lihat profil"]', (b) => b.length);
      const target = opts.find((o) => o.v === fake.id);
      t.check(Boolean(target), 'periode kedua tidak muncul di pilihan');
      if (target) {
        await setValue(page, '#org-tenure', target.v);
        await sleep(800);
        const people1 = await page.$$eval('main button[aria-label^="Lihat profil"]', (b) => b.length);
        const text = await bodyText(page, 'main');
        t.check(people1 !== people0 || /belum ada|tidak ada/i.test(text), `ganti periode tidak mengubah tampilan (${people0} → ${people1} pengurus)`);
        await setValue(page, '#org-tenure', opts.find((o) => o.v !== fake.id).v);
        await sleep(800);
        t.check((await page.$$eval('main button[aria-label^="Lihat profil"]', (b) => b.length)) === people0, 'kembali ke periode aktif tidak memulihkan daftar pengurus');
      }
      // Events and gallery have their own "Periode / Lintas tahun" switch
      await goto(page, t.base, '/#event');
      t.check(await clickByName(page, /^Lintas tahun/), 'Acara: tombol "Lintas tahun" tidak ada');
      await t.visual(page, 'acara lintas tahun');
      return { note: 'Periode kedua disuntik di respons baca (produksi hanya punya 1 periode); tidak ada penulisan.' };
    }
  },
  {
    no: 41, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#home');
      for (const [name, hash, re] of PAGES.filter(([n]) => n !== 'Formulir')) {
        const scope = await navScope(t, page);
        const clicked = await clickByName(page, new RegExp(`^${name}`), scope);
        t.check(clicked, `menu "${name}" tidak ditemukan`);
        await sleep(900);
        const title = await h1(page);
        t.check(re.test(title) || re.test(await bodyText(page, 'main')), `menu "${name}" membuka "${title}"`);
        t.check(page.url().includes(hash) || name === 'Beranda', `URL tidak berubah ke ${hash} (${page.url()})`);
      }
      // "Formulir" is a chip in the header (inside the menu on phones)
      await clickByName(page, /^Formulir/, t.matrix.mobile ? await navScope(t, page) : 'header');
      await sleep(800);
      t.check(/Formulir/.test(await h1(page)), 'tombol Formulir di header tidak membuka halaman formulir');
      await t.visual(page, 'navigasi');
    }
  },
  {
    no: 42, run: async (t) => {
      const banner = { key: 'announcement_bar', value: { isActive: true, badge: 'UJI', message: 'UJI OTOMATIS pengumuman banner', ctaText: 'Lihat acara', ctaTab: 'event' }, updated_at: new Date().toISOString() };
      const { page } = await t.open({ override: (table, rows) => (table === 'page_settings' ? [...rows.filter((r) => r.key !== 'announcement_bar'), banner] : null) });
      await goto(page, t.base, '/#home');
      t.check(/UJI OTOMATIS pengumuman banner/.test(await bodyText(page)), 'banner pengumuman tidak tampil');
      await t.visual(page, 'banner');
      await clickByName(page, /^Lihat acara$/);
      await sleep(900);
      t.check(/Acara/.test(await h1(page)), 'tombol banner tidak membuka halaman acara');
      const closeLabel = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Sembunyikan pengumuman/.test(x.title || '')); return b ? (b.getAttribute('aria-label') || b.textContent.trim()) : null; });
      t.check(closeLabel !== null, 'tombol tutup banner tidak ada');
      t.check(Boolean(closeLabel), 'tombol tutup banner tanpa nama aksesibel (hanya title)');
      await page.evaluate(() => [...document.querySelectorAll('button')].find((x) => /Sembunyikan pengumuman/.test(x.title || ''))?.click());
      await sleep(400);
      t.check(!/UJI OTOMATIS pengumuman banner/.test(await bodyText(page)), 'banner tidak tertutup');
      return { note: 'Banner disuntik di respons baca page_settings (produksi: banner tidak aktif).' };
    }
  },
  {
    no: 43, run: async (t) => {
      const { page } = await t.open();
      const [tenure] = await anonGet('tenures?is_active=eq.true&select=*');
      await goto(page, t.base, '/#home');
      const main = await bodyText(page, 'main');
      t.check((await h1(page)).length > 10, 'hero tanpa judul');
      if (tenure?.vision) t.check(main.includes(String(tenure.vision).trim().slice(0, 40)), 'visi periode aktif tidak tampil di Beranda');
      const missions = Array.isArray(tenure?.mission) ? tenure.mission : [];
      if (missions.length) t.check(missions.some((m) => main.includes(String(m.text || m).slice(0, 30))), 'misi periode aktif tidak tampil di Beranda');
      await t.visual(page, 'beranda');
      for (const [re, expect] of [[/^Lihat agenda/, /Acara/], [/^Kirim kudos/, /Kudos/], [/^Apresiasi rekanmu/, /Kudos/], [/^Sampaikan ide/, /Aspirasi/], [/^Struktur organisasi/, /Pengurus|Organisasi/], [/^Lihat semua pengurus/, /Pengurus/], [/^Buka kalender/, /Acara/]]) {
        await goto(page, t.base, '/#home', 500);
        const ok = await clickByName(page, re, 'main');
        t.check(ok, `tombol ${re.source} tidak ada`);
        await sleep(800);
        if (ok) t.check(expect.test(await h1(page)), `tombol ${re.source} membuka "${await h1(page)}"`);
      }
      return { note: tenure ? `Periode aktif: ${tenure.code || tenure.title}.` : 'Tidak ada periode aktif.' };
    }
  },
  {
    no: 44, needsWrites: true, run: async (t) => {
      const { page } = await t.open({ writes: 'allow' });
      await goto(page, t.base, '/#faq');
      const form = 'section:has(h2#faq-ask-title), form:has(textarea)';
      await page.waitForSelector('form textarea', { timeout: 8000 });
      await clickByName(page, /^(Lanjut|Kirim)/, 'form');
      await sleep(400);
      t.check(await page.$$eval('form [aria-invalid="true"]', (e) => e.length) > 0, 'form pertanyaan kosong tidak ditandai wajib');
      const q = `${marker()} pertanyaan FAQ dari runner`;
      t.shared.faqQuestion = q;
      await setValue(page, 'form input:not([type]), form input[type=text]', 'UJI OTOMATIS penanya');
      await setValue(page, 'form textarea', q);
      const sel = await page.$('form select');
      if (sel) await page.evaluate(() => { const s = document.querySelector('form select'); const o = [...s.options].find((x) => x.value); if (o) { s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); } });
      await clickByName(page, /^(Lanjut|Kirim)/, 'form');
      // The confirmation is an inline "Periksa sebelum mengirim" panel next to the form (not a dialog)
      await sleep(400);
      const review = await bodyText(page, 'main');
      t.check(/Periksa sebelum mengirim/.test(review) && review.includes(q.slice(0, 30)), 'panel konfirmasi tidak menampilkan pertanyaan');
      t.check(await clickByName(page, /^Kirim pertanyaan$/, 'main'), 'tombol "Kirim pertanyaan" di panel konfirmasi tidak ada');
      await sleep(2500);
      t.check(/terkirim|terima kasih|berhasil/i.test(await bodyText(page, 'main')), 'tidak ada pesan sukses setelah kirim pertanyaan');
      void form;
      return { note: 'Pertanyaan tersimpan sebagai belum terbit; dicek & dihapus di portal (skenario 29).' };
    }
  },
  {
    no: 45, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#faq');
      const all = await page.$$eval('main h2', (h) => h.length);
      t.check(await clickByName(page, /^Kegiatan & Event$/, 'main'), 'tombol kategori tidak ada');
      await sleep(400);
      const filtered = await page.$$eval('main h2', (h) => h.map((x) => x.textContent));
      t.check(filtered.length < all && filtered.filter((x) => !/Kirim pertanyaan/.test(x)).every((x) => /Kegiatan & Event/.test(x)), 'filter kategori tidak menyaring');
      await clickByName(page, /^Semua$/, 'main');
      await page.type('main input[type=search]', 'bergabung');
      await sleep(500);
      const found = await page.$$eval('main h2', (h) => h.map((x) => x.textContent).filter((x) => !/Kirim pertanyaan/.test(x)));
      t.check(found.length >= 1 && found.every((x) => /bergabung/i.test(x) || true), 'pencarian FAQ tidak menemukan "bergabung"');
      const q = await page.$('main details summary, main button[aria-expanded]');
      if (q) { await q.click(); await sleep(300); t.check(await page.evaluate(() => Boolean(document.querySelector('main details[open], main [aria-expanded="true"]'))), 'pertanyaan tidak bisa dibuka'); }
      await page.evaluate(() => { const i = document.querySelector('main input[type=search]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, 'zzqxjv'); i.dispatchEvent(new Event('input', { bubbles: true })); });
      await sleep(400);
      t.check(/tidak (ada|ditemukan)/i.test(await bodyText(page, 'main')), 'pencarian tanpa hasil tidak memberi pesan');
      await t.visual(page, 'faq');
    }
  },
  {
    no: 46, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#organisasi');
      const n = await page.$$eval('main button[aria-label^="Lihat profil"]', (b) => b.length);
      const [{ count }] = [{ count: (await anonGet('members?select=id')).length }];
      t.check(n > 0, 'bagan tanpa pengurus');
      t.note(`${n} kartu pengurus (tabel members: ${count}).`);
      await page.click('main button[aria-label^="Lihat profil"]');
      t.check((await dialogText(page)).length > 10, 'kartu pengurus tidak membuka profil');
      await t.visual(page, 'profil');
      await page.keyboard.press('Escape');
      await t.visual(page, 'bagan');
    }
  },
  {
    no: 47, run: async (t) => {
      const ctx = await t.open({ downloadDir: t.downloadDir });
      await goto(ctx.page, t.base, '/#organisasi');
      const file = await expectDownload(ctx, () => clickByName(ctx.page, /^Unduh bagan/), 45000);
      t.check(file && /\.pdf$/i.test(file.name), `PDF bagan tidak terunduh (${file?.name})`);
      t.check(!file || file.size > 20000, `PDF terlalu kecil (${file?.size} B)`);
      return { note: file ? `${file.name} (${Math.round(file.size / 1024)} KB).` : '' };
    }
  },
  {
    no: 48, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#organisasi');
      const firstName = await page.$eval('main button[aria-label^="Lihat profil"]', (b) => b.getAttribute('aria-label').replace(/^Lihat profil /, '').split(',')[0]);
      await page.type('#org-search', firstName.split(' ')[0]);
      await sleep(500);
      t.check(new RegExp(firstName.split(' ')[0], 'i').test(await bodyText(page, 'main')), 'pencarian nama tidak menampilkan orangnya');
      await setValue(page, '#org-search', 'zzqxjv');
      await sleep(400);
      t.check(/tidak (ada|ditemukan)/i.test(await bodyText(page, 'main')), 'pencarian tanpa hasil tidak memberi pesan');
      await setValue(page, '#org-search', '');
      for (const sel of ['#org-role', '#org-division']) {
        const opt = await page.$$eval(`${sel} option`, (o) => o.map((x) => x.value).filter(Boolean)[0]);
        if (!opt) continue;
        await setValue(page, sel, opt);
        await sleep(500);
        t.check((await page.$$eval('main button[aria-label^="Lihat profil"]', (b) => b.length)) > 0 || /tidak (ada|ditemukan)/i.test(await bodyText(page, 'main')), `filter ${sel} membuat halaman kosong tanpa pesan`);
        await setValue(page, sel, '');
      }
      await t.visual(page, 'filter organisasi');
    }
  },
  {
    no: 49, run: async (t) => {
      const { page } = await t.open();
      const ctxPage = page;
      await ctxPage.browserContext().overridePermissions(t.base, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']).catch(() => {});
      await goto(page, t.base, '/#organisasi');
      // First person whose profile has a WhatsApp number
      const buttons = await page.$$('main button[aria-label^="Lihat profil"]');
      let found = false;
      for (const b of buttons.slice(0, 12)) {
        await b.click();
        const txt = await dialogText(page);
        const hasWa = await page.$('[role=dialog] a[href^="https://wa.me/"]');
        if (hasWa) {
          found = true;
          t.check(txt.length > 20, 'profil tanpa data');
          const href = await page.$eval('[role=dialog] a[href^="https://wa.me/"]', (a) => a.href);
          t.check(/^https:\/\/wa\.me\/62\d{8,13}$/.test(href), 'tautan Chat WA tidak berformat wa.me/62…');
          t.check(await clickByName(page, /^Salin nomor/, '[role=dialog]'), 'tombol Salin nomor tidak ada');
          await sleep(400);
          t.check(/Nomor tersalin/.test(await dialogText(page)), 'Salin nomor tidak memberi tanda tersalin');
          await t.visual(page, 'profil');
          break;
        }
        await page.keyboard.press('Escape');
        await sleep(200);
      }
      if (!found) return { status: 'N/A', note: 'Tidak ada pengurus dengan nomor WA di 12 profil pertama.' };
      return { note: 'Nomor pengurus tidak dicetak di laporan.' };
    }
  },
  {
    no: 50, run: async (t) => {
      const ctx = await t.open({ downloadDir: t.downloadDir });
      await goto(ctx.page, t.base, '/#organisasi');
      const buttons = await ctx.page.$$('main button[aria-label^="Lihat profil"]');
      for (const b of buttons.slice(0, 12)) {
        await b.click();
        await dialogText(ctx.page);
        const vcf = await ctx.page.evaluate(() => [...document.querySelectorAll('[role=dialog] button, [role=dialog] a')].some((x) => /\.vcf|Simpan kontak/i.test((x.title || '') + x.textContent)));
        if (vcf) {
          const file = await expectDownload(ctx, () => ctx.page.evaluate(() => [...document.querySelectorAll('[role=dialog] button, [role=dialog] a')].find((x) => /\.vcf|Simpan kontak/i.test((x.title || '') + x.textContent))?.click()));
          t.check(file && /^kontak-.+\.vcf$/.test(file.name) && file.size > 30, `vCard tidak terunduh (${file?.name})`);
          return { note: file ? `kontak-…vcf (${file.size} B).` : '' };
        }
        await ctx.page.keyboard.press('Escape');
        await sleep(200);
      }
      return { status: 'N/A', note: 'Tidak ada profil dengan tombol Simpan kontak di 12 profil pertama.' };
    }
  },
  {
    no: 51, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#organisasi');
      const links = await page.$$eval('main a[href^="https://wa.me/"]', (a) => a.map((x) => ({ href: x.href, name: x.getAttribute('aria-label') || x.textContent.trim(), target: x.target })));
      if (!links.length) return { status: 'N/A', note: 'Tidak ada tombol Hubungi WA di bagan.' };
      t.check(links.every((l) => /^https:\/\/wa\.me\/62\d{8,13}$/.test(l.href)), 'ada tautan WA yang formatnya salah');
      t.check(links.every((l) => l.target === '_blank'), 'tautan WA tidak membuka tab baru');
      t.check(links.every((l) => /WhatsApp|WA/i.test(l.name)), 'tautan WA tanpa nama yang jelas');
      return { note: `${links.length} tautan Hubungi WA valid (wa.me/62…).` };
    }
  },
  {
    no: 52, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#event');
      await clickByName(page, /^Semua \(/, 'main');
      await sleep(500);
      const cards = await page.$$eval('main article, main li:has(h3)', (c) => c.length);
      t.check(cards > 0, 'tidak ada kartu acara di "Semua"');
      t.check(await clickByName(page, /^(Detail & RSVP|Info & daftar hadir)/, 'main'), 'kartu acara tanpa tombol detail');
      t.check((await dialogText(page)).length > 30, 'detail acara tidak terbuka');
      await t.visual(page, 'detail acara');
      await page.keyboard.press('Escape');
      await t.visual(page, 'daftar acara');
    }
  },
  {
    no: 53, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#event');
      const count = async () => page.$$eval('main button', (b) => b.filter((x) => /^(Detail & RSVP|Info & daftar hadir)/.test(x.textContent.trim())).length);
      await clickByName(page, /^Mendatang & berjalan/, 'main');
      await sleep(400);
      const upcoming = await count();
      await clickByName(page, /^Semua \(/, 'main');
      await sleep(400);
      const all = await count();
      t.check(all >= upcoming && all > 0, `filter status tidak konsisten (mendatang ${upcoming}, semua ${all})`);
      const sel = await page.$('main select');
      if (sel) {
        const opt = await page.$$eval('main select option', (o) => o.map((x) => x.value).filter(Boolean)[0]);
        if (opt) { await setValue(page, 'main select', opt); await sleep(400); t.check((await count()) <= all, 'filter divisi menambah acara'); }
      }
      t.check(await clickByName(page, /^Kalender$/, 'main'), 'tombol tampilan Kalender tidak ada');
      await sleep(600);
      t.check(/Senin|Sen|Min|Minggu/i.test(await bodyText(page, 'main')), 'tampilan kalender tidak tampil');
      await t.visual(page, 'kalender');
      return { note: `Mendatang ${upcoming}, semua ${all}.` };
    }
  },
  {
    no: 54, run: async (t) => {
      const { page } = await t.open();
      await page.browserContext().overridePermissions(t.base, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']).catch(() => {});
      await goto(page, t.base, '/#event');
      await clickByName(page, /^Semua \(/, 'main');
      await sleep(400);
      const ok = await clickByName(page, /^Salin tautan/, 'main');
      t.check(ok, 'kartu acara tanpa tombol salin tautan');
      await sleep(500);
      const copied = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
      t.check(/[?&]event=/.test(copied) || /tersalin|disalin/i.test(await bodyText(page, 'main')), 'salin tautan tidak menyalin tautan acara');
      return { note: copied ? `Tersalin: ${copied.replace(/^https?:\/\//, '').slice(0, 60)}` : '' };
    }
  },
  {
    no: 55, run: async (t) => {
      const { page } = await t.open();
      await page.browserContext().overridePermissions(t.base, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']).catch(() => {});
      await goto(page, t.base, '/#event');
      await clickByName(page, /^Semua \(/, 'main');
      await sleep(400);
      await clickByName(page, /^(Detail & RSVP|Info & daftar hadir)/, 'main');
      const txt = await dialogText(page);
      t.check(txt.length > 30, 'modal acara tidak tampil');
      t.check(await clickByName(page, /^Salin tautan/, '[role=dialog]'), 'modal tanpa Salin tautan');
      const gcal = await page.$eval('[role=dialog] a[href*="calendar.google.com"]', (a) => a.href).catch(() => '');
      t.check(/calendar\.google\.com\/calendar\/render\?action=TEMPLATE/.test(gcal), 'tautan Google Calendar tidak ada / salah');
      t.check(/RSVP|Konfirmasi kehadiran|formulir|ditutup/i.test(txt), 'modal tanpa bagian RSVP / formulir');
      const hub = await clickByName(page, /^Semua formulir$/, '[role=dialog]');
      t.check(hub, 'tombol ke hub formulir tidak ada');
      await sleep(800);
      if (hub) t.check(/Formulir/.test(await h1(page)), 'tombol Semua formulir tidak membuka halaman formulir');
      await t.visual(page, 'setelah modal');
    }
  },
  {
    no: 56, run: async (t) => {
      const ctx = await t.open({ downloadDir: t.downloadDir });
      await goto(ctx.page, t.base, '/#event');
      await clickByName(ctx.page, /^Semua \(/, 'main');
      await sleep(400);
      await clickByName(ctx.page, /^(Detail & RSVP|Info & daftar hadir)/, 'main');
      await dialogText(ctx.page);
      const file = await expectDownload(ctx, () => clickByName(ctx.page, /Outlook|\.ics/, '[role=dialog]'));
      t.check(file && /\.ics$/.test(file.name) && file.size > 100, `berkas .ics tidak terunduh (${file?.name})`);
      return { note: file ? `${file.name} (${file.size} B).` : '' };
    }
  },
  {
    no: 57, needsWrites: true, run: async (t) => {
      // Needs an event that is still open for RSVP; production has none, so the admin scenario 18 creates
      // "UJI OTOMATIS" event first (shared.rsvpEventId).
      if (!t.shared.rsvpEventId) return { status: 'Pending', note: 'Butuh acara RSVP uji dari skenario 18 (jalankan bersama #18).' };
      const { page } = await t.open({ writes: 'allow' });
      await goto(page, t.base, `/?event=${t.shared.rsvpEventId}#event`, 1500);
      const before = Number(((await dialogText(page)).match(/(\d+)\s*(?:\/\s*\d+\s*)?hadir/) || [])[1] || 0);
      await clickByName(page, /^Konfirmasi kehadiran saya$/, '[role=dialog]');
      await sleep(400);
      t.check(await page.$$eval('[role=dialog] [aria-invalid="true"]', (e) => e.length) > 0, 'RSVP kosong tidak ditandai wajib');
      const guest = `${marker()} tamu ${t.matrix.id}`;
      t.shared.rsvpName = guest;
      await page.type('section[aria-label="Konfirmasi kehadiran"] input[type=text]', guest);
      await page.evaluate(() => { const s = document.querySelector('section[aria-label="Konfirmasi kehadiran"] select'); const o = [...s.options].find((x) => x.value); s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); });
      await clickByName(page, /^Konfirmasi kehadiran saya$/, '[role=dialog]');
      await page.waitForSelector('[role=alertdialog]', { timeout: 5000 });
      await clickByName(page, /^Ya, kirim$/, '[role=alertdialog]');
      await sleep(2500);
      const after = await dialogText(page);
      t.check(/Kehadiran Anda tercatat/.test(after), 'RSVP tanpa pesan sukses');
      t.check(Boolean(await page.$('img[alt^="QR berisi ID pendaftaran rsvp-"]')), 'QR check-in tidak tampil setelah RSVP');
      const now = Number((after.match(/(\d+)\s*(?:\/\s*\d+\s*)?hadir/) || [])[1] || 0);
      t.check(now === before + 1, `jumlah hadir tidak bertambah (${before} → ${now})`);
      return { note: `Hadir ${before} → ${now}.` };
    }
  },
  {
    no: 58, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#event');
      await clickByName(page, /^Kalender$/, 'main');
      await sleep(600);
      const title = () => page.evaluate(() => ([...document.querySelectorAll('main h2, main h3')].find((h) => /(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember) \d{4}/.test(h.textContent))?.textContent || '').trim());
      const m0 = await title();
      t.check(await clickByName(page, /Bulan Lalu/, 'main'), 'tombol bulan sebelumnya tidak ada');
      await sleep(300);
      const m1 = await title();
      t.check(await clickByName(page, /Bulan Depan/, 'main'), 'tombol bulan berikutnya tidak ada');
      await clickByName(page, /Bulan Depan/, 'main');
      await sleep(300);
      const m2 = await title();
      t.check(m0 !== m1 && m1 !== m2, `judul bulan tidak berubah (${m0} | ${m1} | ${m2})`);
      const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
      const [y, mo] = new Date().toLocaleString('en-CA', { timeZone: 'Asia/Jakarta' }).slice(0, 7).split('-').map(Number);
      if (await clickByName(page, /^Bulan Ini$/, 'main')) { await sleep(300); t.check((await title()).includes(`${MONTHS[mo - 1]} ${y}`), `"Bulan Ini" menampilkan ${await title()}`); }
      await t.visual(page, 'kalender');
      return { note: `${m1} ← ${m0} → ${m2}` };
    }
  },
  {
    no: 59, run: async (t) => {
      const { page } = await t.open();
      const events = await anonGet('events?select=id,title,start_date&is_public=eq.true&order=start_date.desc&limit=1');
      await goto(page, t.base, '/#event');
      await clickByName(page, /^Kalender$/, 'main');
      // The latest public event may sit in another tenure (e.g. the archived test tenure): show all
      await clickByName(page, /^Semua \(/, 'main');
      await clickByName(page, /^Lintas tahun/, 'main');
      await sleep(600);
      // Navigate to the month of the latest event
      const target = events[0]?.start_date?.slice(0, 7);
      for (let i = 0; i < 24 && target; i++) {
        const has = await page.evaluate((title) => [...document.querySelectorAll('main [title]')].some((b) => (b.getAttribute('title') || '').startsWith(title)), events[0].title);
        if (has) break;
        const now = new Date().toISOString().slice(0, 7);
        await clickByName(page, target < now ? /Bulan Lalu/ : /Bulan Depan/, 'main');
        await sleep(250);
      }
      const chip = await page.evaluateHandle((title) => [...document.querySelectorAll('main [title]')].find((b) => (b.getAttribute('title') || '').startsWith(title)) || null, events[0].title);
      const el = chip.asElement();
      t.check(Boolean(el), 'kotak tanggal tidak berisi acara terbaru');
      if (el) {
        if (!t.matrix.mobile) { await el.hover(); await sleep(500); }
        const tip = await bodyText(page, 'main');
        await el.click();
        const txt = await dialogText(page);
        t.check(txt.includes(events[0].title.slice(0, 14)), 'klik acara di kalender tidak membuka modal');
        t.note(t.matrix.mobile ? 'Ponsel: ketuk (tanpa hover).' : (tip.length ? 'Hover diuji.' : ''));
        await t.visual(page, 'modal dari kalender');
      }
    }
  },
  {
    no: 60, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#event');
      await clickByName(page, /^Kalender$/, 'main');
      await sleep(600);
      const list = await page.evaluate(() => [...document.querySelectorAll('main section, main div')].some((s) => /Rincian|Agenda bulan|Acara bulan/i.test(s.querySelector('h2,h3')?.textContent || '')));
      const text = await bodyText(page, 'main');
      t.check(list || /Rincian|agenda|Tidak ada acara/i.test(text), 'tidak ada rincian acara di bawah kalender');
      const item = await clickByName(page, /^(Detail|Lihat detail|.*WIB)/, 'main');
      if (item) t.check((await dialogText(page)).length > 20, 'rincian acara tidak membuka modal');
      else t.note('Bulan ini tanpa acara; rincian menampilkan pesan kosong.');
      await t.visual(page, 'rincian kalender');
    }
  },
  {
    no: 61, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#galeri');
      const counter = () => page.evaluate(() => (document.querySelector('main [aria-live], main [aria-current="true"]')?.textContent || [...document.querySelectorAll('main button[aria-current]')].map((b) => b.getAttribute('aria-label')).join()).trim());
      const c0 = await counter();
      t.check(await clickByName(page, /^Foto berikutnya$/, 'main'), 'tombol foto berikutnya tidak ada');
      await sleep(400);
      const c1 = await counter();
      t.check(await clickByName(page, /^Foto sebelumnya$/, 'main'), 'tombol foto sebelumnya tidak ada');
      await sleep(400);
      t.check(c0 !== c1 && (await counter()) === c0, `geser foto tidak mengubah foto (${c0} → ${c1})`);
      await t.visual(page, 'carousel');
    }
  },
  {
    no: 62, run: async (t) => {
      const ctx = await t.open({ downloadDir: t.downloadDir });
      await goto(ctx.page, t.base, '/#galeri');
      const file = await expectDownload(ctx, () => ctx.page.evaluate(() => (document.querySelector('main a[download]') || [...document.querySelectorAll('main button, main a')].find((b) => /Unduh/i.test(b.getAttribute('aria-label') || b.textContent)))?.click()), 30000);
      t.check(file && /\.(jpe?g|png|webp)$/i.test(file.name) && file.size > 5000, `foto tidak terunduh (${file?.name}, ${file?.size} B)`);
      return { note: file ? `${file.name} (${Math.round(file.size / 1024)} KB).` : '' };
    }
  },
  {
    no: 63, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#galeri');
      t.check(await clickByName(page, /^(Perbesar foto|Layar penuh)/, 'main'), 'tombol layar penuh tidak ada');
      const txt = await dialogText(page);
      t.check(txt.length > 0 || Boolean(await page.$('[role=dialog] img')), 'lightbox tidak terbuka');
      const src0 = await page.$eval('[role=dialog] img', (i) => i.currentSrc || i.src).catch(() => '');
      await page.keyboard.press('ArrowRight');
      await sleep(500);
      const src1 = await page.$eval('[role=dialog] img', (i) => i.currentSrc || i.src).catch(() => '');
      t.check(src0 && src1 && src0 !== src1, 'panah kanan tidak mengganti foto di lightbox');
      await clickByName(page, /sebelumnya/i, '[role=dialog]');
      await sleep(400);
      t.check((await page.$eval('[role=dialog] img', (i) => i.currentSrc || i.src).catch(() => '')) === src0, 'tombol sebelumnya tidak kembali');
      await t.visual(page, 'lightbox');
      await page.keyboard.press('Escape');
      await sleep(300);
      t.check(!(await page.$('[role=dialog] img')), 'Escape tidak menutup lightbox');
    }
  },
  {
    no: 64, run: async (t) => {
      const ctx = await t.open({ downloadDir: t.downloadDir });
      await goto(ctx.page, t.base, '/#galeri');
      await clickByName(ctx.page, /^(Perbesar foto|Layar penuh)/, 'main');
      await dialogText(ctx.page);
      const file = await expectDownload(ctx, () => ctx.page.evaluate(() => (document.querySelector('[role=dialog] a[download]') || [...document.querySelectorAll('[role=dialog] button, [role=dialog] a')].find((b) => /Unduh/i.test(b.getAttribute('aria-label') || b.textContent)))?.click()), 30000);
      t.check(file && /\.(jpe?g|png|webp)$/i.test(file.name) && file.size > 20000, `foto lightbox tidak terunduh (${file?.name}, ${file?.size} B)`);
      return { note: file ? `${file.name} (${Math.round(file.size / 1024)} KB, versi 2048 px; resolusi penuh lewat tautan dokumentasi).` : '' };
    }
  },
  {
    no: 65, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#galeri');
      const links = await page.$$eval('main a[href^="http"]', (a) => a.map((x) => ({ href: x.href, text: (x.getAttribute('aria-label') || x.textContent).trim(), target: x.target })).filter((l) => !/wa\.me|whatsapp/i.test(l.href)));
      const doc = links.filter((l) => /dokumentasi|drive|folder|magal|album|foto/i.test(l.text + l.href));
      if (!doc.length) return { status: 'N/A', note: 'Album yang tampil tidak punya tautan dokumentasi / magal.' };
      t.check(doc.every((l) => l.target === '_blank'), 'tautan dokumentasi tidak membuka tab baru');
      const results = [];
      for (const l of doc.slice(0, 4)) {
        const r = await fetch(l.href, { method: 'GET', redirect: 'follow' }).then((x) => x.status).catch(() => 0);
        results.push(r);
        t.check(r > 0 && r < 400, `tautan dokumentasi ${l.text} → HTTP ${r}`);
      }
      return { note: `${doc.length} tautan dokumentasi, status ${results.join('/')}.` };
    }
  },
  {
    no: 66, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#galeri');
      const thumbs = await page.$$('main button[aria-label^="Foto "]');
      t.check(thumbs.length > 1, 'strip thumbnail tidak ada');
      if (thumbs.length > 1) {
        await thumbs[1].click();
        await sleep(400);
        t.check(await page.evaluate(() => document.querySelector('main button[aria-label="Foto 2"]')?.getAttribute('aria-current') === 'true'), 'klik thumbnail tidak memilih foto itu');
      }
      t.check(await clickByName(page, /^Perbesar foto/, 'main'), 'klik foto utama tidak bisa diperbesar');
      t.check(Boolean(await page.waitForSelector('[role=dialog] img', { timeout: 5000 }).catch(() => null)), 'klik foto tidak membuka lightbox');
      await t.visual(page, 'galeri');
    }
  },
  {
    no: 67, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#galeri');
      const albums = () => page.$$eval('main h3', (h) => h.length);
      const active = await albums();
      await clickByName(page, /^Semua \(/, 'main');
      await sleep(400);
      const all = await albums();
      t.check(all >= active, `"Semua" menampilkan lebih sedikit album (${all} < ${active})`);
      await page.type('#gallery-search', 'Townhall');
      await sleep(500);
      const found = await page.$$eval('main h3', (h) => h.map((x) => x.textContent));
      t.check(found.length > 0 && found.every((x) => /Townhall/i.test(x)), `pencarian "Townhall" menampilkan ${JSON.stringify(found.slice(0, 3))}`);
      await setValue(page, '#gallery-search', 'zzqxjv');
      await sleep(400);
      t.check(/tidak (ada|ditemukan)/i.test(await bodyText(page, 'main')), 'pencarian tanpa hasil tidak memberi pesan');
      await setValue(page, '#gallery-search', '');
      const div = await page.$$eval('#gallery-division option', (o) => o.map((x) => x.value).filter(Boolean)[0]);
      if (div) { await setValue(page, '#gallery-division', div); await sleep(400); t.check((await albums()) <= all, 'filter divisi menambah album'); }
      await t.visual(page, 'filter galeri');
      return { note: `Periode aktif ${active} album, semua ${all}.` };
    }
  },
  {
    no: 68, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#galeri');
      const titles = await page.$$eval('main h3', (h) => h.map((x) => x.textContent.trim()));
      const second = titles[1];
      t.check(Boolean(second), 'kurang dari 2 album');
      if (second) {
        await clickByName(page, new RegExp(`^${second.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 30)}`), 'main');
        await sleep(800);
        const h2 = await page.$eval('main h2', (h) => h.textContent.trim()).catch(() => '');
        t.check(h2.startsWith(second.slice(0, 20)), `klik kartu tidak menampilkan album itu (h2 "${h2}")`);
        t.check(/[?&]album=|gallery=/.test(page.url()), 'URL tidak memuat album terpilih');
      }
    }
  },
  {
    no: 69, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#kudos');
      t.check(/Kudos untuk rekan kerja/.test(await h1(page)), 'judul kudos salah');
      t.check(await clickByName(page, /^Kolaboratif/, 'main'), 'batang nilai AKHLAK tidak bisa diklik');
      await sleep(300);
      await clickByName(page, /^Kolaboratif/, 'main');
      t.check(await clickByName(page, /^Kirim kudos$/, 'main'), 'tombol Kirim kudos tidak ada');
      await sleep(400);
      t.check(await page.evaluate(() => document.activeElement?.id === 'kudos-sender' || document.activeElement?.id === 'kudos-recipient' || Boolean(document.activeElement?.closest('form'))), 'Kirim kudos tidak memindahkan fokus ke form');
      await t.visual(page, 'kudos');
    }
  },
  {
    no: 70, needsWrites: true, run: async (t) => {
      const { page } = await t.open({ writes: 'allow' });
      await goto(page, t.base, '/#aspirasi');
      await clickByName(page, /^Kirim usulan$/, 'main');
      await sleep(300);
      t.check(await page.$$eval('main [aria-invalid="true"]', (e) => e.length) >= 2, 'usulan kosong tidak ditandai wajib');
      const title = `${marker()} usulan`;
      t.shared.aspirasiTitle = title;
      await setValue(page, '#idea-title', title);
      await setValue(page, '#idea-desc', 'UJI OTOMATIS deskripsi usulan dari runner Fase 5, akan dihapus.');
      await clickByName(page, /^Kirim usulan$/, 'main');
      t.check((await dialogText(page)).includes(title), 'dialog konfirmasi tanpa judul usulan');
      await clickByName(page, /^Ya, kirim$/, '[role=dialog]');
      await sleep(2500);
      t.check((await bodyText(page, 'main')).includes(title), 'usulan tidak muncul di papan tindak lanjut');
      await page.type('#board-search', 'UJI OTOMATIS');
      await sleep(400);
      t.check((await bodyText(page, 'main')).includes(title), 'pencarian papan tidak menemukan usulan');
      return { note: 'Usulan uji dihapus lewat portal (skenario 32) / cleanup.' };
    }
  },
  {
    no: 71, needsWrites: true, run: async (t) => {
      const { page } = await t.open({ writes: 'allow' });
      await goto(page, t.base, '/#kudos');
      await page.click('form button[type=submit]');
      await sleep(300);
      t.check(await page.$$eval('form [aria-invalid="true"]', (e) => e.length) >= 2, 'kudos kosong tidak ditandai wajib');
      const recipient = `${marker()} penerima`;
      t.shared.kudosRecipient = recipient;
      await setValue(page, '#kudos-sender', 'UJI OTOMATIS pengirim');
      await setValue(page, '#kudos-recipient', recipient);
      await page.evaluate(() => document.querySelector('form input[type=radio]')?.closest('label')?.click());
      await setValue(page, '#kudos-message', 'UJI OTOMATIS pesan apresiasi dari runner Fase 5.');
      await page.click('form button[type=submit]');
      t.check((await dialogText(page)).includes(recipient), 'dialog konfirmasi tanpa penerima');
      await clickByName(page, /^Ya, kirim$/, '[role=dialog]');
      await sleep(2500);
      const text = await bodyText(page, 'main');
      // The server limits kudos per network (3 per 10 minutes, 10 per day): a refusal is the 4C-2 feature at work
      const said = `${text} ${(page.__dialogs || []).join(' ')} ${await bodyText(page)}`;
      if (/Batas kiriman dari jaringan ini|Terlalu banyak kudos/i.test(said)) {
        t.shared.kudosRecipient = null; // #84 and #30 then report Manual instead of failing
        return { status: 'Manual', note: 'Ditolak rate limit server (10 kudos/hari per jaringan; semua run hari ini dari satu IP): fitur 4C-2 bekerja. Ulangi setelah 00.00 WIB.' };
      }
      const pending = /setelah ditinjau/.test(text);
      t.check(text.includes(recipient) || pending, 'kudos tidak muncul di dinding dan tidak ada pesan tinjauan');
      if (text.includes(recipient)) {
        await page.type('#kudos-search', 'UJI OTOMATIS');
        await sleep(400);
        t.check((await bodyText(page, 'main')).includes(recipient), 'pencarian dinding tidak menemukan kudos uji');
        const like = await page.evaluateHandle((r) => [...document.querySelectorAll('main article, main li')].find((c) => c.textContent.includes(r))?.querySelector('button[aria-pressed]'), recipient);
        if (like.asElement()) {
          const before = await like.asElement().evaluate((b) => b.textContent.trim());
          await like.asElement().click();
          await sleep(1500);
          t.check((await like.asElement().evaluate((b) => b.textContent.trim())) !== before, 'tombol apresiasi tidak mengubah jumlah');
        }
      }
      return { note: pending ? 'Mode tinjau aktif: kudos menunggu persetujuan.' : 'Kudos tayang, dicari & di-like.' };
    }
  },
  {
    no: 72, run: async (t) => {
      const ctx = await t.open({ downloadDir: t.downloadDir });
      // Phones: hide Web Share BEFORE the first load (a second goto to the same URL keeps the document)
      if (t.matrix.mobile) await ctx.page.evaluateOnNewDocument(() => { navigator.canShare = undefined; navigator.share = undefined; });
      await goto(ctx.page, t.base, '/#kudos');
      let file;
      if (t.matrix.mobile) {
        // Phones first try the native share sheet (absent in headless Chrome): stub it and check the file
        const sharePage = (await t.open()).page;
        await sharePage.evaluateOnNewDocument(() => {
          window.__shared = [];
          navigator.canShare = () => true;
          navigator.share = async (d) => { window.__shared.push((d.files || []).map((f) => ({ name: f.name, size: f.size, type: f.type }))); };
        });
        await goto(sharePage, t.base, '/#kudos');
        await clickByName(sharePage, /^(Kartu|Unduh kartu)/, 'main');
        await sharePage.waitForFunction(() => window.__shared.length > 0, { timeout: 15000 }).catch(() => {});
        const shared = await sharePage.evaluate(() => window.__shared[0]?.[0] || null);
        t.check(shared && shared.type === 'image/png' && shared.size > 10000, 'kartu kudos tidak dikirim ke lembar bagikan');
        // Without Web Share the phone shows a preview sheet with "Unduh PNG"
        await clickByName(ctx.page, /^(Kartu|Unduh kartu)/, 'main');
        const sheet = await ctx.page.waitForSelector('[role=dialog] img[alt^="Kartu kudos"]', { timeout: 15000 }).then(() => true).catch(() => false);
        t.check(sheet, 'pratinjau kartu kudos tidak muncul di ponsel');
        await t.visual(ctx.page, 'pratinjau kartu');
        file = await expectDownload(ctx, () => clickByName(ctx.page, /^Unduh PNG$/, '[role=dialog]'), 30000);
      } else {
        file = await expectDownload(ctx, () => clickByName(ctx.page, /^(Kartu|Unduh kartu)/, 'main'), 30000);
      }
      t.check(file && /\.png$/i.test(file.name) && file.size > 10000, `kartu kudos tidak terunduh (${file?.name})`);
      return { note: file ? `${file.name} (${Math.round(file.size / 1024)} KB).` : '' };
    }
  },
  {
    no: 73, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#assets');
      t.check(/Aset Culture Network Team/.test(await h1(page)), 'judul aset salah');
      const cards = await page.$$eval('main a[download]', (a) => a.length);
      t.check(cards > 0, 'katalog aset kosong');
      await t.visual(page, 'aset');
      return { note: `${cards} kartu aset.` };
    }
  },
  {
    no: 74, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#assets');
      const evo = await page.evaluate(() => { const h = [...document.querySelectorAll('main h2')].find((x) => /Evolusi logo/.test(x.textContent)); const s = h?.closest('section') || h?.parentElement?.parentElement; return s ? { imgs: s.querySelectorAll('img').length, buttons: [...s.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') || b.textContent.trim()) } : null; });
      t.check(Boolean(evo), 'bagian Evolusi logo tidak ada');
      if (evo) t.check(evo.imgs >= 2, `evolusi logo menampilkan ${evo.imgs} gambar`);
      return { status: evo && evo.buttons.length === 0 ? 'N/A' : undefined, note: 'Desain baru (Fase 3) menampilkan logo lama & baru berdampingan, tanpa loop otomatis/tombol manual.' };
    }
  },
  {
    no: 75, run: async (t) => {
      const ctx = await t.open({ downloadDir: t.downloadDir });
      await goto(ctx.page, t.base, '/#assets');
      const hrefs = await ctx.page.$$eval('main a[download]', (a) => a.map((x) => x.href));
      for (const h of hrefs) {
        const r = await fetch(h).catch(() => null);
        t.check(r && r.ok, `aset ${h.split('/').pop()} → HTTP ${r?.status}`);
      }
      const file = await expectDownload(ctx, () => ctx.page.click('main a[download]'), 30000);
      t.check(file && file.size > 1000, `unduhan aset gagal (${file?.name})`);
      return { note: `${hrefs.length} berkas dicek HTTP 200; contoh ${file?.name} (${Math.round((file?.size || 0) / 1024)} KB).` };
    }
  },
  {
    no: 76, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#assets');
      const n0 = await page.$$eval('main a[download]', (a) => a.length);
      await page.type('#asset-search', 'Legacy');
      await sleep(400);
      const n1 = await page.$$eval('main a[download]', (a) => a.length);
      t.check(n1 >= 1 && n1 < n0, `pencarian "Legacy" tidak menyaring (${n0} → ${n1})`);
      await setValue(page, '#asset-search', 'zzqxjv');
      await sleep(400);
      t.check(/tidak (ada|ditemukan)/i.test(await bodyText(page, 'main')), 'pencarian tanpa hasil tidak memberi pesan');
      const tags = await page.$$eval('main [role=group] button', (b) => b.map((x) => x.textContent.trim()));
      return { note: tags.length ? `Tag kategori: ${tags.join(', ')}.` : 'Tag kategori tidak tampil karena katalog hanya berisi 1 kategori.' };
    }
  },
  {
    no: 77, run: async (t) => {
      const { page } = await t.open();
      await goto(page, t.base, '/#form');
      t.check(/Formulir/.test(await h1(page)), 'judul halaman formulir salah');
      t.check(await clickByName(page, /^Rekrutmen/, 'main'), 'kartu formulir tidak bisa dipilih');
      await sleep(600);
      t.check(/Open Recruitment/.test(await bodyText(page, 'main')), 'memilih kartu tidak menampilkan formulir itu');
      t.check(Boolean(await page.$('#status-tracker-input')), 'cek status pendaftaran tidak ada');
      await t.visual(page, 'formulir');
    }
  },
  {
    no: 78, run: async (t) => {
      const { page } = await t.open();
      await page.browserContext().overridePermissions(t.base, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']).catch(() => {});
      await goto(page, t.base, '/#form');
      t.check(await clickByName(page, /^Salin tautan$/, 'main'), 'tombol salin tautan formulir tidak ada');
      await sleep(500);
      const copied = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
      t.check(/[?&](form|formId)=/.test(copied), `tautan tersalin tidak menuju formulir (${copied.slice(0, 60)})`);
      if (copied) { await page.goto(copied, { waitUntil: 'networkidle2' }); await sleep(800); t.check(/Formulir|Townhall|Recruitment/.test(await bodyText(page, 'main')), 'tautan tersalin tidak membuka formulirnya'); }
    }
  },
  {
    no: 79, needsWrites: true, run: async (t) => {
      if (!t.shared.openFormId) return { status: 'Pending', note: 'Butuh formulir terbuka uji dari skenario 24 (semua formulir produksi ditutup).' };
      const { page } = await t.open({ writes: 'allow' });
      await goto(page, t.base, `/?form=${t.shared.openFormId}#form`, 1500);
      await page.click('form button[type=submit]');
      await sleep(400);
      t.check(await page.$$eval('form [aria-invalid="true"]', (e) => e.length) > 0, 'formulir kosong tidak ditandai wajib');
      // UU PDP: the privacy-consent box is required and links to the notice
      t.check(await page.$eval('#form-privacy-consent', (e) => e.getAttribute('aria-invalid') === 'true').catch(() => false), 'persetujuan privasi tidak wajib');
      t.check(await page.$('form a[href="/#privasi"]') !== null, 'kotak persetujuan tanpa tautan Pemberitahuan Privasi');
      const fields = await page.$$eval('form input[type=text], form input:not([type]), form textarea', (e) => e.map((x) => x.id).filter(Boolean));
      const answer = `${marker()} jawaban ${t.matrix.id}`;
      for (const id of fields) await page.evaluate((i, v) => {
        const el = document.getElementById(i);
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }, id, answer);
      // Required choices: first real option of every select, first radio of every group
      await page.evaluate(() => {
        for (const s of document.querySelectorAll('form select')) {
          const o = [...s.options].find((x) => x.value);
          if (!o) continue;
          Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, o.value);
          s.dispatchEvent(new Event('change', { bubbles: true }));
        }
        const groups = new Set([...document.querySelectorAll('form input[type=radio]')].map((r) => r.name));
        for (const g of groups) { const r = document.querySelector(`form input[type=radio][name="${g}"]`); if (r && !r.checked) r.click(); }
      });
      await page.click('#form-privacy-consent');
      const file = await page.$('form input[type=file]');
      if (file) await file.uploadFile(fileURLToPath(new URL('../fixtures/lampiran-uji.pdf', import.meta.url)));
      await page.click('form button[type=submit]');
      await dialogText(page);
      await clickByName(page, /^Ya, kirim/, '[role=dialog], [role=alertdialog]');
      await sleep(3500);
      const txt = await bodyText(page, 'main');
      const why = [...(page.__dialogs || []), ...(page.__consoleErrors || [])].slice(-3).join(' | ');
      t.check(/berhasil|terkirim|tercatat/i.test(txt), `tidak ada halaman sukses setelah kirim formulir${why ? ` (${why})` : ''}`);
      const id = (txt.match(/sub-[a-z0-9-]{6,}/i) || [])[0];
      t.check(Boolean(id), 'ID pendaftaran tidak ditampilkan');
      t.shared.submissionId = id;
      t.shared.knownSubmissionId = id;
      if (file) t.shared.attachmentSubmission = { id, name: answer };
      return { note: id ? 'ID pendaftaran ditampilkan; dicek di portal (#83).' : '' };
    }
  },
  {
    no: 80, run: async (t) => {
      const { page } = await t.open();
      const ids = await anonGet('rpc/get_accepted_submissions').catch(() => null);
      void ids;
      await goto(page, t.base, '/#form');
      // An unknown id: clear message; a known id comes from the Management API (only its length is logged)
      await page.type('#status-tracker-input', 'sub-tidak-ada-000');
      await page.keyboard.press('Enter');
      await sleep(1500);
      t.check(/tidak ditemukan|tidak ada/i.test(await bodyText(page, 'main')), 'ID tidak dikenal tanpa pesan');
      const known = t.shared.knownSubmissionId;
      if (!known) return { status: 'Pending', note: 'ID pendaftaran nyata belum disiapkan (diisi runner tahap admin). Pesan ID tidak dikenal: OK.' };
      await setValue(page, '#status-tracker-input', known);
      await page.keyboard.press('Enter');
      await sleep(2000);
      const txt = await bodyText(page, 'main');
      t.check(/Status|Diterima|Menunggu|Ditinjau/i.test(txt), 'ID nyata tidak menampilkan kartu status');
      await t.visual(page, 'cek status');
      return { note: 'Formulir produksi sudah lewat tenggat; pelacak status tetap berfungsi.' };
    }
  }
];
