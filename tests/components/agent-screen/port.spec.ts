// What only the port has: the host contract (the attributes, setLabels() and
// the events), which addresses load, the viewer's focus, its place above a
// page that clips and transforms it, stable nodes, cleanup on detaching,
// theming (THEME-01) and an automated accessibility check. They run on the
// catalog page in Chromium, Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { AgentScreenLabels, BuiAgentScreen } from '../../../packages/ui/src/components/agent-screen/index.ts';
import { AgentScreenDriver, type Place } from '../../drivers/agent-screen.ts';
import { animationsDone } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { samplePixels } from '../../support/pixels.ts';
import { installProbe, liveListeners } from '../records-table/support.ts';
import { agentScreenDatasets, missingImage } from './dataset.ts';
import { captionOf, closed, opened, recordingEnded, recordingStarted, shownMedia, texts } from './expected.ts';

const themes = ['light', 'dark'] as const;
const places: readonly Place[] = ['card', 'viewer'];

const open = (page: Page): Promise<AgentScreenDriver> => AgentScreenDriver.open(page, 'catalog');

/** Sets properties as a host does. */
async function set(screen: AgentScreenDriver, values: Partial<Pick<BuiAgentScreen, 'streamSrc' | 'streamType' | 'loading' | 'open' | 'recording' | 'cursor'>>): Promise<void> {
	await screen.element.evaluate((element: BuiAgentScreen, values) => {
		Object.assign(element, values);
	}, values);
}

async function setLabels(screen: AgentScreenDriver, labels: Partial<AgentScreenLabels>): Promise<void> {
	await screen.element.evaluate((element: BuiAgentScreen, labels) => element.setLabels(labels), labels);
}

/** Checks that a place shows the drawn window, in upstream's shape: no media, no connecting state, and the red light in its corner. */
async function expectPlaceholder(screen: AgentScreenDriver, place: Place): Promise<void> {
	await screen.expectMedia(place, null);
	await expect(screen.connecting(place)).toHaveCount(0);
	if (place === 'card' && await screen.viewer.isVisible()) {
		// The viewer covers it.
		return;
	}
	await animationsDone(screen.page);
	const box = place === 'card' ? await screen.cardBox() : await screen.viewerScreenBox();
	expect(box.width / box.height).toBeCloseTo(2964 / 1856, 1);
	const [[red, green, blue]] = await samplePixels(screen.page, await screen.page.screenshot({ scale: 'css' }), [[box.x + 14, box.y + 14]]);
	expect(red - Math.max(green, blue), `the light of the ${place} is red`).toBeGreaterThan(80);
}

