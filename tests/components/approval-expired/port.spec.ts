// Checks of <bui-approval-expired> that have no counterpart on the reference:
// its host contract, its countdown to a time the host sets, focus, labels,
// cleanup, accessibility and theming. They run on the catalog page in Chromium,
// Firefox and WebKit. docs/decisions/0013-approval-expired.md records each
// difference from upstream that they pin.
//
// Most tests put a card of their own in the page, with the default labels and
// no host behind it, so every change of state seen is the element's own.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiApprovalExpired } from '../../../packages/ui/src/components/approval-expired/index.ts';
import { ApprovalExpiredCard, ApprovalExpiredDriver } from '../../drivers/approval-expired.ts';
import { animationsDone, runningMotion } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { type ApprovalExpiredStatus, approvalExpiredStatuses, restock } from './dataset.ts';
import { countdownInk, defaultsExpected, restockExpected } from './expected.ts';

const themes = ['light', 'dark'] as const;

/** An event as the test's listener saw it: its detail, and the element's status at that moment. */
interface SeenEvent {
	type: string;
	detail: unknown;
	status: string;
}

declare global {
	interface Window {
		seenEvents?: SeenEvent[];
	}
}

const eventTypes = ['approve-requested', 'decline-requested', 'recovery-requested', 'undo-requested', 'countdown-ended'];

function region(page: Page, name: string): Locator {
	return page.getByRole('region', { name, exact: true });
}

interface BareOptions {
	status?: string;
	/** Milliseconds from now to the time of expiry. Negative for a time that has passed. */
	expiresIn?: number;
	detail?: string;
}

interface Bare {
	card: ApprovalExpiredCard;
	element: Locator;
	/** The events seen since the last call. */
	events: () => Promise<SeenEvent[]>;
	status: () => Promise<string | null>;
	setStatus: (status: string) => Promise<void>;
}

const heading = 'Publish the release notes?';

/** Puts a card with the default labels at the top of the catalog page, and listens to its events from the document. */
async function mountBare(page: Page, { status, expiresIn, detail }: BareOptions = {}): Promise<Bare> {
	await page.evaluate(({ status, expiresIn, detail, heading, eventTypes }) => {
		const section = document.createElement('section');
		section.setAttribute('aria-label', 'Test host');
		const element = document.createElement('bui-approval-expired');
		element.heading = heading;
		if (status !== undefined) {
			element.setAttribute('status', status);
		}
		if (expiresIn !== undefined) {
			element.expiresAt = Date.now() + expiresIn;
		}
		if (detail !== undefined) {
			const line = document.createElement('span');
			line.slot = 'detail';
			line.textContent = detail;
			element.append(line);
		}
		const seen: SeenEvent[] = [];
		window.seenEvents = seen;
		for (const type of eventTypes) {
			// On the document: the events bubble out of the element.
			document.addEventListener(type, (event) => {
				if (event instanceof CustomEvent && event.target === element) {
					seen.push({ type: event.type, detail: event.detail, status: element.status });
				}
			});
		}
		section.append(element);
		document.querySelector('main')?.prepend(section);
	}, { status, expiresIn, detail, heading, eventTypes });
	const scope = region(page, 'Test host');
	const element = scope.locator('bui-approval-expired');
	return {
		card: new ApprovalExpiredCard(scope, defaultsExpected),
		element,
		events: () => page.evaluate(() => window.seenEvents?.splice(0) ?? []),
		status: () => element.getAttribute('status'),
		setStatus: (next) => element.evaluate((node, value) => node.setAttribute('status', value), next),
	};
}

/** Opens the catalog page with its clock installed and stopped. */
async function openStopped(page: Page, theme: 'light' | 'dark' = 'light'): Promise<void> {
	await page.clock.install();
	await ApprovalExpiredDriver.open(page, 'catalog', { theme });
	await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
}

/** Where focus is inside the test's own card. */
function focusPlace(element: Locator): Promise<string> {
	return element.evaluate((host) => {
		const active = host.shadowRoot?.activeElement ?? null;
		if (active === null) {
			return document.activeElement === document.body ? 'page' : host.contains(document.activeElement) ? 'slotted content' : 'elsewhere';
		}
		if (active.getAttribute('role') === 'group') {
			return 'card';
		}
		return active instanceof HTMLButtonElement ? `button ${active.textContent?.replace(/\s*⏎$/, '').trim()}` : 'folded line';
	});
}

async function pressWithKeyboard(page: Page, button: Locator): Promise<void> {
	await button.focus();
	await page.keyboard.press('Space');
}

