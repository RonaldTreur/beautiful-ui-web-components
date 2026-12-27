// One driver for both CredentialSetup fixtures: the React reference route and
// the catalog page. A scenario written against it runs unchanged on either
// side. It types, pastes and presses as a person does.
//
// The page's clock is installed and stopped, so a check lasts until
// `advance()` lets its 1600ms pass. Upstream's own service and the catalog's
// handler both use the page's timers.

import { type Locator, type Page, expect } from '@playwright/test';
import {
	type CredentialSetupDatasetName,
	type ValueName,
	buildValue,
} from '../components/credential-setup/dataset.ts';
import type { Shown, ShownField } from '../components/credential-setup/expected.ts';
import { animationsDone, framesDrawn, runningMotion } from '../support/animations.ts';
import { assetsReady, settleReact } from '../support/fixture.ts';

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';

export interface FixtureOptions {
	theme?: Theme;
	frame?: 'default' | 'constrained';
	/** Catalog only. Upstream has one set of fields, which `demo` copies. */
	dataset?: CredentialSetupDatasetName;
	/** Reference only: `demo` leaves upstream's storyboard running. */
	script?: 'off' | 'demo';
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'demo', script = 'off' }: FixtureOptions = {}): string {
	return side === 'reference'
		? `/reference/credential-setup/?${new URLSearchParams({ theme, frame, script })}`
		: `/catalog/credential-setup.html?${new URLSearchParams({ theme, frame, dataset })}`;
}

/**
 * For a spec that enters values: Playwright's trace, video and failure
 * screenshot would store the typed text.
 */
export const noArtifacts = { trace: 'off', video: 'off', screenshot: 'off' } as const;

/** What the page tells about the fixture. A value is not in it by name yet. */
interface ReadShown extends Omit<Shown, 'fields'> {
	readonly fields: ReadonlyArray<Omit<ShownField, 'value'> & { readonly value: string }> | null;
}

export class CredentialSetupDriver {
	private constructor(readonly page: Page, readonly side: Side) {}

	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<CredentialSetupDriver> {
		await page.clock.install();
		const driver = new CredentialSetupDriver(page, side);
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		}
		await driver.heading.waitFor();
		await assetsReady(page, driver.scope);
		await settleReact(page);
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'CredentialSetup fixture' })
			: this.page.getByRole('region', { name: 'CredentialSetup fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	/** The heading of the element itself. The catalog's region has another, which is not shown. */
	get heading(): Locator {
		return this.scope.getByRole('heading', { level: 3 });
	}

	/** A field, by its label. */
	field(label: string): Locator {
		return this.scope.getByLabel(new RegExp(`^${label}`));
	}

	/** The first two fields of the shared fixture. */
	get token(): Locator {
		return this.field('Bot token');
	}

	get secret(): Locator {
		return this.field('Signing secret');
	}

	button(name: string): Locator {
		return this.scope.getByRole('button', { name, exact: true });
	}

	get inputs(): Locator {
		return this.scope.locator('input');
	}

	/** The logo's box: upstream's mark, or the one the catalog slots in. */
	get logo(): Locator {
		return this.side === 'reference' ? this.scope.locator('svg').first() : this.scope.locator('[slot="logo"]');
	}

	/** Lets the stopped clock run on. */
	async advance(ms: number): Promise<void> {
		await this.page.clock.runFor(ms);
		await settleReact(this.page);
	}

	/** Lets one frame of the stopped clock pass. */
	async nextFrame(): Promise<void> {
		await this.advance(20);
	}

	/**
	 * Pastes `text` into a field with the keyboard. The text comes from a real
	 * copy, as Firefox does not let a script's paste event carry any.
	 */
	async paste(field: Locator, text: string): Promise<void> {
		await this.page.evaluate((text) => {
			const source = document.createElement('textarea');
			source.dataset.testSource = '';
			source.style.cssText = 'position: fixed; top: 0; left: 0; opacity: 0';
			source.value = text;
			document.body.append(source);
			source.focus({ preventScroll: true });
			source.select();
		}, text);
		await this.page.keyboard.press('ControlOrMeta+C');
		await field.focus();
		await this.page.evaluate(() => document.querySelector('[data-test-source]')?.remove());
		await this.page.keyboard.press('ControlOrMeta+V');
	}

	/** Types both values of the shared fixture and presses Connect with the keyboard. */
	async connect(token: ValueName = 'token'): Promise<void> {
		await this.token.fill(buildValue(token));
		await this.secret.fill(buildValue('secret'));
		await this.button('Connect').press('Enter');
	}

	/** Connects, and lets the check end. */
	async connectAndFinish(token: ValueName = 'token'): Promise<void> {
		await this.connect(token);
		await this.advance(1600);
	}

	/** What the fixture shows, read the same way on both sides. */
	private async read(): Promise<ReadShown> {
		return this.scope.evaluate((scope) => {
			const host = scope.querySelector('bui-credential-setup');
			const root: ParentNode = host?.shadowRoot ?? scope;
			const textOf = (node: Element | null | undefined): string => (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
			const usable = (node: Element): boolean => node.closest('[inert]') === null && node.getClientRects().length > 0;
			const form = root.querySelector('form');
			const saved = root.querySelector('dl');
			return {
				heading: textOf(root.querySelector('h3')),
				controls: [...root.querySelectorAll('a, button')].filter(usable).map((node) => node.getAttribute('aria-label') ?? textOf(node)),
				fields: form && usable(form)
					? [...form.querySelectorAll('input')].map((input) => {
						const note = (input.getRootNode() as Document | ShadowRoot).getElementById(input.getAttribute('aria-describedby') ?? '');
						const text = note?.querySelector('p');
						return {
							value: input.value,
							note: text && usable(text) ? textOf(text) : '',
							invalid: input.getAttribute('aria-invalid') === 'true',
							readOnly: input.readOnly,
						};
					})
					: null,
				status: textOf(root.querySelector('[role="status"]')),
				saved: saved && usable(saved)
					? [...saved.querySelectorAll('dt')].map((label): [string, string] => [textOf(label), textOf(label.nextElementSibling)])
					: null,
			};
		});
	}

	async expectShown(expected: Shown): Promise<void> {
		await settleReact(this.page);
		await animationsDone(this.page, { frames: false });
		const fields = expected.fields?.map(({ value, ...rest }) => ({
			...rest,
			value: typeof value === 'object' ? value.text : value && buildValue(value),
		})) ?? null;
		await expect.poll(() => this.read()).toEqual({ ...expected, fields });
	}

	/** Checks that two frames after a step nothing moves any more. Only motion at the cap of 0.01ms may be left. */
	async expectNoMotion(): Promise<void> {
		await this.page.mouse.move(0, 0);
		await framesDrawn(this.page);
		expect((await runningMotion(this.scope)).filter(({ duration }) => duration > 0.01)).toEqual([]);
	}

	/** The entries of the catalog's log, oldest first. */
	async expectLog(entries: readonly string[]): Promise<void> {
		await expect(this.page.getByRole('log', { name: 'Events' }).getByRole('listitem')).toHaveText([...entries]);
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-credential-setup');
	}
}
