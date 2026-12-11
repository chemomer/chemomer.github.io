---
date: 2026-12-09
canonicalPath: "/blog/2026-12-09-introducing-chemomer"
schemaType: "BlogPosting"
title: "Chemomer: a native Rust engine for the IUPAC International Chemical Identifier"
description: "Chemomer generates InChI, AuxInfo, and InChIKey from molfiles in native Rust — byte-exact against the IUPAC InChI 1.07.5 reference under a 116,047-fixture oracle corpus — with Python, TypeScript, and Ruby bindings over one core, and no third-party binary at runtime."
---

The IUPAC International Chemical Identifier — InChI — is the string that
turns a drawn structure into a canonical name a computer can compare. Two
depictions of the same molecule, drawn differently by different hands in
different editors, produce the same InChI; two molecules that differ by a
single stereocenter produce different ones. The identifier's layered
syntax carries the chemistry explicitly: the molecular formula in Hill
order, the connections table that describes the skeleton, the fixed and
mobile hydrogen layers, the proton layer, the double-bond and tetrahedral
stereo layers with their parity descriptors, and the compression of the
whole into the fixed-width InChIKey that databases index. Databases,
patent filings, publisher systems, and repositories join on the key,
which is why a generator's agreement with the reference is not an
implementation detail but the identifier's whole value. Because the
identifier is computed by canonicalization — an algorithm that sorts
atoms and hydrogens into a canonical numbering — it is produced by
software, and its correctness is not a matter of interpretation.

That software has been the identifier's constraint. The reference
implementation, maintained under the authority of IUPAC and the InChI
Trust and published as the inchi-1 codebase, is a C program, and
projects that generate identifiers have therefore linked against it: a C
toolkit in the build, a binary in the deployment, an FFI boundary in
every language that wants an identifier, and a memory-unsafe dependency
inside processes whose safety story the identifier inherits. The costs
compound across the deployment matrix — a linking project must build the
toolkit on every platform it targets, package it in every artifact it
ships, and audit a C codebase it did not write — and they fall hardest on
the environments where identifiers are most useful: managed runtimes,
browser hosts, and serverless platforms where a bundled native binary is
the exception that must be justified. WebAssembly and Python wheels have
narrowed the gap, but a wrapper around the C toolkit is still the C
toolkit, with its build and its memory model, one boundary further away.

The alternative of reimplementing the canonicalization has been
unattractive
for the same reason any reimplementation of a canonical algorithm is:
without a rigorous oracle, a reimplementation produces identifiers that
are almost always right, which is another way of saying that it cannot
be trusted at all. The identifier's value is its canonicity — the
guarantee that the same structure always yields the same string — and a
generator that disagrees with the reference on even a small class of
structures breaks joins across databases that do use the reference. The
problem is therefore not writing the algorithm; it is proving, for every
structure class the format covers, that the reimplementation and the
reference cannot be told apart.

Chemomer is the reimplementation done with the oracle. It is a native
Rust engine that generates InChI, AuxInfo, and InChIKey from molfile
input, with no native third-party binary at runtime, and it is gated by a
shared corpus of 116,047 recorded identity fixtures against the IUPAC
reference implementation, at release 1.07.5, byte for byte. The IUPAC
binary serves as a test oracle in continuous integration and is never
shipped or executed by the engine; what the project distributes is
identifier-generating Rust, and what it asserts about that Rust is the
recorded agreement with the reference.

## The engine

The engine is organized as a single core crate built as both a library
and a C-compatible dynamic library, with the identifier's layers as its
internal registry of stages. The Rust interface is direct: an engine is
constructed from a molfile, and the caller reads the segments, the
identifier string, the AuxInfo string, and the InChIKey from it. A C
application binary interface exposes the same operations as five
functions — structure conversion, identifier, AuxInfo, key, and the
string-freeing and error-reading companions — so that any language with a
C foreign-function interface can operate the engine without new bridging
work, and a WebAssembly feature compiles the same core for sandboxed and
browser hosts. The C interface carries its own error discipline — a
last-error read paired with the operations that can fail — so a caller
never inspects engine state through undocumented means.

The binding packages are deliberately thin, because the architecture's
claim is that there is one engine. The Python package wraps the core
with PyO3 and maturin and publishes compiled wheels; the TypeScript
package compiles the core to WebAssembly and ships one universal npm
package; the Ruby package binds the C interface over the dynamic library
as a runtime artifact. Each binding adds a calling convention, not a
second implementation, and the byte-for-byte gates run at the engine, so
a fixture that passes at the core passes at every binding built from it.
The integration is already in use across the ecosystem: the AsciiChem
notation engine calls this same core through the C interface as the
identifier backend for its chemical structures, and both projects pin
the same corpus releases in their continuous integration, so the
identifier computed for a structure drawn in AsciiChem and the identifier
recorded in a Chemomer fixture are verified against the same oracle.

## Layer coverage

The engine implements the identifier's standard layers end to end. The
formula layer emits Hill order. The connections layer implements the
canonicalization of the reference algorithm — the part of InChI whose
reimplementation is the hard part, because the canonical numbering must
match the reference's choices exactly for the strings to agree. The
hydrogen layers handle fixed hydrogens and the mobile-H groups whose
tautomerism the format represents explicitly; the proton layer standardizes
the ±1 proton accounting that the format's `/p` layer records; the
tetrahedral layers carry the stereo descriptors `/t`, `/m`, and `/s`; and
the double-bond layer carries `/b`. The InChIKey is derived with a
dependency-free SHA-256 implementation, so the key — the hash layer that
databases actually join on — has no cryptographic dependency of its own.

