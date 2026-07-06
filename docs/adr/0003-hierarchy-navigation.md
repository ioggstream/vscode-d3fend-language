# 3. Hierarchy display and navigation for d3f: concepts

Date: 2026-07-06

## Status

Accepted

## Context

Completion items only showed a concept's definition. Users want to
discover related classes (parents/children) while autocompleting a
`d3f:` resource, without leaving the editor.

The generated data had no hierarchy information: `scripts/build.py`
used `rdfs:subClassOf*` only to select items under the four root
concepts.

## Decision

- `scripts/build.py` also queries direct `rdfs:subClassOf` /
  `rdfs:subPropertyOf` edges (restricted to the same root concept) and
  emits a `parents: [...]` field per item in `src/d3fend/data.ts`.
  Children are not stored: they are derived at load time by inverting
  `parents` (`src/d3fend/hierarchy.ts`).
- The hierarchy is shown in the completion documentation panel as
  **Parents** / **Children** links. It is built in
  `resolveCompletionItem`, which vscode calls only for the highlighted
  item, so `provideCompletionItems` stays cheap (no per-keystroke
  markdown assembly for ~2100 items).
- Links are command URIs invoking `d3fend.showHierarchy`, which opens a
  quick pick of the clicked concept's parents and children; picking an
  entry re-invokes the command, allowing browsing up and down the
  hierarchy. Insertion into the document stays manual.

## Consequences

- `parents` holds multiple entries where D3FEND uses multiple
  inheritance; the UI shows all direct parents, not a single chain.
- The completion `MarkdownString` sets
  `isTrusted = { enabledCommands: ['d3fend.showHierarchy'] }`; the
  extension requires vscode ≥ 1.78 for this form (engines already pins
  `^1.100.0`).
- Consumers of `@ioggstream/d3fend-data` get the new `parents` field;
  existing fields are unchanged.
- Alternatives considered: a hover provider on existing `d3f:` links
  and a tree-view sidebar. Deferred; the data model now supports both.
