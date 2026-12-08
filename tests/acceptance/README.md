# Acceptance suite — standard-stack migration (issue #2)

Validates the migration to the standard stack (Astro 7 static output + Vite 8 +
Vue islands + Tailwind 4) against the acceptance criteria of
chemomer/chemomer.github.io#2:

- All existing routes return 200 with equivalent content, light + dark.
- `npm ci && npm run build` green; no committed build output.
- Pagefind/search optional; analytics unchanged.

No dependencies: `node` builtins only (Node 18+).

## Running

```sh
# Full mode: npm ci && npm run build in the repo root, serve dist/, all checks.
node tests/acceptance/run.mjs

# Full mode reusing an existing build (asserts the served root has index.html).
node tests/acceptance/run.mjs --skip-build

# Baseline mode: equivalence-only checks against the pre-migration static site.
# No build runs. Use this against the current index.html + CNAME checkout.
node tests/acceptance/run.mjs --baseline --root .

# Self-test: proves the full-mode checks can fail (synthetic fixture in a
# temp directory, never committed). Exits 0 iff every mutation is detected.
node tests/acceptance/selftest.mjs
```

`--root <dir>` overrides the served directory in either mode (full mode
defaults to `dist/` in the repo root; baseline mode defaults to `.`).

In default full mode the `npm ci` / `npm run build` steps run **before** the
served root is validated: the build is what creates `dist/`, so a clean
checkout must not abort first. If the build fails to produce the root, the
checks report it and the run exits 1.

Output is one line per check — `PASS <name>` or `FAIL <name>: <detail>` — then
`Summary: N/N passed`. Exit code 0 iff every check passed.

### Serving semantics

GitHub-Pages-like, over `node:http` from the chosen root: request path → file
if it exists; directory → `index.html` inside it; otherwise `<root>/404.html`
with HTTP 404 if it exists, else a plain 404. `/` maps to `index.html`.

## Check inventory

Baseline mode (equivalence — must pass against the pre-migration static site):

| Check | Verifies |
| --- | --- |
| `root-200-title` | `GET /` returns 200 and its `<title>` is non-empty |
| `content:title` | `<title>chemomer — a native InChI engine in Rust</title>` byte-stable |
| `content:meta-description` | meta description sentence byte-stable |
| `content:h1` | hero h1 text byte-stable |
| `content:inchi` | the example InChI string byte-stable |
| `content:inchikey` | InChIKey skeleton `RDHQFKQIGNGIED` |
| `content:corpus-row` | corpus row `identity/breadth-1` |
| `content:package-links` | the five package `href="…"` values and their names |
| `content:badges` | the `img.shields.io` badge image URLs (crates/v, npm/v, pypi/v, gem/v) |
| `content:favicon` | the `data:image/svg+xml` favicon |
| `content:footer` | footer `© 2026 chemomer contributors — MIT` |
| `analytics-unchanged` | HTML contains none of: googletagmanager, `gtag(`, google-analytics, ga.js, plausible, fathom, goatcounter |

Full mode adds:

| Check | Verifies |
| --- | --- |
| `build:npm-ci`, `build:npm-run-build` | exit status of `npm ci` and `npm run build` in the repo root (default mode; replaced by the single `build:served-index` check with `--skip-build`) |
| `theme-toggle` | see contract below |
| `dark-selectors` | see contract below |
| `404-behavior` | `404.html` exists in the served root AND an unknown path (`/definitely-not-a-page-xyz`) returns HTTP 404 |
| `no-committed-build-output` | `git ls-files` contains no path with a `dist`, `.astro`, or `node_modules` segment (run in the repository containing the served root, falling back to the repository containing this suite) |
| `domain-plumbing` | `CNAME` in the served root trims to exactly `www.chemomer.org` and `sitemap-index.xml` exists there |

The content markers are defined in `markers.mjs`, copied byte-stable from the
pre-migration `index.html` (em dashes, `©`, and the InChI string included).

## Contracts pinned by the coordinator

**Theme toggle (check `theme-toggle`):** `index.html` must contain, inside its
`<header>…</header>`, an element with a `data-theme-toggle` attribute whose
`aria-label` matches `/theme/i`. Example:

```html
<header>
  ...
  <button data-theme-toggle aria-label="Toggle theme">…</button>
</header>
```

**Dark selectors (check `dark-selectors`):** some `.css` file under the served
root must contain `[data-theme=dark]`, `[data-theme="dark"]`, or `.dark`.

Both contracts are also fixed in the implementation worker's spec; do not
change them here.

## Self-test

`selftest.mjs` builds a synthetic fixture root in a temp directory that makes
every full-mode check pass (`--root <fixture> --skip-build` → all green), then
mutates one fact at a time and asserts the specific check — and only that one —
fails:

| Mutation | Expected failing check |
| --- | --- |
| remove the `data-theme-toggle` attribute | `theme-toggle` |
| remove the dark-mode `.css` | `dark-selectors` |
| delete `404.html` | `404-behavior` |
| drop the `identity/breadth-1` content marker | `content:corpus-row` |
| write a wrong `CNAME` | `domain-plumbing` |

It prints `PASS selftest:<case>` per case and `Summary: N/N passed`, exiting 0
iff every mutation was detected.

## Notes

- `content:badges` checks the four badge image URLs that exist on the
  pre-migration page (crates/v, npm/v, pypi/v, gem/v); the inchi-tests card has
  no badge.
- Pagefind/search is optional per the acceptance criteria and is not checked.
