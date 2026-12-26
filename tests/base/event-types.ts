import { BaseComponentElement } from '../../packages/ui/src/base/base-component.js';

interface SampleEvents {
	selected: CustomEvent<{ index: number }>;
	cleared: CustomEvent<null>;
}

export class TypedElement extends BaseComponentElement<SampleEvents> {
	protected render(): void {
		this.addEventListener('selected', event => event.detail.index.toFixed());
		this.removeEventListener('selected', event => event.detail.index.toFixed());
		this.emitEvent('selected', { index: 1 });
		this.emitEvent('cleared', null);
		// @ts-expect-error The selected index must be numeric.
		this.emitEvent('selected', { index: '1' });
		// @ts-expect-error A different event's detail is invalid.
		this.emitEvent('selected', null);
		// @ts-expect-error A mapped event requires its detail.
		this.emitEvent('selected');
		// @ts-expect-error Only names in SampleEvents can be emitted.
		this.emitEvent('unknown', null);
	}
}

export class UnmappedElement extends BaseComponentElement {
	protected render(): void {
		this.emitEvent('ready');
		this.emitEvent('message', { text: 'Example' });
		this.addEventListener('keydown', event => event.key);
	}
}

// A component with an event map still passes for the plain base class.
export function mount(element: BaseComponentElement): BaseComponentElement {
	return element;
}
declare const typed: TypedElement;
declare const unmapped: UnmappedElement;
mount(typed);
export const elements: BaseComponentElement[] = [typed, unmapped];

// A subclass can still override a listener method and call the inherited one.
export class CountingElement extends TypedElement {
	listeners = 0;

	override addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void {
		this.listeners++;
		super.addEventListener(type, listener, options);
	}
}
