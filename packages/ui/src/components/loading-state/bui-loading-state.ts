// <bui-loading-state>: a small pixel-grid loader for long-running work, with a
// shimmering label and an elapsed timer, in four variants.
// Ported from Beautiful UI at d89776f, components/primitives/LoadingState.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0012-loading-state.md.

import { BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import { isBlank, setText } from '../../internal/text.js';
import template from './bui-loading-state.html?raw';
import style from './bui-loading-state.css?inline';

/** What the loader shows: one of three grid patterns, or the drive pattern with a video below it. */
export type LoadingVariant = 'drive' | 'dots' | 'orbit' | 'surfer';

/** Every visible string the element owns. The label beside the grid is the `label` attribute. */
export interface LoadingStateLabels {
	/** Shown in place of the `surfer` variant's video when there is none, or when it fails to load. */
	videoUnavailable: string;
}

/** The defaults. `videoUnavailable` is upstream's. */
export const defaultLoadingStateLabels: Readonly<LoadingStateLabels> = Object.freeze({
	videoUnavailable: 'Video unavailable',
});

const variants: readonly LoadingVariant[] = ['drive', 'dots', 'orbit', 'surfer'];

/** The elapsed time shows tenths of a second, as upstream's does. */
const tick = 100;

type Pattern = 'drive' | 'dots' | 'orbit';

/** Upstream's chevron: each cell starts 90ms after the one before it on its way right, the middle row first. */
const chevron: ReadonlyArray<number | null> = Array.from({ length: 9 }, (_, index) => {
	const row = Math.floor(index / 3);
	const column = index % 3;
	return (column + Math.abs(row - 1)) * 90;
});

/** Upstream's orbit: the cells on the edge, clockwise from the top left. */
const orbitOrder = [0, 1, 2, 5, 8, 7, 6, 3];

/** Each cell on the edge starts 110ms after the one before it. The middle cell is outside the pattern. */
const orbit: ReadonlyArray<number | null> = Array.from({ length: 9 }, (_, index) => {
	const place = orbitOrder.indexOf(index);
	return place === -1 ? null : place * 110;
});

/** Each pattern's delay per cell, in milliseconds. `null` leaves the cell out. The stylesheet holds the rest. */
const patternDelays: Record<Pattern, ReadonlyArray<number | null>> = {
	drive: chevron,
	dots: chevron,
	orbit,
};

const labelKeys = Object.keys(defaultLoadingStateLabels);

function isLabelKey(key: string): key is keyof LoadingStateLabels {
	return labelKeys.includes(key);
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
function parseLabels(labels: unknown): Partial<LoadingStateLabels> {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: Partial<LoadingStateLabels> = {};
	for (const [key, value] of Object.entries(labels)) {
		if (!isLabelKey(key)) {
			throw new TypeError(`setLabels() does not know the label "${key}". Known labels: ${labelKeys.join(', ')}.`);
		}
		if (typeof value !== 'string') {
			throw new TypeError(`setLabels() expects a string for "${key}".`);
		}
		if (isBlank(value)) {
			throw new TypeError(`setLabels() expects "${key}" to have visible text.`);
		}
		parsed[key] = value;
	}
	return parsed;
}

/** Upstream's format: "12.3s" below a minute, then "1m 2.3s". */
function formatElapsed(tenths: number): string {
	if (tenths < 600) {
		return `${(tenths / 10).toFixed(1)}s`;
	}
	return `${Math.floor(tenths / 600)}m ${((tenths % 600) / 10).toFixed(1)}s`;
}

/** Gives each cell of a grid its place in a pattern. */
function applyPattern(grid: HTMLElement, pattern: Pattern): void {
	grid.dataset.pattern = pattern;
	const delays = patternDelays[pattern];
	[...grid.children].forEach((cell, index) => {
		if (cell instanceof HTMLElement) {
			const delay = delays[index];
			cell.toggleAttribute('data-off', delay === null);
			cell.style.animationDelay = delay === null ? '' : `${delay}ms`;
		}
	});
}

/**
 * A pixel-grid loader for long-running work: a 3 by 3 grid, a shimmering label
 * and the time since the element connected. The whole element is one status
 * region. It has no controls and takes no focus.
 *
 * Host contract:
 * - The `variant` attribute and property: `drive`, `dots`, `orbit` or
 *   `surfer`. Left out, or any other value, it is `drive`. `surfer` is the
 *   drive loader with a video below it.
 * - The `label` attribute and property: the text beside the grid. Left out, it
 *   is "Loading". It shows as given, an empty one included.
 * - The `video-src` attribute and `videoSrc` property: the video of the
 *   `surfer` variant. The package ships none. Left out or empty, or when the
 *   video fails to load, the fallback shows in its place. A failed address
 *   stays failed. A new address is tried.
 * - `setLabels(labels)` overrides the fallback's text, starting from the
 *   default, so a label left out reverts. It throws a TypeError for input of
 *   the wrong shape, and for a label that shows no text, and keeps the state it
 *   had. It works before or after the element connects, once it is defined.
 * - No events.
 *
 * The elapsed time counts from the moment the element connects, read from the
 * clock every 100ms. It stops when the element disconnects and starts from
 * zero when it connects again.
 *
 * The video is muted, loops, plays inline and starts by itself. It is loaded
 * only while the element is connected and shows the `surfer` variant.
 *
 * Reduced motion: the grid rests in its dim state and the label does not
 * shimmer. The elapsed time still counts.
 *
 * Detaching stops the timer and the video and removes the listener.
 */
@customElement('bui-loading-state')
export class BuiLoadingState extends BaseComponentElement {
	/** Which loader to show. Reflects the `variant` attribute. */
	@bindAttribute<LoadingVariant>('variant')
	accessor variant: LoadingVariant = 'drive';

	/** The text beside the grid. Reflects the `label` attribute. */
	@bindAttribute('label')
	accessor label = 'Loading';

	/** The address of the `surfer` variant's video. Reflects the `video-src` attribute. */
	@bindAttribute('video-src')
	accessor videoSrc = '';

	@bindTemplateElement('.line .grid')
	private grid: HTMLElement | null = null;

	@bindTemplateElement('.label')
	private labelText: HTMLElement | null = null;

	@bindTemplateElement('.elapsed')
	private elapsed: HTMLElement | null = null;

	@bindTemplateElement('.card')
	private card: HTMLElement | null = null;

	@bindTemplateElement('.video')
	private video: HTMLVideoElement | null = null;

	@bindTemplateElement('.fallback')
	private fallback: HTMLElement | null = null;

	@bindTemplateElement('.fallback .grid')
	private fallbackGrid: HTMLElement | null = null;

	@bindTemplateElement('.fallback-text')
	private fallbackText: HTMLElement | null = null;

	private labels: Readonly<Partial<LoadingStateLabels>> = {};

	/** The clock's time when the element connected. Null while detached. */
	private startedAt: number | null = null;

	private timer: number | undefined;

	/** The address the video element has now. Null when it has none. */
	private loadedSrc: string | null = null;

	/** The last address that failed to load. */
	private failedSrc: string | null = null;

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<LoadingStateLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateFallbackText();
		}
	}

	/** Runs on connection and whenever `variant`, `label` or `video-src` changes while connected. */
	protected render(): void {
		if (!this.live) {
			this.live = true;
			// The fallback's grid is always the drive pattern.
			if (this.fallbackGrid && this.fallbackGrid.dataset.pattern === undefined) {
				applyPattern(this.fallbackGrid, 'drive');
			}
			this.updateFallbackText();
			this.updateElapsed();
		}
		this.updatePattern();
		this.updateLabel();
		this.updateVideo();
	}

	protected onConnected(): void {
		this.video?.addEventListener('error', this.onVideoError);
		this.startedAt = performance.now();
		this.timer = window.setInterval(this.updateElapsed, tick);
	}

	protected onDisconnected(): void {
		this.live = false;
		window.clearInterval(this.timer);
		this.timer = undefined;
		this.startedAt = null;
		this.video?.removeEventListener('error', this.onVideoError);
		this.loadVideo(null);
	}

	// Updates

	/** The variant shown: `drive` for a value that is none of the four. */
	private get shownVariant(): LoadingVariant {
		const variant = this.variant;
		return variants.includes(variant) ? variant : 'drive';
	}

	private updatePattern(): void {
		const variant = this.shownVariant;
		const pattern = variant === 'surfer' ? 'drive' : variant;
		if (this.grid && this.grid.dataset.pattern !== pattern) {
			applyPattern(this.grid, pattern);
		}
	}

	private updateLabel(): void {
		if (this.labelText) {
			setText(this.labelText, this.label);
		}
	}

	private updateFallbackText(): void {
		if (this.fallbackText) {
			setText(this.fallbackText, this.labels.videoUnavailable ?? defaultLoadingStateLabels.videoUnavailable);
		}
	}

	/** Shows the time since the element connected, in tenths of a second. The clock decides, not the number of ticks. */
	@bind
	private updateElapsed(): void {
		const tenths = this.startedAt === null ? 0 : Math.max(0, Math.round((performance.now() - this.startedAt) / tick));
		if (this.elapsed) {
			setText(this.elapsed, formatElapsed(tenths));
		}
	}

	/** Shows the card in the `surfer` variant, with the video when it has an address that has not failed, else the fallback. */
	private updateVideo(): void {
		const surfer = this.shownVariant === 'surfer';
		const src = this.videoSrc;
		const playable = surfer && src !== '' && src !== this.failedSrc;
		this.loadVideo(playable ? src : null);
		if (this.card) {
			this.card.hidden = !surfer;
		}
		if (this.video) {
			this.video.hidden = !playable;
		}
		if (this.fallback) {
			this.fallback.hidden = playable;
		}
	}

	/** Gives the video element an address, or takes it away, which stops the video and lets go of what it loaded. */
	private loadVideo(src: string | null): void {
		if (!this.video || src === this.loadedSrc) {
			return;
		}
		this.loadedSrc = src;
		if (src === null) {
			this.video.removeAttribute('src');
			this.video.load();
		} else {
			// A cloned template's `muted` attribute does not mute in every engine, and only a muted video starts by itself.
			this.video.muted = true;
			this.video.src = src;
		}
	}

	@bind
	private onVideoError(): void {
		// An error of an address the element has since let go of has no `error` left.
		if (this.video?.error && this.loadedSrc !== null) {
			this.failedSrc = this.loadedSrc;
			this.updateVideo();
		}
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-loading-state': BuiLoadingState;
	}
}
