import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchD3fToken, titleMarkdown, provideHover } from './hover';

test('matches a d3f: token in prose', () => {
    const line = 'Use d3f:MessageEncryption to protect data.';
    const tok = matchD3fToken(line, line.indexOf('Encryption'));
    assert.deepEqual(tok, { name: 'MessageEncryption', start: 4, end: 25 });
});

test('matches inside a mermaid edge line', () => {
    const line = 'A[d3f:MessageEncryption] --> B[d3f:File]';
    assert.equal(matchD3fToken(line, 10)?.name, 'MessageEncryption');
    assert.equal(matchD3fToken(line, 36)?.name, 'File');
});

test('matches on the d3f: prefix and at token boundaries', () => {
    const line = 'see d3f:File.';
    assert.equal(matchD3fToken(line, 4)?.name, 'File');   // on 'd'
    assert.equal(matchD3fToken(line, 12)?.name, 'File');  // just past 'e' (inclusive end)
    assert.equal(matchD3fToken(line, 3), undefined);      // space before
    assert.equal(matchD3fToken(line, 13), undefined);     // the final dot
});

test('matches an ATT&CK sub-technique id, dot included', () => {
    const line = 'A[d3f:T1001.001] --> B';
    assert.deepEqual(matchD3fToken(line, 10), { name: 'T1001.001', start: 2, end: 15 });
    assert.equal(matchD3fToken('see d3f:T1001. Then', 10)?.name, 'T1001');
});

test('returns undefined when no token is under the cursor', () => {
    assert.equal(matchD3fToken('plain markdown text', 5), undefined);
});

test('titleMarkdown contains label, token and ontology link', () => {
    const md = titleMarkdown('MessageEncryption');
    assert.ok(md);
    assert.match(md, /\*\*Message Encryption\*\*/);
    assert.match(md, /`d3f:MessageEncryption`/);
    assert.match(md, /https:\/\/d3fend\.mitre\.org\/dao\/d3f:MessageEncryption/);
});

test('titleMarkdown is undefined for unknown concepts', () => {
    assert.equal(titleMarkdown('NotAThing'), undefined);
});

const fakeDocument = (line: string) => ({
    lineAt: () => ({ text: line }),
});

test('provideHover returns title and hierarchy for a known concept', () => {
    const line = 'graph: d3f:AccessMediation --> x';
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const hover = provideHover(fakeDocument(line) as any, { line: 0, character: 12 } as any);
    assert.ok(hover);
    const [title, hierarchy] = hover.contents as { value: string }[];
    assert.match(title.value, /Access Mediation/);
    assert.match(hierarchy.value, /\*\*Parents:\*\*/);
    assert.match(hierarchy.value, /\*\*Children:\*\*/);
});

test('provideHover on a sub-technique shows it, not its parent', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const hover = provideHover(fakeDocument('d3f:T1001.001') as any, { line: 0, character: 10 } as any);
    assert.ok(hover);
    const [title, hierarchy] = hover.contents as { value: string }[];
    assert.match(title.value, /Junk Data/);
    assert.doesNotMatch(title.value, /Data Obfuscation/);
    // T1001.001 has no artifacts of its own; they come from T1001.
    assert.match(hierarchy.value, /\*\*Impacted artifacts\*\* \(inherited from .*Data Obfuscation/);
});

test('provideHover returns undefined for unknown concepts and plain text', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    assert.equal(provideHover(fakeDocument('d3f:NotAThing') as any, { line: 0, character: 5 } as any), undefined);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    assert.equal(provideHover(fakeDocument('no tokens here') as any, { line: 0, character: 5 } as any), undefined);
});
