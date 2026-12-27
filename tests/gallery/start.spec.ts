// The catalog's start page: one card for every entry of the supported list,
// each with a live preview that starts when it scrolls into view, the
// prototypes in a group of their own, and the theme switch.

import { expect, test } from '@playwright/test';
import { framesDrawn } from '../support/animations.ts';
import { axeViolations } from '../support/axe.ts';
import { guardPage } from '../support/css.ts';
import { cardLink, cards, openStart, prototypeNames, shownTheme, supported, target, themeSwitch, themes } from './support.ts';

test.describe('the start page', () => {
	test('lists exactly the supported components, in the order of the list', async ({ page }) => {
		await openStart(page);
		const items = cards(page, 'Components');
		await expect(items).toHaveCount(supported.length);
		const targets = await Promise.all((await items.all()).map((item) => target(cardLink(item))));
		expect(targets).toEqual(supported.map((name) => `${name}.html`));
	});

	test('lists the prototype pages in a group of their own, each marked as a prototype', async ({ page }) => {
		await openStart(page);
		const items = cards(page, 'Prototypes');
		await expect(items).toHaveCount(prototypeNames.length);
		for (const [index, name] of prototypeNames.entries()) {
			const item = items.nth(index);
			await expect(item.getByText('Prototype', { exact: true })).toBeVisible();
			expect(await target(cardLink(item))).toBe(`prototypes/${name}/`);
		}
		// No supported component carries the mark.
		await expect(cards(page, 'Components').getByText('Prototype', { exact: true })).toHaveCount(0);
	});

	// A test for each card, here and for the live previews: drawing them all in one test takes a slow
	// runner close to its limit.
	for (const [index, name] of supported.entries()) {
		test(`the ${name} card says what its component is for and opens that component's page`, async ({ page }) => {
			await openStart(page);
			const item = cards(page, 'Components').nth(index);
			const link = cardLink(item);
			const title = (await link.textContent()) ?? '';
			expect(title).not.toBe('');
			// The line under the name.
			await expect(item.getByRole('paragraph').first()).not.toBeEmpty();
			await link.click();
			await expect(page).toHaveURL(new RegExp(`/catalog/${name}\\.html$`));
			await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
		});
	}

	test('each prototype card opens its page', async ({ page }) => {
		for (const [index, name] of prototypeNames.entries()) {
			await openStart(page);
			await cardLink(cards(page, 'Prototypes').nth(index)).click();
			await expect(page).toHaveURL(new RegExp(`/catalog/prototypes/${name}/$`));
			await expect(page.getByRole('link', { name: 'All components', exact: true })).toBeVisible();
		}
	});

	test('has a slot for the chat example, which is not built yet', async ({ page }) => {
		await openStart(page);
		const slot = page.getByRole('region', { name: 'Examples', exact: true }).getByRole('listitem');
		await expect(slot.getByRole('heading', { name: 'Chat example', exact: true })).toBeVisible();
		await expect(slot.getByRole('link')).toHaveCount(0);
	});

	for (const theme of themes) {
		for (const [index, name] of supported.entries()) {
			test(`the ${name} card shows a live preview of its component in the ${theme} theme`, async ({ page, baseURL }) => {
				const check = await guardPage(page, baseURL);
				await openStart(page, theme);
				expect(await shownTheme(page)).toBe(theme);
				const item = cards(page, 'Components').nth(index);
				await item.scrollIntoViewIfNeeded();
				// The page learns that a card is in view when a frame is drawn.
				await framesDrawn(page);
				await expect(item.locator('[data-preview]')).toHaveAttribute('data-preview', 'live');
				// The component itself, defined and drawn.
				const element = item.locator(`bui-${name}`);
				await expect(element).toBeVisible();
				expect(await element.evaluate((node) => node.matches(':defined') && node.shadowRoot !== null)).toBe(true);
				check();
			});
		}

		// The only test with every preview live on one page, so it also guards what they do to each other.
		test(`with every preview live, the page throws no error and passes the automated accessibility check in the ${theme} theme`, async ({ page, baseURL }) => {
			const check = await guardPage(page, baseURL);
			await openStart(page, theme);
			// Tall enough for every card, so all previews start in the same few frames. Scrolling to each
			// card takes several frames a card, and with every preview live WebKit on a machine without a
			// GPU can take a second to draw one.
			const height = await page.evaluate(() => document.documentElement.scrollHeight);
			await page.setViewportSize({ width: 1280, height });
			await framesDrawn(page);
			for (const item of await cards(page, 'Components').all()) {
				await expect(item.locator('[data-preview]')).toHaveAttribute('data-preview', 'live');
			}
			expect(await axeViolations(page)).toEqual([]);
			// Last, so an error that a preview throws a moment after it starts counts too.
			check();
		});
	}

	test('a preview outside the viewport does not load or start until it is scrolled into view', async ({ page }) => {
		// One card wide and too short for more than the first cards.
		await page.setViewportSize({ width: 480, height: 600 });
		await openStart(page);
		const last = supported.length - 1;
		const tag = `bui-${supported[last]}`;
		const first = cards(page, 'Components').first().locator('[data-preview]');
		const preview = cards(page, 'Components').nth(last).locator('[data-preview]');
		await expect(first).toHaveAttribute('data-preview', 'live');

		// Not even the component's module has run: nothing of it can have started a timer, an animation or a video.
		await expect(preview).toHaveAttribute('data-preview', 'waiting');
		expect(await page.evaluate((name) => customElements.get(name) === undefined, tag)).toBe(true);
		await expect(preview.locator(tag)).toHaveCount(0);

		await preview.scrollIntoViewIfNeeded();
		await framesDrawn(page);
		await expect(preview).toHaveAttribute('data-preview', 'live');
		await expect(preview.locator(tag)).toBeVisible();
	});

	test('the theme switch changes the page and the URL, and the theme stays when moving between pages', async ({ page }) => {
		await openStart(page);
		expect(await shownTheme(page)).toBe('light');
		await expect(themeSwitch(page)).not.toBeChecked();

		await themeSwitch(page).click();
		expect(await shownTheme(page)).toBe('dark');
		await expect(themeSwitch(page)).toBeChecked();
		await expect(page).toHaveURL(/\/catalog\/\?theme=dark$/);

		// To a component's page, on to the next one, and back to the start page.
		// The address changes before the new page's script sets the theme.
		await cardLink(cards(page, 'Components').first()).click();
		await expect(page).toHaveURL(new RegExp(`/catalog/${supported[0]}\\.html\\?theme=dark$`));
		await expect(page.locator('body[data-ready]')).toBeAttached();
		expect(await shownTheme(page)).toBe('dark');
		await expect(themeSwitch(page)).toBeChecked();
		await page.getByRole('link', { name: /^Next: / }).click();
		await expect(page).toHaveURL(new RegExp(`/catalog/${supported[1]}\\.html\\?theme=dark$`));
		await expect(page.locator('body[data-ready]')).toBeAttached();
		expect(await shownTheme(page)).toBe('dark');
		await page.getByRole('link', { name: 'All components', exact: true }).click();
		await expect(page).toHaveURL(/\/catalog\/\?theme=dark$/);
		await expect(page.locator('body[data-ready]')).toBeAttached();
		expect(await shownTheme(page)).toBe('dark');

		// And back to light, here and on the page a card opens.
		await themeSwitch(page).click();
		expect(await shownTheme(page)).toBe('light');
		await expect(page).toHaveURL(/\/catalog\/\?theme=light$/);
		await cardLink(cards(page, 'Components').first()).click();
		await expect(page.locator('body[data-ready]')).toBeAttached();
		expect(await shownTheme(page)).toBe('light');
	});

	test('the switch and the cards work by keyboard alone', async ({ page, browserName }) => {
		await openStart(page);
		await themeSwitch(page).focus();
		await page.keyboard.press('Space');
		await expect(themeSwitch(page)).toBeChecked();
		await page.keyboard.press('Enter');
		await expect(themeSwitch(page)).not.toBeChecked();

		// Tab goes from the switch to the first card's link. WebKit on macOS takes Option+Tab to reach a link.
		const tab = browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab';
		await page.keyboard.press(tab);
		await expect(cardLink(cards(page, 'Components').first())).toBeFocused();
		// A preview is for looking: Tab passes over it, to the next card.
		await page.keyboard.press(tab);
		await expect(cardLink(cards(page, 'Components').nth(1))).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(new RegExp(`/catalog/${supported[1]}\\.html$`));
	});

	test('an unknown theme shows an alert instead of a fallback', async ({ page }) => {
		await page.goto('/catalog/?theme=sepia');
		await expect(page.getByRole('alert')).toHaveText('Unknown theme "sepia". Use ?theme=light or ?theme=dark.');
	});
});
