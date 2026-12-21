// The ApprovalCard slide, on the React reference and the catalog in the same
// run. A question change slides the track and resizes the viewport over 360ms;
// the test pauses those transitions, seeks them to 180ms and compares the
// geometry of both sides there. Normal completion and reduced motion are their
// own cases. Runs in Chromium, Firefox and WebKit.
//
// Elements are found by what they animate, never by class name: the viewport
// is what transitions its height, the track what transitions its transform
// over 360ms, and the questions what transition their opacity.

import { type Locator, expect, test } from '@playwright/test';
import { ApprovalCardDriver } from '../../drivers/approval-card.ts';
import { fixedNames, threeQuestionsExpected } from './expected.ts';

interface Transition {
	property: string;
	duration: number;
	easing: string;
}

interface Geometry {
	/** The 360ms transitions, sorted. */
	transitions: Transition[];
	/** The viewport's height, in CSS pixels. */
	height: number;
	/** The track's vertical offset, in CSS pixels. */
	trackY: number;
	/** Each question's opacity, in document order. */
	opacities: number[];
}

/**
 * Clicks the button named `click` inside `scope`, if given, at the start of an
 * animation frame. Then, still in that frame, reads the 360ms transitions and,
 * if `seek` is given, pauses each there. Returns the geometry at that point.
 *
 * Within one frame every transition the click starts gets the same start time.
 * A click between frames does not: WebKit dates a transition that starts then
 * from the last frame, so when frames come more than 360ms apart, as on a
 * loaded runner, some transitions have ended before anything can read them.
 */
async function measure(scope: Locator, { click, seek }: { click?: string; seek?: number } = {}): Promise<Geometry> {
	return scope.evaluate(async (element, { click, seek }) => {
		const roots: Array<Element | ShadowRoot> = [element];
		for (let index = 0; index < roots.length; index++) {
			for (const child of roots[index].querySelectorAll('*')) {
				if (child.shadowRoot) {
					roots.push(child.shadowRoot);
				}
			}
		}
		const all = roots.flatMap((root) => [...root.querySelectorAll('*')]);
		if (click !== undefined) {
			const button = all.find((candidate) => candidate instanceof HTMLButtonElement && candidate.getAttribute('aria-label') === click);
			if (!(button instanceof HTMLButtonElement)) {
				throw new Error(`No button named "${click}".`);
			}
			// The port changes everything in its click handler, the reference in the
			// render React runs in a microtask after it. This promise settles in a later
			// microtask of the same frame.
			await new Promise<void>((resolve) => requestAnimationFrame(() => {
				button.click();
				queueMicrotask(resolve);
			}));
		}
		// document.getAnimations() leaves out shadow trees in some engines, so each root is read.
		const animations = roots.flatMap((root) => root instanceof ShadowRoot ? root.getAnimations() : root.getAnimations({ subtree: true }));
		const slides = animations.filter((animation): animation is CSSTransition => animation instanceof CSSTransition
			&& Number(animation.effect?.getTiming().duration) === 360);
		if (seek !== undefined) {
			for (const slide of slides) {
				slide.pause();
				slide.currentTime = seek;
			}
		}
		const transitions = slides.map((slide) => ({
			property: slide.transitionProperty,
			duration: Number(slide.effect?.getTiming().duration),
			easing: String(slide.effect?.getTiming().easing),
		})).sort((a, b) => a.property.localeCompare(b.property));

		const targetOf = (property: string): Element | undefined => all.find((candidate) => {
			const style = getComputedStyle(candidate);
			return style.transitionProperty.split(', ').includes(property) && style.transitionDuration.split(', ').includes('0.36s');
		});
		// Before the first question change neither side declares the slide transitions, so read the inline styles' owners.
		const viewport = targetOf('height') ?? all.find((candidate) => candidate instanceof HTMLElement && candidate.style.height !== '');
		const track = targetOf('transform') ?? all.find((candidate) => candidate instanceof HTMLElement && candidate.style.transform.startsWith('translate3d'));
		if (!viewport || !track) {
			throw new Error('No viewport or track.');
		}
		const questions = [...track.children];
		return {
			transitions,
			height: viewport.getBoundingClientRect().height,
			trackY: new DOMMatrixReadOnly(getComputedStyle(track).transform).m42,
			opacities: questions.map((question) => Number(getComputedStyle(question).opacity)),
		};
	}, { click, seek });
}

