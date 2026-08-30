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
    // Revoked by MITRE: still resolvable on hover, but hidden from navigation.
    deprecated?: boolean;
    // Artifacts this offensive technique impacts, keyed by d3fend object property.
    artifacts?: { [property: string]: string[] };
}

// Maps an owl property characteristic name to its hover-text marker.
const CHARACTERISTIC_MARKERS: { [key: string]: string } = {
    transitive: '(T)',
    symmetric: '(S)',
};

// insertText -> direct children insertTexts, inverted from `parents` once at load.
// Deprecated items are skipped, so they never surface while navigating.
const CHILDREN: { [key: string]: string[] } = {};
for (const item of COMPLETION_DATA as D3fendItem[]) {
    if (item.deprecated) {
        continue;
    }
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

export const isDeprecated = (insertText: string): boolean =>
    getItem(insertText)?.deprecated === true;

export interface ImpactedArtifacts {
    relations: { [property: string]: string[] };
    // Set when the relations come from an ancestor, e.g. sub-technique T1001.001
    // declares none of its own and reuses those of T1001.
    inheritedFrom?: string;
}

// Artifacts impacted by a technique: its own relations, or the nearest
// ancestor's along the first-parent chain. Same cycle guard as getAncestorPath.
export const getImpactedArtifacts = (insertText: string): ImpactedArtifacts | undefined => {
    const item = getItem(insertText);
    if (item?.artifacts) {
        return { relations: item.artifacts };
    }
    const visited = new Set<string>([insertText]);
    let current = item;
    while (current && current.parents.length) {
        const parentKey = current.parents[0];
        if (visited.has(parentKey)) {
            break;
        }
        visited.add(parentKey);
        current = getItem(parentKey);
        if (current?.artifacts) {
            return { relations: current.artifacts, inheritedFrom: parentKey };
        }
    }
    return undefined;
};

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
    if (item.deprecated) {
        lines.unshift('⚠️ **Deprecated**');
    }
    const ancestorPath = getAncestorPath(insertText);
    if (ancestorPath.length) {
        lines.push(`**Path:** ${ancestorPath.join(' › ')}`);
    }
    const impacted = getImpactedArtifacts(insertText);
    if (impacted) {
        const groups = Object.entries(impacted.relations).map(
            ([property, targets]) =>
                `${getItem(property)?.label ?? property}: ${targets.map(hierarchyLink).join(', ')}`
        );
        const source = impacted.inheritedFrom
            ? ` (inherited from ${hierarchyLink(impacted.inheritedFrom)})`
            : '';
        lines.push(`**Impacted artifacts**${source}: ${groups.join(' · ')}`);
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
