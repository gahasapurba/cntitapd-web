// Per-page <head> metadata: title, description, canonical URL, Open Graph, robots and JSON-LD.
// buildPageMeta is pure (unit-tested); useDocumentMeta applies the result to document.head.

import { useEffect } from 'react';
import type { AppItem } from './supabase';

export const SITE_NAME = 'CNT IT APD';
export const SITE_URL = 'https://cntitapd.netlify.app';
const DEFAULT_DESCRIPTION =
  'Portal Resmi Culture Network Team (CNT) Group IT Application Delivery (IT APD) Direktorat IT Bank Mandiri. Membangun sinergi, inovasi, dan budaya kerja unggul.';
const DEFAULT_IMAGE = `${SITE_URL}/assets/CNT_IT_APD_LOGO_SUITE/01-APD%20Master%20Brand%20Logo.png`;

type Item = AppItem;

export interface PageMeta {
  title: string;
  description: string;
  /** Path + query relative to the site root, e.g. "/?event=E1". */
  path: string;
  image?: string;
  noindex?: boolean;
  jsonLd?: Record<string, unknown> | null;
}

export interface PageMetaContext {
  event?: Item | null;
  form?: Item | null;
  gallery?: Item | null;
  /** Public events, used for the event list's structured data. */
  events?: Item[];
}

const TAB_META: Record<string, { title: string; description: string }> = {
  home: { title: 'CNT IT APD — Culture Network Team Group IT Application Delivery', description: DEFAULT_DESCRIPTION },
  organisasi: { title: 'Struktur Organisasi', description: 'Susunan pengurus, divisi, dan anggota Culture Network Team IT APD per periode kepengurusan.' },
  event: { title: 'Acara & Program', description: 'Agenda acara dan program kerja Culture Network Team IT APD. Konfirmasi kehadiran dan tambahkan ke kalender.' },
  galeri: { title: 'Galeri Kegiatan', description: 'Dokumentasi foto kegiatan insan IT Application Delivery Bank Mandiri.' },
  kudos: { title: 'Kudos', description: 'Apresiasi antarrekan IT APD berdasarkan motto Bank Mandiri: Akrab, Kompak, Melesat.' },
  aspirasi: { title: 'Aspirasi', description: 'Sampaikan aspirasi dan usulan untuk Culture Network Team IT APD, lalu pantau tanggapannya.' },
  faq: { title: 'Pertanyaan Umum (FAQ)', description: 'Jawaban atas pertanyaan seputar kegiatan, pendaftaran, dan operasional Culture Network Team IT APD.' },
  assets: { title: 'Aset & Template', description: 'Logo, templat, dan materi resmi CNT IT APD untuk diunduh.' },
  form: { title: 'Formulir & Pendaftaran', description: 'Formulir pendaftaran kegiatan, kepanitiaan, dan survei Culture Network Team IT APD.' },
  privasi: { title: 'Kebijakan Privasi', description: 'Cara Culture Network Team IT APD memproses dan melindungi data pribadi sesuai UU PDP.' },
  sertifikat: { title: 'E-Sertifikat', description: 'Verifikasi dan unduh e-sertifikat kehadiran acara CNT IT APD.' },
  admin: { title: 'Admin Portal', description: 'Portal pengelolaan konten CNT IT APD.' },
  absen: { title: 'Absen Mandiri', description: 'Catat kehadiran Anda di lokasi acara.' },
  'event-stats': { title: 'Statistik Acara', description: 'Statistik pendaftaran dan check-in acara.' }
};
const PRIVATE_TABS = new Set(['admin', 'absen', 'event-stats', 'sertifikat']);

function withSiteName(title: string): string {
  return title.includes(SITE_NAME) ? title : `${title} — ${SITE_NAME}`;
}

function snippet(text: unknown, fallback: string): string {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return fallback;
  return clean.length > 160 ? `${clean.slice(0, 157).trimEnd()}…` : clean;
}

/** Event dates are WIB wall-clock strings; schema.org wants ISO 8601 with an offset. */
export function toSchemaDate(value: unknown): string | undefined {
  const match = String(value || '').trim().match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(?::(\d{2}))?)?/);
  if (!match) return undefined;
  const [, date, time, seconds] = match;
  return time ? `${date}T${time}:${seconds || '00'}+07:00` : date;
}

