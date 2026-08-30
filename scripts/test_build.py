"""Check that scripts/build.py output is compliant with the existing
src/d3fend/data.ts structure (same header, item fields and footer),
so regenerating the data never breaks src/d3fend/completion.ts.

Run with: pytest scripts/test_build.py
"""

import re
from pathlib import Path

import pytest

from build import KIND_MAP, generate_vscode_completion

DATA_TS = Path(__file__).parent.parent / "src" / "d3fend" / "data.ts"

HEADER = "import * as vscode from 'vscode';"
ARRAY_RE = re.compile(r"export const COMPLETION_DATA = \[(?P<items>.*)\];", re.DOTALL)
ITEM_RE = re.compile(
    r"\{\s*"
    r"label: \"(?P<label>(?:[^\"\\]|\\.)*)\",\s*"
    r"kind: vscode\.CompletionItemKind\.(?P<kind>\w+),\s*"
    r"documentation: (?P<documentation>\"(?:[^\"\\]|\\.)*\"),\s*"
    r"insertText: \"(?P<insert_text>(?:[^\"\\]|\\.)*)\",\s*"
    r"parents: (?P<parents>\[(?:[^\[\]\"\\]|\"(?:[^\"\\]|\\.)*\")*\]),\s*"
    r"(?:inverseOf: (?P<inverse_of>null|\"(?:[^\"\\]|\\.)*\"),\s*)?"
    r"(?:characteristics: (?P<characteristics>\[(?:[^\[\]\"\\]|\"(?:[^\"\\]|\\.)*\")*\]),\s*)?"
    r"(?:deprecated: (?P<deprecated>true),\s*)?"
    r"(?:artifacts: (?P<artifacts>\{.*?\}),\s*)?"
    r"\}",
    re.DOTALL,
)
FOOTER_RE = re.compile(r"export const D3FEND_DATA = COMPLETION_DATA\.reduce", re.DOTALL)
VALID_KINDS = set(KIND_MAP.values())

SAMPLE_ITEMS = [
    {
        "label": "Defensive Technique",
        "documentation": 'A method with "quotes" and\nnewlines.',
        "insert_text": "DefensiveTechnique",
        "rdf_type": "d3f:DefensiveTechnique",
        "parents": [],
    },
    {
        "label": "Phishing",
        "documentation": "An offensive technique.",
        "insert_text": "Phishing",
        "rdf_type": "d3f:OffensiveTechnique",
        "parents": ["OffensiveTechnique"],
        "artifacts": {"produces": ["Email"], "reads": ["UserAccount"]},
    },
    {
        "label": "Data Compressed",
        "documentation": "A revoked offensive technique.",
        "insert_text": "T1002",
        "rdf_type": "d3f:OffensiveTechnique",
        "parents": ["ExfiltrationTechnique"],
        "deprecated": True,
    },
    {
        "label": "Access Token",
        "documentation": "A digital artifact.",
        "insert_text": "AccessToken",
        "rdf_type": "d3f:Artifact",
        "parents": ["Credential", "DigitalArtifact"],
    },
    {
        "label": "accesses",
        "documentation": "An object property.",
        "insert_text": "accesses",
        "rdf_type": "d3f:d3fend-object-property",
        "parents": [],
    },
]


def assert_compliant(text, expected_item_count=None):
    items = parse_items(text)
    assert HEADER in text, "missing vscode import header"
    assert items, "COMPLETION_DATA has no parseable items"
    if expected_item_count is not None:
        assert len(items) == expected_item_count
    for item in items:
        label = item["label"]
        assert item["kind"] in VALID_KINDS, f"unexpected kind {item['kind']} for {label}"
        assert item["insert_text"], f"empty insertText for {label}"
        assert item["documentation"].startswith('"') and item["documentation"].endswith('"')
        assert item["parents"].startswith("[") and item["parents"].endswith("]")
        if item["artifacts"]:
            assert item["artifacts"].startswith("{") and item["artifacts"].endswith("}")
    assert FOOTER_RE.search(text), "missing D3FEND_DATA footer"


def parse_items(text):
    """Parse the emitted COMPLETION_DATA back into a list of field dicts."""
    array = ARRAY_RE.search(text)
    assert array, "missing COMPLETION_DATA export"
    return [m.groupdict() for m in ITEM_RE.finditer(array.group("items"))]


def test_generated_output_is_compliant():
    text = generate_vscode_completion(SAMPLE_ITEMS)
    assert_compliant(text, expected_item_count=len(SAMPLE_ITEMS))


def test_generated_kinds_match_rdf_types():
    items = parse_items(generate_vscode_completion(SAMPLE_ITEMS))
    assert [i["kind"] for i in items] == ["Interface", "Event", "Event", "Class", "Property"]


def test_deprecated_and_artifacts_are_emitted():
    items = {i["insert_text"]: i for i in parse_items(generate_vscode_completion(SAMPLE_ITEMS))}
    assert items["T1002"]["deprecated"] == "true"
    assert items["Phishing"]["deprecated"] is None
    assert items["Phishing"]["artifacts"] == '{"produces": ["Email"], "reads": ["UserAccount"]}'
    assert items["AccessToken"]["artifacts"] is None


@pytest.mark.skipif(not DATA_TS.exists(), reason="data.ts not present")
def test_existing_data_ts_is_compliant():
    assert_compliant(DATA_TS.read_text())


REQUIRED_INSERT_TEXTS = [
    "DefensiveTechnique",
    "OffensiveTechnique",
    "DigitalArtifact",
    "Goal",
]


@pytest.mark.skipif(not DATA_TS.exists(), reason="data.ts not present")
def test_existing_data_ts_has_required_entries():
    insert_texts = {i["insert_text"] for i in parse_items(DATA_TS.read_text())}
    missing = [name for name in REQUIRED_INSERT_TEXTS if name not in insert_texts]
    assert not missing, f"missing required entries in data.ts: {missing}"
