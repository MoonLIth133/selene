/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as vscode from 'vscode';
import { promises as fs } from 'fs';
import { ChildProcessWithoutNullStreams, spawn } from 'child_process';
import { JsonRpcConnection, JsonRpcError } from './jsonRpc';
import * as acp from './protocol';
import { ProviderStore, ProviderProfile, envKeyName } from '../config/providerConfig';
import { writeGrokHome } from '../config/grokHome';

export type AgentStatus = 'idle' | 'starting' | 'ready' | 'thinking' | 'error' | 'stopped';

export type PermissionHandler = (params: acp.RequestPermissionParams) => Promise<acp.RequestPermissionOutcome>;

/**
 * Manages the external `grok` agent process and its ACP session. Speaks
 * newline-delimited JSON-RPC over the process stdio, materializes a
 * Selene-owned grok home for the active provider, and injects the API key as
 * an environment variable at launch (never on disk).
 */
export class GrokAgent implements vscode.Disposable {
	private process: ChildProcessWithoutNullStreams | undefined;
	private connection: JsonRpcConnection | undefined;
	private sessionId: string | undefined;
	private starting: Promise<void> | undefined;
	private permissionHandler: PermissionHandler | undefined;

	private readonly _onUpdate = new vscode.EventEmitter<acp.SessionUpdate>();
	readonly onUpdate = this._onUpdate.event;
	private readonly _onStatus = new vscode.EventEmitter<AgentStatus>();
	readonly onStatus = this._onStatus.event;

	constructor(
		private readonly store: ProviderStore,
		private readonly grokHomeDir: string,
		private readonly output: vscode.OutputChannel,
		private readonly workspaceRoot: string
	) { }

	setPermissionHandler(handler: PermissionHandler | undefined): void {
		this.permissionHandler = handler;
	}

	get isRunning(): boolean {
		return !!this.sessionId;
	}

	/** Ensure a live ACP session exists, starting the agent process if needed. */
	async ensureSession(): Promise<void> {
		if (this.sessionId) {
			return;
		}
		if (!this.starting) {
			this.starting = this.start().catch(err => {
				this.starting = undefined;
				throw err;
			});
		}
		return this.starting;
	}

	/** Send a user prompt to the agent, starting a session on first use. */
	async prompt(text: string): Promise<void> {
		await this.ensureSession();
		if (!this.connection || !this.sessionId) {
			throw new Error('Agent session is not available.');
		}
		this.setStatus('thinking');
		try {
			await this.connection.request<acp.PromptResult>('session/prompt', {
				sessionId: this.sessionId,
				prompt: [{ type: 'text', text }]
			} satisfies acp.PromptParams);
		} finally {
			this.setStatus('ready');
		}
	}

	private async start(): Promise<void> {
		const provider = this.store.getActiveProvider();
		if (!provider) {
			throw new Error('No model provider is configured. Run "Selene: Add Provider…" to add one.');
		}
		this.setStatus('starting');

		const providers = this.store.getProviders();
		await writeGrokHome(this.grokHomeDir, providers, this.store.getActiveProviderId());
		const env = await this.buildEnv(providers);
		const grokPath = this.store.grokPath();
		this.log(`launching "${grokPath} agent stdio" (GROK_HOME=${this.grokHomeDir}, model=${provider.id})`);

		const child = spawn(grokPath, ['agent', 'stdio'], { cwd: this.workspaceRoot, env, windowsHide: true });
		this.process = child;
		child.on('error', err => {
			this.log(`process error: ${err.message}`);
			this.setStatus('error');
		});
		child.on('exit', (code, signal) => {
			this.log(`grok exited (code=${code ?? 'null'}, signal=${signal ?? 'null'})`);
			this.cleanupProcess();
			this.setStatus('stopped');
		});
		child.stderr.on('data', (chunk: Buffer) => this.log(`[grok stderr] ${chunk.toString().trimEnd()}`));

		this.connection = new JsonRpcConnection(child.stdin, child.stdout, {
			onRequest: (method, params) => this.onClientRequest(method, params),
			onNotification: (method, params) => this.onNotification(method, params),
			onLog: message => this.log(message)
		});

		await this.connection.request<acp.InitializeResult>('initialize', {
			protocolVersion: acp.ACP_PROTOCOL_VERSION,
			clientCapabilities: { fs: { readTextFile: true, writeTextFile: true }, terminal: false }
		} satisfies acp.InitializeParams);

		const meta: Record<string, unknown> = {};
		if (this.store.isAutoApprove()) {
			meta.yoloMode = true;
		}
		const session = await this.connection.request<acp.NewSessionResult>('session/new', {
			cwd: this.workspaceRoot,
			mcpServers: [],
			_meta: meta
		} satisfies acp.NewSessionParams);
		this.sessionId = session.sessionId;
		this.setStatus('ready');
		this.log(`session ready: ${session.sessionId}`);
	}

