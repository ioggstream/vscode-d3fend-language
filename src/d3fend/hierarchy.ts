import * as vscode from 'vscode';
import { COMPLETION_DATA, D3FEND_DATA } from './data';

export const SHOW_HIERARCHY_COMMAND = 'd3fend.showHierarchy';

export interface D3fendItem {
    label: string;
    kind: vscode.CompletionItemKind;
    documentation: string;
    insertText: string;
    parents: string[];
    inverseOf?: string | null;
    characteristics?: string[];
}

// Maps an owl property characteristic name to its hover-text marker.
const CHARACTERISTIC_MARKERS: { [key: string]: string } = {
    transitive: '(T)',
    symmetric: '(S)',
};

// insertText -> direct children insertTexts, inverted from `parents` once at load.
const CHILDREN: { [key: string]: string[] } = {};
for (const item of COMPLETION_DATA as D3fendItem[]) {
    for (const parent of item.parents) {
        (CHILDREN[parent] ??= []).push(item.insertText);
    }
}
for (const key of Object.keys(CHILDREN)) {
    CHILDREN[key].sort();
}

export const getItem = (insertText: string): D3fendItem | undefined =>
    D3FEND_DATA[insertText] as D3fendItem | undefined;

export const getChildren = (insertText: string): string[] =>
    CHILDREN[insertText] ?? [];

// Root-first chain of ancestor labels above `insertText`, following the
// first parent at each level (branches from multi-parent items are already
// surfaced as separate rows in showHierarchy's picks). Excludes the item
// itself. Guards against cycles in case of malformed ontology data.
export const getAncestorPath = (insertText: string): string[] => {
    const path: string[] = [];
    const visited = new Set<string>([insertText]);
    let current = getItem(insertText);
    while (current && current.parents.length) {
        const parentKey = current.parents[0];
        if (visited.has(parentKey)) {
            break;
        }
        visited.add(parentKey);
        const parent = getItem(parentKey);
        path.unshift(parent?.label ?? parentKey);
        current = parent;
    }
    return path;
};

const hierarchyLink = (insertText: string): string => {
    const label = getItem(insertText)?.label ?? insertText;
    const args = encodeURIComponent(JSON.stringify([insertText]));
    return `[${label}](command:${SHOW_HIERARCHY_COMMAND}?${args})`;
};

// Definition plus parent/child links. Links run the showHierarchy command,
// so it must be rendered with isTrusted enabled.
export function hierarchyMarkdown(insertText: string): vscode.MarkdownString | undefined {
    const item = getItem(insertText);
    if (!item) {
        return undefined;
    }
    const markers = (item.characteristics ?? [])
        .map((c) => CHARACTERISTIC_MARKERS[c])
        .filter(Boolean)
        .join(' ');
    const lines = [markers ? `${item.documentation} ${markers}` : item.documentation];
    const ancestorPath = getAncestorPath(insertText);
    if (ancestorPath.length) {
        lines.push(`**Path:** ${ancestorPath.join(' › ')}`);
    }
    if (item.inverseOf) {
        lines.push(`**Inverse:** ${hierarchyLink(item.inverseOf)}`);
    }
    if (item.parents.length) {
        lines.push(`**Parents:** ${item.parents.map(hierarchyLink).join(' · ')}`);
    }
    const children = getChildren(insertText);
    if (children.length) {
        lines.push(`**Children:** ${children.map(hierarchyLink).join(' · ')}`);
    }
    const md = new vscode.MarkdownString(lines.join('\n\n'));
    md.isTrusted = { enabledCommands: [SHOW_HIERARCHY_COMMAND] };
    return md;
}

// Quick pick over an item's parents and children; picking one shows
// that class's own hierarchy, so the user can browse up and down.
export async function showHierarchy(insertText: string): Promise<void> {
    const item = getItem(insertText);
    if (!item) {
        return;
    }
    type Pick = vscode.QuickPickItem & { insertText?: string };
    const entry = (direction: string) => (key: string): Pick => ({
        label: `${direction} ${getItem(key)?.label ?? key}`,
        description: `d3f:${key}`,
        detail: getItem(key)?.documentation,
        insertText: key,
    });
    // Full description shown as its own row (not squeezed into the search
    // box placeholder, which truncates long text). It has no insertText,
    // so picking it is a no-op.
    const ancestorPath = getAncestorPath(insertText);
    const breadcrumb = ancestorPath.length ? `${ancestorPath.join(' › ')}\n\n` : '';
    const descriptionItem: Pick = {
        label: `$(info) ${item.label}`,
        detail: `${breadcrumb}${item.documentation}`,
    };
    const picks: Pick[] = [
        descriptionItem,
        { label: '', kind: vscode.QuickPickItemKind.Separator },
        ...item.parents.map(entry('$(arrow-up)')),
        ...getChildren(insertText).map(entry('$(arrow-down)')),
    ];
    const chosen = await vscode.window.showQuickPick(picks, {
        title: `d3f:${insertText} — ${item.label}`,
        placeHolder: 'Search parents and children',
        matchOnDescription: true,
    });
    if (chosen?.insertText) {
        await showHierarchy(chosen.insertText);
    }
}
