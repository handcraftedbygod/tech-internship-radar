import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { openDb } from "./store.ts";
import { loadTiers, tierForCompany, loadCompanyAliases, loadSettings, loadLocations } from "../config/load.ts";
import { companySlug, buildCompanySummaries, type CompanyJobRow } from "./company.ts";

const OUT_PATH = path.join(import.meta.dirname, "..", "web", "data", "jobs.json");
const CLOSED_PATH = path.join(import.meta.dirname, "..", "web", "data", "closed.json");
const META_PATH = path.join(import.meta.dirname, "..", "web", "data", "meta.json");
const COMPANIES_DIR = path.join(import.meta.dirname, "..", "web", "data", "companies");
const FEED_PATH = path.join(import.meta.dirname, "..", "web", "feed.xml");
const FEED_HTML_PATH = path.join(import.meta.dirname, "..", "web", "feed.html");
const JOBS_DIR = path.join(import.meta.dirname, "..", "web", "jobs");
const JOBS_SITEMAP_PATH = path.join(import.meta.dirname, "..", "web", "sitemap-jobs.xml");
const SITE_URL = "https://handcraftedbygod.github.io/tech-internship-radar/";

interface FeedJob {
  id: string;
  title: string;
  company: string;
  location: string;
  url: string;
  firstSeenAt: string;
}

function escapeXml(str: string): string {
  return str.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c] as string,
  );
}

// One RSS item per listing, newest first, capped at 100 -- plenty for a feed
// reader's unread count without the file growing unbounded as history piles up.
function buildFeed(jobs: FeedJob[]): string {
  const items = jobs
    .slice()
    .sort((a, b) => (a.firstSeenAt < b.firstSeenAt ? 1 : -1))
    .slice(0, 100)
    .map(
      (job) => `
  <item>
    <title>${escapeXml(`${job.title} at ${job.company}`)}</title>
    <link>${escapeXml(job.url)}</link>
    <guid isPermaLink="false">${escapeXml(job.id)}</guid>
    <pubDate>${new Date(job.firstSeenAt).toUTCString()}</pubDate>
    <description>${escapeXml(`${job.company} — ${job.location}`)}</description>
  </item>`,
    )
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>Tech Internship Radar</title>
  <link>${SITE_URL}</link>
  <description>New internship, new-grad &amp; junior listings across European and North American tech hubs</description>
${items}
</channel>
</rss>
`;
}

// A plain static HTML page, not an XSLT-styled feed.xml -- Chrome dropped
// built-in XSLT support, so <?xml-stylesheet?> no longer renders feed.xml
// nicely there. This page is what the visible RSS icon links to; feed.xml
// itself stays pure XML for actual feed readers to subscribe to.
function buildFeedHtml(jobs: FeedJob[]): string {
  const items = jobs
    .slice()
    .sort((a, b) => (a.firstSeenAt < b.firstSeenAt ? 1 : -1))
    .slice(0, 100)
    .map(
      (job) => `
      <li>
        <a href="${escapeXml(job.url)}">${escapeXml(job.title)}</a>
        <span>${escapeXml([job.company, job.location].filter(Boolean).join(" · "))} · ${new Date(job.firstSeenAt).toLocaleDateString()}</span>
      </li>`,
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>RSS Feed, Tech Internship Radar</title>
  <link rel="icon" type="image/svg+xml" href="favicon.svg" />
  <link rel="icon" type="image/png" href="favicon.png" />
  <link rel="apple-touch-icon" href="favicon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link
    href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,opsz,wght@0,6..96,400;0,6..96,500;1,6..96,400&family=IBM+Plex+Mono:wght@400;500&display=swap"
    rel="stylesheet"
  />
  <link rel="stylesheet" href="style.css" />
  <style>
    .feed-page { padding: clamp(32px,6vw,64px) 0 clamp(48px,7vw,88px); }
    .feed-page h1 {
      font-family: "Bodoni Moda", Didot, Georgia, serif;
      font-weight: 400;
      font-size: clamp(38px,6vw,72px);
      letter-spacing: -0.02em;
      margin: 0 0 16px;
    }
    .feed-desc, .feed-hint { font-size: 13px; line-height: 1.7; color: rgba(244,247,249,0.62); max-width: 62ch; }
    .feed-hint { margin-top: 16px; padding: 14px 16px; border: 1px solid rgba(244,247,249,0.14); }
    .feed-hint code { font-family: "IBM Plex Mono", monospace; }
    .feed-list { list-style: none; padding: 28px 0 0; margin: 0; }
    .feed-list li { padding: 14px 0; border-bottom: 1px solid rgba(244,247,249,0.08); }
    .feed-list a { border-bottom: 1px solid rgba(244,247,249,0.18); }
    .feed-list a:hover { border-bottom-color: #FFFFFF; }
    .feed-list span { display: block; margin-top: 6px; font-size: 11px; letter-spacing: 0.04em; color: rgba(244,247,249,0.45); }
  </style>
</head>
<body>
  <div class="dot-field" aria-hidden="true"></div>
  <div class="page">
    <div class="topbar topbar--nav-end">
      <nav class="topnav">
        <a href="index.html">RADAR</a>
        <a href="feed.xml">XML</a>
        <a href="https://github.com/handcraftedbygod/tech-internship-radar" target="_blank" rel="noreferrer">GITHUB</a>
      </nav>
    </div>
    <div class="feed-page">
      <h1>RSS Feed</h1>
      <p class="feed-desc">New internship, new-grad and junior listings across European and North American tech hubs.</p>
      <p class="feed-hint">To subscribe, add <code>${SITE_URL}feed.xml</code> to a feed reader. This page is a preview of the same ${jobs.length > 100 ? 100 : jobs.length} most recent listings.</p>
      <ul class="feed-list">${items}
      </ul>
    </div>
  </div>
</body>
</html>
`;
}

