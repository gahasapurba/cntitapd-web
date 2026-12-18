import { ShieldCheck } from 'lucide-react';
import { ButtonLink, Card, Container, Notice, SectionHeader } from '../../ui';

/** Date this notice takes effect; change it (and the text) together whenever the processing changes. */
export const PRIVACY_EFFECTIVE_DATE = '18 Desember 2026';

const COLLECTED: { feature: string; data: string; visibility: string }[] = [
  {
    feature: 'Formulir pendaftaran (kepengurusan, panitia, kegiatan)',
    data: 'Nama, NIP / Employee ID, email Bank Mandiri, nomor WhatsApp, departemen, pilihan divisi, jawaban isian, dan lampiran (mis. CV/portofolio) bila diminta formulir.',
    visibility: 'Hanya admin portal yang berwenang. Pemilik isian dapat melihat status seleksinya dengan NIP atau ID pendaftaran.'
  },
  {
    feature: 'RSVP acara',
    data: 'Nama, departemen, mode kehadiran, dan catatan.',
    visibility: 'Hanya admin portal. Publik hanya melihat jumlah peserta.'
  },
  {
    feature: 'Check-in & e-sertifikat',
    data: 'Waktu kehadiran, dicatat panitia, otomatis lewat formulir, atau oleh Anda sendiri dengan NIP, nama, atau ID pendaftaran lewat QR absen di lokasi. Nama tampil di sertifikat hanya bila sertifikat acara dibuka dan Anda sudah check-in.',
    visibility: 'Admin portal; sertifikat dapat dibuka siapa pun yang memegang tautannya.'
  },
  {
    feature: 'Sertifikat kepengurusan & penghargaan',
    data: 'Nama penerima, jabatan atau alasan penghargaan, serta nama, jabatan, dan tanda tangan penanda tangan.',
    visibility: 'Admin portal; sertifikat dapat dibuka siapa pun yang memegang tautannya.'
  },
  {
    feature: 'Kudos',
    data: 'Nama pengirim, nama penerima, nilai kudos (Akrab, Kompak, atau Melesat), dan pesan.',
    visibility: 'Tampil publik di dinding Kudos setelah tayang.'
  },
  {
    feature: 'Aspirasi & pertanyaan FAQ',
    data: 'Nama (boleh dikosongkan), judul, kategori, dan isi.',
    visibility: 'Aspirasi tampil di papan transparansi; pertanyaan FAQ tampil setelah dijawab. Kategori "Permintaan data pribadi" tidak pernah tampil publik.'
  },
  {
    feature: 'Pulse survey',
    data: 'Skor 0–10, komentar, dan departemen (opsional). Tanpa nama, NIP, email, atau IP.',
    visibility: 'Admin melihat hasil agregat; departemen dengan kurang dari 5 jawaban disamarkan.'
  }
];

