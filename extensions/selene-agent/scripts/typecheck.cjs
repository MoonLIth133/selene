/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Standalone type-checker for the Selene agent extension. The repo has no root
// node_modules, so we drive the TypeScript compiler API from the copy under
// extensions/node_modules and type-check tsconfig.json with noEmit. Exits 1 on
// any error diagnostic. Run: `node scripts/typecheck.cjs` from the extension dir.

const path = require('path');
const fs = require('fs');

const extDir = path.resolve(__dirname, '..');
const tsPath = path.resolve(extDir, '..', 'node_modules', 'typescript', 'lib', 'typescript.js');
if (!fs.existsSync(tsPath)) {
	console.error('typescript not found at ' + tsPath);
	process.exit(2);
}
const ts = require(tsPath);

const configPath = path.join(extDir, 'tsconfig.json');
const host = {
	...ts.sys,
	onUnRecoverableConfigFileDiagnostic: d => {
		console.error(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
		process.exit(2);
	}
};

const parsed = ts.getParsedCommandLineOfConfigFile(configPath, { noEmit: true, skipLibCheck: true }, host);
if (!parsed) {
	console.error('failed to parse ' + configPath);
	process.exit(2);
}

const program = ts.createProgram({ rootNames: parsed.fileNames, options: parsed.options });
const all = ts.getPreEmitDiagnostics(program);

// Only surface diagnostics that originate inside this extension's own sources;
// upstream vscode.d.ts and lib files are out of our control.
const srcDir = path.join(extDir, 'src').replace(/\\/g, '/');
const own = all.filter(d => {
	if (!d.file) { return true; }
	return d.file.fileName.replace(/\\/g, '/').startsWith(srcDir);
});

const fmtHost = {
	getCanonicalFileName: f => f,
	getCurrentDirectory: () => extDir,
	getNewLine: () => '\n'
};

if (own.length === 0) {
	const suppressed = all.length - own.length;
	console.log('\x1b[32m✓ selene-agent typecheck clean\x1b[0m' + (suppressed ? ` (${suppressed} diagnostic(s) outside src ignored)` : ''));
	process.exit(0);
}

console.error(ts.formatDiagnosticsWithColorAndContext(own, fmtHost));
console.error(`\x1b[31m✗ ${own.length} type error(s) in selene-agent/src\x1b[0m`);
process.exit(1);