test.describe('bui-approval-expired: the host contract', () => {
	interface Row {
		name: string;
		from: ApprovalExpiredStatus;
		act: (page: Page, bare: Bare) => Promise<void>;
		to: ApprovalExpiredStatus;
		event: { type: string; detail: unknown };
	}

	const rows: Row[] = [
		{ name: 'Approve while waiting', from: 'waiting', act: (_, { card }) => card.approveButton.click(), to: 'sending', event: { type: 'approve-requested', detail: null } },
		{ name: 'Enter on the card while waiting', from: 'waiting', act: async (page, { card }) => { await card.card.focus(); await page.keyboard.press('Enter'); }, to: 'sending', event: { type: 'approve-requested', detail: null } },
		{ name: 'Enter on Approve while waiting', from: 'waiting', act: async (page, { card }) => { await card.approveButton.focus(); await page.keyboard.press('Enter'); }, to: 'sending', event: { type: 'approve-requested', detail: null } },
		{ name: 'Decline while waiting', from: 'waiting', act: (_, { card }) => card.declineButton.click(), to: 'declined', event: { type: 'decline-requested', detail: null } },
		{ name: 'Enter on Decline while waiting', from: 'waiting', act: async (page, { card }) => { await card.declineButton.focus(); await page.keyboard.press('Enter'); }, to: 'declined', event: { type: 'decline-requested', detail: null } },
		{ name: 'Escape on the card while waiting', from: 'waiting', act: async (page, { card }) => { await card.card.focus(); await page.keyboard.press('Escape'); }, to: 'declined', event: { type: 'decline-requested', detail: null } },
		{ name: 'Escape on Approve while waiting', from: 'waiting', act: async (page, { card }) => { await card.approveButton.focus(); await page.keyboard.press('Escape'); }, to: 'declined', event: { type: 'decline-requested', detail: null } },
		{ name: 'the one action while expired', from: 'expired', act: (_, { card }) => card.action('expired').click(), to: 'waiting', event: { type: 'recovery-requested', detail: { from: 'expired' } } },
		{ name: 'the one action while timed-out', from: 'timed-out', act: (_, { card }) => card.action('timed-out').click(), to: 'waiting', event: { type: 'recovery-requested', detail: { from: 'timed-out' } } },
		{ name: 'the one action while failed', from: 'failed', act: (_, { card }) => card.action('failed').click(), to: 'sending', event: { type: 'recovery-requested', detail: { from: 'failed' } } },
		{ name: 'Undo while approved', from: 'approved', act: (_, { card }) => card.undoButton.click(), to: 'waiting', event: { type: 'undo-requested', detail: { from: 'approved' } } },
		{ name: 'Undo while declined', from: 'declined', act: (_, { card }) => card.undoButton.click(), to: 'waiting', event: { type: 'undo-requested', detail: { from: 'declined' } } },
	];

	for (const { name, from, act, to, event } of rows) {
		test(`${name}: status becomes ${to} and ${event.type} fires once`, async ({ page }) => {
			await ApprovalExpiredDriver.open(page, 'catalog');
			const bare = await mountBare(page, { status: from });
			await bare.card.expectStatus(from);
			await act(page, bare);
			await bare.card.expectStatus(to);
			expect(await bare.status()).toBe(to);
			// The listener saw the new status: the change is made before the event.
			expect(await bare.events()).toEqual([{ ...event, status: to }]);
		});
	}

	test('the countdown reaches zero: status becomes expired and countdown-ended fires once', async ({ page }) => {
		await openStopped(page);
		const bare = await mountBare(page, { expiresIn: 3000 });
		await expect(bare.card.countdown).toHaveText('Expires in 0:03');
		await page.clock.runFor(2999);
		await bare.card.expectStatus('waiting');
		await expect(bare.card.countdown).toHaveText('Expires in 0:01');
		expect(await bare.events()).toEqual([]);
		await page.clock.runFor(1);
		await bare.card.expectStatus('expired');
		expect(await bare.status()).toBe('expired');
		expect(await bare.events()).toEqual([{ type: 'countdown-ended', detail: null, status: 'expired' }]);
		await page.clock.runFor(60_000);
		expect(await bare.events()).toEqual([]);
	});

	test('a status the host sets shows at once and fires no event, from every state to every state', async ({ page }) => {
		await openStopped(page);
		const bare = await mountBare(page, { expiresIn: 3_600_000 });
		for (const from of approvalExpiredStatuses) {
			for (const to of approvalExpiredStatuses) {
				await bare.setStatus(from);
				await bare.setStatus(to);
				await bare.card.expectStatus(to);
			}
		}
		// The property is the attribute.
		await bare.element.evaluate((element: BuiApprovalExpired) => {
			element.status = 'failed';
		});
		await bare.card.expectStatus('failed');
		expect(await bare.status()).toBe('failed');
		await page.clock.runFor(5000);
		expect(await bare.events()).toEqual([]);
	});

	test('without a status, and with one that is not a status, the card waits', async ({ page }) => {
		await ApprovalExpiredDriver.open(page, 'catalog');
		const bare = await mountBare(page);
		await bare.card.expectStatus('waiting');
		expect(await bare.element.evaluate((element: BuiApprovalExpired) => [element.status, Number.isNaN(element.expiresAt), element.heading])).toEqual(['waiting', true, heading]);
		await bare.setStatus('approved');
		await bare.card.expectStatus('approved');
		await bare.setStatus('paused');
		await bare.card.expectStatus('waiting');
		await bare.card.approveButton.click();
		expect(await bare.events()).toEqual([{ type: 'approve-requested', detail: null, status: 'sending' }]);
		await bare.element.evaluate((element) => element.removeAttribute('status'));
		await bare.card.expectStatus('waiting');
	});

	test('the element never leaves sending by itself, and no key or button answers there', async ({ page }) => {
		await openStopped(page);
		const bare = await mountBare(page, { status: 'sending', expiresIn: 2000 });
		await bare.card.card.focus();
		await page.keyboard.press('Enter');
		await page.keyboard.press('Escape');
		await page.clock.runFor(3_600_000);
		await bare.card.expectStatus('sending');
		expect(await bare.events()).toEqual([]);
	});

	test('events bubble, cross the shadow root and cannot be canceled; each detail is a new object', async ({ page }) => {
		await ApprovalExpiredDriver.open(page, 'catalog');
		const bare = await mountBare(page, { status: 'expired' });
		await bare.element.evaluate((element: BuiApprovalExpired) => {
			const seen: Array<{ flags: boolean[]; from: string; detail: { from: string } }> = [];
			Object.assign(window, { recoveries: seen });
			element.addEventListener('recovery-requested', (event) => {
				seen.push({ flags: [event.bubbles, event.composed, event.cancelable], from: event.detail.from, detail: event.detail });
				// A listener that changes its detail changes nothing of the element's.
				Object.assign(event.detail, { from: 'failed' });
				event.preventDefault();
			});
		});
		await bare.card.action('expired').click();
		await bare.card.expectStatus('waiting');
		await bare.setStatus('expired');
		await bare.card.action('expired').click();
		await bare.card.expectStatus('waiting');
		expect(await page.evaluate(() => {
			const [first, second] = (window as unknown as { recoveries: Array<{ flags: boolean[]; from: string; detail: object }> }).recoveries;
			return { flags: [first.flags, second.flags], from: [first.from, second.from], separate: first.detail !== second.detail };
			// The second detail was right although the listener had changed the first.
		})).toEqual({ flags: [[true, true, false], [true, true, false]], from: ['expired', 'expired'], separate: true });
		// Canceling changed nothing: the card went on to wait both times.
		expect((await bare.events()).map(({ type, status }) => [type, status])).toEqual([['recovery-requested', 'waiting'], ['recovery-requested', 'waiting']]);
	});
});

