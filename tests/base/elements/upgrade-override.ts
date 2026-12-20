// Test-only elements whose subclasses override bound accessors and record each
// write in a private field. A page writes to them before this module loads, so
// the early writes are reapplied after the subclass fields exist. Not shipped.

import { BaseComponentElement, bindAttribute, bindTemplateElement, customElement } from '../../../packages/ui/src/base/base-component.js';

abstract class TestBaseTextElement extends BaseComponentElement {
	@bindAttribute('text')
	accessor text = 'Default';
}

@customElement('test-base-upgrade-override')
export class TestBaseUpgradeOverride extends TestBaseTextElement {
	#writes: string[] = [];

	@bindTemplateElement('[role="status"]')
	private status: HTMLElement | null = null;

	constructor() {
		super('<p role="status"></p>', '');
	}

	override get text(): string {
		return super.text;
	}

	override set text(value: string) {
		this.#writes.push(value);
		super.text = value;
	}

	/** Every value written through the accessor, in order. */
	get writes(): string[] {
		return [...this.#writes];
	}

	protected render(): void {
		if (this.status) {
			this.status.textContent = `${this.text} after ${this.#writes.length} writes`;
		}
	}
}

abstract class TestBasePairElement extends BaseComponentElement {
	@bindAttribute('first')
	accessor first = 'Default first';

	@bindAttribute('second')
	accessor second = 'Default second';
}

/** Its `first` setter also writes `second`, which records each write. */
@customElement('test-base-upgrade-chain')
export class TestBaseUpgradeChain extends TestBasePairElement {
	#secondWrites: string[] = [];

	constructor() {
		super('', '');
	}

	override get first(): string {
		return super.first;
	}

	override set first(value: string) {
		super.first = value;
		this.second = `${value} via first`;
	}

	override get second(): string {
		return super.second;
	}

	override set second(value: string) {
		this.#secondWrites.push(value);
		super.second = value;
	}

	/** Every value written to `second` through the accessor, in order. */
	get secondWrites(): string[] {
		return [...this.#secondWrites];
	}

	protected render(): void {}
}

declare global {
	interface HTMLElementTagNameMap {
		'test-base-upgrade-override': TestBaseUpgradeOverride;
		'test-base-upgrade-chain': TestBaseUpgradeChain;
	}
}
