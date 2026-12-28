// PromptBar's sweep from the package as installed from its archive: its code
// is a file that the element loads by itself, so the file must resolve on a
// plain page at a nested URL and after a host's bundler has moved it. Runs in
// Chromium, Firefox and WebKit, wherever the browser gives a WebGL context.

import { expect, test } from '@playwright/test';
import type { BuiPromptBar } from '../../packages/ui/src/components/prompt-bar/index.ts';
import { hasWebGL } from '../drivers/agent-avatar.ts';
import { guardPage } from '../support/css.ts';
import { installedDist, recordRequests } from './support.ts';

const bundle = '/tests/consumer/bundled/dist/';
const hosts = [
	{ host: 'a plain page', url: '/tests/consumer/prompt-bar.html', files: installedDist },
	{ host: 'a production bundle', url: `${bundle}prompt-bar.html`, files: bundle },
];

for (const { host, url, files } of hosts) {
	test(`the first sweep loads its code and plays in ${host}`, async ({ page, baseURL }) => {
		test.skip(!await hasWebGL(page), 'This browser gives no WebGL context.');
		const check = await guardPage(page, baseURL);
		const requests = recordRequests(page);
		await page.goto(url);
		const bar = page.locator('bui-prompt-bar');
		await expect(bar.getByRole('textbox', { name: 'Prompt', exact: true })).toBeVisible();
		const code = (): string[] => requests.filter((path) => /\/sweep-[^/]*\.js$/.test(path));
		expect(code()).toEqual([]);

		// Counted as it is added: a sweep may be over before the next step reads the page.
		const canvases = await bar.evaluate((element: BuiPromptBar) => new Promise<number>((resolve) => {
			let added = 0;
			new MutationObserver((records) => {
				const nodes = (list: 'addedNodes' | 'removedNodes'): number => records.flatMap((record) => [...record[list]]).filter((node) => node instanceof HTMLCanvasElement).length;
				added += nodes('addedNodes');
				if (nodes('removedNodes') > 0) {
					resolve(added);
				}
			}).observe(element.shadowRoot as ShadowRoot, { subtree: true, childList: true });
			element.playSweep();
		}));
		expect(canvases).toBe(1);
		expect(code()).toHaveLength(1);
		expect(requests.filter((path) => path !== url && !path.startsWith(files))).toEqual([]);
		check();
	});
}