interface JobRow {
  id: string;
  title: string;
  company: string;
  location: string;
  country: string | null;
  url: string;
  source: string;
  posted_date: string | null;
  season: string | null;
  advanced_degree: number | null;
  tags: string;
  categories: string;
  first_seen_at: string;
  description: string | null;
}

interface ClosedRow {
  id: string;
  title: string;
  company: string;
  location: string;
  closed_at: string;
}

// Cap keeps the "Missed It" section short and enviable rather than a long
// scroll -- newest closures first, since those are the most relevant misses.
const CLOSED_LIMIT = 20;

// Every closed listing is retained in the DB now (see pruneStale() in
// store.ts), but "Missed It" stays curated to top-tier companies -- gating
// at "notable" was tried and buried enviable misses (Databricks, Stripe)
// under routine closures (see .hermes/plans backlog notes).
const MISSED_IT_TIERS = ["trading", "elite"];

// Google requires JobPosting structured data to live on its own "leaf" page,
// never on a listing page with multiple postings -- doing otherwise risks a
// Search Console structured-data policy violation / manual action against
// the whole site. So each job with source-provided description text (not
// every fetcher captures one -- see fetchers/*.ts) gets its own static page
// here, separate from the existing SPA (index.html/app.js never link to
// these; they exist purely for search engines and whoever clicks through
// from one).
function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

// Some sources (e.g. Greenhouse's `content` field) come back double
// HTML-escaped -- a real "<p>" arrives as the literal text "&lt;p&gt;" -- so
// entities are decoded once up front to reveal any such tags before
// stripping, then decoded again afterward to clean up entities that were
// themselves inside those now-revealed tags (e.g. "&amp;amp;" -> "&amp;" ->
// "&"). A no-op on already-plain HTML, so this is safe for both.
export function cleanDescription(raw: string): string {
  const revealed = decodeEntities(raw);
  const stripped = revealed
    .replace(/<\/(p|div|li|h[1-6])>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(stripped)
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

interface JobPostingEntry {
  loc: string;
  lastmod: string;
}

function buildJobPostingPage(row: JobRow, description: string, maxAgeDays: number): string {
  const loc = `${SITE_URL}jobs/${row.id}.html`;
  const datePosted = row.posted_date ?? row.first_seen_at;
  const validThrough = new Date(new Date(datePosted).getTime() + maxAgeDays * 24 * 60 * 60 * 1000).toISOString();
  const isRemote = /remote/i.test(row.location);

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org/",
    "@type": "JobPosting",
    title: row.title,
    description,
    datePosted,
    validThrough,
    identifier: { "@type": "PropertyValue", name: row.company, value: row.id },
    hiringOrganization: { "@type": "Organization", name: row.company },
    jobLocation: {
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        addressLocality: row.location,
        ...(row.country ? { addressCountry: row.country } : {}),
      },
    },
    ...(isRemote ? { jobLocationType: "TELECOMMUTE" } : {}),
  };

  const paragraphs = description
    .split("\n\n")
    .map((p) => `<p>${escapeXml(p).replace(/\n/g, "<br />")}</p>`)
    .join("\n      ");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeXml(row.title)} at ${escapeXml(row.company)} — Tech Internship Radar</title>
  <meta name="description" content="${escapeXml(`${row.title} at ${row.company} — ${row.location}`)}" />
  <link rel="canonical" href="${loc}" />
  <link rel="icon" type="image/svg+xml" href="../favicon.svg" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
  <p><a href="../index.html">&larr; Tech Internship Radar</a></p>
  <h1>${escapeXml(row.title)}</h1>
  <p>${escapeXml(row.company)} — ${escapeXml(row.location)}</p>
  <p><a href="${escapeXml(row.url)}" rel="noopener">Apply on ${escapeXml(row.source)}</a></p>
  <div>
      ${paragraphs}
  </div>