test.describe('bui-approval-expired: the countdown', () => {
	for (const theme of themes) {
		test(`it shows minutes and seconds, and turns urgent for the last five seconds in the ${theme} theme`, async ({ page }) => {
			await openStopped(page, theme);
			const bare = await mountBare(page, { expiresIn: 65_000 });
			const [calm, urgent] = await computeIn(page, [
				{ property: 'color', value: themeValue(countdownInk.calm, theme) },
				{ property: 'color', value: themeValue(countdownInk.urgent.port, theme) },
			]);
			await expect(bare.card.time).toHaveText('1:05');
			await page.clock.runFor(5000);
			await expect(bare.card.time).toHaveText('1:00');
			await page.clock.runFor(1000);
			await expect(bare.card.time).toHaveText('0:59');
			await page.clock.runFor(53_000);
			await expect(bare.card.time).toHaveText('0:06');
			await expect(bare.card.time).toHaveCSS('color', calm);
			await page.clock.runFor(1000);
			await expect(bare.card.time).toHaveText('0:05');
			await expect(bare.card.time).toHaveCSS('color', urgent);
			await page.clock.runFor(4000);
			await expect(bare.card.time).toHaveText('0:01');
			await expect(bare.card.time).toHaveCSS('color', urgent);
			expect(await bare.events()).toEqual([]);
		});
	}

	test('it reads the clock: a time between two seconds shows the second it is in, and a late timer catches up', async ({ page }) => {
		await openStopped(page);
		const bare = await mountBare(page, { expiresIn: 9500 });
		await expect(bare.card.time).toHaveText('0:10');
		await page.clock.runFor(500);
		await expect(bare.card.time).toHaveText('0:09');
		// The clock jumps, as when a browser holds a background tab's timers back. One timer runs, late.
		await page.clock.fastForward(4200);
		await expect(bare.card.time).toHaveText('0:05');
		await page.clock.runFor(800);
		await expect(bare.card.time).toHaveText('0:04');
		await page.clock.fastForward(30_000);
		await bare.card.expectStatus('expired');
		expect(await bare.events()).toEqual([{ type: 'countdown-ended', detail: null, status: 'expired' }]);
	});

	test('a time that has passed ends the countdown at the next turn of the clock, once', async ({ page }) => {
		await openStopped(page);
		const bare = await mountBare(page, { expiresIn: -5000 });
		// Not while the element connects: the host's listeners may not be in place yet.
		expect(await bare.events()).toEqual([]);
		await page.clock.runFor(0);
		await bare.card.expectStatus('expired');
		expect(await bare.events()).toEqual([{ type: 'countdown-ended', detail: null, status: 'expired' }]);

		// The same time does not end twice: the card waits again, without a countdown.
		await bare.card.action('expired').click();
		await bare.card.expectStatus('waiting');
		await expect(bare.card.countdown).toBeHidden();
		await bare.setStatus('timed-out');
		await bare.setStatus('waiting');
		await page.clock.runFor(60_000);
		await bare.card.expectStatus('waiting');
		expect(await bare.events()).toEqual([{ type: 'recovery-requested', detail: { from: 'expired' }, status: 'waiting' }]);

		// A new time starts a new countdown.
		await bare.element.evaluate((element: BuiApprovalExpired) => {
			element.expiresAt = Date.now() + 2000;
		});
		await expect(bare.card.countdown).toHaveText('Expires in 0:02');
		await page.clock.runFor(2000);
		await bare.card.expectStatus('expired');
		expect(await bare.events()).toEqual([{ type: 'countdown-ended', detail: null, status: 'expired' }]);
	});

	test('a time that passed while the card was answered ends when the card waits again, unless the host sets a new one', async ({ page }) => {
		await openStopped(page);
		const bare = await mountBare(page, { expiresIn: 5000 });
		await bare.card.declineButton.click();
		await page.clock.runFor(8000);
		await bare.card.expectStatus('declined');
		expect(await bare.events()).toEqual([{ type: 'decline-requested', detail: null, status: 'declined' }]);
		// Undo: the card waits, and the host hears of that first. Then the clock decides.
		await bare.card.undoButton.click();
		await bare.card.expectStatus('waiting');
		await page.clock.runFor(0);
		await bare.card.expectStatus('expired');
		expect(await bare.events()).toEqual([
			{ type: 'undo-requested', detail: { from: 'declined' }, status: 'waiting' },
			{ type: 'countdown-ended', detail: null, status: 'expired' },
		]);

		// A host that gives the card more time in its listener keeps it waiting.
		await bare.setStatus('declined');
		await bare.element.evaluate((element: BuiApprovalExpired) => {
			element.expiresAt = Date.now() - 1000;
			element.addEventListener('undo-requested', () => {
				element.expiresAt = Date.now() + 12_000;
			}, { once: true });
		});
		await bare.card.undoButton.click();
		await page.clock.runFor(0);
		await bare.card.expectStatus('waiting');
		await expect(bare.card.countdown).toHaveText('Expires in 0:12');
		expect(await bare.events()).toEqual([{ type: 'undo-requested', detail: { from: 'declined' }, status: 'waiting' }]);
	});

	test('without expires-at no countdown shows and nothing expires; the host can set, change and remove the time', async ({ page }) => {
		await openStopped(page);
		const bare = await mountBare(page);
		await expect(bare.card.countdown).toBeHidden();
		await page.clock.runFor(3_600_000);
		await bare.card.expectStatus('waiting');

		await bare.element.evaluate((element) => element.setAttribute('expires-at', String(Date.now() + 8000)));
		await expect(bare.card.countdown).toHaveText('Expires in 0:08');
		await page.clock.runFor(2000);
		await expect(bare.card.countdown).toHaveText('Expires in 0:06');
		// A later time: the countdown follows it.
		await bare.element.evaluate((element: BuiApprovalExpired) => {
			element.expiresAt = Date.now() + 90_000;
		});
		await expect(bare.card.countdown).toHaveText('Expires in 1:30');
		await bare.element.evaluate((element) => element.removeAttribute('expires-at'));
		await expect(bare.card.countdown).toBeHidden();
		await page.clock.runFor(3_600_000);
		await bare.card.expectStatus('waiting');
		expect(await bare.events()).toEqual([]);
	});

	test('it runs only while the card waits, and picks the clock up when the card waits again', async ({ page }) => {
		await openStopped(page);
		const bare = await mountBare(page, { expiresIn: 10_000 });
		await bare.setStatus('timed-out');
		await page.clock.runFor(4000);
		await bare.setStatus('waiting');
		await expect(bare.card.countdown).toHaveText('Expires in 0:06');
		// The time passes while the approval is sent: nothing expires there.
		await bare.card.approveButton.click();
		await page.clock.runFor(20_000);
		await bare.card.expectStatus('sending');
		expect(await bare.events()).toEqual([{ type: 'approve-requested', detail: null, status: 'sending' }]);
		// The host says it failed, and the person retries: still sending.
		await bare.setStatus('failed');
		await bare.card.action('failed').click();
		await page.clock.runFor(1000);
		await bare.card.expectStatus('sending');
		expect(await bare.events()).toEqual([{ type: 'recovery-requested', detail: { from: 'failed' }, status: 'sending' }]);
	});
});

