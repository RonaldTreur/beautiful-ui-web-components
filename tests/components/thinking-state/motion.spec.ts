// Paired ThinkingState motion. Each test reads the animations and transitions
// that run at one moment of the timeline on the React reference and on the
// catalog page, and checks that the port's are the reference's: the same
// durations, delays and timing functions. Runs in Chromium, Firefox and WebKit.
//
// CSS animations run on the document timeline, which Playwright's clock does
// not stop. So the motion a step starts is paused as it starts, and a reading
// finds all of it however long the browser takes to answer.

import { type Browser, expect, test } from '@playwright/test';
import { ThinkingStateDriver, sides } from '../../drivers/thinking-state.ts';
import { type RunningMotion, animationsDone, holdNewMotion, runningMotion } from '../../support/animations.ts';
import { type ThinkingStateDatasetName } from './dataset.ts';
import { times } from './expected.ts';

const strong = 'cubic-bezier(0.23, 1, 0.32, 1)';

/**
 * What `step` starts on each side, after `before`. Motion that started
 * earlier has ended first, however long the machine took over it; what repeats
 * forever, the shimmer and the spinner, runs on.
 */
async function readBoth(browser: Browser, dataset: ThinkingStateDatasetName, before: number, step: number): Promise<RunningMotion[][]> {
	const read: RunningMotion[][] = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const thinking = await ThinkingStateDriver.openAtStart(page, side, { dataset });
		await thinking.advance(before);
		// The clock is stopped, so the page draws no frames of its own to wait for.
		await animationsDone(page, { frames: false });
		await holdNewMotion(thinking.scope);
		await thinking.advance(step);
		read.push(await runningMotion(thinking.scope));
		await page.close();
	}
	return read;
}

interface Sample {
	/** The row's top edge below the frame's, and its opacity. */
	top: number;
	opacity: number;
}

/**
 * Each source row, paused `at` milliseconds into its own 320ms entrance,
 * past its delay: where it is in the fixture frame, and how opaque.
 */
async function sampleEntrances(thinking: ThinkingStateDriver, at: number): Promise<Sample[]> {
	return thinking.scope.evaluate((scope, at) => {
		const roots: Array<Element | ShadowRoot> = [scope];
		for (let index = 0; index < roots.length; index++) {
			for (const child of roots[index].querySelectorAll('*')) {
				if (child.shadowRoot) {
					roots.push(child.shadowRoot);
				}
			}
		}
		const frame = document.querySelector('[data-testid="fixture-frame"]')?.getBoundingClientRect();
		const animations = roots.flatMap((root) => root instanceof ShadowRoot ? root.getAnimations() : root.getAnimations({ subtree: true }));
		const samples: Sample[] = [];
		for (const animation of animations) {
			const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null;
			if (!(target instanceof HTMLAnchorElement) || !(animation instanceof CSSAnimation)) {
				continue;
			}
			animation.pause();
			animation.currentTime = Number(animation.effect?.getTiming().delay) + at;
			samples.push({
				top: Math.round((target.getBoundingClientRect().top - (frame?.top ?? 0)) * 100) / 100,
				opacity: Math.round(Number(getComputedStyle(target).opacity) * 1000) / 1000,
			});
		}
		return samples.sort((a, b) => a.top - b.top);
	}, at);
}

test.describe('ThinkingState motion', () => {
	test('the trace opens over 400ms while the label shimmers every 1400ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readBoth(browser, 'steps', times.opens - 1, 1);
		expect(port).toEqual(reference);
		expect(port.filter(({ kind }) => kind === 'transition grid-template-rows')).toEqual([
			{ target: 'other', kind: 'transition grid-template-rows', duration: 400, delay: 0, easing: strong },
		]);
		expect(port.filter(({ kind }) => kind === 'transition opacity').map(({ duration, easing }) => [duration, easing])).toEqual([[400, strong]]);
		expect(port.filter(({ kind, duration }) => kind === 'animation' && duration === 1400)).toHaveLength(1);
	});

	test('rows rise in over 320ms, 120ms apart, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readBoth(browser, 'search', times.firstRows - 1, 1);
		expect(port).toEqual(reference);
		expect(port.filter(({ target }) => target === 'link')).toEqual([
			{ target: 'link', kind: 'animation', duration: 320, delay: 0, easing: strong },
			{ target: 'link', kind: 'animation', duration: 320, delay: 120, easing: strong },
		]);
	});

	test('halfway through its entrance, each row is at the same place and opacity on both sides', async ({ browser }) => {
		const halfway: Sample[][] = [];
		const ended: Sample[][] = [];
		for (const side of sides) {
			const page = await browser.newPage();
			const thinking = await ThinkingStateDriver.openAtStart(page, side, { dataset: 'search' });
			await thinking.advance(times.firstRows - 1);
			// The trace's opening ends first, so only the entrance moves the rows.
			await animationsDone(page, { frames: false });
			await thinking.advance(1);
			halfway.push(await sampleEntrances(thinking, 160));
			ended.push(await sampleEntrances(thinking, 320));
			await page.close();
		}
		const [reference, port] = halfway;
		expect(port).toEqual(reference);
		expect(ended[1]).toEqual(ended[0]);
		expect(port).toHaveLength(2);
		// Sampled mid-flight: each row is still below where it comes to rest, and not yet opaque.
		port.forEach((sample, index) => {
			expect(sample.top).toBeGreaterThan(ended[1][index].top);
			expect(sample.opacity).toBeGreaterThan(0);
			expect(sample.opacity).toBeLessThan(1);
			expect(ended[1][index].opacity).toBe(1);
		});
	});

	test('at the settle only the new row rises in, in its place in the stagger, and the done label fades in over 350ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readBoth(browser, 'search', times.settles - 1, 1);
		expect(port).toEqual(reference);
		expect(port.filter(({ target }) => target === 'link')).toEqual([
			{ target: 'link', kind: 'animation', duration: 320, delay: 240, easing: strong },
		]);
		expect(port.filter(({ kind, duration }) => kind === 'animation' && duration === 350)).toEqual([
			{ target: 'other', kind: 'animation', duration: 350, delay: 0, easing: 'ease-out' },
		]);
		// The line below the sources fades in over 300ms.
		expect(port.filter(({ kind, duration }) => kind === 'animation' && duration === 300)).toEqual([
			{ target: 'other', kind: 'animation', duration: 300, delay: 0, easing: 'ease-out' },
		]);
	});

	test('the trace closes over 400ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readBoth(browser, 'steps', times.closes - 1, 1);
		expect(port).toEqual(reference);
		expect(port.filter(({ kind }) => kind === 'transition grid-template-rows').map(({ duration, easing }) => [duration, easing])).toEqual([[400, strong]]);
	});
});
