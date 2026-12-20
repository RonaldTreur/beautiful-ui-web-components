// A test-only element. A test loads this module twice from different URLs, so a
// second, different class asks for the same tag, as a second copy of the
// package would. Not shipped.

import { BaseComponentElement, customElement } from '../../../packages/ui/src/base/base-component.js';

@customElement('test-base-conflict')
export class TestBaseConflict extends BaseComponentElement {
	constructor() {
		super('<p role="status">Registered</p>', '');
	}

	protected render(): void {}
}

declare global {
	interface HTMLElementTagNameMap {
		'test-base-conflict': TestBaseConflict;
	}
}
