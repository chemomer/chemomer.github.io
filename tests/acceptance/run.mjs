#!/usr/bin/env node
// Acceptance suite for the standard-stack migration (issue #2).
//
//   node tests/acceptance/run.mjs
//       full mode: `npm ci` + `npm run build` in the repo root, serve dist/,
//       run every check.
//   node tests/acceptance/run.mjs --skip-build
//       full mode reusing the existing dist/ (asserts the served root has
//       index.html).
//   node tests/acceptance/run.mjs --baseline --root <dir>
//       equivalence-only checks against the given root (default `.`); no build.
//   --root <dir> also overrides the served directory in full mode.
//
// Output: one line per check (`PASS <name>` / `FAIL <name>: <detail>`), then
// `Summary: N/N passed`. Exit code 0 iff every check passed.
//
// Serving semantics are GitHub-Pages-like over node:http: request path -> file
// if it exists; directory -> index.html inside it; otherwise <root>/404.html
// with HTTP 404 if it exists, else a plain 404. `/` maps to index.html.

import { createServer } from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

import {
  ANALYTICS_TOKENS,
  CONTENT_CHECKS,
  NOT_FOUND_PATH,
  SITE_DOMAIN,
  SITEMAP_NAME,
} from './markers.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));

const BAD_TRACKED_SEGMENTS = new Set(['dist', '.astro', 'node_modules']);

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function usage(message) {
  if (message) console.error(`error: ${message}`);
  console.error(
    'usage: node tests/acceptance/run.mjs [--skip-build] [--baseline] [--root <dir>]',
  );
  process.exit(2);
}

function parseArgs(argv) {
  const opts = { mode: 'full', skipBuild: false, root: null };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--baseline') opts.mode = 'baseline';
    else if (a === '--skip-build') opts.skipBuild = true;
    else if (a === '--root') {
      i += 1;
      if (i >= argv.length) usage('--root requires a directory');
      opts.root = argv[i];
    } else usage(`unknown argument: ${a}`);
  }
  return opts;
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function gitTopLevel(dir) {
  const r = spawnSync('git', ['-C', dir, 'rev-parse', '--show-toplevel'], {
    encoding: 'utf8',
  });
  return r.status === 0 ? r.stdout.trim() : null;
}

