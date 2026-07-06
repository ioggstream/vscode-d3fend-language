# 2. Generate and publish D3FEND completion data via CI

Date: 2026-07-06

## Status

Accepted

## Context

The extension's `d3f:` completion relies on data derived from the MITRE
D3FEND ontology, which evolves independently of the extension.
We need a way to keep the completion data current, verifiable and
reusable without coupling the extension to the upstream service.

Alternatives considered:

- Fetching the ontology at runtime: requires network access and makes
  behavior non-reproducible.
- Regenerating the data at every build: builds depend on upstream
  availability and may change without review.
- Maintaining the data manually: error-prone and quickly stale.

## Decision

- [x] Completion data is generated from the D3FEND ontology by a script
  and committed to the repository.
- [x] Regeneration runs on demand in CI and proposes changes via pull
  request, keeping updates reviewable.
- [x] Generated data is validated by automated tests in CI.
- [x] The data is published as a versioned npm package
  (`@ioggstream/d3fend-data`) on GitHub Packages so other tools can
  reuse it.
- [x] The extension is packaged in CI from the committed data, with no
  network access at build or run time.

## Consequences

Pros:

- Reproducible builds: the extension is packaged from committed data.
- Data updates are reviewable through pull requests.
- The data is reusable by other tools via the npm package.
- The extension works offline.

Cons:

- Data goes stale until someone triggers a regeneration.
- Package publication is tied to GitHub Packages.
