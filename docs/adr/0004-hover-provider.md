# 4. Hover provider for d3f: tokens in markdown

Date: 2026-07-06

## Status

Accepted

## Context

Concept information was only reachable through completion: an existing
`d3f:Xxx` token in a document — prose or a fenced code block such as a
mermaid graph — showed nothing on hover. ADR 3 deferred a hover provider;
the data model (`D3FEND_DATA`, `parents`, derived children) already
supports it.

## Decision

- A `HoverProvider` is registered for the `markdown` selector
  (`src/vscode-extension/index.ts`). Positions inside fenced code blocks
  keep the markdown languageId, so hovers work inside mermaid graphs
  with no extra handling.
- Token matching (`matchD3fToken` in `src/d3fend/hover.ts`) scans the
  hovered line with `/d3f:([\w-]+(?:\.\d+)*)/g` and picks the match
  covering the cursor, so hovering anywhere on the token works. The dot
  joins the token only when followed by digits, so ATT&CK sub-technique
  identifiers (`d3f:T1001.001`) resolve to the sub-technique while a
  sentence-final period (`see d3f:File.`) stays out of the token (see
  ADR 5).
- The hover shows a title line (label, `d3f:` token, link to
  `https://d3fend.mitre.org/dao/d3f:<Name>` — the generic ontology page,
  valid for every concept kind) followed by the same
  `hierarchyMarkdown` used by completion, reusing its trusted
  `d3fend.showHierarchy` command links. No runtime network access: all
  content comes from the committed `data.ts`.
- Tests run under Node's built-in test runner via `tsx`
  (`npm test`); a minimal `vscode` stub (`test/vscode-stub.ts`, aliased
  in `test/tsconfig.json`) replaces the editor module.

## Consequences

- Lookup is case-sensitive on the ontology identifier (`insertText`
  key); wrong-cased tokens show no hover, matching completion behavior.
- CI (`.github/workflows/test.yml`) gains a Node step (`npm ci && npm
  test`) alongside the pytest data checks.
- `tsx` moves from ad-hoc `npx` use to a pinned devDependency.
