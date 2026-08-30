// Minimal stand-in for the `vscode` module so that pure logic in src/d3fend/
// can run under Node's test runner, where the real module is unavailable.
// Mapped via the `paths` alias in test/tsconfig.json.

export const CompletionItemKind: { [key: string]: string } = new Proxy({}, {
    get: (_, kind) => String(kind),
});

export class MarkdownString {
    isTrusted: unknown;
    constructor(public value: string = '') { }
    appendMarkdown(text: string): MarkdownString {
        this.value += text;
        return this;
    }
}

export class Position {
    constructor(public line: number, public character: number) { }
}

export class Range {
    start: Position;
    end: Position;
    constructor(startLine: number, startCharacter: number, endLine: number, endCharacter: number) {
        this.start = new Position(startLine, startCharacter);
        this.end = new Position(endLine, endCharacter);
    }
}

export class Hover {
    constructor(public contents: MarkdownString[], public range?: Range) { }
}

export interface CompletionItemLabel {
    label: string;
    detail?: string;
    description?: string;
}

export class CompletionItem {
    filterText?: string;
    sortText?: string;
    constructor(public label: string | CompletionItemLabel, public kind?: string) { }
}
