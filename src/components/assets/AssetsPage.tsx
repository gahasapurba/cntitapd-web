import { useState } from 'react';
import { ArrowRight, Clock, Download, FolderOpen, Search, ArrowDown } from 'lucide-react';
import { formatLastUpdatedWib } from '../../utils/dateUtils';
import { Button, ButtonLink, Card, Chip, Container, EmptyState, Eyebrow, SectionHeader, Segmented, cn, fieldClass } from '../../ui';
import { FALLBACK_LOGO, getAssetDownloadUrl, getAssetFilename, getAssetPreview, needsDarkPreview } from './assetUtils';

type Asset = Record<string, any>;
const LEGACY_LOGO = 'https://xarcxbfgeoetyhpqsick.supabase.co/storage/v1/object/public/cnt-media/assets/1793748243148_cnt-logo.png';

/** Old ribbon logo next to the current IT APD logo (replaces the old auto-playing morph animation). */
function LogoEvolution({ isDark }: { isDark: boolean }) {
  const panel = 'flex flex-col items-center gap-3 rounded-2xl border border-line p-6 text-center';
  return (
    <Card as="section" padding="lg" aria-labelledby="logo-evolution">
      <Eyebrow>Identitas visual</Eyebrow>
      <h2 id="logo-evolution" className="m-0 mt-1 text-[1.35rem] font-extrabold text-ink">Evolusi logo</h2>
      <div className="mt-5 grid items-center gap-4 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <figure className={cn(panel, 'm-0 bg-white')}>
          <img src={LEGACY_LOGO} alt="Logo lama: pita infinity biru-emas" className="h-24 max-w-full object-contain" />
          <figcaption>
            <Chip tone="neutral">Sebelumnya</Chip>
            <p className="m-0 mt-2 text-[0.88rem] text-[#475569]">Pita infinity melingkar biru-emas.</p>
          </figcaption>
        </figure>
        <span className="grid place-items-center text-muted" aria-hidden="true">
          <ArrowRight size={22} className="hidden md:block" /><ArrowDown size={22} className="md:hidden" />
        </span>
        <figure className={cn(panel, 'm-0', isDark ? 'bg-[#0a101c]' : 'bg-white')}>
          <img src={isDark ? '/assets/apd-logo-white.png' : FALLBACK_LOGO} alt="Logo sekarang: IT Application Delivery" className="h-20 max-w-full object-contain"
            onError={(e) => { e.currentTarget.src = '/assets/CNT_IT_APD_LOGO_SUITE/main-apd-delivery-horizontal-logo.png'; }} />
          <figcaption>
            <Chip tone="navy">Sekarang · sejak 2026</Chip>
            <p className={cn('m-0 mt-2 text-[0.88rem]', isDark ? 'text-[#b6c0d4]' : 'text-[#475569]')}>Logo horizontal IT APD dengan tipografi modern.</p>
          </figcaption>
        </figure>
      </div>
    </Card>
  );
}

