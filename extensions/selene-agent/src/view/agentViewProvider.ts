/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as vscode from 'vscode';
import { GrokAgent } from '../acp/grokAgent';
import { ProviderStore } from '../config/providerConfig';
import * as acp from '../acp/protocol';

interface PendingPermission {
	readonly resolve: (outcome: acp.RequestPermissionOutcome) => void;
}

interface IncomingMessage {
	readonly type: string;
	readonly text?: string;
	readonly requestId?: string;
	readonly optionId?: string;
}

/**
 * Hosts the Selene agent chat UI in the activity-bar view and bridges it to the
 * {@link GrokAgent}: user prompts flow in, `session/update` events and
 * permission requests flow out to the webview.
 */
export class AgentViewProvider implements vscode.WebviewViewProvider {

	static readonly viewType = 'selene.agentView';

	private view: vscode.WebviewView | undefined;
	private readonly pending = new Map<string, PendingPermission>();
	private nextRequestId = 1;
	private readonly disposables: vscode.Disposable[] = [];

	constructor(
		private readonly extensionUri: vscode.Uri,
		private readonly agent: GrokAgent,
		private readonly store: ProviderStore
	) {
		this.agent.setPermissionHandler(params => this.askPermission(params));
		this.disposables.push(
			this.agent.onUpdate(update => this.post({ type: 'update', update })),
			this.agent.onStatus(status => this.post({ type: 'status', status }))
		);
	}

	resolveWebviewView(webviewView: vscode.WebviewView, _context: vscode.WebviewViewResolveContext, _token: vscode.CancellationToken): void {
		this.view = webviewView;
		webviewView.webview.options = {
			enableScripts: true,
			localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'media')]
		};
		webviewView.webview.html = this.getHtml(webviewView.webview);
		webviewView.webview.onDidReceiveMessage((msg: IncomingMessage) => this.onMessage(msg), undefined, this.disposables);
		webviewView.onDidDispose(() => { this.view = undefined; }, undefined, this.disposables);
	}

	dispose(): void {
		for (const d of this.disposables) {
			d.dispose();
		}
		this.disposables.length = 0;
		for (const [, p] of this.pending) {
			p.resolve({ outcome: 'cancelled' });
		}
		this.pending.clear();
	}

	/** Push the current provider list and active selection to the webview. */
	postState(): void {
		this.post({
			type: 'state',
			providers: this.store.getProviders().map(p => ({ id: p.id, label: p.label, model: p.model })),
			activeId: this.store.getActiveProvider()?.id,
			autoApprove: this.store.isAutoApprove()
		});
	}

	private post(message: unknown): void {
		void this.view?.webview.postMessage(message);
	}

	private askPermission(params: acp.RequestPermissionParams): Promise<acp.RequestPermissionOutcome> {
		if (!this.view) {
			return Promise.resolve({ outcome: 'cancelled' });
		}
		const requestId = String(this.nextRequestId++);
		this.post({
			type: 'permission',
			requestId,
			title: params.toolCall?.title ?? 'The agent is requesting permission.',
			kind: params.toolCall?.kind,
			options: params.options
		});
		return new Promise<acp.RequestPermissionOutcome>(resolve => {
			this.pending.set(requestId, { resolve });
		});
	}

	private async onMessage(message: IncomingMessage): Promise<void> {
		switch (message?.type) {
			case 'ready':
				this.postState();
				return;
			case 'prompt':
				await this.runPrompt(String(message.text ?? ''));
				return;
			case 'stop':
				this.agent.stop();
				return;
			case 'newSession':
				this.agent.stop();
				this.post({ type: 'cleared' });
				return;
			case 'configureProvider':
				await vscode.commands.executeCommand('selene.agent.configureProvider');
				this.postState();
				return;
			case 'openSettings':
				await vscode.commands.executeCommand('selene.agent.openSettings');
				return;
			case 'permission': {
				const requestId = String(message.requestId ?? '');
				const pending = this.pending.get(requestId);
				if (pending) {
					this.pending.delete(requestId);
					pending.resolve(message.optionId ? { outcome: 'selected', optionId: String(message.optionId) } : { outcome: 'cancelled' });
				}
				return;
			}
		}
	}

	private async runPrompt(text: string): Promise<void> {
		const trimmed = text.trim();
		if (!trimmed) {
			return;
		}
		try {
			await this.agent.prompt(trimmed);
		} catch (err) {
			this.post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
		}
	}

	private getHtml(webview: vscode.Webview): string {
		const nonce = getNonce();
		const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'media', 'agent.js'));
		const styleUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'media', 'agent.css'));
		const csp = [
			`default-src 'none'`,
			`img-src ${webview.cspSource} data:`,
			`style-src ${webview.cspSource}`,
			`font-src ${webview.cspSource}`,
			`script-src 'nonce-${nonce}'`
		].join('; ');

		return /* html */ `<!DOCTYPE html>
			<html lang="en">
			<head>
				<meta charset="UTF-8">
				<meta http-equiv="Content-Security-Policy" content="${csp}">
				<meta name="viewport" content="width=device-width, initial-scale=1.0">
				<link rel="stylesheet" href="${styleUri}">
				<title>Selene Agent</title>
			</head>
			<body>
				<header class="toolbar">
					<div class="brand">
							<span class="brand-mark" aria-hidden="true"></span>
							<span class="brand-text">
								<span class="brand-name">Selene</span>
								<span class="provider" id="provider">No provider</span>
							</span>
						</div>
					<div class="toolbar-actions">
						<button id="new-session" class="icon-button" type="button"></button>
						<button id="stop" class="icon-button danger" type="button"></button>
						<button id="settings" class="icon-button" type="button"></button>
					</div>
				</header>
				<main id="messages" class="messages" role="log" aria-live="polite" aria-label="Conversation"></main>
				<footer>
						<div class="composer">
					<textarea id="input" rows="1" aria-label="Message Selene" placeholder="Ask Selene to build, edit, or run…"></textarea>
					<button id="send" class="send-button" type="button"></button>
				</div>
						<div class="composer-hint">Enter to send · Shift + Enter for a new line</div>
					</footer>
				<script nonce="${nonce}" src="${scriptUri}"></script>
			</body>
			</html>`;
	}
}

/** Cryptographically-random nonce for the webview content security policy. */
function getNonce(): string {
	const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
	let text = '';
	for (let i = 0; i < 32; i++) {
		text += chars.charAt(Math.floor(Math.random() * chars.length));
	}
	return text;
}
