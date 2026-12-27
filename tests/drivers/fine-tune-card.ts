// One driver for both FineTuneCard fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.

import { type Locator, type Page, expect } from '@playwright/test';
import type { Field, FineTuneCardDatasetName, Option } from '../components/fine-tune-card/dataset.ts';
import type { ChangedDetail, Layout } from '../components/fine-tune-card/expected.ts';
import { assetsReady } from '../support/fixture.ts';
import type { BuiFineTuneCard } from '../../packages/ui/src/components/fine-tune-card/index.ts';

declare global {
	interface Window {
		// The reference route's host controller (apps/reference/fine-tune-card/main.tsx).
		fineTuneCardFixture?: {
			setFields: (fields: readonly Field[]) => void;
			setOptions: (options: readonly Option[]) => void;
			setLabels: (labels: { placeholder?: string }) => void;
		};
	}
}

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';

export interface FixtureOptions {
	theme?: Theme;
	frame?: 'default' | 'constrained';
	dataset?: FineTuneCardDatasetName;
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'demo' }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset });
	return side === 'reference' ? `/reference/fine-tune-card/?${params}` : `/catalog/fine-tune-card.html?${params}`;
}

export class FineTuneCardDriver {
	private constructor(readonly page: Page, readonly side: Side) {}

	/** Opens the fixture and waits until it shows its data with the fonts loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<FineTuneCardDriver> {
		const driver = new FineTuneCardDriver(page, side);
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		} else {
			await page.waitForFunction(() => window.fineTuneCardFixture !== undefined);
		}
		await expect(driver.layout('row')).toBeVisible();
		await assetsReady(page, driver.scope);
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'FineTuneCard fixture' })
			: this.page.getByRole('region', { name: 'FineTuneCard fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	layout(name: Layout): Locator {
		return this.scope.getByRole('button', { name: `${name} layout`, exact: true });
	}

	/** The label of a field, which is dragged and takes the arrow keys. */
	slider(label: string): Locator {
		return this.scope.getByRole('slider', { name: label, exact: true });
	}

	input(label: string): Locator {
		return this.scope.getByRole('textbox', { name: `${label} value`, exact: true });
	}

	/** The menu's button, which has the selected option's text or the placeholder. */
	get trigger(): Locator {
		return this.scope.locator('button[aria-expanded]');
	}

	/** The rows of the open menu: the buttons that are neither the menu's own, which can be expanded, nor a layout's, which can be pressed. */
	get rows(): Locator {
		return this.scope.getByRole('button').and(this.withoutState);
	}

	row(label: string): Locator {
		return this.scope.getByRole('button', { name: label, exact: true }).and(this.withoutState);
	}

	private get withoutState(): Locator {
		return this.page.locator(':not([aria-expanded]):not([aria-pressed])');
	}

	async openMenu(): Promise<void> {
		await this.trigger.click();
		await expect(this.trigger).toHaveAttribute('aria-expanded', 'true');
	}

	async choose(label: string): Promise<void> {
		await this.openMenu();
		await this.row(label).click();
		await expect(this.trigger).toHaveAttribute('aria-expanded', 'false');
	}

	/** Checks a field's value in both of its controls. */
	async expectValue(label: string, value: number): Promise<void> {
		await expect(this.slider(label)).toHaveAttribute('aria-valuenow', String(value));
		await expect(this.input(label)).toHaveValue(String(value));
	}

	async expectLayout(shown: Layout): Promise<void> {
		for (const name of ['row', 'col', 'grid'] as const) {
			await expect(this.layout(name)).toHaveAttribute('aria-pressed', String(name === shown));
		}
	}

	/** Checks what the header says: "Edited" or "Adjust". */
	async expectEdited(edited: boolean): Promise<void> {
		await expect(this.scope.getByText('Edited', { exact: true })).toBeVisible({ visible: edited });
		await expect(this.scope.getByText('Adjust', { exact: true })).toBeVisible({ visible: !edited });
	}

	/** Presses the mouse on the middle of a field's label. Returns a function that moves it to a distance from there. */
	async press(label: string, button: 'left' | 'middle' | 'right' = 'left'): Promise<(dx: number) => Promise<void>> {
		const box = await this.slider(label).boundingBox();
		if (!box) {
			throw new Error(`The label ${label} has no box.`);
		}
		const x = Math.round(box.x + box.width / 2);
		const y = Math.round(box.y + box.height / 2);
		await this.page.mouse.move(x, y);
		await this.page.mouse.down({ button });
		return (dx) => this.page.mouse.move(x + dx, y);
	}

	/** The details in the event log, oldest first. */
	async events(): Promise<ChangedDetail[]> {
		const lines = await this.page.getByRole('log', { name: 'Events' }).getByRole('listitem').allTextContents();
		return lines.map((line) => {
			expect(line).toMatch(/^fine-tune-changed \{/);
			return JSON.parse(line.slice(line.indexOf(' ') + 1)) as ChangedDetail;
		});
	}

	async setFields(fields: readonly Field[]): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate((fields) => window.fineTuneCardFixture?.setFields(fields), fields);
		} else {
			await this.element.evaluate((element: BuiFineTuneCard, fields) => element.setFields(fields), fields);
		}
	}

	async setOptions(options: readonly Option[]): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate((options) => window.fineTuneCardFixture?.setOptions(options), options);
		} else {
			await this.element.evaluate((element: BuiFineTuneCard, options) => element.setOptions(options), options);
		}
	}

	async setPlaceholder(placeholder: string): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate((placeholder) => window.fineTuneCardFixture?.setLabels({ placeholder }), placeholder);
		} else {
			await this.element.evaluate((element: BuiFineTuneCard, placeholder) => element.setLabels({ placeholder }), placeholder);
		}
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-fine-tune-card');
	}
}
