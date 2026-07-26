
import * as vscode from 'vscode';
import { COMPLETION_DATA } from './data';
import { hierarchyMarkdown } from './hierarchy';

const createCompletionItem = (item: { label: string; kind: vscode.CompletionItemKind; documentation: string; insertText: string; range: vscode.Range; }): vscode.CompletionItem => {
    if (item.insertText === undefined) {
        throw new Error('insertText is undefined');
    }
    const ret = new vscode.CompletionItem(item.insertText.toString());
    ret.kind = item.kind;
    ret.documentation = item.documentation;
    ret.insertText = item.insertText;
    ret.range = item.range;
    return ret;
};


const createD3fCompletion = (range: vscode.Range): vscode.CompletionItem[] => {
    return COMPLETION_DATA.map(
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
    const match = textUntilPosition.match(
        /d3f:([\w-]*)$/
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