test.describe('bui-approval-expired: focus', () => {
	test('focus moves to the card, or to the folded line, whenever its control goes', async ({ page }) => {
		await openStopped(page);
		const bare = await mountBare(page, { expiresIn: 30_000 });
		const { card, element } = bare;

		await pressWithKeyboard(page, card.approveButton);
		await card.expectStatus('sending');
		expect(await focusPlace(element), 'Approve is disabled').toBe('card');

		await bare.setStatus('approved');
		expect(await focusPlace(element), 'the card folds under focus').toBe('folded line');

		await pressWithKeyboard(page, card.undoButton);
		await card.expectStatus('waiting');
		expect(await focusPlace(element), 'Undo goes').toBe('card');

		await pressWithKeyboard(page, card.declineButton);
		await card.expectStatus('declined');
		expect(await focusPlace(element), 'Decline goes').toBe('folded line');

		// Focus on Undo stays there while the line stays.
		await card.undoButton.focus();
		await bare.setStatus('approved');
		expect(await focusPlace(element)).toBe('button Undo');

		await bare.setStatus('expired');
		expect(await focusPlace(element), 'the host unfolds the card under Undo').toBe('card');
		await pressWithKeyboard(page, card.action('expired'));
		await card.expectStatus('waiting');
		expect(await focusPlace(element), 'the one action goes').toBe('card');

		await bare.setStatus('failed');
		await pressWithKeyboard(page, card.action('failed'));
		await card.expectStatus('sending');
		expect(await focusPlace(element), 'the one action goes while failed').toBe('card');

		// The countdown ends under focus on Decline.
		await bare.element.evaluate((node: BuiApprovalExpired) => {
			node.status = 'waiting';
			node.expiresAt = Date.now() + 1000;
		});
		await card.declineButton.focus();
		await page.clock.runFor(1000);
		await card.expectStatus('expired');
		expect(await focusPlace(element), 'Decline goes when the countdown ends').toBe('card');

		// Focus on a button that stays is left alone.
		await card.action('expired').focus();
		await bare.setStatus('timed-out');
		expect(await focusPlace(element)).toBe('button Resume');
	});

	test('focus outside the card is never taken', async ({ page }) => {
		await ApprovalExpiredDriver.open(page, 'catalog');
		const bare = await mountBare(page);
		const outside = page.getByRole('button', { name: 'Clear the log' });
		await outside.focus();
		for (const status of ['sending', 'approved', 'expired', 'waiting']) {
			await bare.setStatus(status);
			await expect(outside).toBeFocused();
		}
	});

	test('Enter on slotted content is that content\'s own, and Escape there declines', async ({ page }) => {
		await ApprovalExpiredDriver.open(page, 'catalog');
		const bare = await mountBare(page);
		await bare.element.evaluate((element) => {
			const line = document.createElement('span');
			line.slot = 'detail';
			const link = document.createElement('a');
			link.href = '#details';
			link.textContent = 'See the changes';
			line.append(link);
			element.append(line);
		});
		const link = bare.card.scope.getByRole('link', { name: 'See the changes' });
		await link.focus();
		await page.keyboard.press('Enter');
		// The link was followed, and nothing was approved.
		await expect(page).toHaveURL(/#details$/);
		await bare.card.expectStatus('waiting');
		expect(await bare.events()).toEqual([]);
		await link.focus();
		await page.keyboard.press('Escape');
		await bare.card.expectStatus('declined');
		expect(await bare.events()).toEqual([{ type: 'decline-requested', detail: null, status: 'declined' }]);
	});

	test('focus on slotted content stays while the card shows, and moves to the folded line when it folds', async ({ page }) => {
		await ApprovalExpiredDriver.open(page, 'catalog');
		const bare = await mountBare(page);
		await bare.element.evaluate((element) => {
			const line = document.createElement('span');
			line.slot = 'detail';
			const link = document.createElement('a');
			link.href = '#details';
			link.textContent = 'See the changes';
			line.append(link);
			element.append(line);
		});
		const link = bare.card.scope.getByRole('link', { name: 'See the changes' });
		await link.focus();
		await bare.setStatus('expired');
		await expect(link).toBeFocused();
		await bare.setStatus('approved');
		expect(await focusPlace(bare.element)).toBe('folded line');
	});

	test('a held key answers once: Enter held on Undo does not approve the card it brings back', async ({ page }) => {
		await ApprovalExpiredDriver.open(page, 'catalog');
		const bare = await mountBare(page, { status: 'approved' });
		await bare.card.undoButton.focus();
		await page.keyboard.down('Enter');
		await bare.card.expectStatus('waiting');
		expect(await focusPlace(bare.element)).toBe('card');
		// A second keydown without a keyup is the key repeating.
		await page.keyboard.down('Enter');
		await page.keyboard.down('Enter');
		await page.keyboard.up('Enter');
		await bare.card.expectStatus('waiting');
		expect(await bare.events()).toEqual([{ type: 'undo-requested', detail: { from: 'approved' }, status: 'waiting' }]);
		// Pressed again, it approves.
		await page.keyboard.press('Enter');
		await bare.card.expectStatus('sending');
	});

	test('Tab reaches the card and each enabled button, and the card names its shortcuts only while it waits', async ({ page }) => {
		await ApprovalExpiredDriver.open(page, 'catalog');
		const bare = await mountBare(page);
		const { card, element } = bare;
		await expect(card.card).toHaveAttribute('aria-keyshortcuts', 'Enter Escape');
		await expect(card.approveButton).toHaveAttribute('aria-keyshortcuts', 'Enter');
		await card.card.focus();
		await page.keyboard.press('Tab');
		expect(await focusPlace(element)).toBe('button Decline');
		await page.keyboard.press('Tab');
		expect(await focusPlace(element)).toBe('button Approve');

		for (const status of ['sending', 'expired'] as const) {
			await bare.setStatus(status);
			await expect(card.card).not.toHaveAttribute('aria-keyshortcuts');
		}
		await card.card.focus();
		await page.keyboard.press('Tab');
		expect(await focusPlace(element)).toBe('button Ask again');
	});
});

test.describe('bui-approval-expired: labels, heading and slots', () => {
	test('the defaults suit any approval, and every control has a name in every state', async ({ page }) => {
		await ApprovalExpiredDriver.open(page, 'catalog');
		const bare = await mountBare(page, { detail: 'Version 2.4 · 14 changes' });
		await expect(bare.card.text(heading)).toBeVisible();
		await expect(bare.card.text('Version 2.4 · 14 changes')).toBeVisible();
		for (const status of approvalExpiredStatuses) {
			await bare.setStatus(status);
			// It finds every button by its name, and counts them.
			await bare.card.expectStatus(status);
		}
	});

	test('setLabels overrides every visible string and accessible name, and a later call starts from the defaults', async ({ page }) => {
		await ApprovalExpiredDriver.open(page, 'catalog');
		const bare = await mountBare(page);
		const custom = new ApprovalExpiredCard(bare.card.scope, restockExpected);
		await bare.element.evaluate((element: BuiApprovalExpired, labels) => element.setLabels(labels), restock.labels);
		for (const status of approvalExpiredStatuses) {
			await bare.setStatus(status);
			await custom.expectStatus(status);
		}
		expect(await bare.events()).toEqual([]);

		// While a lapsed state shows, its button takes the new label in place.
		await bare.setStatus('timed-out');
		await mark(custom.action('timed-out'), 'action');
		await bare.element.evaluate((element: BuiApprovalExpired) => element.setLabels({ timedOutAction: 'Pick it up' }));
		const renamed = bare.card.scope.getByRole('button', { name: 'Pick it up', exact: true });
		await expect(renamed).toHaveAttribute('data-test-mark', 'action');
		// Every other label is the default again.
		await expect(bare.card.text(defaultsExpected.strips['timed-out'][1])).toBeVisible();
		await expect(bare.card.text(defaultsExpected.askedAt)).toBeVisible();
		await bare.element.evaluate((element: BuiApprovalExpired) => element.setLabels({}));
		for (const status of approvalExpiredStatuses) {
			await bare.setStatus(status);
			await bare.card.expectStatus(status);
		}
	});

	test('setLabels refuses input of the wrong shape and a label without text, and keeps its labels', async ({ page }) => {
		await ApprovalExpiredDriver.open(page, 'catalog');
		const bare = await mountBare(page);
		await bare.element.evaluate((element: BuiApprovalExpired) => element.setLabels({ approve: 'Deploy' }));
		const refused = await bare.element.evaluate((element: BuiApprovalExpired) => {
			const attempts: unknown[] = [null, 'Approve', ['Approve'], { title: 'Approve' }, { approve: 3 }, { approve: '' }, { decline: ' \n\t' }, { approve: 'Go', undo: '' }];
			return attempts.map((attempt) => {
				try {
					// The method is typed; a host without types can still pass anything.
					(element.setLabels as (labels: unknown) => void)(attempt);
					return 'accepted';
				} catch (error) {
					return error instanceof TypeError ? 'TypeError' : String(error);
				}
			});
		});
		expect(refused).toEqual(Array.from({ length: 8 }, () => 'TypeError'));
		await expect(bare.card.scope.getByRole('button', { name: 'Deploy', exact: true })).toBeVisible();
		await expect(bare.card.declineButton).toBeVisible();
	});

	test('labels, heading and status set before the element connects render when it does', async ({ page }) => {
		await ApprovalExpiredDriver.open(page, 'catalog');
		await page.evaluate(() => {
			const section = document.createElement('section');
			section.setAttribute('aria-label', 'Test host');
			const element = document.createElement('bui-approval-expired');
			element.setLabels({ failedAction: 'Send again', failedText: 'The server said no' });
			element.heading = 'Rotate the signing key?';
			element.status = 'failed';
			section.append(element);
			document.querySelector('main')?.prepend(section);
		});
		const scope = region(page, 'Test host');
		await expect(scope.getByText('Rotate the signing key?', { exact: true })).toBeVisible();
		await expect(scope.getByText('The server said no', { exact: true })).toBeVisible();
		await expect(scope.getByRole('button')).toHaveText(['Send again']);
	});

	test('the heading shows as text, never as markup, and follows the attribute', async ({ page }) => {
		await ApprovalExpiredDriver.open(page, 'catalog');
		const bare = await mountBare(page);
		const markup = '<img src=x onerror=alert(1)> & more';
		await bare.element.evaluate((element, value) => element.setAttribute('heading', value), markup);
		await expect(bare.card.text(markup)).toBeVisible();
		expect(await bare.element.evaluate((element) => element.shadowRoot?.querySelectorAll('img').length)).toBe(0);
		await bare.element.evaluate((element: BuiApprovalExpired) => {
			element.heading = 'Archive the project?';
		});
		await expect(bare.card.text('Archive the project?')).toBeVisible();
	});

	test('the tile and the detail line take room only when the host fills them, and the card follows', async ({ page }) => {
		await ApprovalExpiredDriver.open(page, 'catalog');
		const bare = await mountBare(page);
		await animationsDone(page);
		const question = bare.card.text(heading);
		const left = async (): Promise<number> => Math.round(((await question.boundingBox())?.x ?? 0) - ((await bare.card.card.boundingBox())?.x ?? 0));
		const height = async (): Promise<number> => Math.round((await bare.element.boundingBox())?.height ?? 0);
		const plain = { left: await left(), height: await height() };
		// The card's 12px padding.
		expect(plain.left).toBe(12);

		await bare.element.evaluate((element) => {
			const glyph = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
			glyph.setAttribute('slot', 'icon');
			glyph.setAttribute('viewBox', '0 0 24 24');
			const line = document.createElement('span');
			line.slot = 'detail';
			line.textContent = 'Version 2.4 · 14 changes';
			element.append(glyph, line);
		});
		await expect(bare.card.text('Version 2.4 · 14 changes')).toBeVisible();
		// The 36px tile and its 10px gap.
		await expect.poll(left).toBe(58);
		// The question's 18px and the detail's 19px in place of the question alone. The 36px tile fits beside them.
		await expect.poll(height).toBe(plain.height + 19);

		await bare.element.evaluate((element) => element.replaceChildren());
		await expect.poll(left).toBe(12);
		await expect.poll(height).toBe(plain.height);
	});

	test('the card follows its content when the host narrows it', async ({ page }) => {
		await ApprovalExpiredDriver.open(page, 'catalog');
		const bare = await mountBare(page);
		await bare.element.evaluate((element: BuiApprovalExpired) => {
			element.heading = 'Publish the release notes for version 2.4 to every subscriber of the changelog?';
		});
		await animationsDone(page);
		const height = async (): Promise<number> => Math.round((await bare.element.boundingBox())?.height ?? 0);
		const wide = await height();
		await bare.element.evaluate((element) => {
			element.style.maxWidth = '15rem';
		});
		await expect.poll(height).toBeGreaterThan(wide);
		// Once the height has eased, the frame is as tall as the card and its strip: the footer's buttons are inside the element.
		await animationsDone(page);
		const element = await bare.element.boundingBox();
		const approve = await bare.card.approveButton.boundingBox();
		expect(element && approve && approve.y + approve.height <= element.y + element.height).toBe(true);
	});

	test('controls and card are stable nodes through every state and a change of labels', async ({ page }) => {
		await ApprovalExpiredDriver.open(page, 'catalog');
		const bare = await mountBare(page, { status: 'expired' });
		const { card } = bare;
		await mark(card.card, 'card');
		await mark(card.action('expired'), 'action');
		await card.action('expired').click();
		await mark(card.approveButton, 'approve');
		await mark(card.declineButton, 'decline');
		await card.declineButton.click();
		await mark(card.undoButton, 'undo');
		await card.undoButton.click();
		await card.approveButton.click();
		await bare.setStatus('failed');
		await bare.element.evaluate((element: BuiApprovalExpired) => element.setLabels({}));
		await expect(card.action('failed')).toHaveAttribute('data-test-mark', 'action');
		await card.action('failed').click();
		await bare.setStatus('approved');
		await expect(card.undoButton).toHaveAttribute('data-test-mark', 'undo');
		await card.undoButton.click();
		await expect(card.card).toHaveAttribute('data-test-mark', 'card');
		await expect(card.approveButton).toHaveAttribute('data-test-mark', 'approve');
		await expect(card.declineButton).toHaveAttribute('data-test-mark', 'decline');
	});
});

test.describe('bui-approval-expired: accessibility and theming', () => {
	for (const theme of themes) {
		test(`an automated accessibility check passes in the ${theme} theme, with every state on the page`, async ({ page }) => {
			// The page's clock is real here: axe waits on timers of its own. The page shows a card in each state.
			const fixture = await ApprovalExpiredDriver.open(page, 'catalog', { theme });
			const examples: Record<ApprovalExpiredStatus, [string, number]> = {
				'waiting': ['Waiting', 2],
				'sending': ['Sending', 2],
				'expired': ['Expired', 1],
				'timed-out': ['Timed out', 1],
				'failed': ['Failed', 1],
				'approved': ['Approved', 1],
				'declined': ['Declined', 1],
			};
			for (const [name, buttons] of Object.values(examples)) {
				await expect(region(page, name).getByRole('button'), name).toHaveCount(buttons);
			}
			await animationsDone(page);
			expect(await axeViolations(page), 'waiting').toEqual([]);
			// The last five seconds of a countdown, in the urgent ink. They outlast this check.
			const urgent = await mountBare(page, { expiresIn: 5000 });
			const [ink] = await computeIn(page, [{ property: 'color', value: themeValue(countdownInk.urgent.port, theme) }]);
			await expect(urgent.card.time).toHaveCSS('color', ink);
			// The new card's entrance ends: a text that fades in has no contrast to measure yet.
			await animationsDone(page);
			expect(await axeViolations(page), 'urgent').toEqual([]);
			// The card goes before its time runs out. Left on the page, it would expire during a later
			// check on a slow machine and be measured halfway through its change to the expired state.
			await urgent.element.evaluate((element) => element.closest('section')?.remove());
			// The fixture has upstream's texts, an amount and a glyph.
			for (const status of ['expired', 'timed-out', 'failed', 'declined'] as const) {
				await fixture.setStatus(status);
				await fixture.expectStatus(status);
				await animationsDone(page);
				expect(await axeViolations(page), status).toEqual([]);
			}
		});

		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await ApprovalExpiredDriver.open(page, 'catalog', { theme });
			const instances = {
				'Unthemed': themeValue('--theme-bui-text-default', theme),
				'Container override': 'var(--global-bui-color-blue-788)',
				'Instance override': 'var(--global-bui-color-gray-247)',
			};
			const controls: string[] = [];
			for (const [name, color] of Object.entries(instances)) {
				const container = region(page, name);
				const question = container.getByText(heading, { exact: true });
				const [ink] = await computeIn(page, [{ property: 'color', value: color }]);
				await expect(question, `${name}: question`).toHaveCSS('color', ink);
				// The styled host's own font family and size do not reach inside.
				await expect(question).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				await expect(question).toHaveCSS('font-size', '13px');
				// Approve is filled with the same ink.
				await expect(container.getByRole('button', { name: 'Approve', exact: true })).toHaveCSS('background-color', ink);
				const control = container.getByRole('button', { name: 'Surrounding control' });
				controls.push(await control.evaluate((element) => {
					const style = getComputedStyle(element);
					return [style.backgroundColor, style.color, style.fontFamily, style.fontStyle].join(' | ');
				}));
			}
			expect(new Set(controls).size).toBe(1);
		});
	}
});

