// ApprovalExpired's motion, on the React reference and the catalog in the same
// run. A change of state eases the card's height over 260ms and brings the new
// content in over 220ms; the folded line's disc lands over 280ms after 60ms.
// Each case makes one change, holds everything it starts in the step that
// starts it, puts each at 130ms and compares what moves, and where it is, on
// both sides. Reduced motion is its
// own case. Runs in Chromium, Firefox and WebKit.
//
// Elements are found by what they animate and named by the text they show,
// never by class name.

import { type Locator, expect, test } from '@playwright/test';
import { ApprovalExpiredDriver, sides } from '../../drivers/approval-expired.ts';
import { animationsDone } from '../../support/animations.ts';
import { restockExpected } from './expected.ts';

interface Moving {
	/** The text of the element that moves, without its white space, and with `0:00` for any time in it. */
	text: string;
	kind: 'transition' | 'animation';
	/** The transition's property, or nothing for a keyframe animation. */
	property: string;
	duration: number;
	delay: number;
	easing: string;
	/** The element's opacity and height at the moment everything is held. */
	opacity: number;
	height: number;
}

interface Change {
	/** The name of the button to press. */
	press?: string;
	/** Or the status the host sets. */
	set?: string;
}

const held = 130;

/**
 * Makes the change, holds every animation and transition it starts inside
 * `scope` in the step that starts it, puts each at 130ms and returns them. A
 * reading taken a frame later would miss some: WebKit on Linux can take 100ms
 * or more between two frames, and on a slow machine a 220ms entrance has ended
 * by then. Upstream measures its height after it renders, so its height
 * transition starts a frame or two after the change; with `expectHeight` the
 * reading waits for it. What ran before the change is not part of it.
 */
async function change(scope: Locator, { press, set }: Change, { expectHeight = true } = {}): Promise<Moving[]> {
	return scope.evaluate(async (element, { press, set, held, expectHeight }) => {
		const roots: Array<Element | ShadowRoot> = [element];
		for (let index = 0; index < roots.length; index++) {
			for (const child of roots[index].querySelectorAll('*')) {
				if (child.shadowRoot) {
					roots.push(child.shadowRoot);
				}
			}
		}
		// What the element shows: its text without what is not displayed, with slotted content in its place.
		const shownText = (node: Node): string => {
			if (node instanceof Text) {
				return node.data;
			}
			if (!(node instanceof Element) || getComputedStyle(node).display === 'none') {
				return '';
			}
			const children = node instanceof HTMLSlotElement && node.assignedNodes().length > 0 ? node.assignedNodes() : [...node.childNodes];
			return children.map(shownText).join('');
		};
		const frame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));
		const current = (): Animation[] => roots.flatMap((root) => root instanceof ShadowRoot ? root.getAnimations() : root.getAnimations({ subtree: true }));
		// An ease-in of the pressed button's scale is not part of the change of state.
		const counted = (animation: Animation): boolean => !(animation instanceof CSSTransition) || animation.transitionProperty === 'height';

		const known = new Set(current());
		const seen = new Set<Animation>();
		const hold = (): void => {
			for (const animation of current()) {
				if (!known.has(animation)) {
					known.add(animation);
					if (animation.playState === 'running' && counted(animation)) {
						animation.pause();
						animation.currentTime = held;
						seen.add(animation);
					}
				}
			}
		};
		// A change to the tree or to an attribute is what starts motion. The observer
		// runs straight after it, before any time passes.
		const observer = new MutationObserver(hold);
		for (const root of roots) {
			observer.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
		}

		if (press !== undefined) {
			const buttons = roots.flatMap((root) => [...root.querySelectorAll('button')]);
			const button = buttons.find((candidate) => candidate.textContent?.replace(/\s*⏎$/, '').trim() === press);
			if (!button) {
				throw new Error(`No button named "${press}".`);
			}
			button.click();
		} else if (set !== undefined) {
			window.approvalExpiredFixture?.setStatus(set);
		}
		hold();
		for (let frames = 0; frames < 30; frames++) {
			if (frames > 2 && (!expectHeight || [...seen].some((animation) => animation instanceof CSSTransition))) {
				break;
			}
			await frame();
			hold();
		}
		observer.disconnect();
		return [...seen].map((animation) => {
			const effect = animation.effect;
			const target = effect instanceof KeyframeEffect ? effect.target : null;
			const timing = effect?.getTiming();
			return {
				// The clock runs here, so a countdown in the text may have moved on: its time is left out of the name.
				text: target ? shownText(target).replace(/\s+/g, '').replace(/\d+:\d\d/g, '0:00') : '',
				kind: animation instanceof CSSTransition ? 'transition' as const : 'animation' as const,
				property: animation instanceof CSSTransition ? animation.transitionProperty : '',
				duration: Number(timing?.duration),
				delay: Number(timing?.delay),
				easing: String(timing?.easing),
				opacity: target ? Math.round(Number(getComputedStyle(target).opacity) * 100) / 100 : -1,
				height: target ? Math.round(target.getBoundingClientRect().height * 10) / 10 : -1,
			};
		}).sort((a, b) => `${a.kind}${a.duration}${a.text}`.localeCompare(`${b.kind}${b.duration}${b.text}`));
	}, { press, set, held, expectHeight });
}

