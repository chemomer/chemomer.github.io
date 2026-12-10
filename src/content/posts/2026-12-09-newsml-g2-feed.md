---
date: 2026-12-09
canonicalPath: "/blog/2026-12-09-newsml-g2-feed"
schemaType: "BlogPosting"


title: "Chemomer: a native Rust engine for the IUPAC International Chemical Identifier"
description: "A native Rust engine for InChI generation, with no third-party binary at runtime, conformance-gated by a 5,627-fixture oracle corpus."
---

Generation of the InChI — the IUPAC International Chemical Identifier — has
historically required a project to link against the reference C toolkit.
Chemomer is a native Rust engine for InChI generation, with no third-party
binary at runtime, and Python, TypeScript, and Ruby bindings over the same
core.

The identifier is made trustworthy by what it is pinned to. Chemomer is
gated by the shared oracle corpus inchi-tests, 5,627 identity fixtures
recorded from IUPAC inchi-1 (MIT) and pinned in continuous integration at
v0.3.41; the IUPAC binary serves as a test oracle only and is never shipped or
executed by the engine.

Every standard layer is implemented: molecular
formula, proton accounting with /p, canonical ranking with /c, mobile-H
groups, the tetrahedral layers /t, /m and /s, and double-bond stereo with /b.
Chemomer is developed under the chemomer organization, together with the test
corpus.
