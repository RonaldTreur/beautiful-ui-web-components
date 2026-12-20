// Test-only elements whose overridden setters notify the host or reject a value
// while a property written before definition is replayed. Not shipped.

import { AttributeType, BaseComponentElement, bindAttribute, bindTemplateElement, customElement } from '../../../packages/ui/src/base/base-component.js';

abstract class TestBaseReplayElement extends BaseComponentElement {
	@bindAttribute('text')
	accessor text = 'Default';

	@bindTemplateElement('[role="status"]')
	private status: HTMLElement | null = null;

	/** Renders and lifecycle hooks, in order. */
	log: string[] = [];

	constructor() {
		super('<p role="status"></p>', '');
	}

	protected render(): void {
		this.log.push(this.isConnected ? 'render' : 'render while detached');
		if (this.status) {
			this.status.textContent = this.text;
		}
	}

	protected onConnected(): void {
		this.log.push(this.isConnected ? 'connect' : 'connect while detached');
	}

	protected onDisconnected(): void {
		this.log.push('disconnect');
	}
}

/** Tells its host each time its text is written, so the host can move or remove it. */
@customElement('test-base-replay-notify')
export class TestBaseReplayNotify extends TestBaseReplayElement {
	override get text(): string {
		return super.text;
	}

	override set text(value: string) {
		super.text = value;
		this.emitEvent('test-base-text-written');
	}
}

/** Rejects the text `Invalid` by throwing. */
@customElement('test-base-replay-reject')
export class TestBaseReplayReject extends TestBaseReplayElement {
	override get text(): string {
		return super.text;
	}

	override set text(value: string) {
		if (value === 'Invalid') {
			throw new Error('Rejected the text Invalid');
		}
		super.text = value;
	}
}

abstract class TestBaseToggleElement extends BaseComponentElement {
	@bindAttribute('active', { type: AttributeType.Boolean })
	accessor active = false;

	@bindTemplateElement('[role="status"]')
	private status: HTMLElement | null = null;

	/** Renders and lifecycle hooks, in order. */
	log: string[] = [];

	constructor() {
		super('<p role="status"></p>', '');
	}

	protected render(): void {
		this.log.push('render');
		if (this.status) {
			this.status.textContent = this.active ? 'Active' : 'Inactive';
		}
	}

	protected onConnected(): void {
		this.log.push('connect');
	}
}

/** Rejects activation by throwing. */
@customElement('test-base-replay-toggle')
export class TestBaseReplayToggle extends TestBaseToggleElement {
	override get active(): boolean {
		return super.active;
	}

	override set active(value: boolean) {
		if (value) {
			throw new Error('Rejected activation');
		}
		super.active = value;
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'test-base-replay-toggle': TestBaseReplayToggle;
		'test-base-replay-notify': TestBaseReplayNotify;
		'test-base-replay-reject': TestBaseReplayReject;
	}
}
