import { CalendarCheck, CheckCircle2, Clock, Lightbulb, MessageCircleReply, Search, Send } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatWibTimestamp } from '../../utils/dateUtils';
import { Button, Card, Chip, Container, Dialog, EmptyState, Eyebrow, Notice, Pagination, SectionHeader, Segmented, cn, fieldClass, type ChipTone } from '../../ui';
import { ASPIRASI_CATEGORIES, ASPIRASI_PER_PAGE, ASPIRASI_STATUSES, PRIVATE_ASPIRASI_CATEGORY, PUBLIC_ASPIRASI_CATEGORIES, normalizeAspirasiStatus, useAspirasi } from './useAspirasi';
import PulseCard from '../pulse/PulseCard';
import PrivacyHint from '../privacy/PrivacyHint';

type A = Record<string, any>;
const STATUS_UI: Record<string, { label: string; tone: ChipTone; icon: ReactNode; tile: string }> = {
  'Menunggu Review': { label: 'Menunggu tinjauan', tone: 'amanah', icon: <Clock size={18} aria-hidden="true" />, tile: 'bg-amanah-tint text-amanah-ink' },
  'Masuk Rencana Event': { label: 'Masuk rencana acara', tone: 'gold', icon: <CalendarCheck size={18} aria-hidden="true" />, tile: 'bg-harmonis-tint text-harmonis-ink' },
  'Sudah Direalisasikan': { label: 'Sudah direalisasikan', tone: 'success', icon: <CheckCircle2 size={18} aria-hidden="true" />, tile: 'bg-kolaboratif-tint text-kolaboratif-ink' }
};
const categoryLabel = (value: string) => ASPIRASI_CATEGORIES.find((c) => c.value === value)?.label || value || 'Usulan budaya';
const labelClass = 'mb-2 block text-[0.9rem] font-bold text-ink';

