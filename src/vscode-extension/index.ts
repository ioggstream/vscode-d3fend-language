import * as vscode from 'vscode';
import { provideCompletionItems } from '../d3fend/completion';

export function activate(ctx: vscode.ExtensionContext) {
    // Register completion provider.
    // Markdown has quickSuggestions disabled by default, so completion
    // only runs on trigger characters or manual invocation (Ctrl+Space).
    ctx.subscriptions.push(vscode.languages.registerCompletionItemProvider(
         'markdown',
         { provideCompletionItems },
         ':'
     ));
}
