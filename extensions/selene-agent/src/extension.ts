/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as vscode from 'vscode';
import * as path from 'path';
import { GrokAgent } from './acp/grokAgent';
import { ProviderStore, ProviderProfile } from './config/providerConfig';
import { AgentViewProvider } from './view/agentViewProvider';

interface ProviderPick extends vscode.QuickPickItem {
	readonly id: string;
}

interface BackendPick extends vscode.QuickPickItem {
	readonly value: NonNullable<ProviderProfile['apiBackend']>;
}

export function activate(context: vscode.ExtensionContext): void {
	const output = vscode.window.createOutputChannel('Selene Agent');
	const grokHomeDir = path.join(context.globalStorageUri.fsPath, 'grok-home');
	const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? process.cwd();

	const store = new ProviderStore(context.secrets);
	const agent = new GrokAgent(store, grokHomeDir, output, workspaceRoot);
	const view = new AgentViewProvider(context.extensionUri, agent, store);

	context.subscriptions.push(
		output,
		agent,
		view,
		vscode.window.registerWebviewViewProvider(AgentViewProvider.viewType, view, {
			webviewOptions: { retainContextWhenHidden: true }
		}),
		vscode.commands.registerCommand('selene.agent.configureProvider', async () => {
			const id = await configureProvider(store);
			if (id) {
				agent.stop();
				view.postState();
			}
		}),
		vscode.commands.registerCommand('selene.agent.selectProvider', async () => {
			await selectProvider(store, agent, view);
		}),
		vscode.commands.registerCommand('selene.agent.removeProvider', async () => {
			await removeProvider(store, agent, view);
		}),
		vscode.commands.registerCommand('selene.agent.newSession', async () => {
			agent.stop();
			await vscode.commands.executeCommand('selene.agentView.focus');
		}),
		vscode.commands.registerCommand('selene.agent.stop', () => agent.stop()),
		vscode.commands.registerCommand('selene.agent.openSettings', async () => {
			await vscode.commands.executeCommand('workbench.action.openSettings', 'selene.agent');
		}),
		vscode.workspace.onDidChangeConfiguration(e => {
			if (e.affectsConfiguration('selene.agent.providers')
				|| e.affectsConfiguration('selene.agent.activeProvider')
				|| e.affectsConfiguration('selene.agent.autoApprove')
				|| e.affectsConfiguration('selene.agent.grokPath')) {
				agent.stop();
				view.postState();
			}
		})
	);
}

export function deactivate(): void {
	// Disposables are released through context.subscriptions.
}

async function selectProvider(store: ProviderStore, agent: GrokAgent, view: AgentViewProvider): Promise<void> {
	const providers = store.getProviders();
	if (!providers.length) {
		const id = await configureProvider(store);
		if (id) {
			agent.stop();
			view.postState();
		}
		return;
	}
	const items: ProviderPick[] = providers.map(p => ({ label: p.label, description: p.model, detail: p.baseUrl, id: p.id }));
	const pick = await vscode.window.showQuickPick(items, { placeHolder: 'Select the active model provider' });
	if (pick) {
		await store.setActiveProvider(pick.id);
		agent.stop();
		view.postState();
	}
}

async function removeProvider(store: ProviderStore, agent: GrokAgent, view: AgentViewProvider): Promise<void> {
	const providers = store.getProviders();
	if (!providers.length) {
		return;
	}
	const items: ProviderPick[] = providers.map(p => ({ label: p.label, description: p.model, detail: p.baseUrl, id: p.id }));
	const pick = await vscode.window.showQuickPick(items, { placeHolder: 'Remove which provider?' });
	if (pick) {
		await store.removeProvider(pick.id);
		agent.stop();
		view.postState();
	}
}

/** Interactive "cc-switch" wizard: name + base URL + model + API key. */
async function configureProvider(store: ProviderStore): Promise<string | undefined> {
	const title = 'Add Model Provider';
	const label = await vscode.window.showInputBox({ title, prompt: 'Display name', placeHolder: 'e.g. OpenAI GPT-4o', ignoreFocusOut: true });
	if (!label) {
		return undefined;
	}
	const baseUrl = await vscode.window.showInputBox({
		title,
		prompt: 'API base URL (OpenAI-compatible endpoint)',
		placeHolder: 'https://api.openai.com/v1',
		ignoreFocusOut: true,
		validateInput: v => /^https?:\/\/\S+/.test((v ?? '').trim()) ? undefined : 'Enter a valid http(s) URL'
	});
	if (!baseUrl) {
		return undefined;
	}
	const model = await vscode.window.showInputBox({ title, prompt: 'Model id', placeHolder: 'gpt-4o', ignoreFocusOut: true });
	if (!model) {
		return undefined;
	}
	const backendItems: BackendPick[] = [
		{ label: 'Chat Completions', description: 'OpenAI-compatible /chat/completions', value: 'chat_completions' },
		{ label: 'Responses', description: 'OpenAI /responses', value: 'responses' },
		{ label: 'Anthropic Messages', description: '/v1/messages', value: 'messages' }
	];
	const backend = await vscode.window.showQuickPick(backendItems, { title, placeHolder: 'API format' });
	const apiKey = await vscode.window.showInputBox({ title, prompt: 'API key (stored in the OS secret store, never on disk)', password: true, ignoreFocusOut: true });

	const id = uniqueId(slugify(label), store.getProviders().map(p => p.id));
	const profile: ProviderProfile = {
		id,
		label: label.trim(),
		baseUrl: baseUrl.trim(),
		model: model.trim(),
		apiBackend: backend?.value
	};
	await store.addProvider(profile, apiKey?.trim() || undefined);
	await store.setActiveProvider(id);
	return id;
}

function slugify(value: string): string {
	return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'provider';
}

function uniqueId(base: string, existing: readonly string[]): string {
	if (!existing.includes(base)) {
		return base;
	}
	let i = 2;
	while (existing.includes(`${base}-${i}`)) {
		i++;
	}
	return `${base}-${i}`;
}

