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
 * element once, guarded by a flag set at the end of that render.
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
		if (!this.status) {
			this.label = this.label.trim();
			const status = document.createElement('p');
			status.setAttribute('role', 'status');
			this.contentRoot.append(status);
			this.status = status;
		}
		this.status.textContent = this.label;
	}
}

/** Changes a bound attribute on every render, so rendering never settles. */
@customElement('test-base-runaway')
export class TestBaseRunaway extends BaseComponentElement {
	@bindAttribute('count', { type: AttributeType.Number })
	accessor count = 0;

	constructor() {
		super('', '');
	}

	protected render(): void {
		this.count = this.count + 1;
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

/**
 * Tells its host when its first render starts, so the host can move it while
 * that render is still running. Counts render depth and lifecycle hooks.
 */
@customElement('test-base-move')
export class TestBaseMove extends BaseComponentElement {
	@bindTemplateElement('[role="status"]')
	private status: HTMLElement | null = null;

	private depth = 0;

	maxDepth = 0;

	renders = 0;

	connects = 0;

	disconnects = 0;

	constructor() {
		super('<p role="status"></p>', '');
	}

	protected render(): void {
		this.depth++;
		this.maxDepth = Math.max(this.maxDepth, this.depth);
		this.renders++;
		if (this.renders === 1) {
			this.emitEvent('test-base-first-render');
		}
		if (this.status) {
			this.status.textContent = `Rendered in ${this.parentElement?.getAttribute('aria-label')}`;
		}
		this.depth--;
	}

	protected onConnected(): void {
		this.connects++;
	}

	protected onDisconnected(): void {
		this.disconnects++;
	}
}

/**
 * During its first render it starts listening to the window, normalizes its
 * bound label, which asks for another render, and tells its host, which may
 * remove it. Stops listening on disconnect.
 */
@customElement('test-base-remove-during-render')
export class TestBaseRemoveDuringRender extends BaseComponentElement {
	@bindAttribute('label')
	accessor label = ' Untrimmed ';

	/** Renders and lifecycle hooks, in order. */
	log: string[] = [];

	/** How often the window listener ran. */
	pings = 0;

	constructor() {
		super('', '');
	}

	protected render(): void {
		this.log.push(this.isConnected ? 'render' : 'render while detached');
		window.addEventListener('test-base-ping', this.ping);
		if (this.label !== this.label.trim()) {
			this.label = this.label.trim();
			this.emitEvent('test-base-normalized');
		}
	}

	protected onConnected(): void {
		this.log.push('connect');
	}

	protected onDisconnected(): void {
		this.log.push('disconnect');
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

/**
 * Reads a required attribute while rendering. When it is missing, it tells its
 * host before rethrowing, so the host can move it and supply the attribute.
 */
@customElement('test-base-move-and-correct')
export class TestBaseMoveAndCorrect extends BaseComponentElement {
	@bindAttribute('name', { required: true })
	accessor name = '';

	@bindTemplateElement('[role="status"]')
	private status: HTMLElement | null = null;

	/** Renders and lifecycle hooks, in order. */
	log: string[] = [];

	constructor() {
		super('<p role="status"></p>', '');
	}

	protected render(): void {
		this.log.push('render');
		try {
			if (this.status) {
				this.status.textContent = this.name;
			}
		} catch (error) {
			this.emitEvent('test-base-missing-name');
			throw error;
		}
	}

	protected onConnected(): void {
		this.log.push('connect');
	}

	protected onDisconnected(): void {
		this.log.push('disconnect');
	}
}

/** Removes its first child when it connects, before that child's own connection callback runs. */
@customElement('test-base-removing-parent')
export class TestBaseRemovingParent extends BaseComponentElement {
	constructor() {
		super('<slot></slot>', '');
	}

	protected render(): void {}

	protected onConnected(): void {
		this.firstElementChild?.remove();
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'test-base-normalize-always': TestBaseNormalizeAlways;
		'test-base-move-and-correct': TestBaseMoveAndCorrect;
		'test-base-removing-parent': TestBaseRemovingParent;
		'test-base-remove-during-render': TestBaseRemoveDuringRender;
		'test-base-render-failure': TestBaseRenderFailure;
		'test-base-move': TestBaseMove;
		'test-base-lifecycle': TestBaseLifecycle;
		'test-base-connect-write': TestBaseConnectWrite;
		'test-base-normalize': TestBaseNormalize;
		'test-base-runaway': TestBaseRunaway;
	}
}
