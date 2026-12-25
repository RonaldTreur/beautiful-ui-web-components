// Paired ChatComposer motion. Each test reads the animations and transitions
// that one step starts on the React reference and on the catalog page, and
// checks that the port's are the reference's: the same durations, delays and
// timing functions. Reduced motion is a case of its own, so a sampled moment
// cannot hide a reply that never arrives. Runs in Chromium, Firefox and WebKit.
//
// CSS animations run on the document timeline, which Playwright's clock does
// not stop. So the motion a step starts is paused as it starts, and a reading
// finds all of it however long the browser takes to answer.

import { type Browser, expect, test } from '@playwright/test';
import { ChatComposerDriver, sides } from '../../drivers/chat-composer.ts';
import { type RunningMotion, animationsDone, framesDrawn, holdNewMotion, runningMotion } from '../../support/animations.ts';
import { replyDuration, replySchedule } from './dataset.ts';
import { chat02, resolvingLook, settledLook } from './expected.ts';

const strong = 'cubic-bezier(0.23, 1, 0.32, 1)';
const standard = 'cubic-bezier(0.4, 0, 0.2, 1)';

/**
 * What the reply sequence starts on each side when it goes from `before` to
 * `before + 1` milliseconds after a send. Earlier motion has ended first,
 * however long the machine took over it.
 */
async function readSequence(browser: Browser, before: number): Promise<RunningMotion[][]> {
	const read: RunningMotion[][] = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const chat = await ChatComposerDriver.openPaused(page, side);
		await chat.type(chat02.typed);
		await chat.sendWithEnter();
		await chat.advance(before);
		// The clock is stopped, so the page draws no frames of its own to wait for.
		await animationsDone(page, { frames: false });
		await holdNewMotion(chat.scope);
		await chat.advance(1);
		read.push(await runningMotion(chat.scope));
		await page.close();
	}
	return read;
}

/** What `act` starts on each side, once the fixture's first motion has ended. The page's clock is real here. */
async function readAction(browser: Browser, act: (chat: ChatComposerDriver) => Promise<void>): Promise<RunningMotion[][]> {
	const read: RunningMotion[][] = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const chat = await ChatComposerDriver.open(page, side);
		await page.mouse.move(0, 0);
		await animationsDone(page);
		await holdNewMotion(chat.scope);
		await act(chat);
		read.push(await runningMotion(chat.scope));
		await page.close();
	}
	return read;
}

const kinds = (motion: RunningMotion[], kind: string): RunningMotion[] => motion.filter((entry) => entry.kind === kind);

