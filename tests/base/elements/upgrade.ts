// A test-only element that a page creates and writes to before this module
// loads. Not shipped.

import { AttributeType, BaseComponentElement, bindAttribute, bindTemplateElement, customElement } from '../../../packages/ui/src/base/base-component.js';

@customElement('test-base-upgrade')
export class TestBaseUpgrade extends BaseComponentElement {
	@bindAttribute('label')
	accessor label = 'Default';

	@bindAttribute('count', { type: AttributeType.Number })
	accessor count = 7;

	@bindTemplateElement('[role="status"]')
	private status: HTMLElement | null = null;

	constructor() {
		super('<p role="status"></p>', '');
	}

	protected render(): void {
		if (this.status) {
			this.status.textContent = `${this.label} ${this.count}`;
		}
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'test-base-upgrade': TestBaseUpgrade;
	}
}
