# chemomer.github.io

The landing page for [chemomer](https://github.com/chemomer) — a native InChI
engine in Rust, gated by the IUPAC InChI reference conformance corpus. Served
at <https://www.chemomer.org>.

## Stack

- [Astro 7](https://astro.build) (static output) with Vite 8
- [Tailwind CSS 4](https://tailwindcss.com) via `@tailwindcss/vite`
- [Vue 3](https://vuejs.org) islands (`@astrojs/vue`) — one island, the theme toggle
- Typed content collections (`src/content.config.ts`) for future posts

## Commands

```sh
npm ci            # install (Node 24)
npm run dev       # dev server
npm run build     # build static site into dist/
npm run preview   # preview the built site
```

## Tests

Acceptance tests live at `tests/acceptance/run.mjs` and run with bare Node 24:

```sh
node tests/acceptance/run.mjs
```

See `MIGRATION-NOTES.md` for the standard-stack migration notes.
