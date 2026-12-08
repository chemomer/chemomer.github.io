# Migration notes — standard stack (issue #2)

Single-page hand-written static site → Astro 7 + Vite 8 + Vue islands + Tailwind 4,
deployed by GitHub Actions to GitHub Pages.

## Old → new mapping

| Before | After |
| --- | --- |
| `index.html` (whole page) | `src/pages/index.astro` (body copy, byte-identical) + `src/layouts/BaseLayout.astro` (HTML shell / head) |
| `<style>` block inlined in `index.html` | `src/styles/global.css` with Tailwind 4 (`@import "tailwindcss"`) and a `@layer base` parity layer carrying the old rules verbatim |
| (no build) | `npm run build` → `dist/` (never committed) |
| root `CNAME` | `public/CNAME` as well (root `CNAME` kept for the legacy deploy path) |
| (no 404 page) | `src/pages/404.astro` → `dist/404.html` |
| (no content pipeline) | `src/content.config.ts` + `src/content/posts/` (empty — ready for newsmlg2, issue #1) |

## Island / hydration map

| Component | Hydration | Notes |
| --- | --- | --- |
| `src/components/ThemeToggle.vue` | `client:load` | The only client-side JS on the page (plus Astro's island runtime). Renders server-side inside `<header>`. |
| Everything else | none | All markup is static HTML. Zero other client JS, no analytics. |

## Theming

- Tailwind 4 via `@tailwindcss/vite` (registered in `astro.config.mjs` under
  `vite.plugins` — required for Tailwind 4 in Astro; there is no `@astrojs/tailwind`
  integration for v4).
- Design tokens live in `@theme` plus the site's own CSS custom properties
  (`--paper`, `--ink`, `--muted`, `--accent`, `--accent-ink`, `--line`, `--mono`)
  in the `@layer base` parity layer.
- Dark mode is `[data-theme="dark"]` overrides of the same tokens — same accent
  hue, paper/ink inverted. The `#fff` figure/card surfaces in the parity layer
  get a dark-surface override after the parity layer.
- Zero-FOUC init: an inline `<script is:inline>` in `<head>` resolves the theme
  before first paint — `localStorage` key `theme` (`light` | `dark`), falling
  back to `prefers-color-scheme` — and writes `data-theme="light|dark"` on
  `<html>`.
- Toggle contract: a button inside `<header>` carrying `data-theme-toggle` and an
  `aria-label` containing "theme"; clicking flips the theme and persists it to
  `localStorage`.
- Light mode renders exactly like the pre-migration page. One parity patch:
  Tailwind preflight makes links inherit `text-decoration` (no underline), so
  the base layer restores the UA underline the old page had.

## Routes

| Route | Source | Notes |
| --- | --- | --- |
| `/` | `src/pages/index.astro` | The landing page. |
| `/404.html` | `src/pages/404.astro` | Served by GitHub Pages with status 404 for unknown URLs. |

No redirects needed.

## SEO delta (added — not present before)

The pre-migration page had only `<title>`, a meta description, and the favicon.
All of the following are **added — not present before**:

- `<link rel="canonical" href="https://www.chemomer.org/">`
- Open Graph tags (`og:type`, `og:url`, `og:title`, `og:description`)
- Twitter card tags (`twitter:card`, `twitter:title`, `twitter:description`)
- `public/robots.txt` (allow all + sitemap reference)
- `@astrojs/sitemap` → `dist/sitemap-index.xml` + `dist/sitemap-0.xml`

Preserved verbatim from the old page: the `<title>`
(`chemomer — a native InChI engine in Rust`), the meta description string, and
the inline SVG data-URI favicon. No JSON-LD (none existed).

## Deploy pipeline

- Before: GitHub Pages served `main:/` directly (legacy branch deploy).
- After: GitHub Actions builds with `npm ci && npm run build` and publishes
  `dist/` with `actions/upload-pages-artifact` + `actions/deploy-pages`
  (`.github/workflows/deploy.yml`, push to `main` + `workflow_dispatch`).
  PRs run `.github/workflows/ci.yml` (build + acceptance suite).
- The Pages source flip ("GitHub Actions") happens at ship time by the repo
  owner; nothing in this change touches repo settings.

## Implementation notes (why the config carries more than the spec lists)

- `vite.plugins: [tailwindcss()]` — required to run Tailwind 4's Vite plugin
  under Astro.
- `compressHTML: false` — Astro's default HTML compression collapses whitespace
  at text/inline-tag boundaries (e.g. the InChIKey block), which would break the
  byte-identical body-copy requirement.
- The favicon `<link>` is injected with `set:html` so the data-URI bytes survive
  exactly (Astro would otherwise entity-escape the attribute value).

## Follow-ups

1. Delete the root `CNAME` after the Pages cutover (the legacy branch deploy is
   still live; removing it early risks the custom domain).
2. newsmlg2 spoke adoption (issue #1): emit dated markdown entries into
   `src/content/posts/` (`title`, `description`, `date`, `canonicalPath`,
   `schemaType`) — the typed `posts` collection is already wired up.
