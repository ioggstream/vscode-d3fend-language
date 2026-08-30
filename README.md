# D3FEND Language Support

Autocompletion for [MITRE D3FEND](https://d3fend.mitre.org/) concepts in markdown documents.

Type `d3f:` in a markdown file to get completion items for D3FEND
defensive techniques, offensive techniques, digital artifacts and
object properties, each with its definition as documentation.

![alt text](docs/image.png)

The documentation panel of the highlighted completion item also shows
the concept's **Parents** and **Children** as links: clicking one opens
a quick pick with that concept's own hierarchy, so you can browse the
D3FEND class tree up and down to discover related classes.

Hovering an existing `d3f:` token — in prose or inside a fenced code
block such as a mermaid graph — shows the same information: label,
definition, **Parents** / **Children** links and a link to the concept
page on d3fend.mitre.org. ATT&CK sub-technique identifiers such as
`d3f:T1001.001` are recognised in full, dot included.

Offensive techniques also list the **impacted artifacts**, grouped by
relation (`produces`, `modifies`, `accesses`, …); a sub-technique that
declares none of its own shows its ancestor's, marked as inherited.

Concepts the ontology flags as deprecated — ATT&CK techniques revoked by
MITRE — are hidden from completion and from the hierarchy navigation.
Hovering one that is already written in a document still works and marks
it as deprecated, so existing notes keep resolving.

```markdown
A [User](d3f:User) can be protected by a [Firewall](d3f:Firewall) requiring a [configuration](d3f:SystemFirewallConfiguration).
```

![alt text](docs/image-1.png)

```mermaid
graph
u((d3f:UserAccount)) -->|d3f:abuses| s[d3f:SystemConfigurationDatabase]
```

Mermaid rendering of `d3f:`-annotated diagrams is **not** part of this
extension.

## D3FEND data

Completion data is generated from the
[D3FEND ontology](https://next.d3fend.mitre.org/ontologies/d3fend.ttl)
by [scripts/build.py](scripts/build.py)
(adapted from [par-tec/d3fend-tools](https://github.com/par-tec/d3fend-tools))
into [src/d3fend/data.ts](src/d3fend/data.ts).
Regeneration runs via the *Generate D3FEND completion data* GitHub workflow
(manual trigger), which opens a pull request with the updated data.

The d3fend data (completion items and mermaid shape/icon mappings) is also
published as the npm package `@ioggstream/d3fend-data` on GitHub Packages,
so other extensions (e.g. a mermaid rendering extension) can consume it.

## Development

No local node/python toolchain is required: tests and builds run in
containers.

Run tests (executes the `Test` workflow locally via [act](https://github.com/nektos/act)):

```bash
act -j test
```

Build the `.vsix` locally via Docker:

```bash
./build.sh
```

The `Build VSIX` workflow can also be run locally with `act -j build`
(the artifact upload step fails under act; the package step is what matters).

CI: every push runs the tests and builds the `.vsix`, uploading it as a
workflow artifact; tagging `v*` also publishes `@ioggstream/d3fend-data`
to GitHub Packages.
