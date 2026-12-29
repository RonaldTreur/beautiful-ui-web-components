// One driver for both TaskRowsPlan fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
// Locators use roles, accessible names and visible text only.

import { type Locator, type Page, expect } from '@playwright/test';
import { type Step, type TaskRowsPlanDatasetName, addedStepMs, stepMs } from '../components/task-rows-plan/dataset.ts';
import type { FocusPlace, LoggedEvent } from '../components/task-rows-plan/expected.ts';
import { animationsDone } from '../support/animations.ts';
import { assetsReady, settleReact } from '../support/fixture.ts';
import type { BuiTaskRowsPlan, TaskRowsPlanLabels } from '../../packages/ui/src/components/task-rows-plan/index.ts';

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';

export interface FixtureOptions {
	theme?: Theme;
	frame?: 'default' | 'constrained';
	/** Catalog only: upstream's plan is fixed. */
	dataset?: TaskRowsPlanDatasetName;
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'demo' }: FixtureOptions = {}): string {
	return side === 'reference'
		? `/reference/task-rows-plan/?${new URLSearchParams({ theme, frame })}`
		: `/catalog/task-rows-plan.html?${new URLSearchParams({ theme, frame, dataset })}`;
}

/** Upstream's row is 36px tall while the plan is edited, so this is how far a pointer goes for one place. */
export const rowHeight = 36;

/** A drag in progress. */
export interface Drag {
	/** Moves the pointer to `y` pixels below where it was pressed. */
	to: (y: number) => Promise<void>;
	release: () => Promise<void>;
}

export class TaskRowsPlanDriver {
	private constructor(readonly page: Page, readonly side: Side) {}

	/** The driver of a fixture page that is open already. */
	static on(page: Page, side: Side): TaskRowsPlanDriver {
		return new TaskRowsPlanDriver(page, side);
	}

