/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Selene agent webview script. Runs in the webview, not the extension host.
(function () {
	const vscode = acquireVsCodeApi();
	const messages = document.getElementById('messages');
	const input = document.getElementById('input');
	const sendButton = document.getElementById('send');
	const providerLabel = document.getElementById('provider');
	const toolCards = new Map();
	let currentAssistant = null;
	let currentThought = null;

	function scrollToEnd() {
		messages.scrollTop = messages.scrollHeight;
	}

	function clearEmpty() {
		const empty = messages.querySelector('.empty');
		if (empty) { empty.remove(); }
	}

	function showEmpty() {
		messages.innerHTML = '';
		toolCards.clear();
		const div = document.createElement('div');
		div.className = 'empty';
		div.textContent = 'Describe a task and Selene will read your code, edit files, and run commands.';
		messages.appendChild(div);
	}

	function resetStreams() {
		currentAssistant = null;
		currentThought = null;
	}

	function addMessage(role) {
		clearEmpty();
		const el = document.createElement('div');
		el.className = 'msg ' + role;
		messages.appendChild(el);
		scrollToEnd();
		return el;
	}

	function appendChunk(kind, text) {
		if (!text) { return; }
		if (kind === 'thought') {
			if (!currentThought) { currentThought = addMessage('thought'); }
			currentThought.textContent += text;
		} else {
			if (!currentAssistant) { currentAssistant = addMessage('assistant'); }
			currentAssistant.textContent += text;
		}
		scrollToEnd();
	}

	function toDetail(update) {
		if (update.content && typeof update.content.text === 'string') { return update.content.text; }
		if (update.rawInput) {
			try { return JSON.stringify(update.rawInput, null, 2); } catch (e) { return ''; }
		}
		return '';
	}

	function renderToolCall(update) {
		resetStreams();
		clearEmpty();
		const id = update.toolCallId || String(Math.random());
		let card = toolCards.get(id);
		if (!card) {
			card = document.createElement('div');
			card.className = 'tool';
			const title = document.createElement('div');
			title.className = 'tool-title';
			const name = document.createElement('span');
			name.className = 'tool-name';
			const status = document.createElement('span');
			status.className = 'tool-status';
			title.appendChild(name);
			title.appendChild(status);
			const body = document.createElement('div');
			body.className = 'tool-body';
			card.appendChild(title);
			card.appendChild(body);
			messages.appendChild(card);
			toolCards.set(id, card);
		}
		card.querySelector('.tool-name').textContent = update.title || update.kind || 'Tool';
		const statusEl = card.querySelector('.tool-status');
		const st = update.status || '';
		statusEl.textContent = st.replace(/_/g, ' ');
		statusEl.className = 'tool-status ' + st;
		const detail = toDetail(update);
		if (detail) { card.querySelector('.tool-body').textContent = detail; }
		scrollToEnd();
	}

	function renderPlan(entries) {
		resetStreams();
		clearEmpty();
		const list = document.createElement('ul');
		list.className = 'plan';
		(entries || []).forEach(entry => {
			const li = document.createElement('li');
			li.className = entry.status || '';
			const mark = document.createElement('span');
			mark.className = 'mark';
			mark.textContent = entry.status === 'completed' ? '✔' : entry.status === 'in_progress' ? '▸' : '○';
			const text = document.createElement('span');
			text.textContent = entry.content || '';
			li.appendChild(mark);
			li.appendChild(text);
			list.appendChild(li);
		});
		messages.appendChild(list);
		scrollToEnd();
	}

	function renderPermission(msg) {
		clearEmpty();
		const card = document.createElement('div');
		card.className = 'permission';
		const title = document.createElement('div');
		title.textContent = msg.title || 'Permission requested';
		card.appendChild(title);
		const actions = document.createElement('div');
		actions.className = 'permission-actions';
		(msg.options || []).forEach(opt => {
			const button = document.createElement('button');
			button.textContent = opt.name;
			if ((opt.kind || '').toLowerCase().includes('allow')) { button.className = 'primary'; }
			button.addEventListener('click', () => {
				vscode.postMessage({ type: 'permission', requestId: msg.requestId, optionId: opt.optionId });
				actions.querySelectorAll('button').forEach(b => { b.disabled = true; });
				title.textContent = (msg.title || 'Permission') + ' — ' + opt.name;
			});
			actions.appendChild(button);
		});
		card.appendChild(actions);
		messages.appendChild(card);
		scrollToEnd();
	}

	function handleUpdate(update) {
		if (!update) { return; }
		switch (update.sessionUpdate) {
			case 'agent_message_chunk': appendChunk('assistant', update.content && update.content.text); break;
			case 'agent_thought_chunk': appendChunk('thought', update.content && update.content.text); break;
			case 'tool_call':
			case 'tool_call_update': renderToolCall(update); break;
			case 'plan': renderPlan(update.entries); break;
			default: break;
		}
	}

	function autoGrow() {
		input.style.height = 'auto';
		input.style.height = Math.min(input.scrollHeight, 160) + 'px';
	}

	function send() {
		const text = input.value.trim();
		if (!text) { return; }
		resetStreams();
		const el = addMessage('user');
		el.textContent = text;
		input.value = '';
		autoGrow();
		vscode.postMessage({ type: 'prompt', text: text });
	}

	sendButton.addEventListener('click', send);
	input.addEventListener('input', autoGrow);
	input.addEventListener('keydown', e => {
		if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
	});
	document.getElementById('new-session').addEventListener('click', () => vscode.postMessage({ type: 'newSession' }));
	document.getElementById('stop').addEventListener('click', () => vscode.postMessage({ type: 'stop' }));
	document.getElementById('settings').addEventListener('click', () => vscode.postMessage({ type: 'openSettings' }));

	window.addEventListener('message', event => {
		const msg = event.data;
		if (!msg) { return; }
		switch (msg.type) {
			case 'state': {
				const list = msg.providers || [];
				const active = list.find(p => p.id === msg.activeId) || list[0];
				providerLabel.textContent = active ? active.label : 'No provider — open Settings';
				break;
			}
			case 'status': providerLabel.title = 'Status: ' + msg.status; break;
			case 'update': handleUpdate(msg.update); break;
			case 'permission': renderPermission(msg); break;
			case 'error': { resetStreams(); addMessage('error').textContent = msg.message; break; }
			case 'cleared': resetStreams(); showEmpty(); break;
			default: break;
		}
	});

	showEmpty();
	vscode.postMessage({ type: 'ready' });
}());
