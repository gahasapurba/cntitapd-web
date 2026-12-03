import { useState } from 'react';
import confetti from 'canvas-confetti';

export const ASPIRASI_PER_PAGE = 6;

// Stored category value → label shown to visitors (values must stay as they are in the database)
export const ASPIRASI_CATEGORIES = [
  { value: 'Kegiatan & Event', label: 'Kegiatan & event budaya' },
  { value: 'Olahraga & Wellness', label: 'Olahraga, e-sports & wellness' },
  { value: 'Fasilitas & Ruang Kerja', label: 'Fasilitas & kenyamanan kerja' },
  { value: 'Sharing & Pengembangan', label: 'Tech sharing & pengembangan diri' },
  { value: 'Sosial & Kerohanian', label: 'Sosial, CSR & kerohanian' },
  { value: 'Permintaan Data Pribadi', label: 'Permintaan data pribadi (tidak tampil publik)' }
];
/**
 * Requests about one's personal data (UU PDP rights, see the privacy notice): always sent as private,
 * never shown on the public board, and the sender must say who they are so the data can be found.
 */
export const PRIVATE_ASPIRASI_CATEGORY = 'Permintaan Data Pribadi';
export const PUBLIC_ASPIRASI_CATEGORIES = ASPIRASI_CATEGORIES.filter((c) => c.value !== PRIVATE_ASPIRASI_CATEGORY);
export const isPrivateAspirasi = (a) => a?.category === PRIVATE_ASPIRASI_CATEGORY;

/** /?kategori=data-pribadi#aspirasi (link from the privacy notice) preselects the private category. */
function initialCategory() {
  if (typeof window === 'undefined') return 'Kegiatan & Event';
  const fromUrl = new URLSearchParams(window.location.search).get('kategori');
  return fromUrl === 'data-pribadi' ? PRIVATE_ASPIRASI_CATEGORY : 'Kegiatan & Event';
}
export const ASPIRASI_STATUSES = ['Menunggu Review', 'Masuk Rencana Event', 'Sudah Direalisasikan'];

/** Older rows used "Masuk Rencana Proker"; empty means not reviewed yet. */
export function normalizeAspirasiStatus(status) {
  if (status === 'Masuk Rencana Proker') return 'Masuk Rencana Event';
  return status || 'Menunggu Review';
}