	/** Build the child-process environment: Selene GROK_HOME plus one env key per provider. */
	private async buildEnv(providers: readonly ProviderProfile[]): Promise<NodeJS.ProcessEnv> {
		const env: NodeJS.ProcessEnv = { ...process.env, GROK_HOME: this.grokHomeDir };
		for (const provider of providers) {
			const key = await this.store.getApiKey(provider.id);
			if (key) {
				env[envKeyName(provider.id)] = key;
			}
		}
		return env;
	}

	private async onClientRequest(method: string, params: unknown): Promise<unknown> {
		switch (method) {
			case 'fs/read_text_file':
				return this.readTextFile(params as acp.ReadTextFileParams);
			case 'fs/write_text_file':
				return this.writeTextFile(params as acp.WriteTextFileParams);
			case 'session/request_permission':
				return { outcome: await this.requestPermission(params as acp.RequestPermissionParams) };
			default:
				throw new JsonRpcError(`Unsupported client method: ${method}`, -32601);
		}
	}

	private onNotification(method: string, params: unknown): void {
		if (method === 'session/update') {
			const note = params as acp.SessionUpdateNotification | undefined;
			if (note?.update) {
				this._onUpdate.fire(note.update);
			}
			return;
		}
		this.log(`notification: ${method}`);
	}

	private async readTextFile(params: acp.ReadTextFileParams): Promise<{ content: string }> {
		const content = await fs.readFile(params.path, 'utf8');
		if (typeof params.line === 'number' || typeof params.limit === 'number') {
			const lines = content.split('\n');
			const start = Math.max(0, (params.line ?? 1) - 1);
			const end = typeof params.limit === 'number' ? start + params.limit : lines.length;
			return { content: lines.slice(start, end).join('\n') };
		}
		return { content };
	}

	private async writeTextFile(params: acp.WriteTextFileParams): Promise<null> {
		await fs.writeFile(params.path, params.content, 'utf8');
		this.log(`wrote ${params.path}`);
		return null;
	}

	private async requestPermission(params: acp.RequestPermissionParams): Promise<acp.RequestPermissionOutcome> {
		if (this.store.isAutoApprove()) {
			const allow = pickAllowOption(params.options);
			if (allow) {
				return { outcome: 'selected', optionId: allow.optionId };
			}
		}
		if (this.permissionHandler) {
			return this.permissionHandler(params);
		}
		return this.promptPermissionFallback(params);
	}

	/** Fallback approval UI used when the webview has not registered a handler. */
	private async promptPermissionFallback(params: acp.RequestPermissionParams): Promise<acp.RequestPermissionOutcome> {
		const title = params.toolCall?.title ?? 'The agent is requesting permission to run a tool.';
		const items = params.options.map(o => o.name);
		const choice = await vscode.window.showWarningMessage(title, { modal: true }, ...items);
		if (!choice) {
			return { outcome: 'cancelled' };
		}
		const selected = params.options.find(o => o.name === choice);
		return selected ? { outcome: 'selected', optionId: selected.optionId } : { outcome: 'cancelled' };
	}

	/** Stop the current session and terminate the agent process. */
	stop(): void {
		this.cleanupProcess();
		this.setStatus('stopped');
	}

	private cleanupProcess(): void {
		this.connection?.dispose();
		this.connection = undefined;
		this.sessionId = undefined;
		this.starting = undefined;
		if (this.process && this.process.exitCode === null && !this.process.killed) {
			this.process.kill();
		}
		this.process = undefined;
	}

	dispose(): void {
		this.cleanupProcess();
		this._onUpdate.dispose();
		this._onStatus.dispose();
	}

	private setStatus(status: AgentStatus): void {
		this._onStatus.fire(status);
	}

	private log(message: string): void {
		this.output.appendLine(`[selene-agent] ${message}`);
	}
}

/** Choose the option that grants permission, preferring an explicit allow kind. */
function pickAllowOption(options: readonly acp.PermissionOption[]): acp.PermissionOption | undefined {
	return options.find(o => (o.kind ?? '').toLowerCase().includes('allow'))
		?? options.find(o => /allow|yes|approve|accept/i.test(o.name))
		?? options[0];
}