test.describe('bui-approval-expired on detaching', () => {
	test.beforeEach(async ({ page }) => {
		await trackPending(page);
	});

	test('detaching leaves no timer, frame, observer or listener, and fires nothing; reconnecting gives one event per press', async ({ page }) => {
		const fixture = await ApprovalExpiredDriver.open(page, 'catalog');
		// Only the fixture: the page's other instances go, so what is left is this one's.
		await page.evaluate(() => {
			for (const other of document.querySelectorAll('bui-approval-expired:not([data-example="fixture"])')) {
				other.remove();
			}
		});
		await animationsDone(page);
		const element = fixture.scope.locator('bui-approval-expired');
		// A countdown of two seconds, so its end falls while the element is detached.
		await element.evaluate((node: BuiApprovalExpired) => {
			node.expiresAt = Date.now() + 2000;
		});
		const connected = await pending(page);
		// The countdown's one timer, the observer of the card's size, and the listeners of four buttons, the keyboard and two slots.
		expect(connected).toEqual({ timeouts: 1, intervals: 0, frames: 0, observed: 1, listeners: 7 });

		await element.evaluate((node) => {
			Object.assign(window, { detached: { parent: node.parentElement, node } });
			node.remove();
		});
		expect(await pending(page)).toEqual({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 });
		await page.waitForTimeout(2300);
		expect(await pending(page)).toEqual({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 });
		expect(await fixture.newEvents()).toEqual([]);

		// Reconnected twice: one timer, one observer and one set of listeners. The time has passed, so the countdown ends, once.
		await page.evaluate(() => {
			const { parent, node } = (window as unknown as { detached: { parent: HTMLElement; node: Element } }).detached;
			parent.append(node);
			node.remove();
			parent.append(node);
		});
		// The countdown's timer runs at once, its time having passed, and leaves none behind.
		await expect.poll(() => pending(page)).toMatchObject({ timeouts: 0, observed: connected.observed, listeners: connected.listeners });
		await fixture.expectStatus('expired');
		expect(await fixture.newEvents()).toEqual([{ type: 'countdown-ended', detail: null }]);
		await fixture.action('expired').click();
		await fixture.approveButton.click();
		expect(await fixture.newEvents()).toEqual([
			{ type: 'recovery-requested', detail: { from: 'expired' } },
			{ type: 'approve-requested', detail: null },
		]);
	});

	test('repeated changes of state leave one timer at most and add no listener or observer', async ({ page }) => {
		await ApprovalExpiredDriver.open(page, 'catalog');
		await page.evaluate(() => {
			for (const other of document.querySelectorAll('bui-approval-expired')) {
				other.remove();
			}
		});
		const bare = await mountBare(page, { expiresIn: 600_000 });
		await animationsDone(page);
		const before = await pending(page);
		expect(before).toEqual({ timeouts: 1, intervals: 0, frames: 0, observed: 1, listeners: 7 });
		for (let round = 0; round < 3; round++) {
			await bare.card.approveButton.click();
			await bare.setStatus('failed');
			await bare.card.action('failed').click();
			await bare.setStatus('approved');
			await bare.card.undoButton.click();
			await bare.element.evaluate((element: BuiApprovalExpired) => {
				element.expiresAt = Date.now() + 600_000;
			});
		}
		await bare.card.expectStatus('waiting');
		expect(await pending(page)).toEqual(before);
		// Folded, nothing is left to time.
		await bare.card.declineButton.click();
		expect(await pending(page)).toEqual({ ...before, timeouts: 0 });
	});
});