test.describe('AgentScreen host contract', () => {
	test('an element without attributes has upstream\'s name and labels, no media and no pointer', async ({ page }) => {
		await open(page);
		const example = page.getByRole('region', { name: 'No screen', exact: true });
		await expect(example.getByText(captionOf('Agent'), { exact: true })).toBeVisible();
		await expect(example.getByRole('button', { name: texts.open, exact: true })).toBeAttached();
		expect(await example.locator('bui-agent-screen').evaluate((element: BuiAgentScreen) => ({
			agentName: element.agentName,
			streamSrc: element.streamSrc,
			streamType: element.streamType,
			states: [element.loading, element.open, element.recording, element.cursor],
			sources: [...element.shadowRoot?.querySelectorAll('[src]') ?? []].length,
		}))).toEqual({ agentName: 'Agent', streamSrc: '', streamType: '', states: [false, false, false, false], sources: 0 });
	});

	test('attributes and properties set the same state, and a change the host makes fires nothing', async ({ page }) => {
		const screen = await open(page);
		await screen.element.evaluate((element) => element.setAttribute('open', ''));
		await expect(screen.viewer).toBeVisible();
		await set(screen, { recording: true });
		await expect(screen.end).toBeVisible();
		await expect(screen.element).toHaveAttribute('recording');
		await screen.element.evaluate((element) => element.removeAttribute('recording'));
		await expect(screen.teach).toBeVisible();
		await set(screen, { open: false });
		await expect(screen.viewer).toBeHidden();
		await expect(screen.element).not.toHaveAttribute('open');
		await screen.expectEvents([]);
	});

	test('each press changes the attribute first and then fires one event, whose detail is a copy', async ({ page }) => {
		const screen = await open(page);
		await screen.element.evaluate((element: BuiAgentScreen) => {
			const seen: string[] = [];
			Object.assign(window, { seen });
			element.addEventListener('open-changed', (event) => {
				seen.push(`${event.detail.open} ${element.hasAttribute('open')} ${event.bubbles} ${event.composed} ${event.cancelable}`);
				event.detail.open = !event.detail.open;
			});
			element.addEventListener('recording-changed', (event) => {
				seen.push(`${event.detail.recording} ${element.hasAttribute('recording')} ${event.bubbles} ${event.composed} ${event.cancelable}`);
				event.detail.recording = !event.detail.recording;
			});
		});
		await screen.openViewer();
		await screen.teach.click();
		await screen.end.click();
		await page.keyboard.press('Escape');
		expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([
			'true true true true false', 'true true true true false', 'false false true true false', 'false false true true false',
		]);
		await expect(screen.viewer).toBeHidden();
	});

	test('Escape closes a viewer that the host opened, each time with one event', async ({ page }) => {
		const screen = await open(page);
		for (let round = 1; round <= 3; round++) {
			await set(screen, { open: true });
			await expect(screen.collapse).toBeFocused();
			await page.keyboard.press('Escape');
			await expect(screen.viewer).toBeHidden();
			await screen.expectEvents(Array.from({ length: round }, () => closed));
		}
	});

	test('setLabels() names every control, starts from the defaults and rejects what it does not take', async ({ page }) => {
		const screen = await open(page);
		await setLabels(screen, { caption: 'View of {name}', open: 'Enlarge', teach: 'Show', end: 'Stop', collapse: 'Close', connecting: 'Wait' });
		const name = `View of ${agentScreenDatasets.image.agentName}`;
		const viewer = page.getByRole('dialog', { name, exact: true });
		await expect(screen.scope.getByText(name, { exact: true })).toBeVisible();
		await screen.scope.getByRole('button', { name: 'Enlarge', exact: true }).press('Enter');
		await viewer.getByRole('button', { name: 'Show', exact: true }).click();
		await expect(viewer.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
		await expect(viewer.getByRole('button', { name: 'Close', exact: true })).toBeVisible();
		await screen.setLoading(true);
		await expect(viewer.getByText('Wait', { exact: true })).toBeVisible();

		const errors = await screen.element.evaluate((element: BuiAgentScreen) => [null, 'x', [], { title: 'x' }, { open: ' ' }, { open: '\u200b' }, { end: 3 }].map((labels) => {
			try {
				element.setLabels(labels as object);
				return 'accepted';
			} catch (error) {
				return error instanceof TypeError ? 'TypeError' : String(error);
			}
		}));
		expect(errors).toEqual(Array.from({ length: 7 }, () => 'TypeError'));
		await expect(viewer.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
		// `$&` in a name is text, and so is a second placeholder.
		await setLabels(screen, { caption: '{name} / {name}' });
		await screen.element.evaluate((element: BuiAgentScreen) => {
			element.agentName = '$& {name}';
		});
		await expect(page.getByRole('dialog', { name: '$& {name} / $& {name}', exact: true })).toBeVisible();
		await expect(page.getByRole('dialog').getByRole('button', { name: texts.end, exact: true })).toBeVisible();
	});

	test('a video by `stream-type`, an image by it, and an unknown type that leaves it to the file name', async ({ page }) => {
		const screen = await open(page);
		const clip = await screen.source('clip');
		// A blob: address has no file name.
		const blob = await page.evaluate(async (src) => URL.createObjectURL(await (await fetch(src)).blob()), clip);
		await set(screen, { open: true, streamType: 'video', streamSrc: blob });
		for (const place of places) {
			await screen.expectMedia(place, shownMedia.clip[place].port);
		}
		await set(screen, { streamType: 'image', streamSrc: await screen.source('image') });
		for (const place of places) {
			await screen.expectMedia(place, shownMedia.image[place].port);
		}
		await screen.element.evaluate((element) => element.setAttribute('stream-type', 'other'));
		await set(screen, { streamSrc: `${clip}?at=1` });
		for (const place of places) {
			await screen.expectMedia(place, shownMedia.clip[place].port);
		}
		// Not a video by its type, so it fails as an image.
		await set(screen, { streamType: 'image' });
		for (const place of places) {
			await expectPlaceholder(screen, place);
		}
		await screen.collapse.click();
		await expectPlaceholder(screen, 'card');
	});

	// A test for each address: in WebKit on CI, all of them in one test took up to the 30 seconds a test has.
	for (const refused of ['javascript:void 0', 'data:text/html,x', 'ftp://example.test/a.png', 'file:///a.png', 'about:blank', 'http://', '   ']) {
		test(`an address with another scheme is refused, and an image \`data:\` address loads: "${refused}"`, async ({ page }) => {
			const screen = await open(page);
			await set(screen, { open: true });
			const svg = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2240%22 height=%2220%22/%3E';
			await set(screen, { streamSrc: svg });
			for (const place of places) {
				await screen.expectMedia(place, { tag: 'img', natural: [40, 20] });
			}
			await set(screen, { streamSrc: refused });
			for (const place of places) {
				await expectPlaceholder(screen, place);
			}
			expect(await screen.element.evaluate((element) => element.shadowRoot?.querySelectorAll('[src]').length)).toBe(0);
			await screen.collapse.click();
			await expectPlaceholder(screen, 'card');
		});
	}

	test('an address that failed is not asked for again, and a new one is tried', async ({ page }) => {
		const requests: string[] = [];
		page.on('request', (request) => {
			if (request.url().includes(missingImage)) {
				requests.push(request.url());
			}
		});
		const screen = await AgentScreenDriver.open(page, 'catalog', { dataset: 'missing' });
		await expectPlaceholder(screen, 'card');
		const before = requests.length;
		await screen.openViewer();
		await expectPlaceholder(screen, 'viewer');
		await screen.setLoading(true);
		await screen.setLoading(false);
		await expectPlaceholder(screen, 'viewer');
		expect(requests).toHaveLength(before);
		await screen.setMedia('image');
		for (const place of places) {
			await screen.expectMedia(place, shownMedia.image[place].port);
		}
	});

	test('a closed viewer loads nothing, and the host can open it while the screen connects', async ({ page }) => {
		const screen = await AgentScreenDriver.open(page, 'catalog', { dataset: 'loading' });
		const sources = (): Promise<number | undefined> => screen.element.evaluate((element) => element.shadowRoot?.querySelectorAll('[src]').length);
		expect(await sources()).toBe(0);
		await set(screen, { open: true });
		await expect(screen.connecting('viewer')).toBeVisible();
		await expect(screen.collapse).toBeFocused();
		await screen.setLoading(false);
		await screen.expectMedia('viewer', shownMedia.image.viewer.port);
		expect(await sources()).toBe(2);
		await screen.collapse.click();
		expect(await sources()).toBe(1);
	});

	test('without `cursor` no pointer is drawn and the real one stays', async ({ page }) => {
		const screen = await open(page);
		await set(screen, { cursor: false });
		expect(await screen.drawnPointer('card')).toBeNull();
		await screen.openViewer();
		await screen.media('viewer').hover();
		expect(await screen.drawnPointer('viewer')).toBeNull();
		await expect(screen.media('viewer')).not.toHaveCSS('cursor', 'none');
		// Set while the mouse is over the screen, it shows where the mouse is.
		await set(screen, { cursor: true });
		expect(await screen.drawnPointer('viewer')).not.toBeNull();
		await expect(screen.media('viewer')).toHaveCSS('cursor', 'none');
	});

	test('reconnected with `recording` set it counts from 00:00, closed, and one press gives one event', async ({ page }) => {
		const screen = await AgentScreenDriver.openWithClock(page, 'catalog');
		await screen.openViewer();
		await screen.teach.click();
		await screen.advance(7_000);
		await expect(screen.time).toHaveText('00:07');
		await screen.element.evaluate((element) => {
			Object.assign(window, { putBack: () => home?.append(element) });
			const home = element.parentElement;
			element.remove();
		});
		await screen.advance(5_000);
		await page.evaluate(() => (window as unknown as { putBack: () => void }).putBack());
		await expect(screen.element).toHaveAttribute('recording');
		await expect(screen.element).not.toHaveAttribute('open');
		await expect(screen.viewer).toBeHidden();
		await screen.openViewer();
		await expect(screen.time).toHaveText('00:00');
		await screen.advance(1_000);
		await expect(screen.time).toHaveText('00:01');
		await screen.end.click();
		await screen.collapse.click();
		await screen.expectEvents([opened, recordingStarted, opened, recordingEnded, closed]);
	});
});

test.describe('AgentScreen viewer', () => {
	/** Whether the page's focus is inside the fixture's viewer. */
	const focusInViewer = (screen: AgentScreenDriver): Promise<boolean> =>
		screen.element.evaluate((element) => document.activeElement === element && element.shadowRoot?.activeElement?.closest('dialog') !== null);

	test('opening moves focus to Collapse, and Escape, Collapse and the backdrop return it to the Open button', async ({ page }) => {
		const screen = await open(page);
		for (const close of [() => page.keyboard.press('Escape'), () => screen.collapse.click(), () => page.keyboard.press('Enter'), () => screen.pressBackdrop()]) {
			await screen.openButton.press('Enter');
			await expect(screen.collapse).toBeFocused();
			await close();
			await expect(screen.viewer).toBeHidden();
			await expect(screen.openButton).toBeFocused();

			await screen.pressCard();
			await expect(screen.collapse).toBeFocused();
			await page.keyboard.press('Escape');
			await expect(screen.openButton).toBeFocused();
		}
	});

	test('a press on what is no control keeps focus in the viewer, so closing still returns it', async ({ page }) => {
		const screen = await open(page);
		await screen.openViewer();
		await screen.media('viewer').click();
		expect(await focusInViewer(screen)).toBe(true);
		await page.keyboard.press('Escape');
		await expect(screen.openButton).toBeFocused();
	});

	test('Tab goes round the controls of the viewer, in both directions, with and without a recording', async ({ page }) => {
		const screen = await open(page);
		await screen.openButton.press('Enter');
		for (const recording of [false, true]) {
			await set(screen, { recording });
			const control = recording ? screen.end : screen.teach;
			await expect(screen.collapse).toBeFocused();
			for (const key of ['Tab', 'Shift+Tab']) {
				for (const focused of [control, screen.collapse, control, screen.collapse]) {
					await page.keyboard.press(key);
					await expect(focused, key).toBeFocused();
				}
			}
		}
		// After a press on what is no control.
		for (const [key, focused] of [['Tab', screen.end], ['Shift+Tab', screen.collapse]] as const) {
			await screen.media('viewer').click();
			await page.keyboard.press(key);
			await expect(focused, key).toBeFocused();
		}
	});

	test('"Teach a task" and "End" hand their focus to each other, by key and by pointer', async ({ page }) => {
		const screen = await open(page);
		await screen.openViewer();
		await screen.teach.press('Enter');
		await expect(screen.end).toBeFocused();
		await page.keyboard.press('Space');
		await expect(screen.teach).toBeFocused();
		await screen.teach.click();
		await expect(screen.end).toBeFocused();
		await screen.end.click();
		await expect(screen.teach).toBeFocused();
		// A host's change moves focus only from the control that goes.
		await set(screen, { recording: true });
		await expect(screen.end).toBeFocused();
		await screen.collapse.focus();
		await set(screen, { recording: false });
		await expect(screen.collapse).toBeFocused();
	});

	test('a held Enter opens the viewer, and does not close it or start and end recordings', async ({ page }) => {
		const screen = await open(page);
		await screen.openButton.focus();
		for (let press = 0; press < 4; press++) {
			await page.keyboard.down('Enter');
		}
		await page.keyboard.up('Enter');
		await expect(screen.collapse).toBeFocused();
		await screen.teach.focus();
		for (let press = 0; press < 4; press++) {
			await page.keyboard.down('Enter');
		}
		await page.keyboard.up('Enter');
		await expect(screen.end).toBeFocused();
		await screen.expectEvents([opened, recordingStarted]);
	});

	test('closing while `loading` is set leaves focus to the browser', async ({ page }) => {
		const screen = await open(page);
		await screen.openViewer();
		await screen.setLoading(true);
		await page.keyboard.press('Escape');
		await expect(screen.viewer).toBeHidden();
		await expect(screen.openButton).toBeHidden();
		// WebKit lets go of a control that is hidden the next time it draws.
		await expect.poll(() => focusInViewer(screen)).toBe(false);
	});

	test('the Open button shows with keyboard focus', async ({ page }) => {
		const screen = await open(page);
		const opacity = (): Promise<number> => screen.openButton.evaluate((button) => {
			let shown = 1;
			for (let node: Element | null = button; node; node = node.parentElement) {
				shown *= Number(getComputedStyle(node).opacity);
			}
			return shown;
		});
		await page.mouse.move(0, 0);
		await animationsDone(page);
		expect(await opacity()).toBe(0);
		await page.keyboard.press('Shift');
		await screen.openButton.focus();
		await expect.poll(opacity).toBe(1);
		await screen.openButton.blur();
		await expect.poll(opacity).toBe(0);
	});

	test('it covers the viewport from a scrolling container in a transformed ancestor, in that ancestor\'s theme', async ({ page }) => {
		const screen = await open(page);
		await screen.element.evaluate((element) => {
			const outer = document.createElement('div');
			outer.dataset.theme = 'dark';
			outer.style.cssText = 'transform: translateX(40px) scale(0.8); width: 260px';
			const scroller = document.createElement('div');
			scroller.style.cssText = 'overflow: auto; height: 160px; contain: paint';
			element.parentElement?.append(outer);
			outer.append(scroller);
			scroller.append(element);
		});
		await screen.element.evaluate((element: BuiAgentScreen) => {
			element.open = true;
		});
		await animationsDone(page);
		const viewport = page.viewportSize();
		expect(await screen.viewer.boundingBox()).toEqual({ x: 0, y: 0, width: viewport?.width, height: viewport?.height });
		const corners = await page.evaluate(() => [[1, 1], [innerWidth - 2, 1], [1, innerHeight - 2], [innerWidth - 2, innerHeight - 2]]
			.map(([x, y]) => document.elementFromPoint(x, y)?.localName));
		expect(corners).toEqual(['bui-agent-screen', 'bui-agent-screen', 'bui-agent-screen', 'bui-agent-screen']);
		const [ink] = await computeIn(page, [{ property: 'color', value: themeValue('--theme-bui-text-default', 'dark') }]);
		await expect(screen.viewer.getByText(agentScreenDatasets.image.agentName, { exact: true })).toHaveCSS('color', ink);
	});

	for (const [property, value, priority] of [['overflow', 'scroll', ''], ['overflow-x', 'clip', ''], ['overflow', 'auto', 'important'], ['overflow', 'var(--scroll)', ''], ['overflow', '', '']]) {
		test(`the inline style of <body> comes back after closing and after removal: "${property}: ${value} ${priority}"`, async ({ page }) => {
			const screen = await open(page);
			await page.evaluate(([property, value, priority]) => {
				document.body.style.setProperty('--scroll', 'clip');
				document.body.style.setProperty(property, value, priority);
			}, [property, value, priority]);
			const read = (): Promise<string[]> => page.evaluate(() => ['overflow', 'overflow-x', 'overflow-y']
				.map((name) => `${document.body.style.getPropertyValue(name)} ${document.body.style.getPropertyPriority(name)}`));
			const before = await read();
			await screen.openViewer();
			expect(await screen.bodyOverflow()).toBe('hidden');
			await page.keyboard.press('Escape');
			await expect(screen.viewer).toBeHidden();
			expect(await read()).toEqual(before);
			await screen.openViewer();
			await screen.element.evaluate((element) => element.remove());
			expect(await read()).toEqual(before);
		});
	}

	test('of two viewers, the page scrolls again when the last one closes', async ({ page }) => {
		const screen = await open(page);
		await page.evaluate(() => {
			document.body.style.overflow = 'clip';
			const [first, second] = document.querySelectorAll<BuiAgentScreen>('bui-agent-screen');
			first.open = true;
			second.open = true;
			first.open = false;
		});
		expect(await screen.bodyOverflow()).toBe('hidden');
		await page.evaluate(() => document.querySelectorAll<BuiAgentScreen>('bui-agent-screen')[1].remove());
		expect(await screen.bodyOverflow()).toBe('clip');
	});

	test('the card, the viewer and their controls keep their nodes, and focus stays, through every update', async ({ page }) => {
		const screen = await open(page);
		await screen.openViewer();
		// The name changes below, so nothing is located by it.
		const viewer = page.getByRole('dialog');
		const inViewer: Array<[Locator, string]> = [
			[viewer, 'viewer'],
			[viewer.getByRole('button', { name: texts.teach, exact: true }), 'teach'],
			[viewer.getByRole('button', { name: texts.collapse, exact: true }), 'collapse'],
		];
		for (const [locator, name] of inViewer) {
			await mark(locator, name);
		}
		await screen.setMedia('clip');
		await set(screen, { streamType: 'image', cursor: false });
		await screen.setMedia('none');
		await screen.setAgentName('Other agent');
		await setLabels(screen, {});
		await screen.setLoading(true);
		await screen.setLoading(false);
		await set(screen, { recording: true });
		await set(screen, { recording: false });
		await expect(screen.collapse).toBeFocused();
		for (const [locator, name] of inViewer) {
			await expect(locator).toHaveAttribute('data-test-mark', name);
		}
		await page.keyboard.press('Escape');
		// The page behind was inert, so the card is marked only now.
		await mark(screen.openButton, 'open');
		await mark(screen.caption, 'caption');
		await screen.setLoading(true);
		await screen.setMedia('image');
		await screen.setLoading(false);
		await expect(screen.openButton).toHaveAttribute('data-test-mark', 'open');
		await expect(screen.caption).toHaveAttribute('data-test-mark', 'caption');
	});

	test('removed while open and recording it leaves no timer, frame, observer, listener or dialog', async ({ page }) => {
		await trackPending(page);
		await installProbe(page);
		const screen = await open(page);
		await animationsDone(page);
		const documentListeners = await liveListeners(page);
		const before = await pending(page);
		await screen.openViewer();
		await screen.teach.click();
		expect((await pending(page)).timeouts).toBe(before.timeouts + 1);
		expect(await liveListeners(page)).toEqual(documentListeners);
		await page.evaluate(() => {
			const element = document.querySelector('bui-agent-screen[data-example="fixture"]');
			const home = element?.parentElement;
			element?.remove();
			Object.assign(window, {
				putBack: () => element && home?.append(element),
				left: () => [element?.hasAttribute('open'), element?.hasAttribute('recording'), element?.shadowRoot?.querySelectorAll('dialog[open], [src]').length],
			});
		});
		const after = await pending(page);
		expect({ ...after, listeners: 0 }).toEqual({ timeouts: before.timeouts, intervals: 0, frames: 0, observed: 0, listeners: 0 });
		expect(before.listeners - after.listeners).toBe(10);
		expect(await liveListeners(page)).toEqual(documentListeners);
		expect(await page.evaluate(() => (window as unknown as { left: () => unknown }).left())).toEqual([false, true, 0]);
		await expect(page.getByRole('dialog')).toHaveCount(0);

		await page.evaluate(() => (window as unknown as { putBack: () => void }).putBack());
		expect((await pending(page)).listeners).toBe(before.listeners);
		await screen.expectEvents([opened, recordingStarted]);
	});
});

test.describe('AgentScreen accessibility and theming', () => {
	for (const theme of themes) {
		test(`the page passes the automated check in the ${theme} theme, also with the Open button shown and with the viewer open`, async ({ page }) => {
			const screen = await AgentScreenDriver.open(page, 'catalog', { theme });
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
			await screen.openButton.hover();
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
			await screen.openViewer();
			await screen.teach.click();
			await page.mouse.move(0, 0);
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
			await screen.setLoading(true);
			expect(await axeViolations(page)).toEqual([]);
		});

		test(`the inks on the buttons and the badge have a contrast of 4.5 in the ${theme} theme`, async ({ page }) => {
			// Computed here as well, because the card's image lies behind the Open button.
			await AgentScreenDriver.open(page, 'catalog', { theme });
			const pairs = [
				['--theme-bui-text-on-status', '--theme-bui-accent'],
				['--theme-bui-accent-contrast', '--theme-bui-accent-text'],
				['--theme-bui-text-on-status', '--theme-bui-status-danger'],
				['--theme-bui-text-default', '--theme-bui-status-danger-tint'],
			];
			const card = themeValue('--theme-bui-surface-card', theme);
			const ratios = await page.evaluate(({ pairs, card }) => {
				const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
				const luminance = (...colors: string[]): number => {
					for (const color of colors) {
						// A canvas takes no light-dark() or var(), so an element computes the color first.
						const probe = document.createElement('div');
						probe.style.color = color;
						document.body.append(probe);
						if (context) {
							context.fillStyle = getComputedStyle(probe).color;
							context.fillRect(0, 0, 1, 1);
						}
						probe.remove();
					}
					const [r, g, b] = [...context?.getImageData(0, 0, 1, 1).data ?? []].slice(0, 3)
						.map((part) => part / 255).map((part) => part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4);
					return 0.2126 * r + 0.7152 * g + 0.0722 * b;
				};
				return pairs.map(([ink, surface]) => {
					const [low, high] = [luminance(card, surface, ink), luminance(card, surface)].sort((a, b) => a - b);
					return (high + 0.05) / (low + 0.05);
				});
			}, { pairs: pairs.map((pair) => pair.map((name) => themeValue(name, theme))), card });
			for (const [index, ratio] of ratios.entries()) {
				expect(ratio, pairs[index].join(' on ')).toBeGreaterThanOrEqual(4.5);
			}
		});

		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await AgentScreenDriver.open(page, 'catalog', { theme });
			const instances = {
				'Unthemed': { text: themeValue('--theme-bui-text-default', theme), surface: themeValue('--theme-bui-surface-card', theme) },
				'Container override': { text: 'var(--global-bui-color-blue-788)', surface: 'var(--global-bui-color-gray-209)' },
				'Instance override': { text: 'var(--global-bui-color-gray-247)', surface: 'var(--global-bui-color-green-958)' },
			};
			const controls: string[] = [];
			for (const [name, { text, surface }] of Object.entries(instances)) {
				const container = page.getByRole('region', { name, exact: true });
				const caption = container.getByText(captionOf('Agent'), { exact: true });
				const [color, background] = await computeIn(page, [{ property: 'color', value: text }, { property: 'background-color', value: surface }]);
				await expect(caption, `${name}: text`).toHaveCSS('color', color);
				// The styled host's own font does not reach inside.
				await expect(caption).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				await expect(caption).toHaveCSS('font-size', '13px');
				await container.getByRole('button', { name: texts.open, exact: true }).press('Enter');
				const viewer = page.getByRole('dialog', { name: captionOf('Agent'), exact: true });
				await expect(viewer.getByText('Agent', { exact: true }), `${name}: text in the viewer`).toHaveCSS('color', color);
				await expect(viewer.getByRole('button', { name: texts.teach, exact: true }), `${name}: surface in the viewer`).toHaveCSS('background-color', background);
				await page.keyboard.press('Escape');
				controls.push(await container.getByRole('button', { name: 'Surrounding control' }).evaluate((element) => {
					const style = getComputedStyle(element);
					return [style.backgroundColor, style.color, style.fontFamily, style.fontStyle].join(' | ');
				}));
			}
			expect(new Set(controls).size).toBe(1);
		});
	}
});
