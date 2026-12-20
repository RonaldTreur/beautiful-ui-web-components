// Reads what a fixture animates, in terms both SearchList fixtures share: each
// animation or transition's target is named by its role and accessible name,
// so the React reference and the custom element can be compared.

import { type Locator } from '@playwright/test';

export interface Motion {
	/** `result <name>`, `clear button`, `empty message`, `highlight` or `other`. */
	target: string;
	/** `animation`, or `transition <property>`. */
	kind: string;
	duration: number;
	easing: string;
	/** A transition's start and end values. */
	from?: string;
	to?: string;
}

export interface MotionNames {
	clearName: string;
	emptyTitle: string;
}

interface Probe extends MotionNames {
	since: number;
}

declare global {
	interface Window {
		collectMotion?: (scope: Element, probe: Probe) => Motion[];
		settledTime?: (scope: Element) => Promise<number>;
	}
}

/** Puts the in-page helpers on the window. Each call replaces them, so a reload does not lose them. */
async function install(scope: Locator): Promise<void> {
	await scope.evaluate(`window.collectMotion = ${collectMotion.toString()}; window.settledTime = ${settledTime.toString()}`);
}

/**
 * The document timeline's time once every animation inside `scope` has
 * started, to pass to `motionSince()`. An animation still pending has no start
 * time yet, so without the wait it would count as one that starts later.
 */
export async function timelineNow(scope: Locator): Promise<number> {
	await install(scope);
	return scope.evaluate((element) => {
		if (!window.settledTime) {
			throw new Error('The motion helpers are not installed.');
		}
		return window.settledTime(element);
	});
}

/**
 * Every animation and transition inside `scope`, crossing shadow roots, that
 * started at or after `since`, or has yet to start. Keyframe animations that
 * fill forwards stay listed after they finish, so this can be read late.
 */
export async function motionSince(scope: Locator, since: number, names: MotionNames): Promise<Motion[]> {
	return scope.evaluate(collectMotion, { since, ...names });
}

/**
 * Focuses the result named `name` and, in the same task, lists the highlight's
 * transitions that this started. Transitions are gone once they finish, so
 * they are read before the page can paint again, however slow the machine.
 */
export async function focusResultAndReadHighlight(scope: Locator, name: string, names: MotionNames): Promise<Motion[]> {
	await install(scope);
	return scope.evaluate(async (element, { name, names }) => {
		if (!window.collectMotion || !window.settledTime) {
			throw new Error('The motion helpers are not installed.');
		}
		const since = await window.settledTime(element);
		const roots: Array<Element | ShadowRoot> = [element];
		for (let index = 0; index < roots.length; index++) {
			for (const child of roots[index].querySelectorAll('*')) {
				if (child.shadowRoot) {
					roots.push(child.shadowRoot);
				}
			}
		}
		const button = roots.flatMap((root) => [...root.querySelectorAll('button')])
			.find((candidate) => (candidate.getAttribute('aria-label') ?? candidate.textContent ?? '').trim() === name);
		if (!button) {
			throw new Error(`No result named "${name}".`);
		}
		button.focus();
		// React applies a focus event's state update in a microtask.
		for (let turn = 0; turn < 5; turn++) {
			await Promise.resolve();
		}
		return window.collectMotion(element, { since, ...names })
			.filter((motion) => motion.target === 'highlight' && motion.kind.startsWith('transition '));
	}, { name, names });
}

/** Runs in the page: waits until no animation inside `scope` is pending, then reads the timeline a frame later. */
async function settledTime(scope: Element): Promise<number> {
	const roots: Array<Element | ShadowRoot> = [scope];
	for (let index = 0; index < roots.length; index++) {
		for (const element of roots[index].querySelectorAll('*')) {
			if (element.shadowRoot) {
				roots.push(element.shadowRoot);
			}
		}
	}
	const animations = roots.flatMap((root) => root instanceof ShadowRoot
		? root.getAnimations()
		: root.getAnimations({ subtree: true }));
	await Promise.all(animations.map((animation) => animation.ready.catch(() => undefined)));
	// An animation starts at its frame's time. Read the time a frame later, so
	// every animation that was already there started strictly before it.
	await new Promise((resolve) => requestAnimationFrame(resolve));
	return Number(document.timeline.currentTime ?? 0);
}

/** Runs in the page. */
function collectMotion(scope: Element, { since, clearName, emptyTitle }: Probe): Motion[] {
	const roots: Array<Element | ShadowRoot> = [scope];
	for (let index = 0; index < roots.length; index++) {
		for (const element of roots[index].querySelectorAll('*')) {
			if (element.shadowRoot) {
				roots.push(element.shadowRoot);
			}
		}
	}
	const animations = new Set(roots.flatMap((root) => root instanceof ShadowRoot
		? root.getAnimations()
		: root.getAnimations({ subtree: true })));
	const describe = (target: Element): string => {
		const button = target.closest('button');
		if (button) {
			const name = (button.getAttribute('aria-label') ?? button.textContent ?? '').trim();
			return name === clearName ? 'clear button' : `result ${name}`;
		}
		if (target.textContent?.includes(emptyTitle)) {
			return 'empty message';
		}
		if (target.getAttribute('aria-hidden') === 'true' && !target.textContent?.trim()) {
			return 'highlight';
		}
		return 'other';
	};
	const motions: Motion[] = [];
	for (const animation of animations) {
		const startTime = animation.startTime === null ? null : Number(animation.startTime);
		const effect = animation.effect;
		if ((startTime !== null && startTime < since) || !(effect instanceof KeyframeEffect) || !effect.target) {
			continue;
		}
		const keyframes = effect.getKeyframes();
		const timing = effect.getComputedTiming();
		// CSS puts the timing function on the keyframes, and engines differ in which they report.
		const easing = String(timing.easing) === 'linear' ? String(keyframes[0]?.easing ?? 'linear') : String(timing.easing);
		const motion: Motion = {
			target: describe(effect.target),
			kind: animation instanceof CSSAnimation ? 'animation' : 'other',
			duration: Math.round(Number(timing.duration)),
			easing,
		};
		if (animation instanceof CSSTransition) {
			const property = animation.transitionProperty;
			const key = property.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
			motion.kind = `transition ${property}`;
			motion.from = String(keyframes[0]?.[key]);
			motion.to = String(keyframes.at(-1)?.[key]);
		}
		motions.push(motion);
	}
	return motions.sort((a, b) => `${a.target} ${a.kind}`.localeCompare(`${b.target} ${b.kind}`));
}
