"""Generate src/d3fend/data.ts from the MITRE D3FEND ontology.

Adapted from https://github.com/par-tec/d3fend-tools/blob/main/scripts/build.py
(vscode completion generation only). The output format must match the
existing src/d3fend/data.ts, which is consumed by src/d3fend/completion.ts.
"""

import json
import logging
from pathlib import Path

from rdflib import Graph, URIRef, Dataset  # pip install rdflib

logging.basicConfig(level=logging.INFO)

D3FEND_TTL = Path(__file__).parent.parent / "docs" / "d3fend.ttl"
D3FEND_CACHE : Path = Path(__file__).parent.parent / ".cache" / "d3fend.oxigraph"
D3FEND_HTTP = "https://next.d3fend.mitre.org/ontologies/d3fend.ttl"
OUTPUT = Path(__file__).parent.parent / "src" / "d3fend" / "data.ts"

KIND_MAP = {
    "d3f:DefensiveTechnique": "Interface",
    "d3f:OffensiveTechnique": "Event",
    "d3f:Artifact": "Class",
    "d3f:d3fend-object-property": "Property",
    "d3f:D3FENDCore": "Class",
    "d3f:Agent": "Class",
    "d3f:Tactic": "Event",
    "d3f:Plan": "Event",
}


def compute_statistics(items):
    """Summarize extraction counts: items per KIND_MAP type, plus edge/relation counts."""
    stats = {rdf_type: 0 for rdf_type in KIND_MAP}
    relations = 0
    inverse_of_pairs = 0
    characteristics = 0
    deprecated = 0
    artifact_relations = 0
    for item in items:
        stats[item["rdf_type"]] += 1
        relations += len(item["parents"])
        if item.get("inverse_of"):
            inverse_of_pairs += 1
        if item.get("characteristics"):
            characteristics += 1
        if item.get("deprecated"):
            deprecated += 1
        artifact_relations += sum(
            len(targets) for targets in (item.get("artifacts") or {}).values()
        )
    stats["total"] = len(items)
    stats["relations"] = relations
    stats["inverse_of_pairs"] = inverse_of_pairs
    stats["characteristics"] = characteristics
    stats["deprecated"] = deprecated
    stats["artifact_relations"] = artifact_relations
    return stats


def generate_vscode_completion(items):
    def _item(
        label,
        documentation,
        insert_text,
        rdf_type,
        parents,
        inverse_of=None,
        characteristics=(),
        deprecated=False,
        artifacts=None,
    ):
        kind = KIND_MAP[rdf_type]
        extra = ""
        if inverse_of:
            extra += f"\n        inverseOf: {json.dumps(inverse_of)},"
        if characteristics:
            extra += f"\n        characteristics: {json.dumps(list(characteristics))},"
        if deprecated:
            extra += "\n        deprecated: true,"
        if artifacts:
            extra += f"\n        artifacts: {json.dumps(artifacts, sort_keys=True)},"
        return f"""    {{
        label: {json.dumps(label)},
        kind: vscode.CompletionItemKind.{kind},
        documentation: {json.dumps(documentation)},
        insertText: {json.dumps(insert_text)},
        parents: {json.dumps(parents)},{extra}
    }}
"""

    return f"""import * as vscode from 'vscode';

export const COMPLETION_DATA = [
{"    ,".join(_item(**x) for x in items)}];


// A dictionary with insertText as key and the d3fend data as value
export const D3FEND_DATA = COMPLETION_DATA.reduce((acc: {{ [key: string]: typeof item }}, item: {{ insertText: string }}) => {{
    acc[item.insertText as string] = item;
    return acc;
}}, {{}});

// Summary counts of extracted classes/relations, for sanity-checking ontology updates.
export const D3FEND_STATISTICS = {json.dumps(compute_statistics(items), indent=4)};
"""

