// StreamingText's motion, on the React reference and the catalog in the same
// run: what animates when a citation shows, when the stream finishes and when
// the sources list opens. Each side's animations and transitions are read the
// moment they start and compared as a set. Runs in Chromium, Firefox and
// WebKit.
//
// Targets are named by role and accessible name where they have one, so the
// two sides compare without their DOM structure: `button <name>`, `link`, or
// `other` for a box without a role. Playwright's clock drives the reveal; CSS
// animations run on the document timeline, which it does not stop.

import { type Locator, type Page, expect, test } from '@playwright/test';
import { StreamingTextDriver, sides } from '../../drivers/streaming-text.ts';
import { demo } from './dataset.ts';
import { demoFollowUps, demoTokenCount, streamFinished } from './expected.ts';

interface Motion {
	target: string;
	/** `animation`, or `transition <property>`. */
	kind: string;
	duration: number;
	delay: number;
	easing: string;
}

/** Every running animation and transition inside `scope`, crossing shadow roots, sorted. */
async function runningMotion(scope: Locator, click?: string): Promise<Motion[]> {
	return scope.evaluate(async (element, click) => {
		const roots: Array<Element | ShadowRoot> = [element];
		for (let index = 0; index < roots.length; index++) {
			for (const child of roots[index].querySelectorAll('*')) {
				if (child.shadowRoot) {
					roots.push(child.shadowRoot);
				}
			}
		}
		const nameOf = (node: Element): string => (node.getAttribute('aria-label') ?? node.textContent ?? '').replace(/\s+/g, ' ').trim();
		if (click !== undefined) {
			const all = roots.flatMap((root) => [...root.querySelectorAll('button')]);
			const button = all.find((candidate) => nameOf(candidate) === click);
			if (!button) {
				throw new Error(`No button named "${click}".`);
			}
			// Clicked at the start of a frame, so every transition it starts shares one start time.
			await new Promise<void>((resolve) => requestAnimationFrame(() => {
				button.click();
				queueMicrotask(resolve);
			}));
		}
		const animations = roots.flatMap((root) => root instanceof ShadowRoot ? root.getAnimations() : root.getAnimations({ subtree: true }));
		return animations.filter((animation) => animation.playState === 'running').map((animation) => {
			const effect = animation.effect;
			const target = effect instanceof KeyframeEffect ? effect.target : null;
			const timing = effect?.getTiming();
			const role = target instanceof HTMLButtonElement ? `button ${nameOf(target)}` : target instanceof HTMLAnchorElement ? 'link' : 'other';
			// A transition's timing function is its effect's easing. A CSS animation's
			// effect is always linear; its timing function is on each keyframe.
			const keyframeEasing = effect instanceof KeyframeEffect ? effect.getKeyframes()[0]?.easing : undefined;
			return {
				target: role,
				kind: animation instanceof CSSTransition ? `transition ${animation.transitionProperty}` : 'animation',
				duration: Number(timing?.duration),
				delay: Number(timing?.delay),
				easing: String(animation instanceof CSSTransition ? timing?.easing : keyframeEasing),
			};
		}).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
	}, click);
}

/** Opens a side with the clock stopped and the demo's tokens given, none shown yet. */
async function openPaused(page: Page, side: typeof sides[number]): Promise<StreamingTextDriver> {
	await page.clock.install();
	const text = await StreamingTextDriver.open(page, side);
	await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
	await text.setContent(demo.tokens);
	await text.settleReact();
	// Let the previous stream's motion end, on the document timeline.
	await page.waitForTimeout(800);
	return text;
}

const strong = 'cubic-bezier(0.23, 1, 0.32, 1)';
const standard = 'cubic-bezier(0.4, 0, 0.2, 1)';

test.describe('StreamingText motion', () => {
	test('a citation pops in over 250ms, the same on both sides', async ({ browser }) => {
		const read: Motion[][] = [];
		for (const side of sides) {
			const page = await browser.newPage();
			const text = await openPaused(page, side);
			// The citation is the twentieth token.
			await text.reveal(20);
			read.push((await runningMotion(text.scope)).filter((motion) => motion.target === 'link'));
			await page.close();
		}
		const [reference, port] = read;
		expect(port).toEqual(reference);
		expect(port).toEqual([{ target: 'link', kind: 'animation', duration: 250, delay: 0, easing: strong }]);
	});

	test('at the finish, the actions fade in over 400ms and the follow-ups rise in 90ms apart, the same on both sides', async ({ browser }) => {
		const read: Motion[][] = [];
		for (const side of sides) {
			const page = await browser.newPage();
			const text = await openPaused(page, side);
			await text.reveal(demoTokenCount - 1);
			// The chip's entrance runs on the document timeline: let it end, so only the finish's motion is read.
			await page.waitForTimeout(800);
			await text.reveal(1);
			await text.expectEvents([streamFinished]);
			read.push(await runningMotion(text.scope));
			await page.close();
		}
		const [reference, port] = read;
		expect(port).toEqual(reference);
		const followUps = port.filter((motion) => motion.kind === 'animation' && motion.target.startsWith('button '));
		expect(followUps.map(({ target, duration, delay, easing }) => [target, duration, delay, easing])).toEqual([
			[`button ${demoFollowUps[1]}`, 350, 90, strong],
			[`button ${demoFollowUps[0]}`, 350, 0, strong],
		]);
		expect(port.filter((motion) => motion.kind === 'transition opacity' && motion.duration === 400).map(({ easing }) => easing))
			.toEqual([standard, standard]);
	});

	test('opening the sources grows the list over 300ms, the same on both sides', async ({ browser }) => {
		const read: Motion[][] = [];
		for (const side of sides) {
			const page = await browser.newPage();
			const text = await StreamingTextDriver.open(page, side);
			await text.expectEvents([streamFinished]);
			// Let the finish's motion end.
			await page.waitForTimeout(800);
			read.push(await runningMotion(text.scope, demo.labels.sources));
			await page.close();
		}
		const [reference, port] = read;
		expect(port).toEqual(reference);
		expect(port).toEqual([
			{ target: 'other', kind: 'transition grid-template-rows', duration: 300, delay: 0, easing: strong },
			{ target: 'other', kind: 'transition opacity', duration: 300, delay: 0, easing: strong },
		]);
	});

	test('with reduced motion, the finish shows the actions and follow-ups in the next frame on both sides', async ({ browser }) => {
		// Upstream keeps its 55ms pace with reduced motion; the port shows every
		// token at once (decision 0010). Either way, once the stream is finished
		// nothing is left to animate.
		for (const side of sides) {
			const page = await browser.newPage({ reducedMotion: 'reduce' });
			const text = await StreamingTextDriver.open(page, side);
			await text.expectEvents([streamFinished]);
			await text.scope.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
			const opacities = await text.scope.evaluate((element) => {
				const roots: Array<Element | ShadowRoot> = [element];
				for (let index = 0; index < roots.length; index++) {
					for (const child of roots[index].querySelectorAll('*')) {
						if (child.shadowRoot) {
							roots.push(child.shadowRoot);
						}
					}
				}
				const opacityOf = (node: Element): number => {
					let opacity = 1;
					for (let current: Element | null = node; current; current = current.parentElement) {
						opacity *= Number(getComputedStyle(current).opacity);
					}
					return opacity;
				};
				return roots.flatMap((root) => [...root.querySelectorAll('button')]).map(opacityOf);
			});
			expect(opacities, side).toEqual(Array(4 + 1 + demoFollowUps.length).fill(1));
			await page.close();
		}
	});
});
