/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Zero-dependency static server for the Selene agent-panel browser preview.
// Lets us iterate the webview UI (media/agent.{css,js}) without a full editor
// build: `node extensions/selene-agent/preview/serve.cjs` then open the port.
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..'); // extensions/selene-agent
const port = Number(process.env.PORT) || 5177;
const types = {
	'.html': 'text/html; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.json': 'application/json'
};

http.createServer((req, res) => {
	let rel = decodeURIComponent((req.url || '/').split('?')[0]);
	if (rel === '/') { rel = '/preview/index.html'; }
	const file = path.normalize(path.join(root, rel));
	if (!file.startsWith(root)) { res.writeHead(403); res.end('forbidden'); return; }
	fs.readFile(file, (err, data) => {
		if (err) { res.writeHead(404); res.end('not found'); return; }
		res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
		res.end(data);
	});
}).listen(port, () => console.log('Selene agent preview → http://localhost:' + port));