/** State and handlers for the Aspirasi page (logic moved from KudosSection). */
export function useAspirasi({ aspirasiList = [], onAddAspirasi }) {
  const [ideaSender, setIdeaSender] = useState('');
  const [ideaTitle, setIdeaTitle] = useState('');
  const [ideaCategory, setIdeaCategory] = useState(initialCategory);
  const [lastWasPrivate, setLastWasPrivate] = useState(false);
  const [ideaDesc, setIdeaDesc] = useState('');
  const [ideaSuccess, setIdeaSuccess] = useState(false);
  const [ideaErrors, setIdeaErrors] = useState({});
  const [isSubmittingAspirasi, setIsSubmittingAspirasi] = useState(false);
  const [confirmAspirasiOpen, setConfirmAspirasiOpen] = useState(false);
  const [aspirasiSearchQuery, setAspirasiSearchQuery] = useState('');
  const [aspirasiCategoryFilter, setAspirasiCategoryFilter] = useState('all');
  const [aspirasiStatusFilter, setAspirasiStatusFilter] = useState('all');
  const [aspirasiPage, setAspirasiPage] = useState(1);

  const clearError = (key) => { if (ideaErrors[key]) setIdeaErrors(prev => ({ ...prev, [key]: null })); };
  const validateIdea = () => {
    const errs = {};
    if (ideaCategory === PRIVATE_ASPIRASI_CATEGORY && ideaSender.trim().length < 3) {
      errs.ideaSender = 'Tulis nama Anda serta NIP atau ID pendaftaran agar permintaan bisa diproses';
    }
    if (!ideaTitle.trim()) errs.ideaTitle = 'Judul ide atau usulan wajib diisi';
    if (!ideaDesc.trim() || ideaDesc.trim().length < 15) errs.ideaDesc = 'Jelaskan deskripsi usulan minimal 15 karakter';
    setIdeaErrors(errs);
    return Object.keys(errs).length === 0;
  };
  const handleOpenConfirmAspirasi = (e) => {
    e.preventDefault();
    if (!validateIdea()) return;
    setConfirmAspirasiOpen(true);
  };
  const handleFinalSubmitAspirasi = async () => {
    if (isSubmittingAspirasi) return;
    setIsSubmittingAspirasi(true);
    if (onAddAspirasi) {
      try {
        await onAddAspirasi({ title: ideaTitle.trim(), category: ideaCategory, description: ideaDesc.trim(), sender: ideaSender.trim(), isPublic: ideaCategory !== PRIVATE_ASPIRASI_CATEGORY });
      } catch (err) {
        console.error(err);
        setIsSubmittingAspirasi(false);
        setConfirmAspirasiOpen(false);
        setIdeaErrors({ ideaDesc: err.code ? err.message : 'Aspirasi gagal dikirim ke server. Silakan periksa koneksi lalu coba lagi.' });
        return;
      }
    }
    confetti({ particleCount: 60, spread: 60, origin: { y: 0.6 }, disableForReducedMotion: true });
    setLastWasPrivate(ideaCategory === PRIVATE_ASPIRASI_CATEGORY);
    setIdeaSuccess(true);
    setIdeaSender('');
    setIdeaTitle('');
    setIdeaDesc('');
    setIdeaErrors({});
    setConfirmAspirasiOpen(false);
    setTimeout(() => setIsSubmittingAspirasi(false), 600);
    setTimeout(() => setIdeaSuccess(false), 4000);
  };

  const publicAspirasi = (aspirasiList || []).filter(a => a.isPublic !== false && !isPrivateAspirasi(a));
  const statusCounts = Object.fromEntries(ASPIRASI_STATUSES.map(s => [s, publicAspirasi.filter(a => normalizeAspirasiStatus(a.status) === s).length]));
  const filteredAspirasi = publicAspirasi.filter(a => {
    const q = aspirasiSearchQuery.trim().toLowerCase();
    const matchesSearch = !q ||
      (a.title || '').toLowerCase().includes(q) ||
      (a.description || '').toLowerCase().includes(q) ||
      (a.sender || '').toLowerCase().includes(q) ||
      (a.category || '').toLowerCase().includes(q) ||
      (a.adminReply || '').toLowerCase().includes(q);
    const matchesCat = aspirasiCategoryFilter === 'all' || (a.category || 'Usulan Budaya') === aspirasiCategoryFilter;
    const matchesStatus = aspirasiStatusFilter === 'all' || normalizeAspirasiStatus(a.status) === aspirasiStatusFilter;
    return matchesSearch && matchesCat && matchesStatus;
  });

  const totalAspirasiPages = Math.ceil(filteredAspirasi.length / ASPIRASI_PER_PAGE) || 1;
  const safeAspirasiPage = Math.min(Math.max(1, aspirasiPage), totalAspirasiPages);
  const paginatedAspirasi = filteredAspirasi.slice((safeAspirasiPage - 1) * ASPIRASI_PER_PAGE, safeAspirasiPage * ASPIRASI_PER_PAGE);

  const changeSearch = (v) => { setAspirasiSearchQuery(v); setAspirasiPage(1); };
  const changeCategory = (v) => { setAspirasiCategoryFilter(v); setAspirasiPage(1); };
  const changeStatus = (v) => { setAspirasiStatusFilter(v); setAspirasiPage(1); };
  const resetFilters = () => { setAspirasiSearchQuery(''); setAspirasiCategoryFilter('all'); setAspirasiStatusFilter('all'); setAspirasiPage(1); };

  return {
    aspirasiCategoryFilter, aspirasiSearchQuery, aspirasiStatusFilter, changeCategory, changeSearch, changeStatus, clearError,
    confirmAspirasiOpen, filteredAspirasi, handleFinalSubmitAspirasi, handleOpenConfirmAspirasi, ideaCategory, ideaDesc, ideaErrors, lastWasPrivate,
    ideaSender, ideaSuccess, ideaTitle, isSubmittingAspirasi, paginatedAspirasi, publicAspirasi, resetFilters, safeAspirasiPage,
    setAspirasiPage, setConfirmAspirasiOpen, setIdeaCategory, setIdeaDesc, setIdeaSender, setIdeaTitle, statusCounts, totalAspirasiPages
  };
}
