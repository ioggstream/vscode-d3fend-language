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

D3FEND_TTL = "https://next.d3fend.mitre.org/ontologies/d3fend.ttl"
OUTPUT = Path(__file__).parent.parent / "src" / "d3fend" / "data.ts"

KIND_MAP = {
    "d3f:DefensiveTechnique": "Interface",
    "d3f:OffensiveTechnique": "Event",
    "d3f:DigitalArtifact": "Class",
    "d3f:d3fend-object-property": "Property",
}


def generate_vscode_completion(items):
    def _item(label, documentation, insert_text, rdf_type, parents):
        kind = KIND_MAP[rdf_type]
        return f"""    {{
        label: '{label}',
        kind: vscode.CompletionItemKind.{kind},
        documentation: {json.dumps(documentation)},
        insertText: '{insert_text}',
        parents: {json.dumps(parents)},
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


def query_items(g):
    items = []
    for rdf_type in KIND_MAP:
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
        items.extend(
            {
                "label": x[1],
                "documentation": x[2],
                "insert_text": x[0].fragment,
                "rdf_type": rdf_type,
                "parents": sorted(parents.get(x[0].fragment, ())),
            }
            for x in ret
        )
    return items


def generate_files():
    g = Graph()
    logging.info("Parsing %s (this can take a while)", D3FEND_TTL)
    g.parse(D3FEND_TTL)
    items = query_items(g)
    OUTPUT.write_text(generate_vscode_completion(items))
    logging.info("Generated %s with %d items", OUTPUT, len(items))


if __name__ == "__main__":
    generate_files()
