import { ArrowDown, ArrowUp, Edit2, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { moveFaq, orderFaqs } from '../faq/faqOrder';
import { formatLastUpdatedWib, formatWibTimestamp } from '../../utils/dateUtils';
import { Button, Pagination } from '../../ui';
import { useAdminPortal } from '../AdminPortalContext';
import { AdminEmpty, AdminField, AdminFormBox, AdminList, AdminListHeader, AdminPanel, AdminRow, AdminSearch, AdminSelect, RowAction, StatusChip, fieldProps } from '../AdminUi';

const FAQ_CATEGORIES = ['Umum', 'Kegiatan & Event', 'Operasional & Sekben', 'Pendaftaran & Oprec', 'Aspirasi & Usulan', 'Tentang CNT'];
const PER_PAGE = 10;

export default function FaqsTab() {
  const {
    activeTab, adminFaqPage, clearFieldError, faqAnswer, faqCategory, faqCatFilter, faqQuestion, faqSearchQuery, faqs, formErrors, handleCreateFaq,
    onUpdateFaq, setAdminFaqPage, setDeleteConfirm, setEditingItem, setFaqAnswer, setFaqCategory, setFaqCatFilter, setFaqQuestion, setFaqSearchQuery
  } = useAdminPortal();
  if (activeTab !== 'faqs') return null;

  const ordered = orderFaqs(faqs as any[]);
  const filtered = ordered.filter((f: any) => {
    const q = faqSearchQuery.trim().toLowerCase();
    const matchesSearch = !q || (f.question || '').toLowerCase().includes(q) || (f.answer || '').toLowerCase().includes(q);
    return matchesSearch && (faqCatFilter === 'all' || f.category === faqCatFilter);
  });
  const totalPages = Math.ceil(filtered.length / PER_PAGE) || 1;
  const page = Math.min(Math.max(1, adminFaqPage), totalPages);
  const items = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const err = (k: string) => formErrors?.[k] || null;
  const move = (f: any, dir: -1 | 1) => moveFaq(ordered, filtered, f, dir).forEach((changed) => onUpdateFaq && onUpdateFaq(changed));

  return (
    <AdminPanel id="admin-faqs" title="Pertanyaan umum (FAQ)"
      description="Pertanyaan seputar kegiatan, operasional, aspirasi, dan pendaftaran. Pertanyaan dari pengunjung masuk sebagai draf dan tampil setelah dijawab. Urutan di daftar ini sama dengan urutan di halaman FAQ; pakai tombol panah untuk mengubahnya.">
      <AdminFormBox title="Tambah pertanyaan" onSubmit={handleCreateFaq}>
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <AdminField id="admin-faq-category" label="Kategori" required error={err('faqCategory')}>
            <select {...fieldProps('admin-faq-category', err('faqCategory'), 'cursor-pointer')} value={faqCategory}
              onChange={(e) => { setFaqCategory(e.target.value); clearFieldError('faqCategory'); }}>
              <option value="">Pilih kategori…</option>
              {FAQ_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </AdminField>
          <AdminField id="admin-faq-question" label="Pertanyaan" required error={err('faqQuestion')}>
            <input {...fieldProps('admin-faq-question', err('faqQuestion'))} type="text" value={faqQuestion}
              placeholder="Mis. Bagaimana cara mengusulkan komunitas olahraga baru?"
              onChange={(e) => { setFaqQuestion(e.target.value); clearFieldError('faqQuestion'); }} />
          </AdminField>
        </div>
        <AdminField id="admin-faq-answer" label="Jawaban" required error={err('faqAnswer')}>
          <textarea {...fieldProps('admin-faq-answer', err('faqAnswer'), 'resize-y leading-relaxed')} rows={3} value={faqAnswer}
            placeholder="Penjelasan yang jelas dan membantu insan IT APD"
            onChange={(e) => { setFaqAnswer(e.target.value); clearFieldError('faqAnswer'); }} />
        </AdminField>
        <Button type="submit" variant="gold" className="self-end" icon={<Plus size={16} aria-hidden="true" />}>Tambah pertanyaan</Button>
      </AdminFormBox>

      <div className="flex flex-col gap-4">
        <AdminListHeader title={`Daftar FAQ (${filtered.length} dari ${faqs.length})`}>
          <AdminSearch id="admin-faq-search" label="Cari FAQ" value={faqSearchQuery} placeholder="Cari pertanyaan atau jawaban"
            onChange={(v) => { setFaqSearchQuery(v); setAdminFaqPage(1); }} />
          <AdminSelect id="admin-faq-filter" label="Saring kategori" value={faqCatFilter} onChange={(v) => { setFaqCatFilter(v); setAdminFaqPage(1); }}>
            <option value="all">Semua kategori</option>
            {FAQ_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </AdminSelect>
        </AdminListHeader>
        {filtered.length === 0 ? <AdminEmpty>Tidak ada FAQ yang cocok dengan pencarian atau filter.</AdminEmpty> : (
          <AdminList label="Daftar FAQ">
            {items.map((f: any) => {
              const published = f.isPublished !== false;
              return (
                <AdminRow key={f.id} muted={!published} actions={<>
                  <RowAction onClick={() => move(f, -1)} disabled={filtered.indexOf(f) === 0} icon={<ArrowUp size={14} aria-hidden="true" />} label={`Naikkan urutan: ${f.question}`}>Naikkan</RowAction>
                  <RowAction onClick={() => move(f, 1)} disabled={filtered.indexOf(f) === filtered.length - 1} icon={<ArrowDown size={14} aria-hidden="true" />} label={`Turunkan urutan: ${f.question}`}>Turunkan</RowAction>
                  <RowAction onClick={() => onUpdateFaq && onUpdateFaq({ ...f, isPublished: !published })}
                    icon={published ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}>
                    {published ? 'Sembunyikan' : 'Tampilkan'}
                  </RowAction>
                  <RowAction onClick={() => setEditingItem({ type: 'faq', item: { ...f } })} icon={<Edit2 size={14} aria-hidden="true" />}>Edit</RowAction>
                  <RowAction danger onClick={() => setDeleteConfirm({ type: 'faq', id: f.id, name: f.question })} icon={<Trash2 size={14} aria-hidden="true" />}
                    label={`Hapus FAQ: ${f.question}`}>Hapus</RowAction>
                </>}>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusChip tone="navy">{f.category || 'Umum'}</StatusChip>
                    <StatusChip tone={published ? 'success' : 'gold'}>{published ? 'Tampil di publik' : 'Draf · menunggu jawaban'}</StatusChip>
                    {f.askedBy && f.askedBy !== 'Admin CNT' && (
                      <span className="text-[0.8rem] text-muted">
                        Ditanyakan oleh {f.askedBy}{(f.createdAt || f.submittedAt) ? ` · ${formatWibTimestamp(f.createdAt || f.submittedAt).exact || f.createdAt || f.submittedAt}` : ''}
                      </span>
                    )}
                  </div>
                  <h4 className="m-0 mt-2 text-[1rem] font-extrabold leading-snug text-ink">{f.question}</h4>
                  <p className="m-0 mt-1 whitespace-pre-line text-[0.9rem] leading-relaxed text-muted">{f.answer || <em>Belum ada jawaban.</em>}</p>
                  {f.updatedAt && <p className="m-0 mt-2 text-[0.78rem] text-dim">{formatLastUpdatedWib(f.updatedAt)}</p>}
                </AdminRow>
              );
            })}
          </AdminList>
        )}
        <Pagination page={page} total={totalPages} count={filtered.length} perPage={PER_PAGE} noun="FAQ" label="Halaman FAQ" onChange={setAdminFaqPage} />
      </div>
    </AdminPanel>
  );
}
