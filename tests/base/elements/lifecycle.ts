// Test-only elements for connection, detachment and reattachment. Not shipped.

import { AttributeType, BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../../packages/ui/src/base/base-component.js';

const template = '<p role="status"></p><button type="button">Activate</button>';

@customElement('test-base-lifecycle')
export class TestBaseLifecycle extends BaseComponentElement {
	@bindAttribute('label')
	accessor label = 'Empty';

	@bindTemplateElement('[role="status"]')
	private status: HTMLElement | null = null;

	@bindTemplateElement('button')
	private button: HTMLButtonElement | null = null;

	/** How often `render()` ran. Lets a test see work done while detached. */
	renderCount = 0;

	constructor() {
		super(template, '');
	}

	protected render(): void {
		this.renderCount++;
		if (this.status) {
			this.status.textContent = this.label;
		}
	}

	protected onConnected(): void {
		this.button?.addEventListener('click', this.activate);
	}

	protected onDisconnected(): void {
		this.button?.removeEventListener('click', this.activate);
	}

	@bind
	private activate(): void {
		this.emitEvent('test-activated', { label: this.label });
	}
}

/** Writes a bound attribute from `onConnected()`. */
@customElement('test-base-connect-write')
export class TestBaseConnectWrite extends BaseComponentElement {
	@bindAttribute('state')
	accessor state = 'idle';

	@bindTemplateElement('[role="status"]')
	private status: HTMLElement | null = null;

	constructor() {
		super('<p role="status"></p>', '');
	}

	protected render(): void {
		if (this.status) {
			this.status.textContent = `State ${this.state}`;
		}
	}

	protected onConnected(): void {
		this.state = 'connected';
	}
}

/**
 * Normalizes its bound label during its first render and builds its status
 * element once, guarded by a flag set at the end of that render. Each render
 * shows the label as it read it, before normalizing.
 */
@customElement('test-base-normalize')
export class TestBaseNormalize extends BaseComponentElement {
	@bindAttribute('label')
	accessor label = ' Fallback ';

	private status: HTMLElement | null = null;

	constructor() {
		super('', '');
	}

	protected render(): void {
		const label = this.label;
		if (!this.status) {
			this.label = label.trim();
			const status = document.createElement('p');
			status.setAttribute('role', 'status');
			this.contentRoot.append(status);
			this.status = status;
		}
		this.status.textContent = label;
	}
}

/**
 * Raises its bound count by one on each render until it reaches its limit, so
 * one update takes the limit plus one renders.
 */
@customElement('test-base-count-up')
export class TestBaseCountUp extends BaseComponentElement {
	@bindAttribute('count', { type: AttributeType.Number })
	accessor count = 0;

	@bindAttribute('limit', { type: AttributeType.Number })
	accessor limit = 0;

	/** How often `render()` ran. */
	renderCount = 0;

	constructor() {
		super('', '');
	}

	protected render(): void {
		this.renderCount++;
		if (this.count < this.limit) {
			this.count = this.count + 1;
		}
	}
}

/**
 * Changes its bound state during its first render, then throws from the render
 * that change asks for. Logs renders and setup in order.
 */
@customElement('test-base-follow-up-failure')
export class TestBaseFollowUpFailure extends BaseComponentElement {
	@bindAttribute('state')
	accessor state = 'idle';

	/** Renders and setup, in order. */
	log: string[] = [];

	constructor() {
		super('', '');
	}

	protected render(): void {
		this.log.push(`render ${this.state}`);
		if (this.state === 'idle') {
			this.state = 'follow-up';
		} else {
			throw new Error('The follow-up render failed');
		}
	}

	protected onConnected(): void {
		this.log.push('setup');
	}
}

/**
 * Changes its bound state during its first render, then throws from
 * `onConnected()`. Set `setupState` to also write the state there first and
 * record what the status shows right after that write.
 */
@customElement('test-base-setup-failure')
export class TestBaseSetupFailure extends BaseComponentElement {
	@bindAttribute('state')
	accessor state = 'idle';

	@bindTemplateElement('[role="status"]')
	private status: HTMLElement | null = null;

	/** A state that `onConnected()` writes before it throws. */
	setupState = '';

	/** The rendered status right after `onConnected()` wrote `setupState`. */
	statusAfterSetupWrite: string | null = null;

	constructor() {
		super('<p role="status"></p>', '');
	}

	protected render(): void {
		if (this.status) {
			this.status.textContent = `State ${this.state}`;
		}
		if (this.state === 'idle') {
			this.state = 'ready';
		}
	}

	protected onConnected(): void {
		if (this.setupState) {
			this.state = this.setupState;
			this.statusAfterSetupWrite = this.status?.textContent ?? null;
		}
		throw new Error('The setup failed');
	}
}

/**
 * Starts listening to the window while it renders, then reads a required
 * attribute, which throws when it is missing. Stops listening on disconnect.
 */
@customElement('test-base-render-failure')
export class TestBaseRenderFailure extends BaseComponentElement {
	@bindAttribute('name', { required: true })
	accessor name = '';

	/** How often the window listener ran. */
	pings = 0;

	constructor() {
		super('', '');
	}

	protected render(): void {
		window.addEventListener('test-base-ping', this.ping);
		this.contentRoot.textContent = this.name;
	}

	protected onDisconnected(): void {
		window.removeEventListener('test-base-ping', this.ping);
	}

	@bind
	private ping(): void {
		this.pings++;
	}
}

/** Writes its trimmed label back on every render, changed or not. */
@customElement('test-base-normalize-always')
export class TestBaseNormalizeAlways extends BaseComponentElement {
	@bindAttribute('label')
	accessor label = ' Fallback ';

	@bindTemplateElement('[role="status"]')
	private status: HTMLElement | null = null;

	constructor() {
		super('<p role="status"></p>', '');
	}

	protected render(): void {
		this.label = this.label.trim();
		if (this.status) {
			this.status.textContent = this.label;
		}
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'test-base-normalize-always': TestBaseNormalizeAlways;
		'test-base-render-failure': TestBaseRenderFailure;
		'test-base-lifecycle': TestBaseLifecycle;
		'test-base-connect-write': TestBaseConnectWrite;
		'test-base-normalize': TestBaseNormalize;
		'test-base-count-up': TestBaseCountUp;
		'test-base-follow-up-failure': TestBaseFollowUpFailure;
		'test-base-setup-failure': TestBaseSetupFailure;
	}
}