def _core_items(g):
    """
    Add d3f:D3FENDCore items that are not subclasses of other classes,
    to avoid multiple inheritance in the completion data.
    These items are the "main" classes of the ontology.
    """
    ret: list[tuple] = g.query(
        """
        PREFIX d3f: <http://d3fend.mitre.org/ontologies/d3fend.owl#>
        PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>

        SELECT DISTINCT ?s ?label ?documentation
        WHERE {
            ?s rdfs:subClassOf d3f:D3FENDCore ;
                rdfs:label ?label .
            OPTIONAL { ?s d3f:definition ?documentation }
            FILTER NOT EXISTS {
                ?s rdfs:subClassOf ?parent .
                FILTER (?parent != d3f:D3FENDCore)
            }
        }
        """
    )
    return ret


# OWL property characteristics to surface, keyed by their rdf:type fragment.
PROPERTY_CHARACTERISTICS = {
    "TransitiveProperty": "transitive",
    "SymmetricProperty": "symmetric",
}


def _property_characteristics(g):
    """
    For d3fend object properties, collect owl:inverseOf (checked in both
    directions, since the ttl only declares it on one side of the pair) and
    any characteristics from PROPERTY_CHARACTERISTICS (e.g. transitive,
    symmetric).
    """
    inverse_of = {}
    for s, o in g.query(
        """
        PREFIX owl: <http://www.w3.org/2002/07/owl#>
        PREFIX d3f: <http://d3fend.mitre.org/ontologies/d3fend.owl#>
        PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>

        SELECT DISTINCT ?s ?o
        WHERE {
            { ?s owl:inverseOf ?o . }
            UNION
            { ?o owl:inverseOf ?s . }
        }
        """
    ):
        inverse_of[s.fragment] = o.fragment

    characteristics = {}
    for owl_type, name in PROPERTY_CHARACTERISTICS.items():
        for (s,) in g.query(
            f"SELECT DISTINCT ?s WHERE {{ ?s a owl:{owl_type} . }}"
        ):
            characteristics.setdefault(s.fragment, []).append(name)
    return inverse_of, characteristics


def _deprecated(g):
    """Fragments of the classes flagged `owl:deprecated true` in the ontology.

    Mostly ATT&CK techniques revoked by MITRE (see their rdfs:comment). They are
    still emitted, so hovering one in an existing document keeps working, but the
    extension hides them from completion and from the hierarchy navigation.
    """
    return {
        s.fragment
        for (s,) in g.query(
            """
            PREFIX owl: <http://www.w3.org/2002/07/owl#>

            SELECT DISTINCT ?s WHERE { ?s owl:deprecated true . }
            """
        )
    }


def _artifact_relations(g):
    """Artifacts impacted by each offensive technique, as {fragment: {property: [artifact]}}.

    The ontology flattens the `owl:Restriction`s on each `d3f:T*` class into
    direct triples (e.g. `d3f:T1001 d3f:produces d3f:OutboundInternetNetworkTraffic`),
    so a plain triple pattern is enough. Sub-techniques declare none of their
    own; the extension resolves those from the nearest ancestor at runtime.
    """
    relations: dict[str, dict[str, list]] = {}
    for s, p, o in g.query(
        """
        PREFIX d3f: <http://d3fend.mitre.org/ontologies/d3fend.owl#>
        PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>

        SELECT DISTINCT ?s ?p ?o
        WHERE {
            ?s rdfs:subClassOf* d3f:OffensiveTechnique ;
                ?p ?o .
            ?p rdfs:subPropertyOf* d3f:d3fend-object-property .
            ?o rdfs:subClassOf* d3f:Artifact .
        }
        """
    ):
        relations.setdefault(s.fragment, {}).setdefault(p.fragment, []).append(o.fragment)
    return {
        fragment: {prop: sorted(set(targets)) for prop, targets in sorted(props.items())}
        for fragment, props in relations.items()
    }