/**
 * Lets the fixture come to rest. Upstream learns its card's height from a
 * ResizeObserver, a frame after it rendered or after its fonts arrived, and
 * eases to it from then on. So the first wait ends with the frames in which
 * that easing starts, and the second waits for it to end.
 */
async function atRest(card: ApprovalExpiredDriver): Promise<void> {
	for (let round = 0; round < 2; round++) {
		await card.settle();
		await animationsDone(card.page);
	}
}

interface Case {
	name: string;
	/** Brings the card to the state the change starts from. */
	from?: string;
	change: Change;
	/** Whether the card's height eases: only when the card folds or unfolds. */
	eases: boolean;
}

const cases: Case[] = [
	{ name: 'Decline folds the card', change: { press: restockExpected.decline }, eases: true },
	{ name: 'Undo unfolds it', from: 'approved', change: { press: restockExpected.undo }, eases: true },
	{ name: 'the host sets expired', change: { set: 'expired' }, eases: false },
	{ name: 'Ask again returns to waiting', from: 'expired', change: { press: restockExpected.actions.expired }, eases: false },
	{ name: 'the host sets failed after timed-out', from: 'timed-out', change: { set: 'failed' }, eases: false },
];

test.describe('ApprovalExpired motion', () => {
	for (const { name, from, change: step, eases } of cases) {
		test(`${name}: held at 130ms, the port moves what the reference moves`, async ({ browser }) => {
			const measured: Moving[][] = [];
			for (const side of sides) {
				const page = await browser.newPage();
				const card = await ApprovalExpiredDriver.open(page, side);
				if (from !== undefined) {
					await page.evaluate((status) => window.approvalExpiredFixture?.setStatus(status), from);
				}
				// Let the entrance finish, so it is not counted.
				await atRest(card);
				measured.push(await change(card.scope, step, { expectHeight: eases }));
				await page.close();
			}
			const [reference, port] = measured;
			expect(port).toEqual(reference);
			// The new content comes in.
			expect(port.filter(({ kind }) => kind === 'animation').length).toBeGreaterThan(0);
			if (eases) {
				expect(port.filter(({ kind }) => kind === 'transition')).toMatchObject([{ property: 'height', duration: 260, delay: 0, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }]);
			}
		});
	}

	test('with reduced motion, both sides reach the folded line without easing the height', async ({ browser }) => {
		const heights: number[] = [];
		for (const side of sides) {
			const page = await browser.newPage({ reducedMotion: 'reduce' });
			const card = await ApprovalExpiredDriver.open(page, side);
			await atRest(card);
			const moving = await change(card.scope, { press: restockExpected.decline }, { expectHeight: false });
			expect(moving.filter(({ kind }) => kind === 'transition'), side).toEqual([]);
			await card.expectStatus('declined');
			// Where the line is in the frame: it is centred there once the card has its folded height.
			heights.push(Math.round(((await card.text(restockExpected.messages.declined).boundingBox())?.y ?? 0) - ((await card.frame.boundingBox())?.y ?? 0)));
			await page.close();
		}
		expect(heights[1]).toBe(heights[0]);
	});
});
