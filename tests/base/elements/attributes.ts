// Test-only elements for the `bindAttribute` getter and setter. Not shipped.

import { AttributeType, BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../../packages/ui/src/base/base-component.js';

@customElement('test-base-attributes')
export class TestBaseAttributes extends BaseComponentElement {
	@bindAttribute('label')
	accessor label = 'Untitled';

	@bindAttribute('note')
	accessor note!: string;

	@bindAttribute('count', { type: AttributeType.Number })
	accessor count!: number;

	@bindAttribute('size', { type: AttributeType.Number })
	accessor size = 5;

	@bindAttribute('open', { type: AttributeType.Boolean })
	accessor open = false;

	constructor() {
		super('', '');
	}

	protected render(): void {}
}

@customElement('test-base-required')
export class TestBaseRequired extends BaseComponentElement {
	@bindAttribute('name', { required: true })
	accessor name = 'Fallback';

	@bindTemplateElement('[role="status"]')
	private status: HTMLElement | null = null;

	@bindTemplateElement('button')
	private button: HTMLButtonElement | null = null;

	constructor() {
		super('<p role="status"></p><button type="button">Greet</button>', '');
	}

	protected render(): void {
		if (this.status) {
			this.status.textContent = `Hello ${this.name}`;
		}
	}

	protected onConnected(): void {
		this.button?.addEventListener('click', this.greet);
	}

	protected onDisconnected(): void {
		this.button?.removeEventListener('click', this.greet);
	}

	@bind
	private greet(): void {
		this.emitEvent('test-greeted', { name: this.name });
	}
}

// Each instance computes its own default.
let instances = 0;

@customElement('test-base-defaults')
export class TestBaseDefaults extends BaseComponentElement {
	@bindAttribute('label')
	accessor label = `Default ${++instances}`;

	@bindAttribute('rank', { type: AttributeType.Number })
	accessor rank = instances * 10;

	constructor() {
		super('', '');
	}

	protected render(): void {}
}

declare global {
	interface HTMLElementTagNameMap {
		'test-base-attributes': TestBaseAttributes;
		'test-base-required': TestBaseRequired;
		'test-base-defaults': TestBaseDefaults;
	}
}
