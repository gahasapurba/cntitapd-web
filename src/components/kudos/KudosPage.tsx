import { CheckCircle2, Clock, Download, Heart, MessageSquareHeart, Search, Send, Share2, Trophy } from 'lucide-react';
import { formatWibTimestamp } from '../../utils/dateUtils';
import { AKHLAK_VALUES } from '../../utils/akhlak';
import {
  ACCENT_BG, ACCENT_BORDER, Button, Card, Chip, Container, Dialog, EmptyState, Eyebrow, Notice, Pagination, SectionHeader, akhlakTone, cn,
  fieldClass, type DivisionAccent
} from '../../ui';
import { KUDOS_PER_PAGE, useKudos } from './useKudos';
import PrivacyHint from '../privacy/PrivacyHint';

type K = Record<string, any>;
const valueKey = (v: string) => akhlakTone(v) as DivisionAccent;

// Selected style per AKHLAK value for the value picker (class names spelled out for Tailwind)
const PICKED: Record<DivisionAccent, string> = {
  amanah: 'border-amanah bg-amanah-tint text-amanah-ink', kompeten: 'border-kompeten bg-kompeten-tint text-kompeten-ink',
  harmonis: 'border-harmonis bg-harmonis-tint text-harmonis-ink', loyal: 'border-loyal bg-loyal-tint text-loyal-ink',
  adaptif: 'border-adaptif bg-adaptif-tint text-adaptif-ink', kolaboratif: 'border-kolaboratif bg-kolaboratif-tint text-kolaboratif-ink'
};
const labelClass = 'mb-2 block text-[0.9rem] font-bold text-ink';

function FieldError({ id, text }: { id: string; text?: string | null }) {
  if (!text) return null;
  return <p id={id} className="m-0 mt-1.5 text-[0.84rem] font-semibold text-loyal-ink">{text}</p>;
}

