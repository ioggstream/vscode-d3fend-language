# 5. Deprecated concepts, impacted artifacts and sub-technique matching

Date: 2026-08-30

## Status

Accepted

## Context

Three gaps, all rooted in what the build step extracts from the ontology:

- The ontology flags 199 subjects as deprecated (ATT&CK techniques revoked
  by MITRE); 144 of them reached the generated dataset and were offered by
  completion, listed as children and browsable in the hierarchy quick pick,
  with no marking.
- Each offensive technique states, as direct triples, the artifacts it
  touches (526 such relations overall). None of it was extracted, so an
  offensive technique hover said nothing about what the technique impacts.
- Sub-technique identifiers contain a dot, which the token matching did not
  accept: a sub-technique was silently resolved to its *parent* technique,
  although 479 items have a dot in their identifier, and typing a
  sub-technique prefix returned no completion at all.

## Decision

- [x] The build step emits deprecation and impacted-artifact information as
  two optional fields, following the existing optional-field pattern.
- [x] Deprecated concepts are shown with a ⚠️ **Deprecated** marker.
- [x] Deprecated concepts are hidden from the *navigation* surfaces.
- [x] Artifact inheritance is resolved at runtime rather than precomputed at
  build time.
- [x] Token matching accepts sub-technique identifiers as whole tokens.

## Consequences

Pros:

- Deprecated concepts remain reachable only by typing their identifier or
  by following a link; they are no longer discoverable by browsing. That
  is intended.
- The generated dataset stays free of duplicated inherited relations.

Cons:

- Inheritance resolution costs a parent-chain walk on every hover.
- Deprecated concepts that a user reaches by identifier still need the
  marker to be noticed; nothing prevents their use.

## DONTREADME

- The two optional fields are `deprecated: true` and
  `artifacts: {"<property>": ["<Artifact>"]}`, emitted by `scripts/build.py`
  next to `inverseOf`/`characteristics` (present only when truthy).
  `compute_statistics` counts both.
- Artifact inheritance is resolved by `getImpactedArtifacts`, walking the
  first-parent chain: sub-techniques declare no relations of their own, and
  baking each ancestor's set into all of its descendants would inflate
  `data.ts` with duplicates. Inherited relations are labelled
  "(inherited from `<ancestor>`)" so the user sees where they come from.
- `getImpactedArtifacts` follows only the first parent, like
  `getAncestorPath`; a technique with multiple parents shows the first
  branch's artifacts.
- The token regexes accept a dot only when it is preceded/followed by
  digits — `/d3f:([\w-]+(?:\.\d+)*)/g` for hover,
  `/d3f:([\w-]*\d\.\d*|[\w-]*)$/` for the completion trigger. This keeps
  sub-technique identifiers whole without swallowing a sentence-final
  period after a concept name.
- Adding these fields required updating both `SAMPLE_ITEMS` and `ITEM_RE`
  in `scripts/test_build.py`, as the previous ADRs warn. `ITEM_RE` was
  also corrected to expect the double quotes the generator actually emits
  (it matched single quotes, so every regex-based check silently found no
  items), and the tests now read named groups through `parse_items()`
  instead of positional tuples.
- Examples: d3f:T1001.001 d3f:T1001.002 d3f:AccessMediation
