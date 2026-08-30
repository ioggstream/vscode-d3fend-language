
import * as vscode from 'vscode';
import { getItem, hierarchyMarkdown } from './hierarchy';

export interface D3fToken {
    name: string;
    start: number;
    end: number;
}

// Find the d3f:<Identifier> token covering `character` on `lineText`.
// Scans the whole line so hovering anywhere on the token works, including
// inside fenced code blocks (e.g. mermaid), which keep the markdown languageId.
export function matchD3fToken(lineText: string, character: number): D3fToken | undefined {
    // A dot joins the token only when followed by digits, so ATT&CK
    // sub-techniques (d3f:T1001.001) match while a sentence-final period
    // (d3f:File.) stays out of it.
    const re = /d3f:([\w-]+(?:\.\d+)*)/g;
    let m;
    while ((m = re.exec(lineText)) !== null) {
        if (character >= m.index && character <= m.index + m[0].length) {
            return { name: m[1], start: m.index, end: m.index + m[0].length };
        }
    }
    return undefined;
}

// Title line with the concept label and a link to the D3FEND ontology page.
// The /dao/d3f: path resolves for every concept kind.
export function titleMarkdown(name: string): string | undefined {
    const item = getItem(name);
    if (!item) {
        return undefined;
    }
    return `**${item.label}** (\`d3f:${name}\`) — [d3fend.mitre.org](https://d3fend.mitre.org/dao/d3f:${name})`;
}

export function provideHover(document: vscode.TextDocument, position: vscode.Position): vscode.Hover | undefined {
    const tok = matchD3fToken(document.lineAt(position).text, position.character);
    if (!tok) {
        return undefined;
    }
    const title = titleMarkdown(tok.name);
    if (!title) {
        return undefined;
    }
    // hierarchyMarkdown carries isTrusted for the showHierarchy command links;
    // keep it as a separate MarkdownString so that trust setting is preserved.
    const contents: vscode.MarkdownString[] = [new vscode.MarkdownString(title)];
    const hierarchy = hierarchyMarkdown(tok.name);
    if (hierarchy) {
        contents.push(hierarchy);
    }
    const range = new vscode.Range(position.line, tok.start, position.line, tok.end);
    return new vscode.Hover(contents, range);
}
