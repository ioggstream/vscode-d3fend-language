import * as vscode from 'vscode';
import { provideCompletionItems, resolveCompletionItem } from '../d3fend/completion';
import { SHOW_HIERARCHY_COMMAND, showHierarchy } from '../d3fend/hierarchy';
import { provideHover } from '../d3fend/hover';

export function activate(ctx: vscode.ExtensionContext) {
    // Register completion provider.
    // Markdown has quickSuggestions disabled by default, so completion
    // only runs on trigger characters or manual invocation (Ctrl+Space).
    ctx.subscriptions.push(vscode.languages.registerCompletionItemProvider(
         'markdown',
         { provideCompletionItems, resolveCompletionItem },
         ':'
     ));
    // Show concept info when hovering d3f: tokens anywhere in the document,
    // including fenced code blocks such as mermaid graphs.
    ctx.subscriptions.push(vscode.languages.registerHoverProvider(
        'markdown',
        { provideHover }
    ));
    // Browse a concept's parents/children; invoked from the links in the
    // completion documentation and from the quick pick itself.
    ctx.subscriptions.push(vscode.commands.registerCommand(
        SHOW_HIERARCHY_COMMAND,
        showHierarchy
    ));
}
