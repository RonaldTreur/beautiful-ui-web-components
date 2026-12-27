// <bui-context-cards>: a heading with a count, and one card for each retrieved
// chunk of knowledge, with a chip that names its source.
// Ported from Beautiful UI at d89776f, components/primitives/ContextCards.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0024-context-cards.md.

import { BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import { resizeChildren } from '../../internal/indexed-list.js';
import { isBlank, setText } from '../../internal/text.js';
import template from './bui-context-cards.html?raw';
import style from './bui-context-cards.css?inline';

/** The color of a source's badge. */
export type ContextChunkTone = 'red' | 'green' | 'orange' | 'accent';

/** One retrieved chunk of knowledge. Every text shows as given. */
export interface ContextChunk {
	title: string;
	/** The chunk's size, at the right of the card's bar, such as "290 characters". */
	chars: string;
	body: string;
	/** The name of the source, in the chip. */
	source: string;
	/** The source's file type, in the badge, such as "PDF". */
	badge: string;
	/** The badge's color. Default `accent`. */
	tone?: ContextChunkTone;
}

/** Upstream's times, in milliseconds. The stylesheet holds the durations. */
const chipsWait = 700;
const cardStagger = 100;
const chipStagger = 80;

const tones: readonly unknown[] = ['red', 'green', 'orange', 'accent'] satisfies ContextChunkTone[];

function isTone(value: unknown): value is ContextChunkTone {
	return tones.includes(value);
}

/** Throws a TypeError unless `chunks` is an array of chunks with no holes. Returns copies. */
function parseChunks(chunks: unknown): Array<Required<ContextChunk>> {
	if (!Array.isArray(chunks)) {
		throw new TypeError('setChunks() expects an array of chunks.');
	}
	// Array.from() visits the holes of a sparse array too.
	return Array.from(chunks, (chunk: unknown, index) => {
		if (typeof chunk !== 'object' || chunk === null) {
			throw new TypeError(`setChunks() expects chunk ${index} to be an object.`);
		}
		const { title, chars, body, source, badge, tone = 'accent' } = chunk as Record<string, unknown>;
		if (typeof title !== 'string' || typeof chars !== 'string' || typeof body !== 'string' || typeof source !== 'string' || typeof badge !== 'string') {
			throw new TypeError(`setChunks() expects the title, chars, body, source and badge of chunk ${index} to be strings.`);
		}
		if (!isTone(tone)) {
			throw new TypeError(`setChunks() expects the tone of chunk ${index}, if any, to be "red", "green", "orange" or "accent".`);
		}
		return { title, chars, body, source, badge, tone };
	});
}

/** The part of a card that matches `selector`. */
function part(node: ParentNode, selector: string): HTMLElement {
	const found = node.querySelector<HTMLElement>(selector);
	if (!found) {
		throw new Error(`<bui-context-cards> is missing "${selector}" in its template.`);
	}
	return found;
}

/**
 * A heading with a count, and below it one card for each retrieved chunk of
 * knowledge: its title, its size, its text and a chip that names its source.
 * Display only: it has no controls, takes no focus and fires no events.
 *
 * Host contract:
 * - `setChunks(chunks)` supplies the chunks, `{ title, chars, body, source,
 *   badge, tone? }` each. All but `tone` are strings, shown as given, blank
 *   ones included. `tone` is the badge's color: `red`, `green`, `orange` or
 *   `accent`, the default. It throws a TypeError for input of any other shape
 *   and keeps the state it had. It works before or after the element
 *   connects, once it is defined. The element keeps a copy.
 * - The `heading` attribute and property: the text above the cards. Left out,
 *   it is "All chunks". It names the list of cards when it has visible text.
 *   It is not a heading element: the element cannot know its level in the page.
 * - The `count` attribute and property: the text in the badge beside the
 *   heading. Without the attribute the badge shows the number of chunks, and
 *   the property reads as an empty string.
 *
 * Identity: chunks are matched by index. A chunk keeps its card, which does
 * not enter again, while the list has a chunk at its index. A longer list
 * adds cards at the end, and a shorter one removes only those past its end. A
 * text is written only when it changes, so a selection in it survives.
 *
 * Entrance: a card rises in when it is added, 100ms later for each card before
 * it. The source chips are hidden until 700ms after the element connects, and
 * then appear, 80ms later for each card before. A card added after that shows
 * its chip at once. Detaching stops the timer, and connecting again plays the
 * entrance from its start. Under reduced motion everything shows at once.
 */
@customElement('bui-context-cards')
export class BuiContextCards extends BaseComponentElement {
	/** The text above the cards. Reflects the `heading` attribute. */
	@bindAttribute('heading')
	accessor heading = 'All chunks';

	/** The text in the badge beside the heading. Reflects the `count` attribute. Without it the badge shows the number of chunks. */
	@bindAttribute('count')
	accessor count = '';

	@bindTemplateElement('.heading')
	private headingText: HTMLElement | null = null;

	@bindTemplateElement('.count')
	private countText: HTMLElement | null = null;

	@bindTemplateElement('.cards')
	private list: HTMLElement | null = null;

	@bindTemplateElement('.card-template')
	private cardTemplate: HTMLTemplateElement | null = null;

	private chunks: ReadonlyArray<Required<ContextChunk>> = [];

	private chipsTimer: number | undefined;

	constructor() {
		super(template, style);
	}

	/** Supplies the chunks. A chunk keeps its card while the list has a chunk at its index. The element keeps a copy. */
	setChunks(chunks: readonly ContextChunk[]): void {
		this.chunks = parseChunks(chunks);
		// Before the first connection there is nothing to update yet: render() does it.
		this.updateCards();
		this.updateCount();
	}

	/** Runs on connection and whenever `heading` or `count` changes while connected. */
	protected render(): void {
		this.updateHeading();
		this.updateCards();
		this.updateCount();
	}

	protected onConnected(): void {
		this.chipsTimer = window.setTimeout(this.showChips, chipsWait);
	}

	protected onDisconnected(): void {
		window.clearTimeout(this.chipsTimer);
		this.chipsTimer = undefined;
		this.list?.removeAttribute('data-chips-shown');
	}

	@bind
	private showChips(): void {
		this.list?.setAttribute('data-chips-shown', '');
	}

	private updateHeading(): void {
		if (this.headingText) {
			setText(this.headingText, this.heading);
		}
		if (isBlank(this.heading)) {
			this.list?.removeAttribute('aria-labelledby');
		} else {
			this.list?.setAttribute('aria-labelledby', 'heading');
		}
	}

	private updateCount(): void {
		if (this.countText) {
			setText(this.countText, this.hasAttribute('count') ? this.count : String(this.chunks.length));
		}
	}

	private updateCards(): void {
		const { list, chunks } = this;
		if (!list) {
			return;
		}
		list.hidden = chunks.length === 0;
		const cards = resizeChildren(list, chunks.length, () => this.createCard(list.children.length));
		for (const [index, card] of cards.entries()) {
			const { title, chars, body, source, badge, tone } = chunks[index];
			setText(part(card, '.title-text'), title);
			setText(part(card, '.chars'), chars);
			setText(part(card, '.body'), body);
			setText(part(card, '.source'), source);
			setText(part(card, '.badge-text'), badge);
			part(card, '.badge').dataset.tone = tone;
		}
	}

	/** A card for the chunk at `index`, with its place in both staggers. */
	private createCard(index: number): HTMLElement {
		const card = this.cardTemplate?.content.firstElementChild?.cloneNode(true);
		if (!(card instanceof HTMLElement)) {
			throw new Error('<bui-context-cards> is missing its card template.');
		}
		card.style.animationDelay = `${index * cardStagger}ms`;
		part(card, '.chip').style.transitionDelay = `${index * chipStagger}ms`;
		return card;
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-context-cards': BuiContextCards;
	}
}
