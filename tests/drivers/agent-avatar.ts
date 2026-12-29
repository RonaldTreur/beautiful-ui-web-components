// One driver for both AgentAvatar fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
//
// Both sides move the swirl by the time of the animation frames, so Playwright's
// clock makes a frame repeatable: installed before the page loads and stopped,
// both draw their first frame at one time and move on in the same steps.

import { type Locator, type Page, expect } from '@playwright/test';
import {
	type AgentAvatarDatasetName,
	type AvatarState,
	type SaltName,
	type ShownAvatar,
	avatarRows,
} from '../components/agent-avatar/dataset.ts';
import type { BuiAgentAvatar } from '../../packages/ui/src/components/agent-avatar/index.ts';
import { framesDrawn } from '../support/animations.ts';
import { assetsReady, settleReact } from '../support/fixture.ts';

declare global {
	interface Window {
		// The reference route's host controller (apps/reference/agent-avatar/main.tsx).
		agentAvatarFixture?: {
			setState: (state: AvatarState) => void;
			setSalt: (salt: number) => void;
		};
	}
}

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';

export interface FixtureOptions {
	theme?: Theme;
	frame?: 'default' | 'constrained';
	dataset?: AgentAvatarDatasetName;
	state?: AvatarState;
	salt?: SaltName;
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'demo', state = 'idle', salt = '0' }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset, state, salt });
	return side === 'reference' ? `/reference/agent-avatar/?${params}` : `/catalog/agent-avatar.html?${params}`;
}

/** What an avatar's canvas holds. */
export interface Bitmap {
	width: number;
	height: number;
	/** Whether the marble is drawn: the middle of the canvas is opaque. */
	drawn: boolean;
	/** The pixels, as a PNG data URL. */
	data: string;
}

/** The badge, as it is drawn, relative to the avatar. */
export interface Badge {
	x: number;
	y: number;
	width: number;
	height: number;
	opacity: string;
	ring: string;
}

/** The time the page's clock stands at when it loads. Its frames fall on multiples of 16ms (decision 0019). */
const start = new Date('2026-01-01T12:00:00Z');

export class AgentAvatarDriver {
	/** The avatars of the fixture in order, as the host gave them. */
	private entries: ShownAvatar[];

	private readonly dataset: AgentAvatarDatasetName;

	private state: AvatarState;

	private salt: number;

	private constructor(readonly page: Page, readonly side: Side, { dataset = 'demo', state = 'idle', salt = '0' }: FixtureOptions) {
		this.dataset = dataset;
		this.state = state;
		this.salt = Number(salt);
		this.entries = avatarRows(dataset, this.state, this.salt).flat();
	}

	/** Opens the fixture and waits until it shows its avatars. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<AgentAvatarDriver> {
		const driver = new AgentAvatarDriver(page, side, options);
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		} else {
			await page.waitForFunction(() => window.agentAvatarFixture !== undefined);
		}
		await expect(driver.avatars).toHaveCount(driver.entries.length);
		await assetsReady(page, driver.scope);
		return driver;
	}

	/** Opens the fixture on a clock that stands still, so the swirl moves only with `advance()`. */
	static async openAtStart(page: Page, side: Side, options: FixtureOptions = {}): Promise<AgentAvatarDriver> {
		await page.clock.install({ time: new Date(start.getTime() - 1000) });
		await page.clock.pauseAt(start);
		const driver = await AgentAvatarDriver.open(page, side, options);
		// The port learns that an avatar is in view when a frame is drawn, and then asks for its first frame.
		await framesDrawn(page);
		return driver;
	}

	/**
	 * Lets the clock run for this many animation frames, 16ms apart. The first
	 * after opening draws the marble where its swirl starts. The clock belongs to
	 * all pages of a context, so whole frames keep the two sides in step.
	 */
	async advance(frames: number): Promise<void> {
		await this.page.clock.runFor(frames * 16);
	}