function tail(text, lines = 15) {
  const all = (text || '').trim().split('\n');
  const tailLines = all.slice(-lines);
  return tailLines.length ? `\n${tailLines.join('\n')}` : '';
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

async function statOrNull(p) {
  try {
    return await fs.stat(p);
  } catch {
    return null;
  }
}

async function readOrNull(p) {
  try {
    return await fs.readFile(p, 'utf8');
  } catch {
    return null;
  }
}

// GitHub-Pages-like static server over the chosen root.
function startServer(root) {
  return new Promise((resolve, reject) => {
    const server = createServer(async (req, res) => {
      try {
        const url = new URL(req.url || '/', 'http://localhost');
        let pathname;
        try {
          pathname = decodeURIComponent(url.pathname);
        } catch {
          pathname = url.pathname;
        }
        const target = path.resolve(root, `.${pathname}`);
        const inside = target === root || target.startsWith(root + path.sep);

        let file = null;
        if (inside) {
          const st = await statOrNull(target);
          if (st && st.isFile()) file = target;
          else if (st && st.isDirectory()) {
            const idx = path.join(target, 'index.html');
            const idxSt = await statOrNull(idx);
            if (idxSt && idxSt.isFile()) file = idx;
          }
        }

        if (file) {
          res.writeHead(200, {
            'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
          });
          res.end(await fs.readFile(file));
          return;
        }

        const notFound = path.join(root, '404.html');
        const nfSt = await statOrNull(notFound);
        if (nfSt && nfSt.isFile()) {
          res.writeHead(404, { 'content-type': MIME['.html'] });
          res.end(await fs.readFile(notFound));
          return;
        }
        res.writeHead(404, { 'content-type': MIME['.txt'] });
        res.end('Not Found');
      } catch (err) {
        res.writeHead(500, { 'content-type': MIME['.txt'] });
        res.end(String(err));
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

async function fetchText(port, pathname) {
  const res = await fetch(`http://127.0.0.1:${port}${pathname}`);
  return { status: res.status, body: await res.text() };
}

async function* walkCss(dir) {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return; // served root missing (e.g. a failed build): nothing to scan
  }
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walkCss(p);
    else if (entry.isFile() && entry.name.endsWith('.css')) yield p;
  }
}

// ---------------------------------------------------------------------------
// checks
// ---------------------------------------------------------------------------

function contentCheck(check, body) {
  const missing = [];
  for (const s of check.strings || []) if (!body.includes(s)) missing.push(s);
  for (const href of check.hrefs || []) {
    const q = `href="${href}"`;
    const sq = `href='${href}'`;
    if (!body.includes(q) && !body.includes(sq)) missing.push(q);
  }
  return missing.length === 0
    ? { ok: true }
    : { ok: false, detail: `missing: ${missing.join(' | ')}` };
}

function checkThemeToggle(html) {
  const headerMatch = html.match(/<header\b[^>]*>([\s\S]*?)<\/header>/i);
  if (!headerMatch) return { ok: false, detail: 'no <header> element in index.html' };
  const tags = headerMatch[1].match(/<[a-zA-Z][^>]*>/g) || [];
  const seen = [];
  for (const tag of tags) {
    if (!/(?:^|\s)data-theme-toggle(?=[\s=/>]|$)/.test(tag)) continue;
    const labelMatch = tag.match(/aria-label\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const label = labelMatch ? labelMatch[1] ?? labelMatch[2] ?? '' : null;
    if (label !== null && /theme/i.test(label)) return { ok: true };
    seen.push(label === null ? 'data-theme-toggle without aria-label' : `aria-label=${JSON.stringify(label)}`);
  }
  return {
    ok: false,
    detail:
      seen.length === 0
        ? 'no element with a data-theme-toggle attribute inside <header>'
        : `toggle element fails /theme/i aria-label contract: ${seen.join('; ')}`,
  };
}

async function checkDarkSelectors(root) {
  const found = [];
  for await (const file of walkCss(root)) {
    const css = (await fs.readFile(file, 'utf8')) || '';
    const flat = css.replace(/["']/g, '');
    if (flat.includes('[data-theme=dark]') || css.includes('.dark')) {
      found.push(path.relative(root, file));
    }
  }
  return found.length > 0
    ? { ok: true }
    : {
        ok: false,
        detail: `no .css file under ${root} contains [data-theme=dark], [data-theme="dark"] or .dark`,
      };
}

function checkNoCommittedBuildOutput(root) {
  const repo = gitTopLevel(root) || gitTopLevel(SCRIPT_DIR);
  if (!repo) return { ok: false, detail: 'not a git repository' };
  const r = spawnSync('git', ['-C', repo, 'ls-files'], { encoding: 'utf8' });
  if (r.status !== 0) {
    return { ok: false, detail: `git ls-files failed in ${repo}${tail(r.stderr)}` };
  }
  const offending = r.stdout
    .split('\n')
    .filter(Boolean)
    .filter((f) => f.split('/').some((seg) => BAD_TRACKED_SEGMENTS.has(seg)));
  return offending.length === 0
    ? { ok: true }
    : {
        ok: false,
        detail: `tracked build output in ${repo}: ${offending.join(', ')}`,
      };
}

// Default full mode: the build steps. These run BEFORE the served root is
// validated — with no pre-existing dist/ the build is what creates it, so the
// root cannot be checked until `npm ci` + `npm run build` have run.
function runBuildSteps({ repoRoot, report }) {
  console.error(`running: npm ci (cwd ${repoRoot})`);
  const ci = spawnSync('npm', ['ci'], { cwd: repoRoot, encoding: 'utf8' });
  report(
    'build:npm-ci',
    ci.status === 0,
    ci.status === 0 ? '' : `exit status ${ci.status}${tail(ci.stderr || ci.stdout)}`,
  );
  console.error(`running: npm run build (cwd ${repoRoot})`);
  const build = spawnSync('npm', ['run', 'build'], { cwd: repoRoot, encoding: 'utf8' });
  report(
    'build:npm-run-build',
    build.status === 0,
    build.status === 0 ? '' : `exit status ${build.status}${tail(build.stderr || build.stdout)}`,
  );
}

async function runChecks({ mode, skipBuild, root, port, report }) {
  // -- build (default-mode builds already ran in main) -------------------
  if (mode === 'full' && skipBuild) {
    const st = await statOrNull(path.join(root, 'index.html'));
    report(
      'build:served-index',
      Boolean(st && st.isFile()),
      st && st.isFile() ? '' : `no index.html in served root ${root}`,
    );
  }

  // -- 1. route ----------------------------------------------------------
  const home = await fetchText(port, '/');
  const titleMatch = home.body.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim() : '';
  const routeOk = home.status === 200 && title.length > 0;
  const routeDetail =
    home.status !== 200
      ? `GET / returned HTTP ${home.status}`
      : title.length > 0
        ? ''
        : '<title> missing or empty';
  report('root-200-title', routeOk, routeDetail);

  // -- 2. content markers -----------------------------------------------
  for (const check of CONTENT_CHECKS) {
    const r = contentCheck(check, home.body);
    report(check.name, r.ok, r.detail || '');
  }

  // -- 3. analytics unchanged -------------------------------------------
  const lower = home.body.toLowerCase();
  const analyticsHits = ANALYTICS_TOKENS.filter((t) => lower.includes(t));
  report(
    'analytics-unchanged',
    analyticsHits.length === 0,
    analyticsHits.length === 0 ? '' : `analytics tokens found: ${analyticsHits.join(', ')}`,
  );

  if (mode === 'baseline') return;

  // -- 4. theme toggle ---------------------------------------------------
  const indexHtml = (await readOrNull(path.join(root, 'index.html'))) || '';
  const toggle = checkThemeToggle(indexHtml);
  report('theme-toggle', toggle.ok, toggle.detail || '');

  // -- 5. dark selectors in built CSS ------------------------------------
  const dark = await checkDarkSelectors(root);
  report('dark-selectors', dark.ok, dark.detail || '');

  // -- 6. 404 behavior ---------------------------------------------------
  const nfFile = await statOrNull(path.join(root, '404.html'));
  const nfPage = await fetchText(port, NOT_FOUND_PATH);
  const nfOk = Boolean(nfFile && nfFile.isFile()) && nfPage.status === 404;
  const nfDetail =
    !nfFile || !nfFile.isFile()
      ? `404.html missing in served root ${root}`
      : nfPage.status !== 404
        ? `GET ${NOT_FOUND_PATH} returned HTTP ${nfPage.status}`
        : '';
  report('404-behavior', nfOk, nfDetail);

  // -- 8. no committed build output --------------------------------------
  const tracked = checkNoCommittedBuildOutput(root);
  report('no-committed-build-output', tracked.ok, tracked.detail || '');

  // -- 9. domain / artifact plumbing -------------------------------------
  const cname = await readOrNull(path.join(root, 'CNAME'));
  const sitemap = await statOrNull(path.join(root, SITEMAP_NAME));
  const plumbingDetail = [];
  if (cname === null) plumbingDetail.push(`CNAME missing in served root ${root}`);
  else if (cname.trim() !== SITE_DOMAIN) {
    plumbingDetail.push(`CNAME is ${JSON.stringify(cname.trim())}, expected ${SITE_DOMAIN}`);
  }
  if (!sitemap || !sitemap.isFile()) plumbingDetail.push(`${SITEMAP_NAME} missing in served root ${root}`);
  report('domain-plumbing', plumbingDetail.length === 0, plumbingDetail.join('; '));
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

async function main() {
  const opts = parseArgs(process.argv.slice(2));

  const repoRoot = gitTopLevel(SCRIPT_DIR) || process.cwd();
  const root =
    opts.root !== null
      ? path.resolve(opts.root)
      : opts.mode === 'baseline'
        ? path.resolve('.')
        : path.join(repoRoot, 'dist');

  const results = [];
  const report = (name, ok, detail) => {
    results.push({ name, ok });
    console.log(ok ? `PASS ${name}` : `FAIL ${name}: ${detail}`);
  };

  // Fixed ordering: in default full mode the builds run FIRST. With no
  // pre-existing dist/ they are what create the served root, so the root
  // pre-check must not abort the run before they execute. If the build fails
  // to produce the root, the checks below report it and the run exits 1.
  const buildsCreateRoot = opts.mode === 'full' && !opts.skipBuild;
  if (buildsCreateRoot) runBuildSteps({ repoRoot, report });

  const rootSt = await statOrNull(root);
  if ((!rootSt || !rootSt.isDirectory()) && !buildsCreateRoot) {
    // Baseline mode and --skip-build validate the served root as-is.
    console.error(`error: served root is not a directory: ${root}`);
    process.exit(2);
  }

  const { server, port } = await startServer(root);

  try {
    await runChecks({ ...opts, root, port, report });
  } finally {
    server.close();
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
  }

  const passed = results.filter((r) => r.ok).length;
  console.log(`Summary: ${passed}/${results.length} passed`);
  process.exit(passed === results.length ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