function AssetCard({ item }: { item: Asset }) {
  const preview = getAssetPreview(item);
  const href = getAssetDownloadUrl(item);
  return (
    <article className="flex flex-col overflow-hidden rounded-[20px] border border-line bg-surface">
      <div className={cn('grid h-40 place-items-center border-b border-line p-6', needsDarkPreview(item) ? 'bg-[#0a101c]' : 'bg-white')}>
        {preview ? (
          <img src={preview} alt={`Pratinjau ${item.title}`} loading="lazy" className="max-h-24 max-w-full object-contain"
            onError={(e) => { e.currentTarget.src = FALLBACK_LOGO; }} />
        ) : (
          <span className="flex flex-col items-center gap-1.5 text-[#8a6100]">
            <FolderOpen size={36} aria-hidden="true" />
            {item.fileType && <span className="text-[0.8rem] font-bold">{item.fileType}</span>}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2.5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {(item.badge || item.category) && <Chip tone="gold">{item.badge || item.category}</Chip>}
          {(item.fileType || item.fileSize) && <span className="text-[0.8rem] font-semibold text-muted">{[item.fileType, item.fileSize].filter(Boolean).join(' · ')}</span>}
        </div>
        <h3 className="m-0 text-[1.05rem] font-extrabold leading-snug text-ink">{item.title}</h3>
        {item.description && <p className="m-0 text-[0.9rem] leading-relaxed text-muted">{item.description}</p>}
        {item.updatedAt && (
          <p className="m-0 flex items-center gap-1.5 text-[0.8rem] text-muted">
            <Clock size={13} aria-hidden="true" />{formatLastUpdatedWib(item.updatedAt)}
          </p>
        )}
        <div className="mt-auto pt-2">
          {href ? (
            <ButtonLink variant="gold" className="w-full" href={href} download={getAssetFilename(item)} target="_blank" rel="noopener noreferrer"
              icon={<Download size={16} aria-hidden="true" />} aria-label={`Unduh atau buka ${item.title}`}>
              Unduh / buka
            </ButtonLink>
          ) : (
            <Button variant="secondary" className="w-full" disabled>Berkas belum tersedia</Button>
          )}
        </div>
      </div>
    </article>
  );
}

export default function AssetsPage({ theme, brandAssets = [] }: { theme?: string; brandAssets?: Asset[] }) {
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const categories = ['Semua', ...Array.from(new Set(brandAssets.map((a) => a.category || 'Logo & Brand')))];
  const filteredAssets = brandAssets.filter((asset) => {
    const matchesCat = selectedCategory === 'Semua' || (asset.category || 'Logo & Brand') === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch = !q || [asset.title, asset.description, asset.badge, asset.fileType].some((v) => String(v || '').toLowerCase().includes(q));
    return matchesCat && matchesSearch;
  });

  return (
    <div className="flex flex-col gap-8 pb-20 pt-8">
      <Container className="flex flex-col gap-3">
        <SectionHeader as="h1" eyebrow="Kit identitas resmi" title="Aset Culture Network Team" />
        <p className="m-0 max-w-[64ch] text-[1rem] leading-relaxed text-muted">
          Paket logo resmi, template presentasi, virtual background, dan panduan identitas untuk kegiatan Culture Network Team Group IT Application Delivery.
        </p>
      </Container>

      <Container><LogoEvolution isDark={theme === 'dark'} /></Container>

      <Container className="flex flex-col gap-4">
        <h2 className="m-0 text-[1.35rem] font-extrabold text-ink">Katalog aset ({filteredAssets.length})</h2>
        {brandAssets.length > 0 && (
          <Card padding="sm" className="flex flex-col gap-3 lg:flex-row lg:items-center">
            {categories.length > 2 && (
              <Segmented label="Kategori aset" options={categories.map((c) => ({ key: c, label: c, active: selectedCategory === c, onClick: () => setSelectedCategory(c) }))} />
            )}
            <div className="relative flex-1">
              <label htmlFor="asset-search" className="sr-only">Cari aset</label>
              <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-dim" aria-hidden="true" />
              <input id="asset-search" type="search" placeholder="Cari logo, template, atau virtual background" value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)} className={fieldClass(false, 'pl-10')} />
            </div>
          </Card>
        )}
        {brandAssets.length === 0 ? (
          <EmptyState icon={<FolderOpen size={22} aria-hidden="true" />} title="Katalog aset belum tersedia">
            Pengurus belum mengunggah aset resmi. Aset bisa ditambahkan lewat Admin Portal.
          </EmptyState>
        ) : filteredAssets.length === 0 ? (
          <EmptyState icon={<Search size={22} aria-hidden="true" />} title="Tidak ada yang cocok"
            action={<Button variant="secondary" onClick={() => { setSearchQuery(''); setSelectedCategory('Semua'); }}>Hapus filter</Button>}>
            Tidak ada aset yang cocok dengan pencarian atau kategori yang dipilih.
          </EmptyState>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{filteredAssets.map((item) => <AssetCard key={item.id} item={item} />)}</div>
        )}
      </Container>
    </div>
  );
}
