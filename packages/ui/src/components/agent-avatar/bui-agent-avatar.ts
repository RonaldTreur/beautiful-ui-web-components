// <bui-agent-avatar>: a glass marble grown from an agent's name, with colored
// balls that swirl inside it, and three states.
// Ported from Beautiful UI at d89776f, components/primitives/AgentAvatar.tsx,
// the exported AgentFace. MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0035-agent-avatar.md.

import { AttributeType, BaseComponentElement, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import { isBlank } from '../../internal/text.js';
import { type Marble, growMarble, seedText } from './marble.js';
import { Sketch, marbleRenderer } from './renderer.js';
import template from './bui-agent-avatar.html?raw';
import style from './bui-agent-avatar.css?inline';

/** `idle` swirls slowly, `working` swirls fast, and `waiting` hops and shows the badge. */
export type AgentAvatarState = 'idle' | 'working' | 'waiting';

/** The accessible name in each state. `{name}` stands for the agent's name. */
export interface AgentAvatarLabels extends Record<AgentAvatarState, string> {
	/** Stands for a name that shows nothing. */
	blankName: string;
}

export const defaultAgentAvatarLabels: Readonly<AgentAvatarLabels> = Object.freeze({
	idle: '{name}\'s avatar',
	working: '{name}\'s avatar, working',
	waiting: '{name}\'s avatar, waiting for you',
	blankName: 'Agent',
});

const states: readonly AgentAvatarState[] = ['idle', 'working', 'waiting'];

const defaultSize = 44;

const labelKeys = Object.keys(defaultAgentAvatarLabels);

function isLabelKey(key: string): key is keyof AgentAvatarLabels {
	return labelKeys.includes(key);
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
function parseLabels(labels: unknown): AgentAvatarLabels {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: AgentAvatarLabels = { ...defaultAgentAvatarLabels };
	for (const [key, value] of Object.entries(labels) as Array<[string, unknown]>) {
		if (!isLabelKey(key)) {
			throw new TypeError(`setLabels() does not know the label "${key}". Known labels: ${labelKeys.join(', ')}.`);
		}
		if (typeof value !== 'string' || isBlank(value)) {
			throw new TypeError(`setLabels() expects "${key}" to be a string with visible text.`);
		}
		parsed[key] = value;
	}
	return parsed;
}

/** CSS pixels at the default root font size, in `rem`. */
function rem(pixels: number): string {
	return `${pixels / 16}rem`;
}

/**
 * The avatar of an agent: a glass marble whose flavor and balls come from the
 * agent's name. It is an image, named after the agent and its state. It has no
 * controls and takes no focus.
 *
 * Host contract:
 * - The `name` attribute and property: the agent's name. The same name and salt
 *   give the same marble. A name that shows nothing gets the marble of "agent".
 * - The `salt` attribute and property: a whole number from 0, which gives the
 *   same name another marble. Any other input counts as 0, the default.
 * - The `size` attribute and property: the diameter in CSS pixels at the default
 *   root font size. The element is laid out in `rem`. Any input that is not a
 *   positive finite number counts as 44, the default.
 * - The `state` attribute and property: `idle`, `working` or `waiting`. Left
 *   out, or any other value, it is `idle`.
 * - `setLabels(labels)` overrides the accessible names, starting from the
 *   defaults, so a label left out reverts. It throws a TypeError for input of
 *   the wrong shape, and for a label that shows no text, and keeps the state it
 *   had. It works before or after the element connects, once it is defined.
 * - No events and no slots.
 *
 * A host that shows the name and the state as text beside the avatar sets
 * `aria-hidden="true"` on the element.
 *
 * All avatars on a page share one WebGL context, which goes when the last of
 * them leaves the document. An avatar is drawn only while its box is in view.
 * One hidden with `visibility: hidden` or `opacity: 0` keeps its box, so it is
 * still drawn. The `hidden` attribute and `display: none` stop the drawing.
 * Without WebGL it shows a gradient in the marble's colors instead.
 *
 * Reduced motion: the marble neither swirls nor hops. The badge still shows.
 */
@customElement('bui-agent-avatar')
export class BuiAgentAvatar extends BaseComponentElement {
	/** The agent's name. Reflects the `name` attribute. */
	@bindAttribute('name')
	accessor name = '';

	/** Gives the same name another marble. Reflects the `salt` attribute. */
	@bindAttribute('salt', { type: AttributeType.Number })
	accessor salt = 0;

	/** The diameter. Reflects the `size` attribute. */
	@bindAttribute('size', { type: AttributeType.Number })
	accessor size = defaultSize;

	/** What the agent does. Reflects the `state` attribute. */
	@bindAttribute<AgentAvatarState>('state')
	accessor state: AgentAvatarState = 'idle';

	@bindTemplateElement('.avatar')
	private avatar: HTMLElement | null = null;

	@bindTemplateElement('.drawing')
	private drawing: HTMLCanvasElement | null = null;

	private labels: Readonly<AgentAvatarLabels> = defaultAgentAvatarLabels;

	/** What the marble in the DOM was made from. Null before the first render. */
	private shown: { text: string; size: number } | null = null;

	/** Null without a 2D context, which leaves the gradient. */
	private sketch: Sketch | null = null;

	private viewObserver: IntersectionObserver | null = null;

	constructor() {
		super(template, style);
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<AgentAvatarLabels>): void {
		this.labels = parseLabels(labels);
		this.updateLabel();
	}

	/** Runs on connection and whenever an attribute changes while connected. */
	protected render(): void {
		this.updateMarble();
		this.updateState();
		this.updateLabel();
	}

	protected onConnected(): void {
		const { sketch } = this;
		if (!sketch) {
			return;
		}
		this.viewObserver = new IntersectionObserver((entries) => {
			sketch.visible = entries.at(-1)?.isIntersecting ?? false;
			marbleRenderer.update();
		});
		this.viewObserver.observe(this);
		marbleRenderer.add(sketch);
	}

	protected onDisconnected(): void {
		this.viewObserver?.disconnect();
		this.viewObserver = null;
		if (this.sketch) {
			this.sketch.visible = false;
			marbleRenderer.remove(this.sketch);
		}
	}

	// Updates

	/** The state shown: `idle` for a value that is none of the three. */
	private get shownState(): AgentAvatarState {
		const state = this.state;
		return states.includes(state) ? state : 'idle';
	}

	/** An attribute as a number, all of it. The bound accessors read "12px" as 12. */
	private numberFrom(attribute: string): number {
		return Number(this.getAttribute(attribute) ?? NaN);
	}

	private updateMarble(): void {
		const salt = this.numberFrom('salt');
		const text = seedText(this.name, Number.isInteger(salt) && salt >= 0 ? salt : 0);
		const givenSize = this.numberFrom('size');
		const size = Number.isFinite(givenSize) && givenSize > 0 ? givenSize : defaultSize;
		if (this.shown?.text === text && this.shown.size === size) {
			return;
		}
		this.shown = { text, size };
		const marble = growMarble(text);
		this.updateLengths(size);
		this.updateColors(marble);
		this.updateDrawing(marble, size);
	}

	/** Upstream's arithmetic. */
	private updateLengths(size: number): void {
		this.avatar?.style.setProperty('--size', rem(size));
		this.avatar?.style.setProperty('--shadow-blur', rem(size * 0.02));
		this.avatar?.style.setProperty('--badge', rem(Math.max(6, Math.min(12, Math.round(size * 0.16)))));
		this.avatar?.style.setProperty('--badge-ring', rem(size < 28 ? 1.5 : 2));
	}

	/** The colors of the gradient and the shadow, from the flavor. */
	private updateColors({ flavor }: Marble): void {
		const { hue, chroma, balls: [ballHue], ballLightness, ballChroma, glassLightness } = flavor;
		this.avatar?.style.setProperty('--shadow-color', `oklch(${Math.min(0.7, ballLightness)} ${ballChroma} ${ballHue} / 0.4)`);
		this.avatar?.style.setProperty('--glass-color', `oklch(${Math.min(0.99, glassLightness + 0.04)} ${chroma * 0.3} ${hue})`);
		this.avatar?.style.setProperty('--ball-color', `oklch(${ballLightness} ${ballChroma} ${ballHue})`);
	}

	private updateDrawing(marble: Marble, size: number): void {
		if (!this.sketch) {
			const context = this.drawing?.getContext('2d');
			this.sketch = context ? new Sketch(context, marble) : null;
		}
		const density = Math.min(2, window.devicePixelRatio || 1);
		this.sketch?.show(marble, Math.max(1, Math.round(size * density)));
		marbleRenderer.update();
	}

	private updateState(): void {
		const state = this.shownState;
		if (this.avatar) {
			this.avatar.dataset.state = state;
		}
		if (this.sketch) {
			this.sketch.working = state === 'working';
		}
	}

	private updateLabel(): void {
		const { name, labels } = this;
		const shownName = isBlank(name) ? labels.blankName : name;
		this.avatar?.setAttribute('aria-label', labels[this.shownState].replaceAll('{name}', () => shownName));
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-agent-avatar': BuiAgentAvatar;
	}
}
