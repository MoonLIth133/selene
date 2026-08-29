/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as readline from 'readline';
import type { Readable, Writable } from 'stream';

interface PendingResolver {
	readonly resolve: (value: unknown) => void;
	readonly reject: (error: Error) => void;
}

export interface JsonRpcHandlers {
	/** Handle an agent -> client request. Resolve with the result, or throw to send an error back. */
	readonly onRequest?: (method: string, params: unknown) => Promise<unknown>;
	/** Handle an agent -> client notification (no response expected). */
	readonly onNotification?: (method: string, params: unknown) => void;
	/** Diagnostic sink for malformed lines and transport errors. */
	readonly onLog?: (message: string) => void;
}

interface JsonRpcMessage {
	jsonrpc?: string;
	id?: number | string | null;
	method?: string;
	params?: unknown;
	result?: unknown;
	error?: { code: number; message: string; data?: unknown };
}

/** A JSON-RPC error returned by the agent. */
export class JsonRpcError extends Error {
	constructor(message: string, readonly code: number, readonly data?: unknown) {
		super(message);
		this.name = 'JsonRpcError';
	}
}

/**
 * A newline-delimited JSON-RPC 2.0 connection over a child process' stdio.
 * Each message is a single JSON object terminated by a newline.
 */
export class JsonRpcConnection {
	private nextId = 1;
	private readonly pending = new Map<number, PendingResolver>();
	private readonly reader: readline.Interface;
	private closed = false;

	constructor(
		private readonly stdin: Writable,
		stdout: Readable,
		private readonly handlers: JsonRpcHandlers = {}
	) {
		this.reader = readline.createInterface({ input: stdout, crlfDelay: Infinity });
		this.reader.on('line', line => this.onLine(line));
	}

	request<T>(method: string, params?: unknown): Promise<T> {
		if (this.closed) {
			return Promise.reject(new Error('Connection is closed'));
		}
		const id = this.nextId++;
		return new Promise<T>((resolve, reject) => {
			this.pending.set(id, { resolve: value => resolve(value as T), reject });
			this.write({ jsonrpc: '2.0', id, method, params });
		});
	}

	notify(method: string, params?: unknown): void {
		if (!this.closed) {
			this.write({ jsonrpc: '2.0', method, params });
		}
	}

	dispose(): void {
		this.closed = true;
		this.reader.close();
		for (const [, resolver] of this.pending) {
			resolver.reject(new Error('Connection disposed'));
		}
		this.pending.clear();
	}

	private write(message: JsonRpcMessage): void {
		try {
			this.stdin.write(JSON.stringify(message) + '\n');
		} catch (err) {
			this.handlers.onLog?.(`write failed: ${errorText(err)}`);
		}
	}

	private onLine(line: string): void {
		const trimmed = line.trim();
		if (!trimmed) {
			return;
		}
		let message: JsonRpcMessage;
		try {
			message = JSON.parse(trimmed) as JsonRpcMessage;
		} catch {
			this.handlers.onLog?.(`ignored non-JSON line: ${trimmed.slice(0, 200)}`);
			return;
		}

		// A response to one of our requests carries an id but no method.
		if (message.id !== undefined && message.id !== null && message.method === undefined) {
			const pending = this.pending.get(message.id as number);
			if (pending) {
				this.pending.delete(message.id as number);
				if (message.error) {
					pending.reject(new JsonRpcError(message.error.message, message.error.code, message.error.data));
				} else {
					pending.resolve(message.result);
				}
			}
			return;
		}

		// Otherwise it is an incoming request (has id) or a notification (no id).
		if (message.method !== undefined) {
			if (message.id !== undefined && message.id !== null) {
				void this.handleRequest(message.id, message.method, message.params);
			} else {
				try {
					this.handlers.onNotification?.(message.method, message.params);
				} catch (err) {
					this.handlers.onLog?.(`notification handler threw: ${errorText(err)}`);
				}
			}
		}
	}

	private async handleRequest(id: number | string, method: string, params: unknown): Promise<void> {
		if (!this.handlers.onRequest) {
			this.write({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
			return;
		}
		try {
			const result = await this.handlers.onRequest(method, params);
			this.write({ jsonrpc: '2.0', id, result: result ?? null });
		} catch (err) {
			this.write({ jsonrpc: '2.0', id, error: { code: -32000, message: errorText(err) } });
		}
	}
}

function errorText(err: unknown): string {
	return err instanceof Error ? err.message : String(err);
}
