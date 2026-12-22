// Steps that every pair of fixtures shares: the React reference route and the
// catalog page of one component.

import { type Locator, type Page } from '@playwright/test';

/** Lets a pending React render and its effects run, so a timer they set exists before the clock moves on. */
export async function settleReact(page: Page): Promise<void> {
	await page.evaluate(() => new Promise<void>((resolve) => {
		const channel = new MessageChannel();
		channel.port1.onmessage = () => resolve();
		channel.port2.postMessage(null);
	}));
}

/** Waits until the fonts and every image inside `scope`, shadow roots included, are ready to paint. */
export async function assetsReady(page: Page, scope: Locator): Promise<void> {
	await page.evaluate(() => document.fonts.ready.then(() => undefined));
	await scope.evaluate(async (element) => {
		const roots: Array<Element | ShadowRoot> = [element];
		for (let index = 0; index < roots.length; index++) {
			for (const child of roots[index].querySelectorAll('*')) {
				if (child.shadowRoot) {
					roots.push(child.shadowRoot);
				}
			}
		}
		const images = roots.flatMap((root) => [...root.querySelectorAll('img')]);
		await Promise.all(images.map((image) => image.decode().catch(() => undefined)));
	});
}

/** Marks a node, so a later check can tell whether it is still the same node. */
export async function mark(locator: Locator, value: string): Promise<void> {
	await locator.evaluate((element, value) => {
		element.setAttribute('data-test-mark', value);
	}, value);
}
