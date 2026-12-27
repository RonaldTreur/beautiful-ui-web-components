// One driver for both RecommendationCard fixtures: the React reference route
// and the catalog page. A scenario written against it runs unchanged on
// either side. The meter and the texts beside it have no roles, so the driver
// finds them by what they draw and by their order.

import { type Locator, type Page, expect } from '@playwright/test';
import type { Option, RecommendationCardDatasetName } from '../components/recommendation-card/dataset.ts';
import type { Bar, Shown } from '../components/recommendation-card/expected.ts';
import { computeIn } from '../support/css.ts';
import { assetsReady } from '../support/fixture.ts';
import type { BuiRecommendationCard } from '../../packages/ui/src/components/recommendation-card/index.ts';

declare global {
	interface Window {
		// The reference route's host controller (apps/reference/recommendation-card/main.tsx).
		recommendationCardFixture?: {
			setOptions: (options: readonly Option[]) => void;
		};
	}
}

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';

export interface FixtureOptions {
	theme?: Theme;
	frame?: 'default' | 'constrained';
	dataset?: RecommendationCardDatasetName;
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'demo' }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset });
	return side === 'reference' ? `/reference/recommendation-card/?${params}` : `/catalog/recommendation-card.html?${params}`;
}

/** The colors of a meter's bars, by the name the port gives them. */
const barColors = {
	reference: { unlit: 'var(--line-strong)', success: 'var(--green)', warning: 'var(--orange)', danger: 'var(--red)', accent: 'var(--accent)', neutral: 'var(--ink-3)' },
	catalog: {
		unlit: 'var(--theme-bui-border-strong)',
		success: 'var(--theme-bui-status-success)',
		warning: 'var(--theme-bui-status-warning)',
		danger: 'var(--theme-bui-status-danger)',
		accent: 'var(--theme-bui-accent)',
		neutral: 'var(--theme-bui-text-subtle)',
	},
} as const;

export class RecommendationCardDriver {
	private constructor(readonly page: Page, readonly side: Side) {}

	/** Opens the fixture and waits until it shows its options with the fonts loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<RecommendationCardDriver> {
		const driver = new RecommendationCardDriver(page, side);
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		} else {
			await page.waitForFunction(() => window.recommendationCardFixture !== undefined);
		}
		await expect(driver.alternatives).toBeVisible();
		await assetsReady(page, driver.scope);
		return driver;
	}

	/** Opens the fixture while no font has arrived. `loadFonts` lets them arrive. */
	static async openWithoutFonts(page: Page, side: Side): Promise<{ card: RecommendationCardDriver; loadFonts: () => Promise<void> }> {
		const driver = new RecommendationCardDriver(page, side);
		let release = (): void => undefined;
		const released = new Promise<void>((resolve) => {
			release = resolve;
		});
		await page.route(/\.woff2/, async (route) => {
			await released;
			await route.continue();
		});
		// The page's load event waits for the fonts.
		await page.goto(fixtureUrl(side), { waitUntil: 'commit' });
		await expect(driver.alternatives).toBeVisible();
		return {
			card: driver,
			loadFonts: async () => {
				release();
				await assetsReady(page, driver.scope);
			},
		};
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'RecommendationCard fixture' })
			: this.page.getByRole('region', { name: 'RecommendationCard fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	get alternatives(): Locator {
		return this.scope.getByRole('button', { name: 'Alternatives', exact: true });
	}

	/** The button that accepts: the last one of the card. Its name changes with the option. */
	get primary(): Locator {
		return this.scope.getByRole('button').last();
	}

	/** The paragraph with the recommendation's text, the first of the card. */
	get body(): Locator {
		return this.scope.getByRole('paragraph').first();
	}

	/** The entry whose text begins with `short`. */
	entry(short: string): Locator {
		return this.scope.getByRole('button', { name: short });
	}

	/** What the card shows, read the same way on both sides. */
	async shown(): Promise<Shown> {
		const names = Object.keys(barColors.reference) as Bar[];
		const colors = await computeIn(this.page, names.map((name) => ({ property: 'background-color', value: barColors[this.side][name] })));
		const primary = await this.primary.elementHandle();
		return this.alternatives.evaluate((alternatives, { names, colors, primary }) => {
			const root = alternatives.getRootNode() as Document | ShadowRoot;
			const elements = [...(root instanceof ShadowRoot ? root : root.querySelector('main'))?.querySelectorAll('*') ?? []];
			/** The bars among `candidates`: boxes without content in one of the colors. One that is changing color has none of them yet. */
			const barsAmong = (candidates: Element[]): Bar[] => candidates
				.filter((element) => element.childNodes.length === 0)
				.flatMap((element) => names[colors.indexOf(getComputedStyle(element).backgroundColor)] ?? []);
			/** The texts that `candidates` hold themselves, in order. */
			const textsAmong = (candidates: Element[]): string[] => candidates
				.filter((element) => element.localName !== 'style')
				.flatMap((element) => [...element.childNodes])
				.flatMap((node) => node instanceof Text && node.data.trim() !== '' ? node.data : []);
			const outside = elements.filter((element) => !element.closest('button'));
			// The confidence is the last text outside the buttons. Without one that is the drawer's heading.
			const label = textsAmong(outside).at(-1) ?? '';
			return {
				body: elements.find((element) => element.localName === 'p')?.textContent ?? '',
				meter: barsAmong(outside),
				label: label === 'Other options' ? '' : label,
				button: primary?.textContent ?? '',
				entries: elements.filter((element) => element.localName === 'button' && element !== alternatives && element !== primary).map((entry) => {
					const inside = [...entry.querySelectorAll('*')];
					const [short = '', label = ''] = textsAmong(inside);
					return { short, label, meter: barsAmong(inside) };
				}),
			};
		}, { names, colors, primary });
	}

	/** Waits until the card shows `expected`. The bars take 300ms to change color. */
	async expectShown(expected: Shown): Promise<void> {
		await expect.poll(() => this.shown()).toEqual(expected);
	}

	/** The width of the primary button without its padding, and the width of its text. */
	async primaryWidths(): Promise<{ box: number; text: number }> {
		return this.primary.evaluate((button) => {
			const style = getComputedStyle(button);
			const text = document.createTreeWalker(button, NodeFilter.SHOW_TEXT).nextNode()?.parentElement;
			return {
				box: button.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
				text: text?.offsetWidth ?? 0,
			};
		});
	}

	/** Replaces the options as a host does. */
	async setOptions(options: readonly Option[]): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate((options) => window.recommendationCardFixture?.setOptions(options), options);
		} else {
			await this.element.evaluate((element: BuiRecommendationCard, options) => element.setOptions(options), options);
		}
	}

	/** The lines of the catalog's event log, oldest first. */
	async expectEvents(events: ReadonlyArray<readonly [type: string, detail: unknown]>): Promise<void> {
		await expect(this.page.getByRole('log', { name: 'Events' }).getByRole('listitem'))
			.toHaveText(events.map(([type, detail]) => `${type} ${JSON.stringify(detail)}`));
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-recommendation-card');
	}
}
