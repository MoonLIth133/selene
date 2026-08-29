/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Minimal typings for the subset of the Agent Client Protocol (ACP) that Selene
 * drives against the external `grok` agent. Framing is newline-delimited JSON
 * (one JSON-RPC 2.0 object per line) over the agent process stdio.
 *
 * See https://agentclientprotocol.com. The agent additionally exposes `x.ai/*`
 * methods discoverable from the `initialize` response; those are not typed here.
 */

export const ACP_PROTOCOL_VERSION = 1;

/** A content block in a prompt or an agent message/thought chunk. */
export interface ContentBlock {
	readonly type: 'text' | 'image' | 'audio' | 'resource' | 'resource_link';
	readonly text?: string;
	readonly uri?: string;
	readonly mimeType?: string;
	readonly data?: string;
}

export interface InitializeParams {
	readonly protocolVersion: number;
	readonly clientCapabilities: {
		readonly fs: { readonly readTextFile: boolean; readonly writeTextFile: boolean };
		readonly terminal: boolean;
	};
}

export interface AuthMethod {
	readonly id: string;
	readonly name?: string;
	readonly description?: string;
}

export interface InitializeResult {
	readonly protocolVersion: number;
	readonly agentCapabilities?: Record<string, unknown>;
	readonly authMethods?: readonly AuthMethod[];
	readonly _meta?: Record<string, unknown>;
}

export interface NewSessionParams {
	readonly cwd: string;
	readonly mcpServers: readonly unknown[];
	readonly _meta?: Record<string, unknown>;
}

export interface NewSessionResult {
	readonly sessionId: string;
}

export interface PromptParams {
	readonly sessionId: string;
	readonly prompt: readonly ContentBlock[];
}

export interface PromptResult {
	readonly stopReason?: string;
}

/** Payload of a `session/update` notification. */
export interface SessionUpdate {
	readonly sessionUpdate: string;
	readonly content?: ContentBlock;
	readonly toolCallId?: string;
	readonly title?: string;
	readonly kind?: string;
	readonly status?: string;
	readonly rawInput?: unknown;
	readonly entries?: readonly PlanEntry[];
	readonly [key: string]: unknown;
}

export interface SessionUpdateNotification {
	readonly sessionId: string;
	readonly update: SessionUpdate;
}

export interface PlanEntry {
	readonly content: string;
	readonly status?: string;
	readonly priority?: string;
}

/** Agent -> client request: read a text file the client owns. */
export interface ReadTextFileParams {
	readonly sessionId?: string;
	readonly path: string;
	readonly line?: number;
	readonly limit?: number;
}

/** Agent -> client request: write a text file through the client. */
export interface WriteTextFileParams {
	readonly sessionId?: string;
	readonly path: string;
	readonly content: string;
}

/** Agent -> client request: ask the user to approve a tool call. */
export interface RequestPermissionParams {
	readonly sessionId?: string;
	readonly toolCall?: { readonly toolCallId?: string; readonly title?: string; readonly kind?: string };
	readonly options: readonly PermissionOption[];
}

export interface PermissionOption {
	readonly optionId: string;
	readonly name: string;
	readonly kind?: string;
}

export type RequestPermissionOutcome =
	| { readonly outcome: 'selected'; readonly optionId: string }
	| { readonly outcome: 'cancelled' };
