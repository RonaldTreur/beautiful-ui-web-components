// What the consumer specs share: where the installed package is served, and
// readers for what a page requested, logged and loaded.

import { type Page } from '@playwright/test';

/** The URL path of the installed package's dist/ folder, as the test server serves it. */
export const installedDist = '/tests/consumer/node_modules/beautiful-ui-web-components/dist/';

/** Collects the path of every URL the page requests from now on. */
export function recordRequests(page: Page): string[] {
	const paths: string[] = [];
	page.on('request', (request) => paths.push(new URL(request.url()).pathname));
	return paths;
}

/** Collects every message the page logs with console.error from now on, such as a registration conflict. */
export function recordConsoleErrors(page: Page): string[] {
	const messages: string[] = [];
	page.on('console', (message) => {
		if (message.type() === 'error') {
			messages.push(message.text());
		}
	});
	return messages;
}

/** The families of the font faces the page has loaded, once pending loads settle. */
export async function loadedFontFamilies(page: Page): Promise<string[]> {
	return page.evaluate(async () => {
		await document.fonts.ready;
		return [...document.fonts]
			.filter((face) => face.status === 'loaded')
			// Engines differ in whether they quote the family.
			.map((face) => face.family.replace(/^["']|["']$/g, ''));
	});
}
