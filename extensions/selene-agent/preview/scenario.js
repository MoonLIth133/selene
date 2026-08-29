/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Scripted conversation that drives every render path in agent.js, so the
// browser preview shows the full UI (messages, thought, tools, plan, permission).
(function () {
	const emit = window.__seleneEmit;
	const wait = ms => new Promise(r => setTimeout(r, ms));

	async function respond() {
		emit({ type: 'update', update: { sessionUpdate: 'plan', entries: [
			{ content: 'Locate the failing email-validation test', status: 'completed' },
			{ content: 'Inspect the validation helper', status: 'in_progress' },
			{ content: 'Apply the fix and re-run the suite', status: 'pending' }
		] } });
		await wait(450);

		emit({ type: 'update', update: { sessionUpdate: 'agent_thought_chunk', content: { text: 'The pattern rejects addresses that use “+” subaddressing — that is the regression.' } } });
		await wait(450);

		emit({ type: 'update', update: { sessionUpdate: 'tool_call', toolCallId: 't1', kind: 'read', title: 'Read src/validate.ts', status: 'in_progress' } });
		await wait(650);
		emit({ type: 'update', update: { sessionUpdate: 'tool_call_update', toolCallId: 't1', kind: 'read', title: 'Read src/validate.ts', status: 'completed', content: { text: 'export function isEmail(v: string): boolean {\n  return /^[^@\\s]+@[^@\\s]+$/.test(v);\n}' } } });
		await wait(400);

		const parts = ['I found it in ', '`isEmail`', ' — the character class drops valid “+” tags.\n\n', 'I can widen the local-part pattern. Want me to apply the edit?'];
		for (const p of parts) { emit({ type: 'update', update: { sessionUpdate: 'agent_message_chunk', content: { text: p } } }); await wait(200); }
		await wait(300);

		emit({ type: 'update', update: { sessionUpdate: 'tool_call', toolCallId: 't2', kind: 'edit', title: 'Edit src/validate.ts', status: 'in_progress', rawInput: { path: 'src/validate.ts', hunks: 1 } } });
		await wait(350);

		emit({ type: 'permission', requestId: 'demo', title: 'Allow Selene to edit src/validate.ts?', options: [
			{ optionId: 'allow', name: 'Allow once', kind: 'allow_once' },
			{ optionId: 'always', name: 'Always allow', kind: 'allow_always' },
			{ optionId: 'reject', name: 'Reject', kind: 'reject_once' }
		] });
	}

	function startDemo() {
		const input = document.getElementById('input');
		input.value = 'Fix the failing email-validation test.';
		input.dispatchEvent(new Event('input'));
		document.getElementById('send').click();
	}

	window.addEventListener('selene:toHost', e => {
		const msg = e.detail || {};
		if (msg.type === 'ready') {
			emit({ type: 'state', providers: [{ id: 'p1', label: 'My Relay', model: 'claude-opus-4-8' }], activeId: 'p1', autoApprove: false });
			setTimeout(startDemo, 500);
		} else if (msg.type === 'prompt') {
			respond();
		} else if (msg.type === 'newSession') {
			emit({ type: 'cleared' });
		}
	});
}());
