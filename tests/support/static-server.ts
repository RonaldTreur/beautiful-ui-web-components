// Serves the built package and the test pages over HTTP, so module scripts load
// the way they do on a real site. Only the folders below are reachable.

import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const servedFolders = ['packages/ui/dist/', 'tests/'];
const port = Number(process.env.BUI_TEST_PORT ?? 4380);

const contentTypes: Record<string, string> = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.map': 'application/json; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.woff2': 'font/woff2',
};

function resolveFile(urlPath: string): string | null {
	let relative: string;
	try {
		relative = normalize(decodeURIComponent(urlPath)).replace(/^[/\\]+/, '');
	} catch {
		return null;
	}
	const posix = relative.split(sep).join('/');
	if (posix.split('/').includes('..') || !servedFolders.some((folder) => posix.startsWith(folder))) {
		return null;
	}
	const file = join(repoRoot, relative);
	try {
		return statSync(file).isFile() ? file : null;
	} catch {
		return null;
	}
}

const server = createServer((request, response) => {
	const { pathname } = new URL(request.url ?? '/', 'http://localhost');
	const file = request.method === 'GET' || request.method === 'HEAD' ? resolveFile(pathname) : null;
	if (!file) {
		response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
		return;
	}
	response.writeHead(200, {
		'content-type': contentTypes[extname(file)] ?? 'application/octet-stream',
		'cache-control': 'no-store',
	});
	if (request.method === 'HEAD') {
		response.end();
		return;
	}
	createReadStream(file).pipe(response);
});

// Playwright treats this line as the signal that the server is ready, so it is
// printed only once this process owns the port.
const readyMessage = 'Test server listening on'; // playwright.config.ts waits for this text

server.on('error', (error: NodeJS.ErrnoException) => {
	const reason = error.code === 'EADDRINUSE'
		? `port ${port} is already in use. Stop the other server or set BUI_TEST_PORT to a free port.`
		: error.message;
	console.error(`Test server could not start: ${reason}`);
	process.exit(1);
});

server.listen(port, '127.0.0.1', () => {
	console.log(`${readyMessage} http://127.0.0.1:${port}`);
});