/** AKHLAK Champion of the current month (most kudos received in WIB month) plus earlier months. */
function MonthlyChampion({ monthly, onShow }: { monthly: K; onShow: (name: string) => void }) {
  const { current, history } = monthly;
  const c = current.champion;
  return (
    <section aria-labelledby="kudos-monthly" className="flex flex-col gap-3 lg:col-span-2">
      <div className="relative overflow-hidden rounded-[20px] bg-hero p-5 text-hero-ink sm:p-6">
        <span aria-hidden="true" className="absolute inset-x-0 top-0 flex h-1.5">
          {['bg-amanah', 'bg-kompeten', 'bg-harmonis', 'bg-loyal', 'bg-adaptif', 'bg-kolaboratif'].map((b) => <span key={b} className={cn('flex-1', b)} />)}
        </span>
        <p className="m-0 text-[0.78rem] font-bold uppercase tracking-[0.08em] text-hero-muted">AKHLAK Champion · {current.label}</p>
        <h2 id="kudos-monthly" className="sr-only">AKHLAK Champion {current.label}</h2>
        {c ? (
          <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="m-0 flex items-center gap-2 text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold leading-tight">
                <Trophy size={26} className="shrink-0 text-gold" aria-hidden="true" /><span className="truncate">{c.name}</span>
              </p>
              <p className="m-0 mt-1 text-[0.92rem] text-hero-muted">
                {c.count} dari {current.total} kudos bulan ini · paling sering dikenal karena nilai <strong className="text-hero-ink">{c.topCategory}</strong>
              </p>
            </div>
            <Button size="sm" variant="onHero" onClick={() => onShow(c.name)}>Lihat kudos untuk {c.name}</Button>
          </div>
        ) : (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 text-[1.05rem] font-bold">Belum ada kudos bulan ini. Jadilah yang pertama memberi apresiasi.</p>
            <Button size="sm" variant="gold" icon={<Send size={15} aria-hidden="true" />} onClick={() => {
              document.getElementById('kudos-form-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              setTimeout(() => document.getElementById('kudos-sender')?.focus({ preventScroll: true }), 400);
            }}>Kirim kudos</Button>
          </div>
        )}
      </div>
      {history.length > 0 && (
        <div>
          <h3 className="m-0 text-[0.95rem] font-extrabold text-ink">Champion bulan sebelumnya</h3>
          <ul className="m-0 mt-2 flex list-none flex-wrap gap-2 p-0">
            {history.map((h: K) => (
              <li key={h.key}>
                <button type="button" onClick={() => onShow(h.champion.name)}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface px-3 text-left text-[0.86rem] [font:inherit] text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy">
                  <span className="text-muted">{h.label}</span><strong>{h.champion.name}</strong><span className="text-muted">({h.champion.count} kudos)</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function Insights({ k }: { k: K }) {
  const { categoryFilter, categoryStats, changeCategory, changeSearch, kudosList, monthly, topChampions, totalApresiasi } = k;
  if (kudosList.length === 0) return null;
  const showFor = (name: string) => {
    changeSearch(name);
    requestAnimationFrame(() => document.getElementById('kudos-wall')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  return (
    <Card padding="lg" className="grid gap-6 lg:grid-cols-2">
      <MonthlyChampion monthly={monthly} onShow={showFor} />
      <section aria-labelledby="kudos-champions">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="kudos-champions" className="m-0 flex items-center gap-2 text-[1.15rem] font-extrabold text-ink">
            <Trophy size={18} className="text-gold-ink" aria-hidden="true" /> Juara sepanjang masa
          </h2>
          <Chip tone="neutral">{kudosList.length} kudos · {totalApresiasi} apresiasi</Chip>
        </div>
        <ol className="m-0 mt-4 flex list-none flex-col gap-2 p-0">
          {topChampions.map((c: K, i: number) => (
            <li key={c.name}>
              <button type="button" onClick={() => showFor(c.name)} title={`Lihat semua kudos untuk ${c.name}`}
                className="flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left [font:inherit] text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy">
                <span className={cn('grid size-9 shrink-0 place-items-center rounded-full text-[0.95rem] font-extrabold', i === 0 ? 'bg-gold text-gold-on' : 'bg-pill text-pill-ink')}>{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-extrabold">{c.name}</span>
                  <span className="block text-[0.82rem] text-muted">{c.count} kudos · nilai {c.topCategory}</span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-[0.86rem] font-bold text-loyal-ink">
                  <Heart size={14} fill="currentColor" aria-hidden="true" />{c.totalLikes}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="kudos-values">
        <h2 id="kudos-values" className="m-0 text-[1.15rem] font-extrabold text-ink">Sebaran nilai AKHLAK</h2>
        <p className="m-0 mt-1 text-[0.86rem] text-muted">Pilih satu nilai untuk menyaring dinding kudos.</p>
        <ul className="m-0 mt-3 flex list-none flex-col gap-1.5 p-0">
          {AKHLAK_VALUES.map(({ value }) => {
            const count = categoryStats[value] || 0;
            const pct = kudosList.length ? Math.round((count / kudosList.length) * 100) : 0;
            const active = categoryFilter === value;
            return (
              <li key={value}>
                <button type="button" aria-pressed={active} onClick={() => changeCategory(active ? 'all' : value)}
                  className={cn('grid w-full cursor-pointer grid-cols-[6.5rem_minmax(0,1fr)_4.5rem] items-center gap-3 rounded-xl border px-3 py-2 text-left [font:inherit] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy',
                    active ? 'border-line-strong bg-subtle' : 'border-transparent bg-transparent hover:bg-subtle')}>
                  <span className="text-[0.88rem] font-bold text-ink">{value}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
                    <span className={cn('block h-full rounded-full', ACCENT_BG[valueKey(value)])} style={{ width: `${Math.max(pct, count ? 4 : 0)}%` }} />
                  </span>
                  <span className="text-right text-[0.84rem] tabular-nums text-muted">{count} · {pct}%</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </Card>
  );
}

function KudosForm({ k }: { k: K }) {
  const { category, clearError, handleOpenConfirm, isSuccess, successPending, kudosErrors, message, recipient, sender, setCategory, setMessage, setRecipient, setSender } = k;
  return (
    <Card as="section" padding="lg" aria-labelledby="kudos-form-title" className="lg:sticky lg:top-24">
      <Eyebrow>Kirim kudos</Eyebrow>
      <h2 id="kudos-form-title" className="m-0 mt-1 text-[1.35rem] font-extrabold text-ink">Apresiasi rekan kerjamu</h2>
      <p className="m-0 mt-1 text-[0.92rem] leading-relaxed text-muted">Ucapan tulus bisa mencerahkan hari rekan kerja dan menyalakan semangat tim.</p>
      {isSuccess && <Notice tone="success" className="mt-4">{successPending
        ? 'Kudos terkirim. Kudos akan tampil di dinding apresiasi setelah ditinjau pengurus.'
        : 'Kudos terkirim dan sudah tampil di dinding apresiasi.'}</Notice>}
      <form onSubmit={handleOpenConfirm} noValidate className="mt-5 flex flex-col gap-4">
        <div>
          <label htmlFor="kudos-sender" className={labelClass}>Dari <span className="text-loyal-ink" aria-hidden="true">*</span></label>
          <input id="kudos-sender" type="text" maxLength={120} placeholder="Nama / departemen, mis. Dimas (Wealth)" value={sender}
            aria-invalid={Boolean(kudosErrors.sender) || undefined} aria-describedby={kudosErrors.sender ? 'kudos-sender-err' : undefined} required
            onChange={(e) => { setSender(e.target.value); clearError('sender'); }} className={fieldClass(Boolean(kudosErrors.sender))} />
          <FieldError id="kudos-sender-err" text={kudosErrors.sender} />
        </div>
        <div>
          <label htmlFor="kudos-recipient" className={labelClass}>Untuk <span className="text-loyal-ink" aria-hidden="true">*</span></label>
          <input id="kudos-recipient" type="text" maxLength={120} placeholder="Nama rekan atau tim, mis. Tim Backend Core" value={recipient}
            aria-invalid={Boolean(kudosErrors.recipient) || undefined} aria-describedby={kudosErrors.recipient ? 'kudos-recipient-err' : undefined} required
            onChange={(e) => { setRecipient(e.target.value); clearError('recipient'); }} className={fieldClass(Boolean(kudosErrors.recipient))} />
          <FieldError id="kudos-recipient-err" text={kudosErrors.recipient} />
        </div>
        <fieldset className="m-0 border-0 p-0">
          <legend className={cn(labelClass, 'p-0')}>Nilai AKHLAK</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {AKHLAK_VALUES.map((v) => {
              const picked = category === v.value;
              return (
                <label key={v.value} title={v.description}
                  className={cn('flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-2 text-center text-[0.86rem] font-bold has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-navy',
                    picked ? PICKED[valueKey(v.value)] : 'border-field-line bg-field text-muted hover:text-ink')}>
                  <input type="radio" name="kudos-value" value={v.value} checked={picked} onChange={() => setCategory(v.value)} className="sr-only" />
                  {v.value}
                </label>
              );
            })}
          </div>
          <p className="m-0 mt-2 text-[0.82rem] text-muted">{AKHLAK_VALUES.find((v) => v.value === category)?.description}</p>
        </fieldset>
        <div>
          <label htmlFor="kudos-message" className={labelClass}>Pesan <span className="text-loyal-ink" aria-hidden="true">*</span></label>
          <textarea id="kudos-message" rows={4} maxLength={1000} placeholder="Tuliskan terima kasih atau apresiasi terbaikmu" value={message}
            aria-invalid={Boolean(kudosErrors.message) || undefined} aria-describedby={kudosErrors.message ? 'kudos-message-err' : undefined} required
            onChange={(e) => { setMessage(e.target.value); clearError('message'); }} className={fieldClass(Boolean(kudosErrors.message), 'resize-y leading-relaxed')} />
          <FieldError id="kudos-message-err" text={kudosErrors.message} />
        </div>
        <PrivacyHint>Kudos yang tayang tampil publik beserta nama pengirim dan penerima. Selengkapnya di</PrivacyHint>
        <Button type="submit" variant="gold" size="lg" className="w-full" icon={<Send size={17} aria-hidden="true" />}>Kirim kudos</Button>
      </form>
    </Card>
  );
}

function KudosCard({ item, k }: { item: K; k: K }) {
  const { downloadingKudosId, handleDownloadKudosCard, handleToggleLike, likedMap, likingKudosId } = k;
  const liked = Boolean(likedMap[item.id]);
  const likes = item.likes || 1;
  return (
    <article className={cn('flex flex-col gap-3 rounded-[20px] border border-line border-t-[5px] bg-surface p-5', ACCENT_BORDER[valueKey(item.category)] || 'border-t-line')}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="m-0 min-w-0 text-[0.92rem] leading-snug text-muted">
          <strong className="text-ink">{item.sender}</strong> untuk <strong className="text-ink">{item.recipient}</strong>
        </p>
        <Chip tone={akhlakTone(item.category)}>{item.category}</Chip>
      </div>
      <blockquote className="m-0 whitespace-pre-line break-words text-[0.98rem] italic leading-relaxed text-ink">"{item.message}"</blockquote>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <span className="inline-flex items-center gap-1.5 text-[0.82rem] text-muted">
          <Clock size={13} aria-hidden="true" />{formatWibTimestamp(item.createdAt || item.created_at || item.exactTimestamp).full}
        </span>
        <span className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="ghost" loading={downloadingKudosId === item.id} onClick={() => handleDownloadKudosCard(item)}
            icon={<Download size={14} aria-hidden="true" />} title="Unduh atau bagikan kartu kudos (PNG)">
            {downloadingKudosId === item.id ? 'Menyiapkan…' : 'Kartu'}
          </Button>
          <Button size="sm" variant={liked ? 'secondary' : 'ghost'} aria-pressed={liked} disabled={likingKudosId === item.id}
            onClick={() => handleToggleLike(item)}
            icon={<Heart size={14} className={liked ? 'text-loyal-ink' : undefined} fill={liked ? 'currentColor' : 'none'} aria-hidden="true" />}>
            <span className="sr-only">Apresiasi: </span>{likes}
          </Button>
        </span>
      </div>
    </article>
  );
}

function Wall({ k }: { k: K }) {
  const { categoryFilter, changeCategory, changeSearch, filteredKudos, kudosList, likeError, paginatedKudos, safeKudosPage, searchQuery, setKudosPage, setLikeError, totalKudosPages } = k;
  return (
    <section id="kudos-wall" aria-labelledby="kudos-wall-title" className="flex min-w-0 scroll-mt-24 flex-col gap-4">
      <h2 id="kudos-wall-title" className="m-0 text-[1.35rem] font-extrabold text-ink">Dinding apresiasi ({filteredKudos.length})</h2>
      <Card padding="sm" className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <label htmlFor="kudos-search" className="sr-only">Cari kudos</label>
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-dim" aria-hidden="true" />
          <input id="kudos-search" type="search" placeholder="Cari pengirim, penerima, atau isi pesan" value={searchQuery} onChange={(e) => changeSearch(e.target.value)}
            className={fieldClass(false, 'pl-10')} />
        </div>
        <div className="sm:w-52">
          <label htmlFor="kudos-filter" className="sr-only">Nilai AKHLAK</label>
          <select id="kudos-filter" value={categoryFilter} onChange={(e) => changeCategory(e.target.value)} className={fieldClass(false, 'cursor-pointer font-semibold')}>
            <option value="all">Semua nilai ({kudosList.length})</option>
            {AKHLAK_VALUES.map((v) => <option key={v.value} value={v.value}>{v.value}</option>)}
          </select>
        </div>
      </Card>
      {likeError && (
        <div role="alert" className="flex items-start justify-between gap-3">
          <Notice tone="danger" className="flex-1">{likeError}</Notice>
          <Button size="sm" variant="ghost" onClick={() => setLikeError('')}>Tutup</Button>
        </div>
      )}
      {kudosList.length === 0 ? (
        <EmptyState icon={<MessageSquareHeart size={22} aria-hidden="true" />} title="Belum ada kudos">Jadilah yang pertama mengapresiasi rekan kerjamu.</EmptyState>
      ) : filteredKudos.length === 0 ? (
        <EmptyState icon={<Search size={22} aria-hidden="true" />} title="Tidak ada yang cocok"
          action={<Button variant="secondary" onClick={() => { changeSearch(''); changeCategory('all'); }}>Hapus filter</Button>}>
          Tidak ada kudos yang cocok dengan pencarian atau nilai yang dipilih.
        </EmptyState>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">{paginatedKudos.map((item: K) => <KudosCard key={item.id} item={item} k={k} />)}</div>
      )}
      <Pagination page={safeKudosPage} total={totalKudosPages} count={filteredKudos.length} perPage={KUDOS_PER_PAGE} noun="kudos" label="Halaman kudos" onChange={setKudosPage} />
    </section>
  );
}

export default function KudosPage(props: Record<string, any>) {
  const k = useKudos(props as any) as K;
  const { category, confirmModalOpen, downloadPreviewCard, handleFinalSubmitKudos, isSubmittingKudos, message, previewCardModal, recipient, sender, setConfirmModalOpen, setPreviewCardModal, sharePreviewCard } = k;
  const canShare = typeof navigator !== 'undefined' && Boolean(navigator.share) && Boolean(previewCardModal?.blob);

  return (
    <div className="flex flex-col gap-8 pb-20 pt-8">
      <Container className="flex flex-col gap-3">
        <SectionHeader as="h1" eyebrow="Apresiasi AKHLAK" title="Kudos untuk rekan kerja" />
        <p className="m-0 max-w-[64ch] text-[1rem] leading-relaxed text-muted">
          Ucapkan terima kasih kepada rekan atau tim yang menghidupkan nilai AKHLAK. Setiap kudos tampil di dinding apresiasi dan bisa dibagikan sebagai kartu.
        </p>
      </Container>
      <Container><Insights k={k} /></Container>
      <Container className="grid items-start gap-6 lg:grid-cols-[400px_minmax(0,1fr)]">
        <KudosForm k={k} />
        <Wall k={k} />
      </Container>

      <Dialog open={Boolean(confirmModalOpen)} onClose={() => setConfirmModalOpen(false)} eyebrow="Konfirmasi" title="Kirim kudos ini?"
        description={props.moderationPre ? 'Kudos akan tampil di dinding apresiasi setelah ditinjau pengurus.' : 'Kudos langsung tampil di dinding apresiasi.'}
        footer={<>
          <Button variant="secondary" onClick={() => setConfirmModalOpen(false)}>Periksa lagi</Button>
          <Button variant="gold" loading={isSubmittingKudos} onClick={handleFinalSubmitKudos} icon={<Send size={16} aria-hidden="true" />}>{isSubmittingKudos ? 'Mengirim…' : 'Ya, kirim'}</Button>
        </>}>
        <dl className="m-0 flex flex-col gap-3 rounded-2xl border border-line bg-subtle p-4">
          <div><dt className="text-[0.82rem] font-semibold text-muted">Dari</dt><dd className="m-0 font-bold text-ink">{sender}</dd></div>
          <div><dt className="text-[0.82rem] font-semibold text-muted">Untuk</dt><dd className="m-0 font-bold text-ink">{recipient}</dd></div>
          <div><dt className="text-[0.82rem] font-semibold text-muted">Nilai</dt><dd className="m-0 mt-1"><Chip tone={akhlakTone(category)}>{category}</Chip></dd></div>
          <div><dt className="text-[0.82rem] font-semibold text-muted">Pesan</dt><dd className="m-0 whitespace-pre-line break-words italic text-ink">"{message}"</dd></div>
        </dl>
      </Dialog>

      <Dialog open={Boolean(previewCardModal)} onClose={() => setPreviewCardModal(null)} size="sm" eyebrow="Kartu kudos" title="Simpan atau bagikan kartu"
        footer={<>
          <Button variant="secondary" onClick={() => setPreviewCardModal(null)}>Tutup</Button>
          {canShare && <Button variant="secondary" onClick={sharePreviewCard} icon={<Share2 size={16} aria-hidden="true" />}>Bagikan</Button>}
          <Button variant="gold" onClick={downloadPreviewCard} icon={<Download size={16} aria-hidden="true" />}>Unduh PNG</Button>
        </>}>
        {previewCardModal && (
          <div className="flex flex-col gap-3">
            <img src={previewCardModal.dataUrl} alt={`Kartu kudos untuk ${previewCardModal.kudosItem?.recipient}`} className="w-full rounded-xl border border-line" />
            <p className="m-0 flex items-start gap-2 rounded-xl bg-subtle px-4 py-3 text-[0.86rem] leading-relaxed text-muted">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-kolaboratif-ink" aria-hidden="true" />
              Di ponsel: tekan dan tahan gambar, lalu pilih Simpan ke Foto, atau kirim langsung ke WhatsApp/Teams.
            </p>
          </div>
        )}
      </Dialog>
    </div>
  );
}