The engine also implements the reaction extension: RInChI for reactions
recorded as RXN and RD files, emitting the identifier's five reaction
lines, with decoding back to structured form. And the boundaries are
stated rather than implied: isotopic layer `/i` generation and charges
beyond ±1 per atom are recorded as excluded classes, named in the suite
documentation as the gates that define what the byte-for-byte claim
covers. The exclusions are a property of the discipline, not a hidden
limit: a caller whose structures fall inside the covered classes operates
under the byte-for-byte guarantee, and a caller whose structures fall
outside it can determine that from the published gate list before
depending on the engine.

The layer registry is also the map by which the project reports status.
Each implemented layer is gated by fixtures of its own kind, and the
project's status statement — that all twenty-one gates are green — is a
statement about the registry: every covered layer kind, exercised by its
fixtures, agreeing with the reference byte for byte. The registry
structure means coverage is granular and auditable; a reader of the
repository can see which layer kinds are gated, which fixtures exercise
them, and which exclusions stand, without interpreting prose.

## The oracle

The corpus that gates the engine is a project of its own, and its
discipline is the project's central claim. The inchi-tests repository
records identity fixtures: structures paired with the identifier strings
that the IUPAC reference produces for them, recorded by a harness that
drives the reference implementation as a black box. The corpus grew from
1,559 fixtures in its earliest recorded release through successive
breadth expansions to 116,047 fixtures at its current release, and the
breadth tranches were harvested from PubChem under a triple-agreement
rule — a fixture enters the corpus only when the recording gem, the
reference binary, and PubChem's own published identifier agree. The
corpus ships identifier strings, never code from the reference, which
keeps the distribution clean of the IUPAC codebase and keeps the oracle
where it belongs, in the test harness.

The triple-agreement rule is worth pausing on, because it is what makes
the corpus evidence rather than output. A harness that recorded only the
reference's answers would certify only its own recording; by requiring
that PubChem — an independent pipeline over the largest structure
collection in the public domain — agree with the reference before a
fixture is admitted, the corpus rules out recording errors and captures
the agreement of the identifier ecosystem as it actually operates. The
resulting corpus is therefore usable by more than this engine: any
InChI-generating implementation can adopt it as a conformance target,
which is the position the corpus holds in the wider stack.

Continuous integration consumes the corpus as the definition of done.
The pipeline checks out the corpus at a pinned release, runs the full
engine test suite in locked release mode, and requires a byte-for-byte
match, per layer kind, between every generated string and its recorded
fixture. Failures are managed through a triage ledger whose entries are
dated debts: a fixture may be skipped only with a recorded reason and
date, and a triaged fixture that begins passing again blocks the build,
so the ledger cannot silently accumulate slack. At the current engine
release the project's own status statement is that all twenty-one gates
are green and the triage ledger is empty.

The engine's origin lies one organization over, in the AsciiChem
project's identifier work, where the first Rust implementation and the
recording harness were built, and the corpus and its consumers were
subsequently established as an independent organization so that the
oracle could serve every implementation of the identifier rather than
one. The lineage remains visible in the repositories, and the sharing is
operational rather than historical: the corpus releases that gate
Chemomer's builds are the same releases that gate the AsciiChem stack's
identifier paths.

The reference release is pinned as precisely as the corpus. The oracle
recordings cite the IUPAC reference at 1.07.5 — the current release of
the inchi-1 codebase, which is published under an MIT license on the
IUPAC's public repository — so the claim "byte-exact against the
reference" names a specific, retrievable version of the reference,
rather than a moving target. The pinning runs in both directions: the
corpus release records which reference produced it, and the engine's
continuous integration records which corpus release gates it, so any
generated identifier in the wild can be traced, through the engine
version that produced it, to the fixtures and the reference version that
certify it.

## Performance and trust

The engine's design prioritizes conformance and deployment simplicity
over published speed claims, and the project publishes no benchmark
figures; a criterion benchmark of the identity pipeline exists in the
repository for reproducible local measurement, and its workload is the
same identity path the fixtures exercise. The claims it does
publish are of the kind a deployment can verify: memory safety from the
Rust implementation, no native binary dependency at runtime, deterministic
output, and byte-exact agreement with the reference across the corpus.
The identifier is a canonical artifact, and for a canonical artifact the
property that matters is that two engines agree exactly — a near-match is
a defect, not an approximation — and agreement at the corpus's scale is
the strongest evidence short of the reference itself that a generator
preserves it.

## Availability

Chemomer is developed in the open under the chemomer organization, and
every artifact is published under the MIT license. The Rust crate is on
crates.io as `chemomer`, currently at version 1.1.15, installed with
`cargo add chemomer`; the Python package is on PyPI with compiled wheels,
installed as `pip install chemomer`; the universal WebAssembly package is
on npm, installed as `npm install chemomer`; and the Ruby gem is on
RubyGems as `gem install chemomer`. The corpus, the recording harness,
and the triage ledger are in the organization's repositories, and the
same corpus gates the identifier paths of the AsciiChem stack through
its shared pin. A project that needs InChI generation installs a
package, links nothing, and inherits an agreement record with the IUPAC
reference measured in the hundred thousands of structures.