/**
 * Waits until something inside `scope` declares a 360ms transition. Upstream
 * declares its slide transitions in an animation frame after it mounts, and a
 * click before that frame changes the questions' opacity without a transition.
 * A slow runner can take longer than the fixed wait to draw that frame.
 */
async function slideDeclared(scope: Locator): Promise<void> {
	await expect.poll(() => scope.evaluate((element) => [element, ...element.querySelectorAll('*')]
		.some((candidate) => getComputedStyle(candidate).transitionDuration.split(', ').includes('0.36s')))).toBe(true);
}

/** Geometry rounded to a tenth of a pixel and a hundredth of opacity, so sub-pixel layout differences between the two renderers do not count. */
function rounded(geometry: Geometry): Geometry {
	return {
		...geometry,
		height: Math.round(geometry.height * 10) / 10,
		trackY: Math.round(geometry.trackY * 10) / 10,
		opacities: geometry.opacities.map((opacity) => Math.round(opacity * 100) / 100),
	};
}

// The dataset's questions are all the same height, so the viewport's height
// transition never starts: only the track and the two questions' opacity move.
const slideTransitions: Transition[] = [
	{ property: 'opacity', duration: 360, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
	{ property: 'opacity', duration: 360, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
	{ property: 'transform', duration: 360, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
];

test.describe('ApprovalCard slide', () => {
	test('paused at 180ms of 360ms, the port\'s geometry matches the reference\'s', async ({ browser }) => {
		const measured: Geometry[] = [];
		for (const side of ['reference', 'catalog'] as const) {
			const page = await browser.newPage();
			const card = await ApprovalCardDriver.open(page, side);
			// Let the card's entrance finish, so it does not move what is measured.
			await page.waitForTimeout(500);
			if (side === 'reference') {
				await slideDeclared(card.scope);
			}
			const geometry = await measure(card.scope, { click: fixedNames.next, seek: 180 });
			expect(geometry.transitions).toEqual(slideTransitions);
			measured.push(rounded(geometry));
			await page.close();
		}
		const [reference, port] = measured;
		expect(port).toEqual(reference);
		// The track is on its way: past its start, short of its end.
		expect(port.trackY).toBeLessThan(0);
		expect(port.opacities[0]).toBeGreaterThan(0);
		expect(port.opacities[0]).toBeLessThan(1);
	});

	test('runs to the end and settles on the next question', async ({ browser }) => {
		const settled: Geometry[] = [];
		for (const side of ['reference', 'catalog'] as const) {
			const page = await browser.newPage();
			const card = await ApprovalCardDriver.open(page, side);
			await page.waitForTimeout(500);
			await measure(card.scope, { click: fixedNames.next });
			await page.waitForTimeout(500);
			await card.expectQuestion(threeQuestionsExpected.questions[1]);
			await card.expectStep(threeQuestionsExpected.steps[1]);
			const geometry = await measure(card.scope);
			expect(geometry.transitions).toEqual([]);
			expect(geometry.opacities).toEqual([0, 1, 0]);
			settled.push(rounded(geometry));
			await page.close();
		}
		const [reference, port] = settled;
		expect(port).toEqual(reference);
	});

	test('with reduced motion, reaches the settled state without waiting', async ({ browser }) => {
		for (const side of ['reference', 'catalog'] as const) {
			const page = await browser.newPage();
			const card = await ApprovalCardDriver.open(page, side);
			await page.waitForTimeout(500);
			await measure(card.scope, { click: fixedNames.next });
			await page.waitForTimeout(500);
			const settled = rounded(await measure(card.scope));
			await page.close();

			const reduced = await browser.newPage({ reducedMotion: 'reduce' });
			const reducedCard = await ApprovalCardDriver.open(reduced, side);
			await reduced.waitForTimeout(500);
			// In the click's own frame, no slide starts.
			const inFrame = await measure(reducedCard.scope, { click: fixedNames.next });
			expect(inFrame.transitions).toEqual([]);
			// The reduced-motion cap still leaves 0.01ms transitions, which end by the next frame.
			// By then the geometry is the settled one.
			await reducedCard.scope.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
			const atOnce = rounded(await measure(reducedCard.scope));
			expect(atOnce).toEqual(settled);
			await reducedCard.expectQuestion(threeQuestionsExpected.questions[1]);
			await reduced.close();
		}
	});
});
