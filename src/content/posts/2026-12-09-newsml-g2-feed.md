---
title: "Chemomer launches news section and NewsML-G2 feed"
description: "www.chemomer.org now publishes dated news posts and emits a static NewsML-G2 feed at /news-data/newsml.xml for ingestion by the Ribose network hub."
date: 2026-12-09
canonicalPath: "/blog/2026-12-09-newsml-g2-feed"
schemaType: "BlogPosting"
---

This site now includes a dated news section at [/blog](/blog) for project updates related to chemomer.

Alongside the HTML pages, the site build emits a static, machine-readable NewsML-G2 feed at [/news-data/newsml.xml](/news-data/newsml.xml) together with per-article packages under `/news-data/articles/`. The Ribose network hub ingests this feed at build time, with canonical links pointing back to the corresponding post URLs on `www.chemomer.org`.
