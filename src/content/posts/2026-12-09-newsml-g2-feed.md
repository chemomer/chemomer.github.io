---
date: 2026-12-09
canonicalPath: "/blog/2026-12-09-newsml-g2-feed"
schemaType: "BlogPosting"

title: "Chemomer: a native InChI engine in Rust"
description: "IUPAC InChI generation without the C toolkit — a native Rust engine with Python, TypeScript, and Ruby bindings."
---

The InChI — IUPAC's International Chemical Identifier — has historically meant linking against a C library. Chemomer is a native Rust implementation of InChI generation: no toolkit, no FFI ceremony, one engine.

Bindings exist for Python, TypeScript, and Ruby, and the [inchi-tests](https://github.com/chemomer/inchi-tests) corpus pins conformance so every binding produces the same identifiers for the same structures.

Chemomer is developed in the open under the [chemomer organization](https://github.com/chemomer) — source, bindings, and the test corpus.
