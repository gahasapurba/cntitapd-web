import { useState } from 'react';
import confetti from 'canvas-confetti';
import { formatWibTimestamp } from '../../utils/dateUtils';
import { AKHLAK_VALUES, DEFAULT_AKHLAK_VALUE } from '../../utils/akhlak';

export const KUDOS_PER_PAGE = 6;

// AKHLAK colours for the downloadable card (hex: canvas cannot read CSS variables)
const CARD_VALUE_COLORS = {
  Amanah: '#2f6fd6', Kompeten: '#14a38b', Harmonis: '#f4b400', Loyal: '#e5484d', Adaptif: '#8b5cf6', Kolaboratif: '#22a55b'
};
const CARD_BAND = ['#2f6fd6', '#14a38b', '#f4b400', '#e5484d', '#8b5cf6', '#22a55b']; // = --akhlak-* tokens

/** Draws the shareable 1080×680 kudos card (navy, gold, AKHLAK band) and returns the canvas. */
function drawKudosCard(kudosItem) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 680;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const font = (weight, size) => `${weight} ${size}px "Plus Jakarta Sans", system-ui, sans-serif`;
  const value = kudosItem.category || DEFAULT_AKHLAK_VALUE;

  ctx.fillStyle = '#0a3e80';
  ctx.fillRect(0, 0, 1080, 680);
  ctx.fillStyle = '#0c4a97';
  ctx.beginPath();
  ctx.arc(980, 80, 260, 0, Math.PI * 2);
  ctx.fill();

  // AKHLAK band along the bottom
  CARD_BAND.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(i * 180, 664, 180, 16); });

  ctx.fillStyle = '#ffc83d';
  ctx.font = font(800, 20);
  ctx.fillText('CULTURE NETWORK TEAM · GROUP IT APPLICATION DELIVERY', 72, 92);

  // Value chip
  ctx.font = font(800, 18);
  const chipText = `NILAI ${value.toUpperCase()}`;
  const chipW = ctx.measureText(chipText).width + 36;
  ctx.fillStyle = CARD_VALUE_COLORS[value] || '#2f6fd6';
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(72, 116, chipW, 38, 19) : ctx.rect(72, 116, chipW, 38);
  ctx.fill();
  ctx.fillStyle = value === 'Harmonis' ? '#2a1d00' : '#ffffff'; // yellow chip needs dark text
  ctx.fillText(chipText, 90, 142);

  ctx.fillStyle = '#c9d6ec';
  ctx.font = font(600, 20);
  ctx.fillText('Kudos untuk', 72, 204);
  ctx.fillStyle = '#ffffff';
  ctx.font = font(800, 46);
  ctx.fillText(String(kudosItem.recipient || 'Insan IT APD').slice(0, 36), 72, 256);
  ctx.fillStyle = '#ffc83d';
  ctx.fillRect(72, 280, 160, 5);

  // Word-wrapped message
  ctx.fillStyle = '#eef3fb';
  ctx.font = `italic ${font(500, 27)}`;
  const words = `"${kudosItem.message || ''}"`.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > 920) { lines.push(current); current = word; } else { current = test; }
  }
  if (current) lines.push(current);
  lines.slice(0, 5).forEach((line, i) => ctx.fillText(line, 72, 340 + i * 42));

  ctx.fillStyle = '#ffc83d';
  ctx.font = font(800, 22);
  ctx.fillText(`Dari ${kudosItem.sender || 'rekan IT APD'}`, 72, 580);
  ctx.fillStyle = '#c9d6ec';
  ctx.font = font(500, 17);
  const wib = formatWibTimestamp(kudosItem.createdAt || kudosItem.created_at || kudosItem.exactTimestamp);
  ctx.fillText(`${wib.exact || ''}${wib.exact ? '  ·  ' : ''}${kudosItem.likes || 1} apresiasi`, 72, 616);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = font(700, 17);
  ctx.fillText('Direktorat IT · Bank Mandiri', 1008, 616);
  return canvas;
}

