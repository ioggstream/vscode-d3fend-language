"""Generate src/d3fend/data.ts from the MITRE D3FEND ontology.

Adapted from https://github.com/par-tec/d3fend-tools/blob/main/scripts/build.py
(vscode completion generation only). The output format must match the
existing src/d3fend/data.ts, which is consumed by src/d3fend/completion.ts.
"""

import json
import logging
from pathlib import Path

from rdflib import Graph  # pip install rdflib

logging.basicConfig(level=logging.INFO)

D3FEND_TTL = Path("/tmp/d3fend.ttl")
D3FEND_HTTP = "https://next.d3fend.mitre.org/ontologies/d3fend.ttl"
OUTPUT = Path(__file__).parent.parent / "src" / "d3fend" / "data.ts"

KIND_MAP = {
    "d3f:DefensiveTechnique": "Interface",
    "d3f:OffensiveTechnique": "Event",
    "d3f:Artifact": "Class",
    "d3f:d3fend-object-property": "Property",
    "d3f:D3FENDCore": "Class",
    "d3f:Agent": "Class",
}


def generate_vscode_completion(items):
    def _item(
        label,
        documentation,
        insert_text,
        rdf_type,
        parents,
        inverse_of=None,
        characteristics=(),
    ):
        kind = KIND_MAP[rdf_type]
        return f"""    {{
        label: '{label}',
        kind: vscode.CompletionItemKind.{kind},
        documentation: {json.dumps(documentation)},
        insertText: '{insert_text}',
        parents: {json.dumps(parents)},
        inverseOf: {json.dumps(inverse_of)},
        characteristics: {json.dumps(list(characteristics))},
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
"""

def _core_items(g):
    """
    Add d3f:D3FENDCore items that are not subclasses of other classes,
    to avoid multiple inheritance in the completion data.
    These items are the "main" classes of the ontology.
    """
    ret: list[tuple] = g.query(
        """
        SELECT DISTINCT ?s ?label ?documentation
        WHERE {
            ?s rdfs:subClassOf d3f:D3FENDCore ;
                rdfs:label ?label ;
                d3f:definition ?documentation .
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


def query_items(g):
    items = []
    seen_insert_text = set()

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
                "documentation": x[2],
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
            SELECT DISTINCT ?s ?label ?documentation
            WHERE {{
                ?s {rdf_predicate}* {rdf_type};
                    rdfs:label ?label;
                    d3f:definition ?documentation
                    . }}
            """
        )
        # Direct parent edges within the same root concept.
        edges = g.query(
            f"""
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
                    "documentation": x[2],
                    "insert_text": fragment,
                    "rdf_type": rdf_type,
                    "parents": sorted(parents.get(fragment, ())),
                    "inverse_of": inverse_of.get(fragment),
                    "characteristics": sorted(characteristics.get(fragment, ())),
                }
            )
    return items


def generate_files():
    if not D3FEND_TTL.exists():
        logging.info("Downloading %s", D3FEND_HTTP)
        import requests
        D3FEND_TTL.write_bytes(requests.get(D3FEND_HTTP).content)
    else:
        logging.info("Using cached %s", D3FEND_TTL)

    g = Graph()
    logging.info("Parsing %s (this can take a while)", D3FEND_TTL)
    g.parse(D3FEND_TTL, format="text/turtle")
    items = query_items(g)
    OUTPUT.write_text(generate_vscode_completion(items))
    logging.info("Generated %s with %d items", OUTPUT, len(items))


if __name__ == "__main__":
    generate_files()
