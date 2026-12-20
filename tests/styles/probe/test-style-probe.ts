// A test-only element whose stylesheet imports the shared foundation and reads
// design tokens with their point-of-use defaults. Built with the package's own
// Vite settings by the Playwright global setup. Not shipped.

import { BaseComponentElement, customElement } from '../../../packages/ui/src/base/base-component.js';
import template from './test-style-probe.html?raw';
import style from './test-style-probe.css?inline';

@customElement('test-style-probe')
export class TestStyleProbe extends BaseComponentElement {
	constructor() {
		super(template, style);
	}

	protected render(): void {
		// Static markup only.
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'test-style-probe': TestStyleProbe;
	}
}