	/** Opens the fixture and waits for its fonts. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<TaskRowsPlanDriver> {
		const driver = new TaskRowsPlanDriver(page, side);
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		} else {
			await expect(driver.run).toBeVisible();
			// The route stops upstream's script in an effect.
			await settleReact(page);
		}
		await assetsReady(page, driver.scope);
		return driver;
	}

	/** Opens the fixture with the page's clock stopped, so its timers run only in `advance()`. */
	static async openAtRest(page: Page, side: Side, options: FixtureOptions = {}): Promise<TaskRowsPlanDriver> {
		await page.clock.install();
		const driver = await TaskRowsPlanDriver.open(page, side, options);
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'TaskRowsPlan fixture' })
			: this.page.getByRole('region', { name: 'TaskRowsPlan fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	button(name: string | RegExp): Locator {
		return this.scope.getByRole('button', { name, exact: true });
	}

	get edit(): Locator {
		return this.button('Edit');
	}

	get finish(): Locator {
		return this.button('Finish editing');
	}

	get run(): Locator {
		return this.button('Run plan');
	}

	get stop(): Locator {
		return this.button('Stop');
	}

	get reset(): Locator {
		return this.button('Start over');
	}

	get approve(): Locator {
		return this.button('Approve');
	}

	get skip(): Locator {
		return this.button('Skip');
	}

	get add(): Locator {
		return this.button('Add step');
	}

	/** The line a finished plan folds to. */
	get foldLine(): Locator {
		return this.button(/^Plan finished in /);
	}

	get fold(): Locator {
		return this.button('Fold the plan');
	}

	get fields(): Locator {
		return this.scope.getByRole('textbox');
	}

	/** The controls of a step, by its place from 1. */
	field(place: number): Locator {
		return this.scope.getByRole('textbox', { name: `Step ${place}`, exact: true });
	}

	handle(place: number): Locator {
		return this.button(new RegExp(`^Move step ${place}: `));
	}

	remove(place: number): Locator {
		return this.button(new RegExp(`^Remove step ${place}: `));
	}

	text(text: string | RegExp): Locator {
		return this.scope.getByText(text, { exact: true });
	}

	/** The clock in the header, while the plan runs or is stopped. Upstream's fold line counts along unseen. */
	get clock(): Locator {
		return this.text(/^\d+:\d\d$/).last();
	}

	get rows(): Locator {
		return this.scope.getByRole('listitem');
	}

	/** Checks the titles in the fields, in order. */
	async expectFields(titles: readonly string[]): Promise<void> {
		await expect.poll(() => this.fields.evaluateAll((fields) => fields.map((field) => (field as HTMLInputElement).value))).toEqual(titles);
	}

	/** Checks what each step says, as assistive technology reads it: its mark, its text and what stands beside it. */
	async expectSteps(steps: readonly string[]): Promise<void> {
		await expect.poll(() => this.stepTexts()).toEqual(steps);
	}

	private async stepTexts(): Promise<string[]> {
		return this.rows.evaluateAll((rows) => rows.map((row) => {
			const texts: string[] = [];
			const visit = (element: Element): void => {
				if (element.getAttribute('aria-hidden') === 'true' || element.hasAttribute('inert') || getComputedStyle(element).display === 'none') {
					return;
				}
				if (element.children.length === 0 && element.textContent.trim() !== '') {
					texts.push(element.textContent);
				}
				[...element.children].forEach(visit);
			};
			visit(row);
			return texts.join(' | ');
		}));
	}

	/** What the live region says. */
	async expectAnnounced(text: string): Promise<void> {
		await expect(this.scope.locator('[aria-live="polite"]').first()).toHaveText(text);
	}

	/** Focuses a control and presses a key on it, as a person at a keyboard does. */
	async press(control: Locator, key = 'Enter'): Promise<void> {
		await control.focus();
		await this.page.keyboard.press(key);
	}

	/** Moves the stopped clock on, running the timers that come due. */
	async advance(ms: number): Promise<void> {
		await settleReact(this.page);
		await this.page.clock.runFor(ms);
		await settleReact(this.page);
	}

	/** Runs a proposed or approved plan for as long as each of its steps in `ids` takes. */
	async advanceSteps(...ids: string[]): Promise<void> {
		for (const id of ids) {
			await this.advance(stepMs[id] ?? addedStepMs);
		}
	}

	/**
	 * Presses the handle of the step at `place`, and leaves the button down.
	 * The rows move while the card opens for editing, so the handle's place is
	 * read once that has ended: a slow browser otherwise presses another row.
	 */
	async grab(place: number): Promise<Drag> {
		await animationsDone(this.page, { frames: false });
		const box = await this.handle(place).boundingBox();
		if (!box) {
			throw new Error(`Step ${place} has no handle.`);
		}
		const { mouse } = this.page;
		const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
		await mouse.move(x, y);
		await mouse.down();
		return {
			to: (offset) => mouse.move(x, y + offset, { steps: 4 }),
			release: () => mouse.up(),
		};
	}

	/** Every event the catalog has logged, oldest first. */
	async events(): Promise<LoggedEvent[]> {
		const lines = await this.page.getByRole('log', { name: 'Events' }).getByRole('listitem').allTextContents();
		return lines.map((line) => {
			const at = line.indexOf(' ');
			const detail: unknown = JSON.parse(line.slice(at + 1));
			return { type: line.slice(0, at), detail };
		});
	}

	async expectFocus(place: FocusPlace): Promise<void> {
		await expect.poll(() => this.focusPlace()).toBe(place);
	}

	/** What has focus: a control by its name. */
	async focusPlace(): Promise<FocusPlace> {
		return this.page.evaluate((): FocusPlace => {
			let active = document.activeElement;
			while (active?.shadowRoot?.activeElement) {
				active = active.shadowRoot.activeElement;
			}
			if (!active || active === document.body) {
				return 'page';
			}
			const name = active.getAttribute('aria-label') ?? active.textContent.trim();
			return `${active instanceof HTMLInputElement ? 'field' : 'button'} ${name}`;
		});
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-task-rows-plan');
	}

	async setSteps(steps: readonly Step[]): Promise<void> {
		await this.element.evaluate((element: BuiTaskRowsPlan, steps) => element.setSteps(steps), steps);
	}

	async setLabels(labels: Partial<TaskRowsPlanLabels>): Promise<void> {
		await this.element.evaluate((element: BuiTaskRowsPlan, labels) => element.setLabels(labels), labels);
	}
}