function absolute(url: unknown): string | undefined {
  const value = String(url || '');
  if (!value) return undefined;
  return value.startsWith('/') ? `${SITE_URL}${value}` : value;
}

function eventJsonLd(event: Item): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: event.title,
    description: snippet(event.description, `Kegiatan ${SITE_NAME}`),
    startDate: toSchemaDate(event.startDate || event.date),
    endDate: toSchemaDate(event.endDate || event.startDate || event.date),
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: { '@type': 'Place', name: event.location || 'Plaza Mandiri', address: event.location || 'Jakarta, Indonesia' },
    organizer: { '@type': 'Organization', name: 'Culture Network Team IT APD', url: SITE_URL },
    url: `${SITE_URL}/?event=${encodeURIComponent(event.id)}`,
    image: absolute(event.image || event.bannerImage) || DEFAULT_IMAGE
  };
}

export function buildPageMeta(tab: string, ctx: PageMetaContext = {}): PageMeta {
  const base = TAB_META[tab] || TAB_META.home;
  const noindex = PRIVATE_TABS.has(tab);

  if (tab === 'event' && ctx.event) {
    const e = ctx.event;
    return {
      title: withSiteName(e.title),
      description: snippet(e.description, base.description),
      path: `/?event=${encodeURIComponent(e.id)}`,
      image: absolute(e.image || e.bannerImage),
      jsonLd: eventJsonLd(e)
    };
  }
  if (tab === 'form' && ctx.form) {
    const f = ctx.form;
    return {
      title: withSiteName(f.title),
      description: snippet(f.subtitle || f.description, base.description),
      path: `/?form=${encodeURIComponent(f.id)}`
    };
  }
  if (tab === 'galeri' && ctx.gallery) {
    const g = ctx.gallery;
    return {
      title: withSiteName(g.title),
      description: snippet(g.description, base.description),
      path: `/?gallery=${encodeURIComponent(g.id)}`,
      image: absolute(Array.isArray(g.photos) ? g.photos[0] : undefined)
    };
  }

  let jsonLd: Record<string, unknown> | null = null;
  if (tab === 'event' && ctx.events && ctx.events.length > 0) {
    jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      itemListElement: ctx.events.slice(0, 20).map((event, i) => ({ '@type': 'ListItem', position: i + 1, item: eventJsonLd(event) }))
    };
  }

  return {
    title: withSiteName(base.title),
    description: base.description,
    path: tab === 'home' || noindex ? '/' : `/#${tab}`,
    noindex,
    jsonLd
  };
}

function setMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

/** Applies page metadata to <head>; runs whenever the meta values change. */
export function useDocumentMeta(meta: PageMeta) {
  const jsonLdText = meta.jsonLd ? JSON.stringify(meta.jsonLd) : '';
  useEffect(() => {
    const url = `${SITE_URL}${meta.path}`;
    const image = meta.image || DEFAULT_IMAGE;
    document.title = meta.title;
    setMeta('name', 'description', meta.description);
    setMeta('name', 'robots', meta.noindex ? 'noindex, nofollow' : 'index, follow');
    setMeta('property', 'og:title', meta.title);
    setMeta('property', 'og:description', meta.description);
    setMeta('property', 'og:url', url);
    setMeta('property', 'og:image', image);
    setMeta('name', 'twitter:title', meta.title);
    setMeta('name', 'twitter:description', meta.description);
    setMeta('name', 'twitter:image', image);

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    // Fragments are not separate pages for search engines, so hash tabs canonicalize to "/".
    canonical.href = `${SITE_URL}${meta.path.split('#')[0] || '/'}`;

    const existing = document.getElementById('page-jsonld');
    if (jsonLdText) {
      const script = existing || Object.assign(document.createElement('script'), { id: 'page-jsonld', type: 'application/ld+json' });
      script.textContent = jsonLdText;
      if (!existing) document.head.appendChild(script);
    } else if (existing) {
      existing.remove();
    }
  }, [meta.title, meta.description, meta.path, meta.image, meta.noindex, jsonLdText]);
}
