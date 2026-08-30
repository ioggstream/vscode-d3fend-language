import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    getChildren,
    getImpactedArtifacts,
    getItem,
    hierarchyMarkdown,
    isDeprecated,
} from './hierarchy';
import { provideCompletionItems } from './completion';

// d3f:T1002 "Data Compressed" is owl:deprecated (revoked by T1560) and is a
// direct child of ExfiltrationTechnique in the ontology.
test('a deprecated concept still resolves and is marked', () => {
    assert.ok(getItem('T1002'));
    assert.equal(isDeprecated('T1002'), true);
    assert.match(hierarchyMarkdown('T1002')!.value, /⚠️ \*\*Deprecated\*\*/);
});

test('deprecated concepts are hidden from navigation', () => {
    assert.ok(!getChildren('ExfiltrationTechnique').includes('T1002'));
    assert.ok(getChildren('ExfiltrationTechnique').length > 0);
    assert.doesNotMatch(hierarchyMarkdown('ExfiltrationTechnique')!.value, /T1002/);
});

test('a non-deprecated concept carries no marker', () => {
    assert.equal(isDeprecated('T1001'), false);
    assert.doesNotMatch(hierarchyMarkdown('T1001')!.value, /Deprecated/);
});

test('impacted artifacts come from the technique itself', () => {
    const impacted = getImpactedArtifacts('T1001');
    assert.deepEqual(impacted, { relations: { produces: ['OutboundInternetNetworkTraffic'] } });
    assert.match(
        hierarchyMarkdown('T1001')!.value,
        /\*\*Impacted artifacts\*\*: produces: \[Outbound Internet Network Traffic\]/
    );
});

test('a sub-technique inherits its ancestor artifacts', () => {
    const impacted = getImpactedArtifacts('T1001.001');
    assert.equal(impacted?.inheritedFrom, 'T1001');
    assert.deepEqual(impacted?.relations, getImpactedArtifacts('T1001')?.relations);
});

test('concepts without artifact relations render no section', () => {
    assert.equal(getImpactedArtifacts('File'), undefined);
    assert.doesNotMatch(hierarchyMarkdown('File')!.value, /Impacted artifacts/);
});

const fakeDocument = (line: string) => ({
    lineAt: () => ({ text: line }),
});

const completionsFor = (line: string) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    provideCompletionItems(fakeDocument(line) as any, { line: 0, character: line.length } as any);

test('completion excludes deprecated concepts', () => {
    const items = completionsFor('d3f:T100');
    assert.ok(items);
    const inserted = items.map((i) => i.insertText);
    assert.ok(inserted.includes('T1001'));
    assert.ok(!inserted.includes('T1002'));
});

test('completion entries show their label and the inserted id', () => {
    const item = completionsFor('d3f:T100')?.find((i) => i.insertText === 'T1001');
    assert.ok(item);
    assert.deepEqual(item.label, { label: 'Data Obfuscation', description: 'T1001' });
    // Typing the id must still match the entry.
    assert.match(item.filterText!, /^T1001 /);
});

test('completion triggers on a partial sub-technique id', () => {
    assert.ok(completionsFor('d3f:T1001.')?.length);
    assert.ok(completionsFor('d3f:T1001.00')?.length);
    assert.equal(completionsFor('plain text'), undefined);
});