def query_items(g):
    items = []
    seen_insert_text = set()
    deprecated = _deprecated(g)
    artifact_relations = _artifact_relations(g)

    def _add(item):
        if item["insert_text"] in seen_insert_text:
            return
        seen_insert_text.add(item["insert_text"])
        items.append(item)

    _add(
        {
            "label": "D3FEND Core",
            "documentation": "The root class of the D3FEND ontology.",
            "insert_text": "d3f:D3FENDCore",
            "rdf_type": "d3f:D3FENDCore",
            "parents": [],
        }
    )
    for x in _core_items(g):
        _add(
            {
                "label": x[1],
                "documentation": x[2] or "",
                "insert_text": x[0].fragment,
                "rdf_type": "d3f:D3FENDCore",
                "parents": ["d3f:D3FENDCore"],
            }
        )
    for rdf_type in KIND_MAP:
        if rdf_type == "d3f:D3FENDCore":
            continue
        rdf_predicate = (
            "rdfs:subPropertyOf"
            if rdf_type == "d3f:d3fend-object-property"
            else "rdfs:subClassOf"
        )
        ret = g.query(
            f"""
            PREFIX d3f: <http://d3fend.mitre.org/ontologies/d3fend.owl#>
            PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>

            SELECT DISTINCT ?s ?label ?documentation
            WHERE {{
                ?s {rdf_predicate}* {rdf_type};
                    rdfs:label ?label .
                OPTIONAL {{ ?s d3f:definition ?documentation }}
                }}
            """
        )
        # Direct parent edges within the same root concept.
        edges = g.query(
            f"""
            PREFIX d3f: <http://d3fend.mitre.org/ontologies/d3fend.owl#>
            PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>

            SELECT DISTINCT ?s ?parent
            WHERE {{
                ?s {rdf_predicate}* {rdf_type} ;
                    {rdf_predicate} ?parent .
                ?parent {rdf_predicate}* {rdf_type} .
            }}
            """
        )
        parents = {}
        for s, parent in edges:
            parents.setdefault(s.fragment, set()).add(parent.fragment)
        if rdf_type == "d3f:d3fend-object-property":
            inverse_of, characteristics = _property_characteristics(g)
        else:
            inverse_of, characteristics = {}, {}
        for x in ret:
            fragment = x[0].fragment
            _add(
                {
                    "label": x[1],
                    "documentation": x[2] or "",
                    "insert_text": fragment,
                    "rdf_type": rdf_type,
                    "parents": sorted(parents.get(fragment, ())),
                    "inverse_of": inverse_of.get(fragment),
                    "characteristics": sorted(characteristics.get(fragment, ())),
                    "deprecated": fragment in deprecated,
                    "artifacts": artifact_relations.get(fragment),
                }
            )
    return items


def generate_files():
    g = load_graph(D3FEND_HTTP)
    items = query_items(g)
    OUTPUT.write_text(generate_vscode_completion(items))
    logging.info("Generated %s with %d items", OUTPUT, len(items))
    logging.info("Statistics: %s", compute_statistics(items))


def load_graph(url: str) -> Graph:
    """
    Load an RDF graph from a URL or local file path,
    and save a cached copy using oxigraph store in the docs/cache directory.
    """
    GRAPH_URI = URIRef("http://d3fend.mitre.org/ontologies/d3fend/1.4.0/d3fend.owl")

    if not D3FEND_TTL.exists():
        logging.info("Downloading %s", D3FEND_HTTP)
        import requests
        D3FEND_TTL.write_bytes(requests.get(D3FEND_HTTP).content)
    else:
        logging.info("Using cached %s", D3FEND_TTL)

    if not D3FEND_CACHE.exists():
        D3FEND_CACHE.parent.mkdir(parents=True, exist_ok=True)
        logging.info("Creating Oxigraph store at %s", D3FEND_CACHE)
        ds = Dataset(store="Oxigraph")
        ds.open(D3FEND_CACHE.as_posix(), create=True)
        logging.info("Parsing %s (this can take a while)", D3FEND_TTL)
        g = ds.graph(GRAPH_URI)
        g.parse(D3FEND_TTL.as_posix(), format="ttl")
        ds.close()

    logging.info("Loading Oxigraph store from %s", D3FEND_CACHE)
    ds = Dataset(store="Oxigraph")
    ds.open(D3FEND_CACHE.as_posix(), create=False)
    return ds.graph(GRAPH_URI)

if __name__ == "__main__":
    generate_files()
