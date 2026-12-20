// Test-only elements: a subclass binds an inherited accessor to a different
// attribute. Not shipped.

import { BaseComponentElement, bindAttribute, customElement } from '../../../packages/ui/src/base/base-component.js';

@customElement('test-base-rebind-parent')
export class TestBaseRebindParent extends BaseComponentElement {
	@bindAttribute('parent-label')
	accessor label = 'Parent default';

	constructor() {
		super('', '');
	}

	protected render(): void {}
}

@customElement('test-base-rebind-child')
export class TestBaseRebindChild extends TestBaseRebindParent {
	@bindAttribute('child-label')
	accessor label = 'Child default';
}

declare global {
	interface HTMLElementTagNameMap {
		'test-base-rebind-parent': TestBaseRebindParent;
		'test-base-rebind-child': TestBaseRebindChild;
	}
}
