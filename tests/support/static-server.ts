// Serves the built package, the test pages, the built React reference and the
// built catalog over HTTP, so module scripts load the way they do on a real
// site. Only the folders mounted below are reachable.

import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
// URL prefix → folder in the repository. The reference and catalog builds use
// relative URLs, so each works under its own prefix:
// /reference/search-list/?theme=dark and /catalog/search-list.html?theme=dark.
const mounts: ReadonlyArray<{ url: string; folder: string }> = [
	{ url: 'packages/ui/dist/', folder: 'packages/ui/dist/' },
	{ url: 'tests/', folder: 'tests/' },
	{ url: 'reference/', folder: 'apps/reference/dist/' },
	{ url: 'catalog/', folder: 'apps/catalog/dist/' },
];
const port = Number(process.env.BUI_TEST_PORT ?? 4380);

const contentTypes: Record<string, string> = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.map': 'application/json; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.woff2': 'font/woff2',
	'.png': 'image/png',
	'.webm': 'video/webm',
};

function resolveFile(urlPath: string): string | null {
	let relative: string;
	try {
		relative = normalize(decodeURIComponent(urlPath)).replace(/^[/\\]+/, '');
	} catch {
		return null;
	}
	let posix = relative.split(sep).join('/');
	// A folder URL serves that folder's index.html, as a static host would.
	if (posix.endsWith('/')) {
		posix += 'index.html';
	}
	const mount = mounts.find(({ url }) => posix.startsWith(url));
	if (posix.split('/').includes('..') || !mount) {
		return null;
	}
	const file = join(repoRoot, mount.folder, posix.slice(mount.url.length));
	try {
		return statSync(file).isFile() ? file : null;
	} catch {
		return null;
	}
}

/**
 * The part of a file of `size` bytes that a `Range` header asks for, as a
 * static host answers it: `bytes=0-99`, `bytes=100-` or `bytes=-100`. A
 * browser asks for part of a video to seek in it, and WebKit on Linux cannot
 * play a video again from its start without that. Null without a header, or
 * with one this server does not read, which gets the whole file.
 */
function byteRange(header: string | undefined, size: number): { start: number; end: number } | 'unsatisfiable' | null {
	const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
	if (!match || (match[1] === '' && match[2] === '')) {
		return null;
	}
	const start = match[1] === '' ? Math.max(size - Number(match[2]), 0) : Number(match[1]);
	const end = match[1] === '' || match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
	return start > end || start >= size ? 'unsatisfiable' : { start, end };
}

const server = createServer((request, response) => {
	const { pathname } = new URL(request.url ?? '/', 'http://localhost');
	const file = request.method === 'GET' || request.method === 'HEAD' ? resolveFile(pathname) : null;
	if (!file) {
		response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
		return;
	}
	const { size } = statSync(file);
	const range = byteRange(request.headers.range, size);
	if (range === 'unsatisfiable') {
		response.writeHead(416, { 'content-range': `bytes */${size}` }).end();
		return;
	}
	const { start, end } = range ?? { start: 0, end: size - 1 };
	response.writeHead(range ? 206 : 200, {
		'content-type': contentTypes[extname(file)] ?? 'application/octet-stream',
		'cache-control': 'no-store',
		'accept-ranges': 'bytes',
		'content-length': Math.max(end - start + 1, 0),
		...(range ? { 'content-range': `bytes ${start}-${end}/${size}` } : {}),
	});
	if (request.method === 'HEAD' || size === 0) {
		response.end();
		return;
	}
	createReadStream(file, { start, end }).pipe(response);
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
