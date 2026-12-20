// A test-only element whose class is registered twice under one tag. Not shipped.

import { BaseComponentElement, customElement } from '../../../packages/ui/src/base/base-component.js';

@customElement('test-base-twice')
@customElement('test-base-twice')
export class TestBaseTwice extends BaseComponentElement {
	constructor() {
		super('<p role="status">Registered</p>', '');
	}

	protected render(): void {}
}

declare global {
	interface HTMLElementTagNameMap {
		'test-base-twice': TestBaseTwice;
	}
}
