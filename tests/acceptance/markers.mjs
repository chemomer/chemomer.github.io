// Shared acceptance contracts for the standard-stack migration (issue #2).
//
// The content markers below are copied byte-stable from the pre-migration
// `index.html`. They are the equivalence contract the Astro build must keep,
// and they are also what `selftest.mjs` uses to craft its synthetic fixture,
// so the fixture and the checks can never drift apart.

export const TITLE_TEXT = 'chemomer — a native InChI engine in Rust';
export const TITLE_MARKER = `<title>${TITLE_TEXT}</title>`;

export const META_DESCRIPTION =
  'molfile in, InChI / AuxInfo / InChIKey out — byte-exact with the IUPAC InChI reference, gated by a shared conformance corpus.';

export const H1_TEXT = 'A native InChI engine, gated by the oracle it was built against.';

export const INCHI = 'InChI=1S/C9H17NO4/c1-7(11)14-8(5-9(12)13)6-10(2,3)4/h8H,5-6H2,1-4H3';

export const INCHIKEY_SKELETON = 'RDHQFKQIGNGIED';

export const CORPUS_ROW = 'identity/breadth-1';

export const FAVICON = 'data:image/svg+xml';

export const FOOTER = '© 2026 chemomer contributors — MIT';

export const PACKAGE_LINKS = [
  'https://github.com/chemomer/chemomer',
  'https://github.com/chemomer/inchi-tests',
  'https://github.com/chemomer/chemomer-ts',
  'https://github.com/chemomer/chemomer-py',
  'https://github.com/chemomer/chemomer-ruby',
];

export const PACKAGE_NAMES = [
  'chemomer',
  'inchi-tests',
  'chemomer-ts',
  'chemomer-py',
  'chemomer-ruby',
];

// Every badge image URL on the pre-migration page (img.shields.io).
// NOTE: the task text says "the five badge image URLs"; the current index.html
// carries exactly four (crates/v, npm/v, pypi/v, gem/v) — inchi-tests has no
// badge. All four byte-exact URLs are checked.
export const BADGE_URLS = [
  'https://img.shields.io/crates/v/chemomer.svg',
  'https://img.shields.io/npm/v/chemomer.svg',
  'https://img.shields.io/pypi/v/chemomer.svg',
  'https://img.shields.io/gem/v/chemomer.svg',
];

// "Analytics unchanged": the HTML must contain none of these.
export const ANALYTICS_TOKENS = [
  'googletagmanager',
  'gtag(',
  'google-analytics',
  'ga.js',
  'plausible',
  'fathom',
  'goatcounter',
];

export const SITE_DOMAIN = 'www.chemomer.org';
export const SITEMAP_NAME = 'sitemap-index.xml';
export const NOT_FOUND_PATH = '/definitely-not-a-page-xyz';

// Baseline content checks against the `/` response. `strings` must each appear
// verbatim; `hrefs` must each appear as a quoted href attribute value (the
// quoting disambiguates `.../chemomer` from `.../chemomer-ts`).
export const CONTENT_CHECKS = [
  { name: 'content:title', strings: [TITLE_MARKER] },
  { name: 'content:meta-description', strings: [META_DESCRIPTION] },
  { name: 'content:h1', strings: [H1_TEXT] },
  { name: 'content:inchi', strings: [INCHI] },
  { name: 'content:inchikey', strings: [INCHIKEY_SKELETON] },
  { name: 'content:corpus-row', strings: [CORPUS_ROW] },
  { name: 'content:package-links', strings: [...PACKAGE_NAMES], hrefs: PACKAGE_LINKS },
  { name: 'content:badges', strings: [...BADGE_URLS] },
  { name: 'content:favicon', strings: [FAVICON] },
  { name: 'content:footer', strings: [FOOTER] },
];
