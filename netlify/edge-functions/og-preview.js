// Serves Open Graph previews of shared event / gallery / form links to social crawlers
// (WhatsApp, Telegram, ...). Regular browsers always continue to the SPA untouched.
// Same structure as Bapekkris: one table per resource, a fetch timeout, and only the site root runs it.

// The anon key is public (it ships in the site bundle); RLS decides what a crawler may read.
const SUPABASE_URL = (typeof Netlify !== "undefined" && Netlify.env?.get("VITE_SUPABASE_URL")) || "https://xarcxbfgeoetyhpqsick.supabase.co";
const SUPABASE_ANON_KEY = (typeof Netlify !== "undefined" && Netlify.env?.get("VITE_SUPABASE_ANON_KEY")) ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhhcmN4YmZnZW9ldHlocHFzaWNrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM2MTM1MjMsImV4cCI6MjEwOTE4OTUyM30.xQzKu3bL9Pzp3OeL6s2s9sEtTBQukr1y0XQSf21bzWI";

const CRAWLER_PATTERN = /WhatsApp|facebookexternalhit|Facebot|Twitterbot|TelegramBot|LinkedInBot|Slackbot|Discordbot|SkypeUriPreview|Google-Structured-Data-Testing-Tool|bingbot|crawler|spider/i;
const FETCH_TIMEOUT_MS = 2500;
const DEFAULT_IMAGE = "/assets/CNT_IT_APD_LOGO_SUITE/01-APD%20Master%20Brand%20Logo.png";

// Each previewable resource: query params, table, hash route, and how to describe a row.
const RESOURCES = [
  {
    params: ["event", "eventId"],
    table: "events",
    route: "event",
    title: (row) => `${row.title} — Acara CNT IT APD`,
    description: (row) => row.description || "Agenda kegiatan dan program kerja insan IT Application Delivery Bank Mandiri.",
    image: (row) => row.banner_image || row.image || row.poster_url
  },
  {
    params: ["gallery", "galleryId", "galeri"],
    table: "galleries",
    route: "galeri",
    title: (row) => `${row.title} — Galeri Dokumentasi CNT IT APD`,
    description: (row) => row.description || "Dokumentasi kegiatan insan IT Application Delivery Bank Mandiri.",
    image: (row) => (Array.isArray(row.photos) ? row.photos[0] : null)
  },
  {
    params: ["form", "formId"],
    table: "forms",
    route: "form",
    title: (row) => `${row.title} — Formulir CNT IT APD`,
    description: (row) => row.subtitle || row.description || "Formulir pendaftaran kegiatan Culture Network Team IT APD Bank Mandiri.",
    image: (row) => row.banner_image || row.poster_url || row.image
  }
];

function escapeHtml(str = "") {
  return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

function truncate(text, max = 200) {
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

function absoluteUrl(origin, value) {
  const src = value || DEFAULT_IMAGE;
  return src.startsWith("/") ? `${origin}${src}` : src;
}

async function fetchRow(table, id) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?id=eq.${encodeURIComponent(id)}&select=*`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
  });
  if (!res.ok) return null;
  const rows = await res.json();
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

function renderPreview({ title, ogTitle, description, image, canonicalUrl }) {
  const t = escapeHtml(title);
  const ogT = escapeHtml(ogTitle);
  const d = escapeHtml(description);
  const img = escapeHtml(image);
  const href = escapeHtml(canonicalUrl);
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${t}</title>
  <meta name="description" content="${d}" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="CNT IT APD" />
  <meta property="og:title" content="${ogT}" />
  <meta property="og:description" content="${d}" />
  <meta property="og:image" content="${img}" />
  <meta property="og:image:secure_url" content="${img}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:url" content="${href}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${ogT}" />
  <meta name="twitter:description" content="${d}" />
  <meta name="twitter:image" content="${img}" />
  <meta http-equiv="refresh" content="0;url=${href}" />
</head>
<body>
  <p>Membuka <a href="${href}">${ogT}</a>...</p>
</body>
</html>`;
}

export default async function handler(request, context) {
  if (!CRAWLER_PATTERN.test(request.headers.get("user-agent") || "")) return context.next();

  const url = new URL(request.url);
  for (const resource of RESOURCES) {
    const id = resource.params.map((p) => url.searchParams.get(p)).find(Boolean);
    if (!id) continue;
    try {
      const row = await fetchRow(resource.table, id);
      if (!row) return context.next();
      const html = renderPreview({
        title: resource.title(row),
        ogTitle: row.title,
        description: truncate(resource.description(row)),
        image: absoluteUrl(url.origin, resource.image(row)),
        canonicalUrl: `${url.origin}/?${resource.params[0]}=${encodeURIComponent(row.id)}#${resource.route}`
      });
      return new Response(html, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" }
      });
    } catch (err) {
      console.error(`OG preview for ${resource.table} failed:`, err);
      return context.next();
    }
  }
  return context.next();
}

// Shared links always point at the site root ("/?event=..."), so assets and other paths skip this function.
export const config = { path: "/" };