test.describe('bui-approval-expired with reduced motion', () => {
	test.use({ contextOptions: { reducedMotion: 'reduce' } });

	test('each state is reached at once: the card has its new height in the step that changes it, and nothing keeps moving', async ({ page }) => {
		await openStopped(page);
		const bare = await mountBare(page, { expiresIn: 30_000 });
		await bare.card.expectStatus('waiting');
		const heights = await bare.element.evaluate((element: BuiApprovalExpired) => {
			const read = (): number => Math.round(element.getBoundingClientRect().height);
			const waiting = read();
			element.status = 'declined';
			const folded = read();
			element.status = 'waiting';
			return { waiting, folded, again: read() };
		});
		// The folded line is 32px tall.
		expect(heights.folded).toBe(32);
		expect(heights.again).toBe(heights.waiting);
		expect(heights.waiting).toBeGreaterThan(heights.folded);

		// With the page's timers stopped, a press still gets all the way there.
		await bare.card.declineButton.click();
		await bare.card.expectStatus('declined');
		await bare.card.undoButton.click();
		await bare.card.expectStatus('waiting');
		await expect.poll(() => runningMotion(bare.card.scope)).toEqual([]);
		expect(await bare.events()).toEqual([
			{ type: 'decline-requested', detail: null, status: 'declined' },
			{ type: 'undo-requested', detail: { from: 'declined' }, status: 'waiting' },
		]);
	});
});
