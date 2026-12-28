// <bui-agent-screen>: a card with an image or a video of an agent's screen,
// which opens into a viewer that covers the page.
// Ported from Beautiful UI at d89776f, components/primitives/AgentScreen.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0030-agent-screen.md.

import { AttributeType, BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import { isBlank, setText } from '../../internal/text.js';
import template from './bui-agent-screen.html?raw';
import style from './bui-agent-screen.css?inline';

export type AgentScreenStreamType = 'image' | 'video';

/** Every string the element owns. */
export interface AgentScreenLabels {
	/** The text below the card, and the viewer's name. `{name}` stands for the agent's name. */
	caption: string;
	/** The card's button. */
	open: string;
	/** The button that starts a recording. */
	teach: string;
	/** The button that ends it. */
	end: string;
	/** The name of the button that closes the viewer. */
	collapse: string;
	/** Shown while `loading` is set. */
	connecting: string;
}

/** The defaults, which are upstream's. */
export const defaultAgentScreenLabels: Readonly<AgentScreenLabels> = Object.freeze({
	caption: '{name}\'s screen',
	open: 'Open',
	teach: 'Teach a task',
	end: 'End',
	collapse: 'Collapse',
	connecting: 'Connecting to agent\'s screen',
});

/** Detail of `open-changed`: whether the viewer shows now. */
export interface AgentScreenOpenChangedDetail {
	open: boolean;
}

/** Detail of `recording-changed`: whether a recording runs now. */
export interface AgentScreenRecordingChangedDetail {
	recording: boolean;
}

/** The events the element dispatches. Each bubbles, crosses shadow roots and cannot be canceled. */
export interface AgentScreenEventMap {
	'open-changed': CustomEvent<AgentScreenOpenChangedDetail>;
	'recording-changed': CustomEvent<AgentScreenRecordingChangedDetail>;
}

const labelKeys = Object.keys(defaultAgentScreenLabels);

function isLabelKey(key: string): key is keyof AgentScreenLabels {
	return labelKeys.includes(key);
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
function parseLabels(labels: unknown): AgentScreenLabels {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: AgentScreenLabels = { ...defaultAgentScreenLabels };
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

/** An address that may load, and the kind of element that loads it. */
interface Stream {
	readonly type: AgentScreenStreamType;
	readonly src: string;
}

/** Upstream's test for a video. */
const videoFile = /\.(?:mp4|webm|mov|m4v)(?:\?|$)/i;

/** The stream at `address`, or null when it is empty or has a scheme that is not allowed. */
function parseStream(address: string, type: string): Stream | null {
	if (address.trim() === '') {
		return null;
	}
	let url: URL;
	try {
		url = new URL(address, document.baseURI);
	} catch {
		return null;
	}
	const { protocol, href } = url;
	if (!['http:', 'https:', 'blob:'].includes(protocol) && !/^data:image\//i.test(href)) {
		return null;
	}
	if (type === 'image' || type === 'video') {
		return { type, src: href };
	}
	return { type: videoFile.test(href) ? 'video' : 'image', src: href };
}

/** Gives the image or the video in `screen` the stream's address, and takes it away from the other. */
function showStream(screen: HTMLElement | null, stream: Stream | null): void {
	for (const media of screen?.querySelectorAll<HTMLImageElement | HTMLVideoElement>('.media') ?? []) {
		const isVideo = media instanceof HTMLVideoElement;
		const src = stream?.type === (isVideo ? 'video' : 'image') ? stream.src : null;
		media.hidden = src === null;
		if (media.getAttribute('src') === src) {
			continue;
		}
		if (src !== null) {
			if (isVideo) {
				// A cloned template's `muted` attribute does not mute in every engine, and only a muted video starts by itself.
				media.muted = true;
			}
			media.src = src;
		} else {
			media.removeAttribute('src');
			if (isVideo) {
				// Without this the video keeps playing what it loaded.
				media.load();
			}
		}
	}
}

/** Upstream's format, such as "01:05". */
function formatTime(seconds: number): string {
	return [Math.floor(seconds / 60), seconds % 60].map((part) => String(part).padStart(2, '0')).join(':');
}

/** How many viewers are open. Two instances can be, and the page scrolls again when the last one closes. */
let openViewers = 0;

/** The inline styles that `lockScroll()` replaced: property, value and priority. */
let replacedOverflow: Array<[string, string, string]> = [];

function lockScroll(): void {
	if (openViewers === 0) {
		const { style } = document.body;
		// `overflow` reads as empty when only one longhand is set, and the longhands do when it holds a `var()`.
		replacedOverflow = ['overflow', 'overflow-x', 'overflow-y'].map((name) => [name, style.getPropertyValue(name), style.getPropertyPriority(name)]);
		style.overflow = 'hidden';
	}
	openViewers++;
}

function unlockScroll(): void {
	openViewers--;
	if (openViewers === 0) {
		document.body.style.removeProperty('overflow');
		// An empty value would remove what the one before it set.
		for (const [name, value, priority] of replacedOverflow.filter(([, value]) => value !== '')) {
			document.body.style.setProperty(name, value, priority);
		}
	}
}

/**
 * A viewer for an agent's screen. A card shows an image or a video of the
 * screen. It opens into a viewer that covers the page, with a control that
 * starts and ends a recording and a running timer.
 *
 * Host contract:
 * - `agent-name` (`agentName`): the agent's name, "Agent" when left out. It
 *   shows in the caption and in the viewer's title bar, and names the viewer.
 * - `stream-src` (`streamSrc`): the address of an image or a video. It loads
 *   when it resolves to `http:`, `https:` or `blob:`, or is an image `data:`
 *   URL. Without it, with any other address and when it fails to load, a drawn
 *   placeholder shows. An address that failed stays failed. A new one is tried.
 * - `stream-type` (`streamType`): `image` or `video`. Without it, or with
 *   another value, an address that ends in .mp4, .webm, .mov or .m4v is a video.
 * - `loading`: the screen is not connected yet. The card cannot be opened.
 * - `open`: the viewer shows. The element sets and removes it as the person
 *   opens and closes the viewer.
 * - `recording`: a recording runs. The element sets and removes it as the
 *   person starts and ends one. It records nothing: the host does, and removes
 *   the attribute when it cannot.
 * - `cursor`: draws a pointer on the card, and in place of the real one over
 *   the screen in the viewer.
 * - `setLabels(labels)` overrides labels, starting from the defaults, so a
 *   label left out reverts. It throws a TypeError for input it does not take
 *   and keeps the labels it had. It works before or after the element
 *   connects, once it is defined.
 * - `open-changed` fires with `{ open }` and `recording-changed` with
 *   `{ recording }`, once per press, after the attribute changed. A change the
 *   host makes fires nothing.
 *
 * The time counts whole seconds from the moment `recording` appears, also
 * while the viewer is closed. A detached element does not count, and counts
 * from zero when it connects again.
 *
 * The viewer is a modal `<dialog>`. Opening moves focus to its Collapse
 * button, and closing moves focus from the viewer to the card's Open button.
 * While it is open, the element sets `overflow: hidden` on `<body>`.
 *
 * Disconnecting closes the viewer and removes `open` without an event.
 *
 * `addEventListener()` knows the detail type of every event.
 */
@customElement('bui-agent-screen')
export class BuiAgentScreen extends BaseComponentElement<AgentScreenEventMap> {
	/** The agent's name. Reflects the `agent-name` attribute. */
	@bindAttribute('agent-name')
	accessor agentName = 'Agent';

	/** The address of the image or video. Reflects the `stream-src` attribute. */
	@bindAttribute('stream-src')
	accessor streamSrc = '';

	/** What the address holds. Reflects the `stream-type` attribute, and is empty without one. */
	@bindAttribute<AgentScreenStreamType | ''>('stream-type')
	accessor streamType: AgentScreenStreamType | '' = '';

	/** Whether the screen is still connecting. Reflects the `loading` attribute. */
	@bindAttribute('loading', { type: AttributeType.Boolean })
	accessor loading = false;

	/** Whether the viewer shows. Reflects the `open` attribute. */
	@bindAttribute('open', { type: AttributeType.Boolean })
	accessor open = false;

	/** Whether a recording runs. Reflects the `recording` attribute. */
	@bindAttribute('recording', { type: AttributeType.Boolean })
	accessor recording = false;

	/** Whether a pointer is drawn. Reflects the `cursor` attribute, which the stylesheet reads. */
	@bindAttribute('cursor', { type: AttributeType.Boolean })
	accessor cursor = false;

	@bindTemplateElement('.card')
	private card: HTMLElement | null = null;

	@bindTemplateElement('.screen')
	private screen: HTMLElement | null = null;

	@bindTemplateElement('.open')
	private openButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.dialog')
	private dialog: HTMLDialogElement | null = null;

	@bindTemplateElement('.backdrop')
	private backdrop: HTMLElement | null = null;

	@bindTemplateElement('.badge')
	private badge: HTMLElement | null = null;

	@bindTemplateElement('.time')
	private time: HTMLElement | null = null;

	@bindTemplateElement('.teach')
	private teachButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.end')
	private endButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.collapse')
	private collapseButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.stage')
	private stage: HTMLElement | null = null;

	@bindTemplateElement('.box')
	private box: HTMLElement | null = null;

	@bindTemplateElement('.stage .pointer')
	private pointer: HTMLElement | null = null;

	private labels: Readonly<AgentScreenLabels> = defaultAgentScreenLabels;

	/** The last stream that failed to load. */
	private failed: Stream | null = null;

	/** Whether the dialog is open. */
	private viewing = false;

	/** The clock's time when the recording started. Null without one, and while detached. */
	private startedAt: number | null = null;

	private timer: number | undefined;

	constructor() {
		super(template, style);
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<AgentScreenLabels>): void {
		this.labels = parseLabels(labels);
		this.updateTexts();
	}

	/** Runs on connection and whenever an attribute changes while connected. */
	protected render(): void {
		this.drawPlaceholders();
		this.updateTexts();
		this.updateScreens();
		this.updateRecording();
		this.updateViewer();
	}

	protected onConnected(): void {
		this.contentRoot.addEventListener('keydown', this.onKeyDown);
		// `error` does not bubble.
		this.contentRoot.addEventListener('error', this.onMediaError, true);
		this.card?.addEventListener('click', this.onCardClick);
		this.dialog?.addEventListener('cancel', this.closeViewer);
		this.backdrop?.addEventListener('click', this.closeViewer);
		this.collapseButton?.addEventListener('click', this.closeViewer);
		this.teachButton?.addEventListener('click', this.onTeachClick);
		this.endButton?.addEventListener('click', this.onEndClick);
		this.stage?.addEventListener('mousemove', this.onMouseMove);
		this.stage?.addEventListener('mouseleave', this.onMouseLeave);
	}

	protected onDisconnected(): void {
		this.contentRoot.removeEventListener('keydown', this.onKeyDown);
		this.contentRoot.removeEventListener('error', this.onMediaError, true);
		this.card?.removeEventListener('click', this.onCardClick);
		this.dialog?.removeEventListener('cancel', this.closeViewer);
		this.backdrop?.removeEventListener('click', this.closeViewer);
		this.collapseButton?.removeEventListener('click', this.closeViewer);
		this.teachButton?.removeEventListener('click', this.onTeachClick);
		this.endButton?.removeEventListener('click', this.onEndClick);
		this.stage?.removeEventListener('mousemove', this.onMouseMove);
		this.stage?.removeEventListener('mouseleave', this.onMouseLeave);
		this.open = false;
		this.updateViewer();
		this.onMouseLeave();
		showStream(this.screen, null);
		showStream(this.stage, null);
		window.clearTimeout(this.timer);
		this.startedAt = null;
	}

	// Updates

	/** Gives the card and the viewer their copy of the drawn window, on the first render. */
	private drawPlaceholders(): void {
		const source = this.contentRoot.querySelector<HTMLTemplateElement>('.placeholder-template');
		for (const placeholder of this.contentRoot.querySelectorAll('.placeholder:empty')) {
			placeholder.append(source?.content.cloneNode(true) ?? '');
		}
	}

	private updateTexts(): void {
		const { agentName, labels } = this;
		const caption = labels.caption.replaceAll('{name}', () => agentName);
		const texts: Array<[string, string]> = [
			['.caption', caption],
			['.name', agentName],
			['.open-label', labels.open],
			['.teach-label', labels.teach],
			['.end-label', labels.end],
			['.connecting-label', labels.connecting],
		];
		for (const [selector, text] of texts) {
			this.contentRoot.querySelectorAll(selector).forEach((node) => setText(node, text));
		}
		this.dialog?.setAttribute('aria-label', caption);
		this.collapseButton?.setAttribute('aria-label', labels.collapse);
	}

	/** Shows the stream, the placeholder or the connecting state, on the card and in the viewer. A closed viewer loads nothing. */
	private updateScreens(): void {
		const { loading, failed } = this;
		const wanted = loading ? null : parseStream(this.streamSrc, this.streamType);
		const stream = wanted?.src === failed?.src && wanted?.type === failed?.type ? null : wanted;
		showStream(this.screen, stream);
		showStream(this.stage, this.open ? stream : null);
		if (this.screen && this.box) {
			this.screen.hidden = loading;
			this.box.hidden = stream !== null;
		}
		for (const placeholder of this.contentRoot.querySelectorAll<HTMLElement>('.placeholder')) {
			placeholder.hidden = loading || stream !== null;
		}
		for (const connecting of this.contentRoot.querySelectorAll<HTMLElement>('.connecting')) {
			connecting.hidden = !loading;
		}
	}

	/** Starts or stops the count, and shows the badge and the control that go with it. */
	private updateRecording(): void {
		const { recording } = this;
		if (recording !== (this.startedAt !== null)) {
			window.clearTimeout(this.timer);
			this.startedAt = recording ? performance.now() : null;
			this.updateTime();
		}
		const [next, last] = recording ? [this.endButton, this.teachButton] : [this.teachButton, this.endButton];
		if (!this.badge || !next || !last) {
			return;
		}
		this.badge.hidden = !recording;
		next.hidden = false;
		if (this.contentRoot.activeElement === last) {
			next.focus();
		}
		last.hidden = true;
	}

	/** Shows the time since the recording started, and runs again at the next whole second. The clock decides, not the number of runs. */
	@bind
	private updateTime(): void {
		if (this.startedAt === null || !this.time) {
			return;
		}
		const elapsed = performance.now() - this.startedAt;
		const seconds = Math.floor(elapsed / 1000);
		setText(this.time, formatTime(seconds));
		this.timer = window.setTimeout(this.updateTime, Math.ceil((seconds + 1) * 1000 - elapsed));
	}

	/** Opens or closes the dialog, with the page's scrolling and the focus. */
	private updateViewer(): void {
		const { open, dialog } = this;
		if (!dialog || open === this.viewing) {
			return;
		}
		this.viewing = open;
		if (open) {
			lockScroll();
			dialog.showModal();
			this.collapseButton?.focus();
			return;
		}
		const hadFocus = dialog.contains(this.contentRoot.activeElement);
		// This gives focus back to what had it before the viewer opened, which a host can have opened from anywhere.
		dialog.close();
		unlockScroll();
		if (hadFocus) {
			// Does nothing while `loading` hides the button.
			this.openButton?.focus();
		}
	}

	// Interaction

	/**
	 * A held Enter presses once. It would press the control that focus moved to
	 * as well. Tab goes between the viewer's two controls: the browser would
	 * also move focus to its own.
	 */
	@bind
	private onKeyDown(event: Event): void {
		if (!(event instanceof KeyboardEvent)) {
			return;
		}
		if (event.repeat && event.key === 'Enter') {
			event.preventDefault();
		}
		const { activeElement } = this.contentRoot;
		if (event.key !== 'Tab' || !this.dialog?.contains(activeElement)) {
			return;
		}
		event.preventDefault();
		const other = this.recording ? this.endButton : this.teachButton;
		// After a press on what is no control, neither has focus.
		const fromCollapse = activeElement === this.collapseButton || (activeElement !== other && !event.shiftKey);
		(fromCollapse ? other : this.collapseButton)?.focus();
	}

	/** A press on the card, or on its Open button. */
	@bind
	private onCardClick(): void {
		if (!this.loading) {
			this.open = true;
			this.emitEvent('open-changed', { open: true });
		}
	}

	/** Collapse, a press on the backdrop, or the browser's own request to close the dialog, such as Escape. */
	@bind
	private closeViewer(): void {
		this.open = false;
		this.emitEvent('open-changed', { open: false });
	}

	@bind
	private onTeachClick(): void {
		this.recording = true;
		// WebKit gives a pressed button no focus, so there is none to move on.
		this.endButton?.focus();
		this.emitEvent('recording-changed', { recording: true });
	}

	@bind
	private onEndClick(): void {
		this.recording = false;
		this.teachButton?.focus();
		this.emitEvent('recording-changed', { recording: false });
	}

	/** Puts the drawn pointer where the mouse is. */
	@bind
	private onMouseMove(event: MouseEvent): void {
		if (this.stage && this.pointer) {
			const { left, top } = this.stage.getBoundingClientRect();
			this.pointer.style.left = `${event.clientX - left}px`;
			this.pointer.style.top = `${event.clientY - top}px`;
			this.pointer.hidden = false;
		}
	}

	@bind
	private onMouseLeave(): void {
		if (this.pointer) {
			this.pointer.hidden = true;
		}
	}

	/** An address that fails in one place fails in the other, so both show the placeholder. */
	@bind
	private onMediaError(event: Event): void {
		const stream = parseStream(this.streamSrc, this.streamType);
		// The error of an address that was replaced in the meantime can still arrive.
		if (event.target instanceof Element && event.target.getAttribute('src') === stream?.src) {
			this.failed = stream;
			this.updateScreens();
		}
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-agent-screen': BuiAgentScreen;
	}
}
