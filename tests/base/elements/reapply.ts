// A test-only element whose overridden setter rejects a value that a page
// assigned before this module loaded. Not shipped.

import { BaseComponentElement, bindAttribute, bindTemplateElement, customElement } from '../../../packages/ui/src/base/base-component.js';

abstract class TestBaseReapplyElement extends BaseComponentElement {
	@bindAttribute('text')
	accessor text = 'Default';

	@bindAttribute('tone')
	accessor tone = 'Plain';
}

/** Rejects the text `Invalid` by throwing. */
@customElement('test-base-reapply-reject')
export class TestBaseReapplyReject extends TestBaseReapplyElement {
	@bindTemplateElement('[role="status"]')
	private status: HTMLElement | null = null;

	/** Renders and lifecycle hooks, in order. */
	log: string[] = [];

	constructor() {
		super('<p role="status"></p>', '');
	}

	override get text(): string {
		return super.text;
	}

	override set text(value: string) {
		if (value === 'Invalid') {
			throw new Error('Rejected the text Invalid');
		}
		super.text = value;
	}

	protected render(): void {
		this.log.push('render');
		if (this.status) {
			this.status.textContent = `${this.text} ${this.tone}`;
		}
	}

	protected onConnected(): void {
		this.log.push('connect');
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'test-base-reapply-reject': TestBaseReapplyReject;
	}
}