	/** The landmark or region that holds the fixture. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'AgentAvatar fixture' })
			: this.page.getByRole('region', { name: 'AgentAvatar fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	get avatars(): Locator {
		return this.scope.getByRole('img');
	}

	avatar(index: number): Locator {
		return this.avatars.nth(index);
	}

	get shown(): readonly ShownAvatar[] {
		return this.entries;
	}

	async bitmap(index: number): Promise<Bitmap> {
		return bitmapOf(this.avatar(index));
	}

	async bitmaps(): Promise<Bitmap[]> {
		return Promise.all(this.entries.map((_, index) => this.bitmap(index)));
	}

	/** Waits until every avatar of the fixture has drawn its marble. */
	async allDrawn(): Promise<void> {
		await expect.poll(async () => (await this.bitmaps()).every(({ drawn }) => drawn)).toBe(true);
	}

	/** Whether each avatar has the gradient that shows until the marble is drawn. */
	async gradients(): Promise<boolean[]> {
		return this.avatars.evaluateAll((avatars) => avatars.map((avatar) =>
			[...avatar.querySelectorAll('*')].some((element) => element.checkVisibility() && getComputedStyle(element).backgroundImage.startsWith('radial-gradient(circle at'))));
	}

	/** The badge has no role: it is the one part with an outer ring. */
	async badge(index: number): Promise<Badge> {
		return this.avatar(index).evaluate((avatar) => {
			const badge = [...avatar.querySelectorAll('*')].find((element) => getComputedStyle(element).boxShadow !== 'none');
			if (!badge) {
				throw new Error('The avatar has no badge.');
			}
			const [outer, inner, style] = [avatar.getBoundingClientRect(), badge.getBoundingClientRect(), getComputedStyle(badge)];
			const rounded = (value: number): number => Math.round(value * 100) / 100;
			return {
				x: rounded(inner.x - outer.x),
				y: rounded(inner.y - outer.y),
				width: rounded(inner.width),
				height: rounded(inner.height),
				opacity: style.opacity,
				ring: /\S+px(?=[^p]*$)/.exec(style.boxShadow)?.[0] ?? '',
			};
		});
	}

	// Host side

	/** Changes the state of every avatar without one of its own. */
	async setState(state: AvatarState): Promise<void> {
		this.state = state;
		await this.apply();
	}

	/** Changes the salt of every avatar without one of its own. */
	async setSalt(salt: number): Promise<void> {
		this.salt = salt;
		await this.apply();
	}

	/** Moves one avatar far below the page, or back. Its place on the line stays, so the others stay in view. */
	async moveAway(index: number, away: boolean): Promise<void> {
		const outer = this.side === 'catalog' ? this.elements.nth(index) : this.avatar(index);
		await outer.evaluate((element: HTMLElement, away) => {
			element.style.position = away ? 'relative' : '';
			element.style.top = away ? '5000px' : '';
		}, away);
	}

	private async apply(): Promise<void> {
		this.entries = avatarRows(this.dataset, this.state, this.salt).flat();
		if (this.side === 'reference') {
			await this.page.evaluate(({ state, salt }) => {
				window.agentAvatarFixture?.setState(state);
				window.agentAvatarFixture?.setSalt(salt);
			}, { state: this.state, salt: this.salt });
			// React renders the new state in a later task.
			await settleReact(this.page);
		} else {
			await this.elements.evaluateAll((elements, entries) => {
				elements.forEach((element, index) => {
					(element as BuiAgentAvatar).state = entries[index].state;
					(element as BuiAgentAvatar).salt = entries[index].salt;
				});
			}, this.entries);
		}
	}

	/** The catalog's instances. Only the catalog has custom elements. */
	get elements(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture has custom elements.');
		}
		return this.scope.locator('bui-agent-avatar');
	}
}

/** What the canvas of one avatar holds. */
export async function bitmapOf(avatar: Locator): Promise<Bitmap> {
	return avatar.evaluate((avatar) => {
		const canvas = avatar.querySelector('canvas');
		const context = canvas?.getContext('2d');
		if (!canvas || !context) {
			throw new Error('The avatar has no canvas.');
		}
		const { width, height } = canvas;
		const [, , , alpha] = context.getImageData(Math.floor(width / 2), Math.floor(height / 2), 1, 1).data;
		return { width, height, drawn: alpha === 255, data: canvas.toDataURL() };
	});
}

/** Whether the browser under test gives a WebGL context. */
export async function hasWebGL(page: Page): Promise<boolean> {
	return page.evaluate(() => {
		const gl = document.createElement('canvas').getContext('webgl');
		gl?.getExtension('WEBGL_lose_context')?.loseContext();
		return gl !== null;
	});
}
