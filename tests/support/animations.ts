// Waiting for, and reading, the animations and transitions a fixture runs.
// CSS animations run on the document timeline, which Playwright's clock does
// not stop. An animation that repeats forever, such as a shimmer, never
// finishes, so nothing here waits for one.

import { type Locator, type Page } from '@playwright/test';

/**
 * Waits until no animation or transition that ends runs on the page or in its
 * shadow roots, then two more frames. With the clock installed and paused the
 * page draws no frames, so `frames: false` leaves those out.
 */
export async function animationsDone(page: Page, { frames = true } = {}): Promise<void> {
	await page.evaluate(async (frames) => {
		for (let round = 0; round < 20; round++) {
			const roots: Array<Document | ShadowRoot> = [document];
			for (const element of document.querySelectorAll('*')) {
				if (element.shadowRoot) {
					roots.push(element.shadowRoot);
				}
			}
			const running = roots.flatMap((root) => root.getAnimations())
				.filter((animation) => animation.playState === 'running' && animation.effect?.getComputedTiming().iterations !== Infinity);
			if (running.length === 0) {
				break;
			}
			await Promise.all(running.map((animation) => animation.finished.catch(() => undefined)));
		}
		for (let frame = 0; frame < (frames ? 2 : 0); frame++) {
			await new Promise((resolve) => requestAnimationFrame(resolve));
		}
	}, frames);
}

/**
 * Waits until the browser has drawn two frames: one that starts the motion
 * pending now, and a later one that ends whatever takes under a millisecond.
 * It counts frames and not time, because a slow machine can take over a second
 * to draw one, and motion that is due stays pending until then. An animation
 * of its own does the counting: Playwright's clock stops the page's
 * `requestAnimationFrame()`, but no animation.
 */
export async function framesDrawn(page: Page): Promise<void> {
	await page.evaluate(async () => {
		await document.documentElement.animate([], { duration: 1 }).finished;
	});
}

/**
 * Makes Chromium draw the whole page again, by changing its background and
 * back. After a change it draws again only the part that changed, and
 * anti-aliases a glyph or a corner at the edge of that part a shade apart.
 */
export async function redrawPage(page: Page): Promise<void> {
	for (const background of ['rgb(127 127 127)', '']) {
		await page.evaluate((value) => document.documentElement.style.setProperty('background', value, 'important'), background);
		await framesDrawn(page);
	}
}

/**
 * Cancels every animation that has ended, on the page and in its shadow roots.
 * An entrance that fills forwards keeps its element in a layer of its own
 * after it ends, and Chromium does not draw a shape on a fraction of a pixel
 * the same way in such a layer from run to run. Cancelled, the element shows
 * its own style, which is where each entrance ends, and is drawn with the rest.
 */
export async function dropEndedAnimations(page: Page): Promise<void> {
	await page.evaluate(() => {
		const roots: Array<Document | ShadowRoot> = [document];
		for (const element of document.querySelectorAll('*')) {
			if (element.shadowRoot) {
				roots.push(element.shadowRoot);
			}
		}
		for (const animation of roots.flatMap((root) => root.getAnimations())) {
			if (animation.playState === 'finished') {
				animation.cancel();
			}
		}
	});
}

/** Resolves once no animation or transition that ends runs in the element's shadow tree. */
export async function shadowAnimationsFinished(locator: Locator): Promise<void> {
	await locator.evaluate(async (element) => {
		for (let round = 0; round < 10; round++) {
			const running = (element.shadowRoot?.getAnimations() ?? [])
				.filter((animation) => animation.playState === 'running' && animation.effect?.getComputedTiming().iterations !== Infinity);
			if (running.length === 0) {
				return;
			}
			await Promise.all(running.map((animation) => animation.finished.catch(() => undefined)));
		}
	});
}

declare global {
	interface Window {
		/** The animations `holdNewMotion()` paused while they ran. */
		heldMotion?: WeakSet<Animation>;
	}
}

/**
 * From now on, pauses every animation and transition inside `scope`, shadow
 * roots included, that runs, in the step that starts it. A reading taken later
 * then finds each of them, however long the browser took to answer: on a slow
 * machine a 300ms transition can end before the next call arrives. What runs
 * already is left alone, and so is an animation that starts paused.
 */
export async function holdNewMotion(scope: Locator): Promise<void> {
	await scope.evaluate((element) => {
		const roots: Array<Element | ShadowRoot> = [element];
		for (let index = 0; index < roots.length; index++) {
			for (const child of roots[index].querySelectorAll('*')) {
				if (child.shadowRoot) {
					roots.push(child.shadowRoot);
				}
			}
		}
		const current = (): Animation[] => roots.flatMap((root) => root instanceof ShadowRoot ? root.getAnimations() : root.getAnimations({ subtree: true }));
		const known = new Set(current());
		const held = window.heldMotion ??= new WeakSet();
		// A change to the tree or to an attribute is what starts motion. The observer
		// runs straight after it, before any time passes.
		const observer = new MutationObserver(() => {
			for (const animation of current()) {
				if (!known.has(animation)) {
					known.add(animation);
					if (animation.playState === 'running') {
						held.add(animation);
						animation.pause();
					}
				}
			}
		});
		for (const root of roots) {
			observer.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
		}
	});
}

export interface RunningMotion {
	/** `button <name>`, `link`, or `other` for a box without one of those roles. */
	target: string;
	/** `animation`, or `transition <property>`. */
	kind: string;
	duration: number;
	delay: number;
	easing: string;
}

/**
 * Every running animation and transition inside `scope`, crossing shadow
 * roots, sorted, with those `holdNewMotion()` paused while they ran. Any
 * other paused animation is left out, as one that does not run. Targets are named by role and accessible name where they have
 * one, so the two sides compare without their DOM structure. With `click`, the
 * button of that name is clicked first, at the start of a frame, so every
 * transition it starts shares one start time and is read before it can end.
 */
export async function runningMotion(scope: Locator, click?: string): Promise<RunningMotion[]> {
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
			await new Promise<void>((resolve) => requestAnimationFrame(() => {
				button.click();
				queueMicrotask(resolve);
			}));
		}
		const animations = roots.flatMap((root) => root instanceof ShadowRoot ? root.getAnimations() : root.getAnimations({ subtree: true }));
		return animations.filter((animation) => animation.playState === 'running' || window.heldMotion?.has(animation)).map((animation) => {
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

/**
 * Pauses every animation inside `scope`, shadow roots included, and puts each
 * at `at` milliseconds from its start, delay included. Animations that began
 * together then show one moment, the same on every run. Returns how many it holds.
 */
export async function holdAnimationsAt(scope: Locator, at: number): Promise<number> {
	return scope.evaluate((element, at) => {
		const roots: Array<Element | ShadowRoot> = [element];
		for (let index = 0; index < roots.length; index++) {
			for (const child of roots[index].querySelectorAll('*')) {
				if (child.shadowRoot) {
					roots.push(child.shadowRoot);
				}
			}
		}
		const animations = roots.flatMap((root) => root instanceof ShadowRoot ? root.getAnimations() : root.getAnimations({ subtree: true }));
		for (const animation of animations) {
			animation.pause();
			animation.currentTime = at;
		}
		return animations.length;
	}, at);
}
