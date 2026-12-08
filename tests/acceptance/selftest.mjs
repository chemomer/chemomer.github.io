#!/usr/bin/env node
// Self-test for the acceptance suite (issue #2).
//
//   node tests/acceptance/selftest.mjs
//
// Proves the full-mode checks can fail. Builds a synthetic fixture root in a
// temp directory (never committed) that makes every full-mode check pass, runs
// `run.mjs --root <fixture> --skip-build` against it, then mutates one fact at
// a time and asserts the SPECIFIC check fails (and only that one).
//
// Prints its own `Summary: N/N passed` and exits 0 iff every mutation was
// detected. Dependency-free: node builtins only.

import { spawnSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BADGE_URLS,
  CORPUS_ROW,
  FAVICON,
  FOOTER,
  H1_TEXT,
  INCHI,
  INCHIKEY_SKELETON,
  META_DESCRIPTION,
  PACKAGE_LINKS,
  PACKAGE_NAMES,
  SITE_DOMAIN,
  TITLE_MARKER,
} from './markers.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const RUN = path.join(SCRIPT_DIR, 'run.mjs');

// ---------------------------------------------------------------------------
// fixture
// ---------------------------------------------------------------------------

function fixtureIndexHtml() {
  const packages = PACKAGE_LINKS.map(
    (href, i) => `<h3><a href="${href}">${PACKAGE_NAMES[i]}</a></h3>`,
  ).join('\n      ');
  const badges = BADGE_URLS.map((url) => `<img src="${url}" alt="badge">`).join('\n      ');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
${TITLE_MARKER}
<meta name="description" content="${META_DESCRIPTION}">
<link rel="icon" href="data:image/svg+xml,fixture">
</head>
<body>
<header>
  <a class="wordmark" href="/">chemo<b>mer</b></a>
  <button data-theme-toggle aria-label="Toggle theme">Theme</button>
</header>
<main>
<h1>${H1_TEXT}</h1>
<code>${INCHI}</code>
<code>${INCHIKEY_SKELETON}</code>
<code>${CORPUS_ROW} — acetylcholine, oracle-recorded</code>
  ${packages}
  ${badges}
</main>
<footer><span>${FOOTER}</span></footer>
</body>
</html>
`;
}

async function buildFixture(siteDir) {
  await fs.mkdir(path.join(siteDir, 'assets'), { recursive: true });
  await fs.writeFile(path.join(siteDir, 'index.html'), fixtureIndexHtml());
  await fs.writeFile(path.join(siteDir, '404.html'), '<!doctype html><title>404</title><p>Not found</p>\n');
  await fs.writeFile(path.join(siteDir, 'CNAME'), `${SITE_DOMAIN}\n`);
  await fs.writeFile(path.join(siteDir, 'sitemap-index.xml'), '<sitemapindex></sitemapindex>\n');
  await fs.writeFile(
    path.join(siteDir, 'assets', 'site.css'),
    ':root { --paper: #fff; }\n[data-theme="dark"] { --paper: #111; }\n',
  );
}

// ---------------------------------------------------------------------------
// mutations: (name, expected failing check, function over the fixture)
// ---------------------------------------------------------------------------

const CASES = [
  { name: 'clean-fixture', expectFail: [], mutate: async () => {} },
  {
    name: 'remove-theme-toggle',
    expectFail: ['theme-toggle'],
    mutate: async (siteDir) => {
      const p = path.join(siteDir, 'index.html');
      const html = await fs.readFile(p, 'utf8');
      await fs.writeFile(p, html.replace(' data-theme-toggle', ''));
    },
  },
  {
    name: 'remove-dark-css',
    expectFail: ['dark-selectors'],
    mutate: async (siteDir) => {
      await fs.rm(path.join(siteDir, 'assets', 'site.css'));
    },
  },
  {
    name: 'delete-404',
    expectFail: ['404-behavior'],
    mutate: async (siteDir) => {
      await fs.rm(path.join(siteDir, '404.html'));
    },
  },
  {
    name: 'drop-content-marker',
    expectFail: ['content:corpus-row'],
    mutate: async (siteDir) => {
      const p = path.join(siteDir, 'index.html');
      const html = await fs.readFile(p, 'utf8');
      await fs.writeFile(p, html.replace(CORPUS_ROW, 'identity/removed'));
    },
  },
  {
    name: 'wrong-cname',
    expectFail: ['domain-plumbing'],
    mutate: async (siteDir) => {
      await fs.writeFile(path.join(siteDir, 'CNAME'), 'example.com\n');
    },
  },
];

// ---------------------------------------------------------------------------
// harness
// ---------------------------------------------------------------------------

function runSuite(siteDir) {
  const r = spawnSync(process.execPath, [RUN, '--root', siteDir, '--skip-build'], {
    encoding: 'utf8',
  });
  const passed = [];
  const failed = [];
  for (const line of (r.stdout || '').split('\n')) {
    const p = line.match(/^PASS (\S+)$/);
    if (p) passed.push(p[1]);
    const f = line.match(/^FAIL (\S+): (.*)$/);
    if (f) failed.push(f[1]);
  }
  return { status: r.status, passed, failed, stdout: r.stdout || '', stderr: r.stderr || '' };
}

function sameSet(a, b) {
  return a.length === b.length && [...a].sort().join('\n') === [...b].sort().join('\n');
}

async function main() {
  const tmpBase = await fs.mkdtemp(path.join(os.tmpdir(), 'chemomer-acceptance-selftest-'));
  const results = [];
  try {
    for (const [i, testCase] of CASES.entries()) {
      const siteDir = path.join(tmpBase, `case-${i}`);
      await buildFixture(siteDir);
      await testCase.mutate(siteDir);

      const run = runSuite(siteDir);
      let detail = '';
      if (testCase.expectFail.length === 0) {
        const ok = run.status === 0 && run.failed.length === 0;
        if (!ok) {
          detail = `expected all checks to pass, got exit ${run.status}, failed: ${run.failed.join(', ') || 'none'}`;
        }
        results.push({ name: testCase.name, ok, detail, run });
      } else {
        const ok = run.status === 1 && sameSet(run.failed, testCase.expectFail);
        if (!ok) {
          detail = `expected exit 1 with exactly [${testCase.expectFail.join(', ')}] failing, got exit ${run.status}, failed: [${run.failed.join(', ')}]`;
        }
        results.push({ name: testCase.name, ok, detail, run });
      }
    }
  } finally {
    await fs.rm(tmpBase, { recursive: true, force: true });
  }

  for (const r of results) {
    console.log(r.ok ? `PASS selftest:${r.name}` : `FAIL selftest:${r.name}: ${r.detail}`);
    if (!r.ok) {
      console.error('--- run.mjs stdout ---');
      console.error(r.run.stdout);
      console.error('--- run.mjs stderr ---');
      console.error(r.run.stderr);
    }
  }
  const passed = results.filter((r) => r.ok).length;
  console.log(`Summary: ${passed}/${results.length} passed`);
  process.exit(passed === results.length ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
