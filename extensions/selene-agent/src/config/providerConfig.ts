/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as vscode from 'vscode';

/**
 * A user-supplied, OpenAI-compatible model provider ("cc-switch" profile).
 * Base URL + model live in settings; the API key lives in SecretStorage and is
 * only ever surfaced as an environment variable when launching the agent.
 */
export interface ProviderProfile {
	readonly id: string;
	readonly label: string;
	readonly baseUrl: string;
	readonly model: string;
	readonly contextWindow?: number;
	readonly apiBackend?: 'chat_completions' | 'responses' | 'messages';
}

const CONFIG_SECTION = 'selene.agent';
const SECRET_PREFIX = 'selene.agent.apiKey.';

/** Reads and writes provider profiles from configuration + SecretStorage. */
export class ProviderStore {
	constructor(private readonly secrets: vscode.SecretStorage) { }

	getProviders(): ProviderProfile[] {
		const raw = vscode.workspace.getConfiguration(CONFIG_SECTION).get<ProviderProfile[]>('providers', []);
		return (raw ?? [])
			.filter(p => p && typeof p.id === 'string' && p.id && p.baseUrl && p.model)
			.map(normalize);
	}

	getActiveProviderId(): string | undefined {
		const id = vscode.workspace.getConfiguration(CONFIG_SECTION).get<string>('activeProvider', '');
		return id || undefined;
	}

	getActiveProvider(): ProviderProfile | undefined {
		const providers = this.getProviders();
		const activeId = this.getActiveProviderId();
		return providers.find(p => p.id === activeId) ?? providers[0];
	}

	isAutoApprove(): boolean {
		return vscode.workspace.getConfiguration(CONFIG_SECTION).get<boolean>('autoApprove', false);
	}

	grokPath(): string {
		const configured = vscode.workspace.getConfiguration(CONFIG_SECTION).get<string>('grokPath', 'grok');
		return configured && configured.trim() ? configured.trim() : 'grok';
	}

	async setActiveProvider(id: string): Promise<void> {
		await vscode.workspace.getConfiguration(CONFIG_SECTION).update('activeProvider', id, vscode.ConfigurationTarget.Global);
	}

	/** Add or replace a provider profile, storing its API key in SecretStorage. */
	async addProvider(profile: ProviderProfile, apiKey: string | undefined): Promise<void> {
		const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
		const providers = config.get<ProviderProfile[]>('providers', []).filter(p => p.id !== profile.id);
		providers.push(normalize(profile));
		await config.update('providers', providers, vscode.ConfigurationTarget.Global);
		if (!this.getActiveProviderId()) {
			await config.update('activeProvider', profile.id, vscode.ConfigurationTarget.Global);
		}
		if (apiKey) {
			await this.secrets.store(SECRET_PREFIX + profile.id, apiKey);
		}
	}

	async removeProvider(id: string): Promise<void> {
		const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
		const remaining = config.get<ProviderProfile[]>('providers', []).filter(p => p.id !== id);
		await config.update('providers', remaining, vscode.ConfigurationTarget.Global);
		await this.secrets.delete(SECRET_PREFIX + id);
		if (this.getActiveProviderId() === id) {
			await config.update('activeProvider', remaining[0]?.id ?? '', vscode.ConfigurationTarget.Global);
		}
	}

	getApiKey(id: string): Thenable<string | undefined> {
		return this.secrets.get(SECRET_PREFIX + id);
	}
}

/** The environment-variable name that carries a provider's API key to grok. */
export function envKeyName(providerId: string): string {
	const sanitized = providerId.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
	return `SELENE_KEY_${sanitized || 'PROVIDER'}`;
}

function normalize(p: ProviderProfile): ProviderProfile {
	return {
		id: p.id,
		label: p.label || p.id,
		baseUrl: p.baseUrl,
		model: p.model,
		contextWindow: p.contextWindow,
		apiBackend: p.apiBackend
	};
}