</body>
</html>
`;
}

function writeJobsSitemap(entries: JobPostingEntry[]): void {
  const body = entries
    .map((e) => `  <url>\n    <loc>${e.loc}</loc>\n    <lastmod>${e.lastmod}</lastmod>\n    <changefreq>daily</changefreq>\n  </url>`)
    .join("\n");
  writeFileSync(
    JOBS_SITEMAP_PATH,
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`,
  );
}

// Regenerated from scratch every run (not upserted) so a job that closes or
// stops matching loses its page immediately -- leaving a stale JobPosting
// page live past its validThrough is exactly what Google's freshness
// guidelines warn against.
function writeJobPostingPages(rows: JobRow[], maxAgeDays: number): void {
  rmSync(JOBS_DIR, { recursive: true, force: true });
  mkdirSync(JOBS_DIR, { recursive: true });

  const entries: JobPostingEntry[] = [];
  for (const row of rows) {
    const description = row.description ? cleanDescription(row.description) : "";
    if (!description) continue;
    writeFileSync(path.join(JOBS_DIR, `${row.id}.html`), buildJobPostingPage(row, description, maxAgeDays));
    entries.push({ loc: `${SITE_URL}jobs/${row.id}.html`, lastmod: row.first_seen_at });
  }
  writeJobsSitemap(entries);
}

export function exportJson(): number {
  const db = openDb();
  const { tiers } = loadTiers();
  const aliases = loadCompanyAliases();
  try {
    // Archived ("Missed It") rows are deliberately retained in the table but are
    // not live listings, so they're excluded here. They get their own export
    // once the UI section lands.
    const rows = db
      .prepare("SELECT * FROM jobs WHERE closed_at IS NULL")
      .all() as unknown as JobRow[];
    // Any row that matched at least one known keywords.json list is in scope --
    // not hardcoded to "internship" -- so a new list (e.g. "new-grad") is picked
    // up automatically with zero changes here, matching the schema's original
    // reuse-seam design (see types/job.ts).
    const jobs = rows
      .filter((row) => (JSON.parse(row.categories) as string[]).length > 0)
      .map((row) => ({
        id: row.id,
        title: row.title,
        company: row.company,
        companySlug: companySlug(row.company, aliases),
        location: row.location,
        country: row.country,
        url: row.url,
        source: row.source,
        postedDate: row.posted_date,
        season: row.season ?? undefined,
        advancedDegree: row.advanced_degree ? true : undefined,
        tags: JSON.parse(row.tags) as string[],
        categories: JSON.parse(row.categories) as string[],
        firstSeenAt: row.first_seen_at,
      }));

    // "Missed It" -- archived (closed) rows from top-tier companies,
    // newest-first, capped. Only the fields the UI needs; no need to carry
    // categories/tags for a listing that can no longer be applied to.
    const closedRows = db
      .prepare(
        "SELECT id, title, company, location, closed_at FROM jobs WHERE closed_at IS NOT NULL ORDER BY closed_at DESC",
      )
      .all() as unknown as ClosedRow[];
    const closed = closedRows
      .filter((row) => {
        const tier = tierForCompany(row.company, tiers);
        return tier !== null && MISSED_IT_TIERS.includes(tier.id);
      })
      .slice(0, CLOSED_LIMIT)
      .map((row) => ({
        id: row.id,
        title: row.title,
        company: row.company,
        companySlug: companySlug(row.company, aliases),
        location: row.location,
        closedAt: row.closed_at,
      }));

    // Company pages -- one JSON per company (not one aggregate blob), so a
    // page fetches only its own stats instead of every company's, and the
    // file doesn't grow unbounded as aggregator noise accumulates. Built from
    // the FULL history (both live and archived rows), unlike jobs/closed.json.
    const allRows = db
      .prepare("SELECT id, title, company, location, url, first_seen_at, closed_at FROM jobs")
      .all() as unknown as CompanyJobRow[];
    const summaries = buildCompanySummaries(allRows, tiers, aliases);
    mkdirSync(COMPANIES_DIR, { recursive: true });
    for (const summary of summaries) {
      writeFileSync(path.join(COMPANIES_DIR, `${summary.slug}.json`), JSON.stringify(summary, null, 2));
    }

    mkdirSync(path.dirname(OUT_PATH), { recursive: true });
    writeFileSync(OUT_PATH, JSON.stringify(jobs, null, 2));
    writeFileSync(CLOSED_PATH, JSON.stringify(closed, null, 2));
    writeFileSync(
      META_PATH,
      JSON.stringify({ generatedAt: new Date().toISOString(), hubCount: loadLocations().hubs.length }, null, 2),
    );
    writeFileSync(FEED_PATH, buildFeed(jobs));
    writeFileSync(FEED_HTML_PATH, buildFeedHtml(jobs));

    // Same scope as jobs.json (categories.length > 0) -- a job-detail page
    // should exist only for what's actually shown as a live listing.
    const jobIds = new Set(jobs.map((j) => j.id));
    writeJobPostingPages(rows.filter((row) => jobIds.has(row.id)), loadSettings().maxAgeDays);

    return jobs.length;
  } finally {
    db.close();
  }
}