/** State and handlers for the Kudos page (logic moved from KudosSection; the like error no longer uses alert()). */
export function useKudos({ kudosList = [], onAddKudos, onToggleKudosLike }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [kudosPage, setKudosPage] = useState(1);

  // Likes this device gave; the database keeps one like per device and returns the real count
  const [likedMap, setLikedMap] = useState(() => {
    try { return JSON.parse(localStorage.getItem('cnt_liked_kudos') || '{}'); } catch (e) { return {}; }
  });
  const [likingKudosId, setLikingKudosId] = useState(null);
  const [likeError, setLikeError] = useState('');

  const [sender, setSender] = useState('');
  const [recipient, setRecipient] = useState('');
  const [category, setCategory] = useState(DEFAULT_AKHLAK_VALUE);
  const [message, setMessage] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [kudosErrors, setKudosErrors] = useState({});
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [isSubmittingKudos, setIsSubmittingKudos] = useState(false);
  const [previewCardModal, setPreviewCardModal] = useState(null);
  const [downloadingKudosId, setDownloadingKudosId] = useState(null);

  const handleToggleLike = async (kudosItem) => {
    const kudosId = kudosItem.id;
    if (!onToggleKudosLike || likingKudosId === kudosId) return;
    setLikingKudosId(kudosId);
    setLikeError('');
    try {
      const { liked } = await onToggleKudosLike(kudosId);
      const next = { ...likedMap, [kudosId]: liked };
      setLikedMap(next);
      try { localStorage.setItem('cnt_liked_kudos', JSON.stringify(next)); } catch (e) { /* storage unavailable */ }
    } catch (err) {
      console.error(err);
      setLikeError(err.code ? err.message : 'Gagal menyimpan apresiasi. Periksa koneksi lalu coba lagi.');
    } finally {
      setLikingKudosId(null);
    }
  };

  // Phones: share sheet, else preview dialog. Desktop: direct PNG download.
  const handleDownloadKudosCard = async (kudosItem) => {
    if (!kudosItem) return;
    setDownloadingKudosId(kudosItem.id);
    try {
      if (document.fonts?.ready) await document.fonts.ready;
      const canvas = drawKudosCard(kudosItem);
      if (!canvas) { setDownloadingKudosId(null); return; }
      const dataUrl = canvas.toDataURL('image/png');
      const safeRecipient = String(kudosItem.recipient || 'apd').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28);
      const fileName = `kudos-cnt-apd-${safeRecipient}.png`;

      canvas.toBlob(async (blob) => {
        if (!blob) {
          setPreviewCardModal({ dataUrl, blob: null, fileName, kudosItem });
          setDownloadingKudosId(null);
          return;
        }
        const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
        // Desktop Chrome/Edge also support Web Share, but on a laptop people expect a download,
        // and the share sheet can stay pending forever; so share only on phones.
        if (isMobile && typeof navigator !== 'undefined' && navigator.canShare) {
          try {
            const file = new File([blob], fileName, { type: 'image/png' });
            if (navigator.canShare({ files: [file] })) {
              await navigator.share({
                files: [file],
                title: `Kartu Kudos: ${kudosItem.recipient}`,
                text: `Apresiasi Kudos untuk ${kudosItem.recipient} dari ${kudosItem.sender} (CNT IT APD)`
              });
              setDownloadingKudosId(null);
              return;
            }
          } catch (shareErr) {
            if (shareErr && shareErr.name === 'AbortError') { setDownloadingKudosId(null); return; }
          }
        }
        if (isMobile) {
          setPreviewCardModal({ dataUrl, blob, fileName, kudosItem });
          setDownloadingKudosId(null);
          return;
        }
        try {
          const blobUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = fileName;
          a.style.display = 'none';
          document.body.appendChild(a);
          a.click();
          setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(blobUrl); }, 3000);
        } catch (downloadErr) {
          setPreviewCardModal({ dataUrl, blob, fileName, kudosItem });
        }
        setDownloadingKudosId(null);
      }, 'image/png');
    } catch (e) {
      setDownloadingKudosId(null);
    }
  };

  const sharePreviewCard = async () => {
    if (!previewCardModal?.blob) return;
    try {
      const file = new File([previewCardModal.blob], previewCardModal.fileName, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: `Kartu Kudos: ${previewCardModal.kudosItem.recipient}` });
      } else {
        await navigator.share({ title: `Kartu Kudos: ${previewCardModal.kudosItem.recipient}` });
      }
    } catch (e) { /* share cancelled */ }
  };
  const downloadPreviewCard = () => {
    if (!previewCardModal) return;
    try {
      const blob = previewCardModal.blob;
      const url = blob ? URL.createObjectURL(blob) : previewCardModal.dataUrl;
      const a = document.createElement('a');
      a.href = url;
      a.download = previewCardModal.fileName;
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { document.body.removeChild(a); if (blob) URL.revokeObjectURL(url); }, 2000);
    } catch (e) { /* download blocked */ }
  };

  const clearError = (key) => { if (kudosErrors[key]) setKudosErrors(prev => ({ ...prev, [key]: null })); };
  const validateKudos = () => {
    const errs = {};
    if (!sender.trim()) errs.sender = 'Nama pengirim / departemen wajib diisi';
    if (!recipient.trim()) errs.recipient = 'Nama penerima apresiasi wajib diisi';
    if (!message.trim() || message.trim().length < 8) errs.message = 'Pesan apresiasi minimal 8 karakter';
    setKudosErrors(errs);
    return Object.keys(errs).length === 0;
  };
  const handleOpenConfirm = (e) => {
    e.preventDefault();
    if (!validateKudos()) return;
    setConfirmModalOpen(true);
  };
  const handleFinalSubmitKudos = async () => {
    if (isSubmittingKudos) return;
    setIsSubmittingKudos(true);
    try {
      await onAddKudos({ sender: sender.trim(), recipient: recipient.trim(), category, message: message.trim() });
    } catch (err) {
      console.error(err);
      setIsSubmittingKudos(false);
      setConfirmModalOpen(false);
      setKudosErrors({ message: err.code ? err.message : 'Kudos gagal dikirim ke server. Silakan periksa koneksi lalu coba lagi.' });
      return;
    }
    confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 }, disableForReducedMotion: true });
    setIsSuccess(true);
    setSender('');
    setRecipient('');
    setMessage('');
    setKudosErrors({});
    setConfirmModalOpen(false);
    setTimeout(() => setIsSubmittingKudos(false), 600);
    setTimeout(() => setIsSuccess(false), 4000);
  };

  const totalApresiasi = kudosList.reduce((sum, item) => sum + (item.likes || 1), 0);
  const filteredKudos = kudosList.filter((item) => {
    const matchesCategory = categoryFilter === 'all' || item.category === categoryFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch = !q ||
      (item.sender || '').toLowerCase().includes(q) ||
      (item.recipient || '').toLowerCase().includes(q) ||
      (item.message || '').toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  // Champions (most likes, then most kudos) and how kudos spread over the six values
  const recipientStats = {};
  const categoryStats = Object.fromEntries(AKHLAK_VALUES.map(v => [v.value, 0]));
  kudosList.forEach((k) => {
    const rec = (k.recipient || '').trim();
    if (rec) {
      if (!recipientStats[rec]) recipientStats[rec] = { name: rec, count: 0, totalLikes: 0, topCategory: k.category || DEFAULT_AKHLAK_VALUE };
      recipientStats[rec].count += 1;
      recipientStats[rec].totalLikes += Number(k.likes || 1);
    }
    const cat = k.category || DEFAULT_AKHLAK_VALUE;
    categoryStats[cat] = (categoryStats[cat] || 0) + 1;
  });
  const topChampions = Object.values(recipientStats).sort((a, b) => b.totalLikes - a.totalLikes || b.count - a.count).slice(0, 3);

  const totalKudosPages = Math.ceil(filteredKudos.length / KUDOS_PER_PAGE) || 1;
  const safeKudosPage = Math.min(Math.max(1, kudosPage), totalKudosPages);
  const paginatedKudos = filteredKudos.slice((safeKudosPage - 1) * KUDOS_PER_PAGE, safeKudosPage * KUDOS_PER_PAGE);

  const changeSearch = (v) => { setSearchQuery(v); setKudosPage(1); };
  const changeCategory = (v) => { setCategoryFilter(v); setKudosPage(1); };

  return {
    categoryFilter, categoryStats, category, changeCategory, changeSearch, clearError, confirmModalOpen, downloadPreviewCard,
    downloadingKudosId, filteredKudos, handleDownloadKudosCard, handleFinalSubmitKudos, handleOpenConfirm, handleToggleLike,
    isSubmittingKudos, isSuccess, kudosErrors, kudosList, likeError, likedMap, likingKudosId, message, paginatedKudos,
    previewCardModal, recipient, safeKudosPage, searchQuery, sender, setCategory, setConfirmModalOpen, setKudosPage, setLikeError,
    setMessage, setPreviewCardModal, setRecipient, setSender, sharePreviewCard, topChampions, totalApresiasi, totalKudosPages
  };
}
