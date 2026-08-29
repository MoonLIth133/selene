/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Selene agent webview script. Runs in the webview, not the extension host.
(function () {
	const vscode = acquireVsCodeApi();

	// --- Inline SVG icon set (24px viewBox, currentColor). Never emoji. ------
	const S = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
	const ICONS = {
		moon: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M15.6 2.6a9.5 9.5 0 1 0 5.8 15 7.6 7.6 0 0 1-5.8-15z"/></svg>',
		plus: '<svg ' + S + '><path d="M12 5v14M5 12h14"/></svg>',
		stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>',
		settings: '<svg ' + S + '><path d="M4 7h8M16 7h4M4 17h4M12 17h8"/><circle cx="14" cy="7" r="2.4"/><circle cx="8" cy="17" r="2.4"/></svg>',
		send: '<svg ' + S + '><path d="M12 19V6M6 12l6-6 6 6"/></svg>',
		check: '<svg ' + S + '><path d="M4 12.5l5 5 11-11"/></svg>',
		spinner: '<svg ' + S + '><path d="M12 3a9 9 0 1 0 9 9"/></svg>',
		circle: '<svg ' + S + '><circle cx="12" cy="12" r="8.5"/></svg>',
		shield: '<svg ' + S + '><path d="M12 3l7 3v5c0 4.6-3.1 7.7-7 9-3.9-1.3-7-4.4-7-9V6z"/></svg>',
		edit: '<svg ' + S + '><path d="M4 20h4L18 10l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
		file: '<svg ' + S + '><path d="M6 3h7l5 5v13H6z"/><path d="M13 3v5h5"/></svg>',
		terminal: '<svg ' + S + '><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 10l3 2-3 2M13 14h4"/></svg>',
		search: '<svg ' + S + '><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.2-4.2"/></svg>',
		tool: '<svg ' + S + '><path d="M8 4H5v16h3M16 4h3v16h-3"/></svg>'
	};

	function svg(name) { return ICONS[name] || ICONS.tool; }

	function setButtonIcon(id, name, label) {
		const el = document.getElementById(id);
		if (!el) { return; }
		el.innerHTML = svg(name);
		el.setAttribute('aria-label', label);
		el.title = label;
	}

	function toolGlyph(kind) {
		switch ((kind || '').toLowerCase()) {
			case 'edit': case 'write': case 'create': return 'edit';
			case 'read': case 'fetch': return 'file';
			case 'execute': case 'run': case 'command': return 'terminal';
			case 'search': case 'grep': case 'find': return 'search';
			default: return 'tool';
		}
	}

	const messages = document.getElementById('messages');
	const input = document.getElementById('input');
	const sendButton = document.getElementById('send');
	const providerLabel = document.getElementById('provider');
	const toolCards = new Map();
	let currentAssistant = null;
	let currentThought = null;

	const EXAMPLES = [
		'Explain what this project does and how it is structured.',
		'Find and fix the bug behind the failing test.',
		'Add input validation to the selected function.'
	];

	function scrollToEnd() { messages.scrollTop = messages.scrollHeight; }

	function clearEmpty() {
		const empty = messages.querySelector('.empty');
		if (empty) { empty.remove(); }
	}

	function showEmpty() {
		messages.innerHTML = '';
		toolCards.clear();
		const wrap = document.createElement('div');
		wrap.className = 'empty';

		const mark = document.createElement('div');
		mark.className = 'empty-mark';
		mark.innerHTML = svg('moon');

		const title = document.createElement('div');
		title.className = 'empty-title';
		title.textContent = 'Selene';

		const sub = document.createElement('p');
		sub.className = 'empty-sub';
		sub.textContent = 'Your model-agnostic coding agent. Describe a task and Selene reads your code, proposes edits, and runs commands — with your approval.';

		const chips = document.createElement('div');
		chips.className = 'empty-chips';
		EXAMPLES.forEach(text => {
			const chip = document.createElement('button');
			chip.type = 'button';
			chip.className = 'chip';
			chip.textContent = text;
			chip.addEventListener('click', () => { input.value = text; autoGrow(); input.focus(); });
			chips.appendChild(chip);
		});

		wrap.appendChild(mark);
		wrap.appendChild(title);
		wrap.appendChild(sub);
		wrap.appendChild(chips);
		messages.appendChild(wrap);
	}

	function resetStreams() { currentAssistant = null; currentThought = null; }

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
			const glyph = document.createElement('span');
			glyph.className = 'tool-glyph';
			const name = document.createElement('span');
			name.className = 'tool-name';
			const status = document.createElement('span');
			status.className = 'tool-status';
			title.appendChild(glyph);
			title.appendChild(name);
			title.appendChild(status);
			const body = document.createElement('div');
			body.className = 'tool-body';
			card.appendChild(title);
			card.appendChild(body);
			messages.appendChild(card);
			toolCards.set(id, card);
		}
		card.querySelector('.tool-glyph').innerHTML = svg(toolGlyph(update.kind));
		card.querySelector('.tool-name').textContent = update.title || update.kind || 'Tool';
		const st = update.status || '';
		const statusEl = card.querySelector('.tool-status');
		statusEl.className = 'tool-status ' + st;
		statusEl.innerHTML = '<span class="dot"></span>';
		statusEl.appendChild(document.createTextNode(st ? st.replace(/_/g, ' ') : 'pending'));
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
			mark.innerHTML = entry.status === 'completed' ? svg('check') : entry.status === 'in_progress' ? svg('spinner') : svg('circle');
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
		title.className = 'permission-title';
		const mark = document.createElement('span');
		mark.className = 'mark';
		mark.innerHTML = svg('shield');
		const titleText = document.createElement('span');
		titleText.textContent = msg.title || 'Permission requested';
		title.appendChild(mark);
		title.appendChild(titleText);
		card.appendChild(title);
		const actions = document.createElement('div');
		actions.className = 'permission-actions';
		(msg.options || []).forEach(opt => {
			const button = document.createElement('button');
			button.type = 'button';
			button.textContent = opt.name;
			if ((opt.kind || '').toLowerCase().includes('allow')) { button.className = 'primary'; }
			button.addEventListener('click', () => {
				vscode.postMessage({ type: 'permission', requestId: msg.requestId, optionId: opt.optionId });
				actions.querySelectorAll('button').forEach(b => { b.disabled = true; });
				titleText.textContent = (msg.title || 'Permission') + ' — ' + opt.name;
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
		input.style.height = Math.min(input.scrollHeight, 168) + 'px';
	}

	function send() {
		const text = input.value.trim();
		if (!text) { return; }
		resetStreams();
		addMessage('user').textContent = text;
		input.value = '';
		autoGrow();
		vscode.postMessage({ type: 'prompt', text: text });
	}

	// Paint the inline icon set into the shell.
	const brandMark = document.querySelector('.brand-mark');
	if (brandMark) { brandMark.innerHTML = svg('moon'); }
	setButtonIcon('new-session', 'plus', 'New session');
	setButtonIcon('stop', 'stop', 'Stop');
	setButtonIcon('settings', 'settings', 'Settings');
	setButtonIcon('send', 'send', 'Send');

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
				providerLabel.textContent = active ? active.label + (active.model ? ' · ' + active.model : '') : 'No provider — open Settings';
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