export default function PrivacyPage() {
  return (
    <div className="flex flex-col gap-10 pb-20 pt-8">
      <Container className="flex flex-col gap-3">
        <SectionHeader as="h1" eyebrow="Pelindungan data pribadi" title="Pemberitahuan privasi" />
        <p className="m-0 max-w-[68ch] text-[1rem] leading-relaxed text-muted">
          Bagaimana Culture Network Team mengumpulkan, memakai, menyimpan, dan melindungi data pribadi Anda di situs ini,
          sesuai Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP). Berlaku sejak {PRIVACY_EFFECTIVE_DATE}.
        </p>
      </Container>

      <Container className="flex max-w-[860px] flex-col gap-8">
        <Section title="1. Siapa yang mengelola data Anda">
          <p>
            Situs ini dikelola oleh pengurus Culture Network Team (CNT), tim penggerak budaya di lingkungan Group IT Application
            Delivery, Direktorat IT Bank Mandiri. Pengurus CNT bertindak sebagai pengendali data pribadi untuk kegiatan yang
            diselenggarakan melalui situs ini.
          </p>
        </Section>

        <Section title="2. Data yang kami kumpulkan">
          <ul className="m-0 flex list-none flex-col gap-3 pl-0! sm:hidden">
            {COLLECTED.map((row) => (
              <li key={row.feature} className="mb-0! flex flex-col gap-2 rounded-2xl border border-line p-4">
                <p className="m-0 font-bold text-ink">{row.feature}</p>
                <p className="m-0"><span className="block text-[0.78rem] font-bold uppercase tracking-[0.04em] text-muted">Data</span>{row.data}</p>
                <p className="m-0 text-muted"><span className="block text-[0.78rem] font-bold uppercase tracking-[0.04em]">Siapa yang dapat melihat</span>{row.visibility}</p>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-2xl border border-line sm:block">
            <table className="w-full min-w-[640px] border-collapse text-left text-[0.9rem]">
              <caption className="sr-only">Data pribadi per fitur dan siapa yang dapat melihatnya</caption>
              <thead className="bg-subtle text-[0.82rem] uppercase tracking-[0.04em] text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-bold">Fitur</th>
                  <th scope="col" className="px-4 py-3 font-bold">Data</th>
                  <th scope="col" className="px-4 py-3 font-bold">Siapa yang dapat melihat</th>
                </tr>
              </thead>
              <tbody>
                {COLLECTED.map((row) => (
                  <tr key={row.feature} className="border-t border-line align-top">
                    <th scope="row" className="px-4 py-3 font-bold text-ink">{row.feature}</th>
                    <td className="px-4 py-3 text-ink">{row.data}</td>
                    <td className="px-4 py-3 text-muted">{row.visibility}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            <strong>Data teknis.</strong> Situs ini tidak memakai cookie pelacak atau iklan. Peramban Anda menyimpan pilihan tema,
            ID perangkat acak (untuk membatasi satu apresiasi kudos dan satu jawaban survei per perangkat), dan sesi login admin; di perangkat admin juga
            catatan pembuatan kartu ucapan yang belum terkirim karena koneksi terputus (jenis kartu, isian teks kartu, dan akun admin, paling lama 24 jam).
            Untuk mencegah spam, server menyimpan sidik acak (hash) dari alamat IP dan tanggal selama 24 jam; alamat IP aslinya tidak disimpan.
            Untuk statistik pengunjung, server hanya menambah <strong>jumlah kunjungan per halaman per hari</strong> (satu kali per halaman
            per sesi peramban); tidak ada cookie, alamat IP, atau penanda pengunjung yang disimpan.
          </p>
        </Section>

        <Section title="3. Untuk apa data dipakai">
          <ul>
            <li>Menyelenggarakan kegiatan, seleksi kepengurusan dan kepanitiaan, serta menghubungi peserta terkait kegiatan tersebut.</li>
            <li>Mencatat kehadiran, mengundi doorprize, dan menerbitkan e-sertifikat.</li>
            <li>Menampilkan apresiasi (kudos) dan aspirasi yang Anda kirim untuk publik.</li>
            <li>Menyusun laporan kegiatan (LPJ) dan dampak program. Laporan memakai angka agregat, bukan data per orang.</li>
          </ul>
          <p>Data tidak dijual, tidak dipakai untuk iklan, dan tidak dibagikan ke pihak lain di luar keperluan kegiatan di atas.</p>
        </Section>

        <Section title="4. Dasar pemrosesan">
          <p>
            Formulir pendaftaran memproses data atas <strong>persetujuan</strong> Anda: kotak persetujuan wajib dicentang sebelum isian dikirim,
            dan waktu persetujuan dicatat bersama isian. Fitur lain (RSVP, kudos, aspirasi, pertanyaan, survei) memproses data yang Anda kirim
            sendiri untuk fitur tersebut. Anda dapat menarik persetujuan kapan saja (lihat bagian 7).
          </p>
        </Section>

        <Section title="5. Penyimpanan, keamanan, dan transfer ke luar negeri">
          <ul>
            <li>
              Database dan berkas disimpan di layanan Supabase dengan server di <strong>Singapura</strong>. Artinya data pribadi Anda
              ditransfer ke luar wilayah Indonesia (Pasal 56 UU PDP). Singapura memiliki undang-undang pelindungan data pribadi (PDPA).
            </li>
            <li>Situs disajikan melalui Netlify. Semua koneksi memakai HTTPS.</li>
            <li>
              Akses ke data peserta dibatasi di tingkat database: hanya admin yang login dengan peran yang sesuai yang dapat membaca isian,
              RSVP, dan lampiran. Setiap perubahan oleh admin tercatat di log aktivitas, termasuk nilai sebelum dan sesudah perubahan
              (misalnya isian pendaftaran yang dikoreksi admin); log ini hanya bisa dibaca super admin. Pembuatan kartu ucapan (Social
              Wellbeing) juga tercatat: akun admin, jenis kartu, waktunya, dan isian teks kartu (nama, jenis kelamin, departemen,
              jabatan; maks. 80 karakter per isian). Foto di kartu tidak dikirim ke server dan tidak disimpan.
            </li>
            <li>Backup harian dienkripsi (AES-256) dan terhapus otomatis setelah 30 hari.</li>
          </ul>
        </Section>

        <Section title="6. Berapa lama data disimpan">
          <p>
            Data kegiatan disimpan sebagai arsip Culture Network Team dan <strong>tidak dihapus otomatis</strong>. Anda dapat meminta data Anda
            dihapus kapan saja (bagian 7). Pengecualian: backup terhapus setelah 30 hari, log aktivitas admin setelah 1 tahun, dan log pencegahan
            spam setelah 24 jam.
          </p>
        </Section>

        <Section title="7. Hak Anda dan cara menghubungi kami">
          <p>
            Sesuai UU PDP, Anda berhak mendapat informasi tentang pemrosesan data Anda, mengakses dan memperoleh salinannya, memperbaiki
            data yang keliru, meminta penghapusan, menarik persetujuan, dan mengajukan keberatan.
          </p>
          <Notice tone="info" title="Ajukan lewat halaman Aspirasi">
            Pilih kategori <strong>"Permintaan data pribadi"</strong>. Permintaan ini hanya dibaca pengurus dan tidak pernah tampil di papan
            publik. Tulis nama Anda serta NIP atau ID pendaftaran (sub-…) agar data dapat ditemukan, dan jelaskan permintaan Anda.
            Kami menanggapi paling lambat 3 × 24 jam.
          </Notice>
          <div>
            <ButtonLink href="/?kategori=data-pribadi#aspirasi" variant="primary">
              <ShieldCheck size={16} aria-hidden="true" /> Kirim permintaan data pribadi
            </ButtonLink>
          </div>
        </Section>

        <Section title="8. Perubahan pemberitahuan ini">
          <p>
            Bila cara kami memproses data berubah, halaman ini diperbarui dan tanggal berlakunya diganti. Perubahan yang memerlukan persetujuan
            baru akan ditanyakan kembali di formulir.
          </p>
        </Section>
      </Container>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="flex flex-col gap-3 p-6 text-[0.95rem] leading-relaxed text-ink [&_li]:mb-1.5 [&_p]:m-0 [&_ul]:m-0 [&_ul]:pl-5">
      <h2 className="m-0 text-[1.15rem] font-extrabold text-ink">{title}</h2>
      {children}
    </Card>
  );
}
