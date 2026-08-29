/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Browser-preview shim for the VS Code webview API. Only what agent.js uses.
(function () {
	window.acquireVsCodeApi = function () {
		return {
			postMessage: function (msg) {
				(window.__seleneHostLog || (window.__seleneHostLog = [])).push(msg);
				window.dispatchEvent(new CustomEvent('selene:toHost', { detail: msg }));
			},
			getState: function () { return window.__seleneState; },
			setState: function (state) { window.__seleneState = state; }
		};
	};

	// Simulate an extension-host → webview message.
	window.__seleneEmit = function (msg) {
		window.dispatchEvent(new MessageEvent('message', { data: msg }));
	};
}());