test.describe('ChatComposer motion', () => {
	test('a reply rises in over 400ms, and the reply that was there does not move again, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readSequence(browser, replySchedule.first - 1);
		expect(port).toEqual(reference);
		expect(port).toEqual([{ target: 'other', kind: 'animation', duration: 400, delay: 0, easing: strong }]);

		// The second reply: one entrance again, not two.
		const [referenceSecond, portSecond] = await readSequence(browser, replySchedule.first + replySchedule.second - 1);
		expect(portSecond).toEqual(referenceSecond);
		expect(portSecond).toEqual([{ target: 'other', kind: 'animation', duration: 400, delay: 0, easing: strong }]);
	});

	test('100ms into its entrance a reply is as far below its place and as faint on both sides', async ({ browser }) => {
		const read: Array<{ below: number; opacity: number }> = [];
		for (const side of sides) {
			const page = await browser.newPage();
			const chat = await ChatComposerDriver.openPaused(page, side);
			await chat.type(chat02.typed);
			await chat.sendWithEnter();
			await chat.advance(replySchedule.first);
			await chat.expectConversation(chat02.texts[1]);
			// The entrance is held at one moment, read there, and then at its end.
			read.push(await chat.reply(chat02.first).evaluate((reply) => {
				const [entrance] = reply.getAnimations().filter((animation) => animation instanceof CSSAnimation);
				entrance.pause();
				entrance.currentTime = 100;
				const during = { top: reply.getBoundingClientRect().top, opacity: Number(getComputedStyle(reply).opacity) };
				entrance.finish();
				return { below: during.top - reply.getBoundingClientRect().top, opacity: during.opacity };
			}));
			await page.close();
		}
		const [reference, port] = read;
		expect(port.below).toBeCloseTo(reference.below, 2);
		expect(port.opacity).toBeCloseTo(reference.opacity, 3);
		// Part of the way: it rises 8px in all, from nothing to full opacity.
		expect(port.below).toBeGreaterThan(0.5);
		expect(port.below).toBeLessThan(7.5);
		expect(port.opacity).toBeGreaterThan(0.05);
		expect(port.opacity).toBeLessThan(0.95);
	});

	test('a resolving reply settles over 400ms without a new entrance, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readSequence(browser, replyDuration - 1);
		expect(port).toEqual(reference);
		expect(kinds(port, 'transition filter')).toEqual([{ target: 'other', kind: 'transition filter', duration: 400, delay: 0, easing: strong }]);
		expect(kinds(port, 'animation')).toEqual([]);
	});

	test('the send button takes its inks over 200ms as a draft begins, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readAction(browser, async (chat) => {
			await chat.field.focus();
			// Focus draws the box's line and shadow anew. Only the draft's motion is read.
			await animationsDone(chat.page);
			await chat.page.keyboard.type('W');
		});
		expect(port).toEqual(reference);
		expect(port).toEqual([
			{ target: 'button Send', kind: 'transition background-color', duration: 200, delay: 0, easing: standard },
			{ target: 'button Send', kind: 'transition color', duration: 200, delay: 0, easing: standard },
		]);
	});

	test('the composer box takes its focused line and shadow over 150ms, the same on both sides', async ({ browser }) => {
		// Focus changes no node and no attribute, so nothing tells `holdNewMotion()` of the transitions it
		// starts. They are held here in the step that starts them, or a slow machine reads after they ended.
		const [reference, port] = await readAction(browser, (chat) => chat.field.evaluate((field: HTMLElement) => {
			field.focus();
			const root = field.getRootNode();
			const held = window.heldMotion ??= new WeakSet();
			// Reading the animations applies the focused style first, which starts the transitions.
			// The replies' entrances have ended and stay as they are.
			for (const motion of root instanceof ShadowRoot || root instanceof Document ? root.getAnimations() : []) {
				if (motion instanceof CSSTransition) {
					motion.pause();
					held.add(motion);
				}
			}
		}));
		expect(port).toEqual(reference);
		expect(port).toEqual([
			{ target: 'other', kind: 'transition border-bottom-color', duration: 150, delay: 0, easing: standard },
			{ target: 'other', kind: 'transition border-left-color', duration: 150, delay: 0, easing: standard },
			{ target: 'other', kind: 'transition border-right-color', duration: 150, delay: 0, easing: standard },
			{ target: 'other', kind: 'transition border-top-color', duration: 150, delay: 0, easing: standard },
			{ target: 'other', kind: 'transition box-shadow', duration: 150, delay: 0, easing: standard },
		]);
	});

	test('a tab takes and loses its surface over 100ms on both sides, and the port changes its ink where upstream fades', async ({ browser }) => {
		const read: RunningMotion[][] = [];
		for (const side of sides) {
			const page = await browser.newPage();
			const chat = await ChatComposerDriver.open(page, side);
			await page.mouse.move(0, 0);
			await animationsDone(page);
			read.push(await runningMotion(chat.scope, 'Suppliers'));
			await page.close();
		}
		const [reference, port] = read;
		const surfaces = [
			{ target: 'button Flavors', kind: 'transition background-color', duration: 100, delay: 0, easing: standard },
			{ target: 'button Suppliers', kind: 'transition background-color', duration: 100, delay: 0, easing: standard },
		];
		expect(kinds(port, 'transition background-color')).toEqual(surfaces);
		expect(kinds(reference, 'transition background-color')).toEqual(surfaces);
		// Upstream fades between half and full opacity. The port's unselected ink is another colour (decision 0016).
		expect(kinds(reference, 'transition opacity').map(({ target, duration }) => [target, duration])).toEqual([['button Flavors', 100], ['button Suppliers', 100]]);
		expect(kinds(port, 'transition color').map(({ target, duration }) => [target, duration])).toEqual([['button Flavors', 100], ['button Suppliers', 100]]);
		expect(kinds(port, 'transition opacity')).toEqual([]);
	});

	test.describe('with reduced motion', () => {
		test.use({ reducedMotion: 'reduce' });

		for (const side of sides) {
			test(`the ${side} shows each step of the sequence at once`, async ({ page }) => {
				const chat = await ChatComposerDriver.openPaused(page, side);
				const look = (body: string) => chat.reply(body).evaluate((reply) => {
					const { opacity, filter, transform } = getComputedStyle(reply);
					return { opacity, filter, moved: transform !== 'none' && transform !== 'matrix(1, 0, 0, 1, 0, 0)' };
				});
				await chat.type(chat02.typed);
				await chat.sendWithEnter();
				await chat.expectConversation(chat02.texts[0]);

				await chat.advance(replySchedule.first);
				await chat.expectConversation(chat02.texts[1]);
				// Read as it is after two frames, without waiting for motion to end.
				await framesDrawn(page);
				expect(await look(chat02.first)).toEqual({ ...settledLook, moved: false });

				await chat.advance(replySchedule.second);
				await chat.expectConversation(chat02.texts[2]);
				await framesDrawn(page);
				expect(await look(chat02.second)).toEqual({ ...resolvingLook, moved: false });

				await chat.advance(replySchedule.settle);
				await framesDrawn(page);
				expect(await look(chat02.second)).toEqual({ ...settledLook, moved: false });
				// Every animation and transition is capped far below a frame.
				const durations = await chat.scope.evaluate((scope) => {
					const roots: Array<Element | ShadowRoot> = [scope];
					for (let index = 0; index < roots.length; index++) {
						for (const child of roots[index].querySelectorAll('*')) {
							if (child.shadowRoot) {
								roots.push(child.shadowRoot);
							}
						}
					}
					return roots.flatMap((root) => root instanceof ShadowRoot ? root.getAnimations() : root.getAnimations({ subtree: true }))
						.map((animation) => Number(animation.effect?.getTiming().duration));
				});
				expect(Math.max(0, ...durations)).toBeLessThan(1);
			});
		}
	});
});
