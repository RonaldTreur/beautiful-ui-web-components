// A throwaway element that uses every decorator of the vendored base class,
// built with the package's own Vite settings. It proves the build compiles
// standard decorators, `accessor`, `?raw` HTML and `?inline` CSS. Not shipped.

import {
	AttributeType,
	BaseComponentElement,
	bind,
	bindAttribute,
	bindTemplateElement,
	customElement,
} from '../../../packages/ui/src/base/base-component.js';
import template from './test-build-probe.html?raw';
import style from './test-build-probe.css?inline';

@customElement('test-build-probe')
export class TestBuildProbe extends BaseComponentElement {
	@bindAttribute('count', { type: AttributeType.Number })
	accessor count = 0;

	@bindTemplateElement('.count')
	private countElement: HTMLElement | null = null;

	@bindTemplateElement('button')
	private button: HTMLButtonElement | null = null;

	constructor() {
		super(template, style);
	}

	protected render(): void {
		if (this.countElement) {
			this.countElement.textContent = `Count ${this.count}`;
		}
	}

	protected onConnected(): void {
		this.button?.addEventListener('click', this.increment);
	}

	protected onDisconnected(): void {
		this.button?.removeEventListener('click', this.increment);
	}

	@bind
	private increment(): void {
		this.count = this.count + 1;
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'test-build-probe': TestBuildProbe;
	}
}
