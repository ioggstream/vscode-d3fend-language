
import * as vscode from 'vscode';
import { COMPLETION_DATA } from './data';
import { D3fendItem, hierarchyMarkdown } from './hierarchy';

const createCompletionItem = (item: { label: string; kind: vscode.CompletionItemKind; documentation: string; insertText: string; range: vscode.Range; }): vscode.CompletionItem => {
    if (item.insertText === undefined) {
        throw new Error('insertText is undefined');
    }
    // The human-readable label leads, with the inserted id as the grey
    // description next to it.
    const ret = new vscode.CompletionItem({
        label: item.label,
        description: item.insertText.toString(),
    });
    ret.kind = item.kind;
    ret.documentation = item.documentation;
    ret.insertText = item.insertText;
    ret.range = item.range;
    // Typing the id (e.g. "T1001") no longer matches the label, so filter and
    // sort on the id while still matching words from the label.
    ret.filterText = `${item.insertText} ${item.label}`;
    ret.sortText = item.insertText.toString();
    return ret;
};


const createD3fCompletion = (range: vscode.Range): vscode.CompletionItem[] => {
    // Deprecated concepts are still hoverable, but never proposed.
    return (COMPLETION_DATA as D3fendItem[]).filter(item => !item.deprecated).map(
        item => createCompletionItem({
            label: item.label,
            kind: item.kind,
            documentation: item.documentation,
            insertText: item.insertText,
            range: range
        })
    );
};


export function provideCompletionItems(document: vscode.TextDocument, position: vscode.Position) {
    const textUntilPosition = document.lineAt(position).text.slice(0, position.character);
    // Only complete right after "d3f:", replacing the partial word typed so far.
    // A dot is accepted only after a digit, so sub-technique ids like
    // "T1001.001" keep completing while a sentence-final "d3f:File." does not.
    const match = textUntilPosition.match(
        /d3f:([\w-]*\d\.\d*|[\w-]*)$/
    );
    if (!match) {
        return undefined;
    }
    const p0 = new vscode.Position(position.line, position.character - match[1].length);
    return createD3fCompletion(
        new vscode.Range(p0, position)
    );
}

// Called lazily by vscode only for the highlighted item, so building the
// hierarchy markdown here keeps provideCompletionItems cheap.
export function resolveCompletionItem(item: vscode.CompletionItem) {
    const md = hierarchyMarkdown(item.insertText as string);
    if (md) {
        item.documentation = md;
    }
    return item;
}