function StatusTiles({ a }: { a: A }) {
  const { aspirasiStatusFilter, changeStatus, statusCounts } = a;
  return (
    <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label="Saring menurut status">
      {ASPIRASI_STATUSES.map((s) => {
        const ui = STATUS_UI[s];
        const active = aspirasiStatusFilter === s;
        return (
          <button key={s} type="button" aria-pressed={active} onClick={() => changeStatus(active ? 'all' : s)}
            className={cn('flex cursor-pointer items-center gap-3 rounded-[20px] border bg-surface p-4 text-left [font:inherit] text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy',
              active ? 'border-line-strong shadow-[inset_0_0_0_1px_var(--border-card-hover)]' : 'border-line hover:border-line-strong')}>
            <span className={cn('grid size-11 shrink-0 place-items-center rounded-2xl', ui.tile)}>{ui.icon}</span>
            <span>
              <span className="block text-[1.6rem] font-extrabold leading-none tabular-nums">{statusCounts[s] || 0}</span>
              <span className="mt-1 block text-[0.86rem] font-semibold text-muted">{ui.label}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function IdeaForm({ a }: { a: A }) {
  const { clearError, handleOpenConfirmAspirasi, ideaCategory, ideaDesc, ideaErrors, ideaSender, ideaSuccess, ideaTitle, isSubmittingAspirasi, lastWasPrivate, setIdeaCategory, setIdeaDesc, setIdeaSender, setIdeaTitle } = a;
  const isPrivate = ideaCategory === PRIVATE_ASPIRASI_CATEGORY;
  return (
    <Card as="section" padding="lg" aria-labelledby="idea-form-title" className="lg:sticky lg:top-24">
      <Eyebrow>Kotak ide</Eyebrow>
      <h2 id="idea-form-title" className="m-0 mt-1 text-[1.35rem] font-extrabold text-ink">Sampaikan usulanmu</h2>
      <p className="m-0 mt-1 text-[0.92rem] leading-relaxed text-muted">Ide kegiatan, fasilitas kerja, atau program wellbeing. Pantau tindak lanjutnya di papan sebelah.</p>
      {ideaSuccess && (
        <Notice tone="success" className="mt-4">
          {lastWasPrivate
            ? 'Permintaan data pribadi terkirim. Hanya pengurus yang membacanya; kami tanggapi paling lambat 3 × 24 jam.'
            : 'Terima kasih! Usulanmu sudah tampil di papan dengan status menunggu tinjauan.'}
        </Notice>
      )}
      <form onSubmit={handleOpenConfirmAspirasi} noValidate className="mt-5 flex flex-col gap-4">
        <div>
          {isPrivate
            ? <label htmlFor="idea-sender" className={labelClass}>Nama & NIP / ID pendaftaran <span className="text-loyal-ink" aria-hidden="true">*</span></label>
            : <label htmlFor="idea-sender" className={labelClass}>Nama / departemen <span className="font-semibold text-muted">(opsional)</span></label>}
          <input id="idea-sender" type="text" maxLength={120} required={isPrivate}
            placeholder={isPrivate ? 'Mis. Nama Lengkap · NIP 1234567' : 'Kosongkan agar tampil sebagai Anonim'} value={ideaSender}
            aria-invalid={Boolean(ideaErrors.ideaSender) || undefined} aria-describedby={ideaErrors.ideaSender ? 'idea-sender-err' : undefined}
            onChange={(e) => { setIdeaSender(e.target.value); clearError('ideaSender'); }} className={fieldClass(Boolean(ideaErrors.ideaSender))} />
          {ideaErrors.ideaSender && <p id="idea-sender-err" className="m-0 mt-1.5 text-[0.84rem] font-semibold text-loyal-ink">{ideaErrors.ideaSender}</p>}
        </div>
        <div>
          <label htmlFor="idea-category" className={labelClass}>Kategori</label>
          <select id="idea-category" value={ideaCategory} onChange={(e) => setIdeaCategory(e.target.value)} className={fieldClass(false, 'cursor-pointer')}>
            {ASPIRASI_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          {isPrivate && (
            <Notice tone="info" className="mt-2">
              Permintaan akses, perbaikan, atau penghapusan data pribadi (UU PDP) hanya dibaca pengurus dan tidak tampil di papan publik.
              Lihat <a href="/#privasi" className="font-bold text-navy-ink underline">Pemberitahuan privasi</a>.
            </Notice>
          )}
        </div>
        <div>
          <label htmlFor="idea-title" className={labelClass}>Judul usulan <span className="text-loyal-ink" aria-hidden="true">*</span></label>
          <input id="idea-title" type="text" maxLength={200} placeholder="Mis. Coffee talk bersama Group Head" value={ideaTitle} required
            aria-invalid={Boolean(ideaErrors.ideaTitle) || undefined} aria-describedby={ideaErrors.ideaTitle ? 'idea-title-err' : undefined}
            onChange={(e) => { setIdeaTitle(e.target.value); clearError('ideaTitle'); }} className={fieldClass(Boolean(ideaErrors.ideaTitle))} />
          {ideaErrors.ideaTitle && <p id="idea-title-err" className="m-0 mt-1.5 text-[0.84rem] font-semibold text-loyal-ink">{ideaErrors.ideaTitle}</p>}
        </div>
        <div>
          <label htmlFor="idea-desc" className={labelClass}>Deskripsi & dampak <span className="text-loyal-ink" aria-hidden="true">*</span></label>
          <textarea id="idea-desc" rows={5} maxLength={3000} placeholder="Jelaskan idenya dan kenapa bermanfaat bagi insan IT APD" value={ideaDesc} required
            aria-invalid={Boolean(ideaErrors.ideaDesc) || undefined} aria-describedby={ideaErrors.ideaDesc ? 'idea-desc-err' : 'idea-desc-hint'}
            onChange={(e) => { setIdeaDesc(e.target.value); clearError('ideaDesc'); }} className={fieldClass(Boolean(ideaErrors.ideaDesc), 'resize-y leading-relaxed')} />
          {ideaErrors.ideaDesc
            ? <p id="idea-desc-err" className="m-0 mt-1.5 text-[0.84rem] font-semibold text-loyal-ink">{ideaErrors.ideaDesc}</p>
            : <p id="idea-desc-hint" className="m-0 mt-1.5 text-[0.82rem] text-muted">Minimal 15 karakter.</p>}
        </div>
        {!isPrivate && <p className="m-0 text-[0.84rem] text-muted">Identitas boleh dikosongkan; usulan akan tertulis "Anonim".</p>}
        <PrivacyHint />
        <Button type="submit" variant="gold" size="lg" className="w-full" loading={isSubmittingAspirasi} icon={<Send size={17} aria-hidden="true" />}>Kirim usulan</Button>
      </form>
    </Card>
  );
}

function Board({ a }: { a: A }) {
  const { aspirasiCategoryFilter, aspirasiSearchQuery, aspirasiStatusFilter, changeCategory, changeSearch, changeStatus, filteredAspirasi, paginatedAspirasi, publicAspirasi, resetFilters, safeAspirasiPage, setAspirasiPage, totalAspirasiPages } = a;
  return (
    <section aria-labelledby="board-title" className="flex min-w-0 flex-col gap-4">
      <div>
        <h2 id="board-title" className="m-0 text-[1.35rem] font-extrabold text-ink">Papan tindak lanjut ({filteredAspirasi.length} dari {publicAspirasi.length})</h2>
        <p className="m-0 mt-1 text-[0.92rem] text-muted">Status realisasi setiap usulan dan tanggapan resmi pengurus.</p>
      </div>
      <Card padding="sm" className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <label htmlFor="board-search" className="sr-only">Cari usulan</label>
            <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-dim" aria-hidden="true" />
            <input id="board-search" type="search" placeholder="Cari judul, isi, atau pengusul" value={aspirasiSearchQuery} onChange={(e) => changeSearch(e.target.value)} className={fieldClass(false, 'pl-10')} />
          </div>
          <div className="sm:w-60">
            <label htmlFor="board-category" className="sr-only">Kategori</label>
            <select id="board-category" value={aspirasiCategoryFilter} onChange={(e) => changeCategory(e.target.value)} className={fieldClass(false, 'cursor-pointer font-semibold')}>
              <option value="all">Semua kategori</option>
              {PUBLIC_ASPIRASI_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </div>
        </div>
        <Segmented label="Status usulan" className="self-start" options={[
          { key: 'all', label: 'Semua status', active: aspirasiStatusFilter === 'all', onClick: () => changeStatus('all') },
          ...ASPIRASI_STATUSES.map((s) => ({ key: s, label: STATUS_UI[s].label, active: aspirasiStatusFilter === s, onClick: () => changeStatus(s) }))
        ]} />
      </Card>

      {filteredAspirasi.length === 0 ? (
        <EmptyState icon={<Lightbulb size={22} aria-hidden="true" />} title={publicAspirasi.length === 0 ? 'Belum ada usulan' : 'Tidak ada yang cocok'}
          action={publicAspirasi.length > 0 ? <Button variant="secondary" onClick={resetFilters}>Hapus filter</Button> : undefined}>
          {publicAspirasi.length === 0 ? 'Jadilah yang pertama mengusulkan ide positif untuk insan IT APD.' : 'Tidak ada usulan yang cocok dengan pencarian atau filter.'}
        </EmptyState>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {paginatedAspirasi.map((asp: A) => {
            const ui = STATUS_UI[normalizeAspirasiStatus(asp.status)] || STATUS_UI['Menunggu Review'];
            return (
              <li key={asp.id}>
                <article className="flex flex-col gap-3 rounded-[20px] border border-line bg-surface p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Chip tone="neutral">{categoryLabel(asp.category)}</Chip>
                      <span className="text-[0.84rem] text-muted"><strong className="text-ink">{asp.sender || 'Anonim'}</strong> · {formatWibTimestamp(asp.createdAt || asp.submittedAt).exact || asp.submittedAt}</span>
                    </div>
                    <Chip tone={ui.tone}>{ui.label}</Chip>
                  </div>
                  <h3 className="m-0 text-[1.08rem] font-extrabold leading-snug text-ink">{asp.title}</h3>
                  <p className="m-0 whitespace-pre-line break-words text-[0.94rem] leading-relaxed text-muted">{asp.description}</p>
                  {asp.adminReply && (
                    <div className="rounded-xl border-l-4 border-l-kolaboratif bg-subtle px-4 py-3">
                      <p className="m-0 flex items-center gap-1.5 text-[0.78rem] font-bold uppercase tracking-[0.06em] text-kolaboratif-ink">
                        <MessageCircleReply size={14} aria-hidden="true" /> Tanggapan pengurus
                      </p>
                      <p className="m-0 mt-1 whitespace-pre-line text-[0.92rem] leading-relaxed text-ink">{asp.adminReply}</p>
                    </div>
                  )}
                </article>
              </li>
            );
          })}
        </ul>
      )}
      <Pagination page={safeAspirasiPage} total={totalAspirasiPages} count={filteredAspirasi.length} perPage={ASPIRASI_PER_PAGE} noun="usulan" label="Halaman usulan" onChange={setAspirasiPage} />
    </section>
  );
}

export default function AspirasiPage(props: Record<string, any>) {
  const a = useAspirasi(props as any) as A;
  const { confirmAspirasiOpen, handleFinalSubmitAspirasi, ideaCategory, ideaDesc, ideaSender, ideaTitle, isSubmittingAspirasi, setConfirmAspirasiOpen } = a;
  return (
    <div className="flex flex-col gap-8 pb-20 pt-8">
      <Container className="flex flex-col gap-3">
        <SectionHeader as="h1" eyebrow="Suara insan IT APD" title="Aspirasi & ide budaya" />
        <p className="m-0 max-w-[64ch] text-[1rem] leading-relaxed text-muted">
          Usulkan kegiatan, fasilitas, atau program untuk Culture Network Team, lalu pantau statusnya secara terbuka sampai direalisasikan.
        </p>
      </Container>
      <PulseCard departments={props.departments} />
      <Container><StatusTiles a={a} /></Container>
      <Container className="grid items-start gap-6 lg:grid-cols-[400px_minmax(0,1fr)]">
        <IdeaForm a={a} />
        <Board a={a} />
      </Container>
      <Dialog open={Boolean(confirmAspirasiOpen)} onClose={() => setConfirmAspirasiOpen(false)} eyebrow="Konfirmasi" title="Kirim usulan ini?"
        description="Usulan langsung tampil di papan dengan status menunggu tinjauan."
        footer={<>
          <Button variant="secondary" onClick={() => setConfirmAspirasiOpen(false)}>Periksa lagi</Button>
          <Button variant="gold" loading={isSubmittingAspirasi} onClick={handleFinalSubmitAspirasi} icon={<Send size={16} aria-hidden="true" />}>{isSubmittingAspirasi ? 'Mengirim…' : 'Ya, kirim'}</Button>
        </>}>
        <dl className="m-0 flex flex-col gap-3 rounded-2xl border border-line bg-subtle p-4">
          <div><dt className="text-[0.82rem] font-semibold text-muted">Pengusul</dt><dd className="m-0 font-bold text-ink">{ideaSender.trim() || 'Anonim'}</dd></div>
          <div><dt className="text-[0.82rem] font-semibold text-muted">Kategori</dt><dd className="m-0 font-bold text-ink">{categoryLabel(ideaCategory)}</dd></div>
          <div><dt className="text-[0.82rem] font-semibold text-muted">Judul</dt><dd className="m-0 font-bold text-ink">{ideaTitle}</dd></div>
          <div><dt className="text-[0.82rem] font-semibold text-muted">Deskripsi</dt><dd className="m-0 whitespace-pre-line break-words text-ink">{ideaDesc}</dd></div>
        </dl>
      </Dialog>
    </div>
  );
}
