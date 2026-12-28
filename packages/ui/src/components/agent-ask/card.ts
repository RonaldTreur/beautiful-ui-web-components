// The nodes of one ask in <bui-agent-ask>: the card, which looks the same in
// front and behind, and the frame and cover of a card that waits.

import { imageSrc } from '../../internal/image.js';
import { resizeChildren } from '../../internal/indexed-list.js';
import { isBlank, setText } from '../../internal/text.js';
import type { Ask, AskStatus } from './asks.js';
import type { AgentAskLabels } from './labels.js';

export interface CardTemplates {
	readonly card: HTMLTemplateElement;
	readonly row: HTMLTemplateElement;
	readonly waiting: HTMLTemplateElement;
}

export interface CardView {
	/** The ask it shows. */
	ask: Ask;
	readonly section: HTMLElement;
	readonly actions: HTMLElement;
	readonly accept: HTMLButtonElement;
	readonly notNow: HTMLButtonElement;
	readonly fold: HTMLButtonElement;
}

export interface WaitingView {
	readonly node: HTMLElement;
	readonly card: CardView;
	readonly cover: HTMLButtonElement;
}

const noAsk: Ask = { id: '', title: '', reason: '', action: '', workingText: '', doneText: '' };

/** The part of the element's own markup that matches `selector`. */
export function templatePart<Part extends HTMLElement = HTMLElement>(node: ParentNode, selector: string): Part {
	const found = node.querySelector<Part>(selector);
	if (!found) {
		throw new Error(`<bui-agent-ask> is missing "${selector}" in its template.`);
	}
	return found;
}

/** Writes an attribute only when it differs. */
export function setAttribute(element: Element, name: string, value: string): void {
	if (element.getAttribute(name) !== value) {
		element.setAttribute(name, value);
	}
}

/** The mark inside `parent`: shows the image at `url`, or hides when it may not load. One that failed stays hidden until its address changes. */
export function setMark(parent: HTMLElement, url: string | undefined): void {
	const mark = templatePart(parent, '.mark');
	const image = templatePart<HTMLImageElement>(mark, 'img');
	const src = url ? imageSrc(url) : null;
	if (image.getAttribute('src') === src) {
		return;
	}
	mark.hidden = src === null;
	if (src === null) {
		image.removeAttribute('src');
	} else {
		image.setAttribute('src', src);
	}
}

export function createCard(templates: CardTemplates): CardView {
	const content = document.importNode(templates.card.content, true);
	return {
		ask: noAsk,
		section: templatePart(content, '.card'),
		actions: templatePart(content, '.actions'),
		accept: templatePart<HTMLButtonElement>(content, '.accept'),
		notNow: templatePart<HTMLButtonElement>(content, '.not-now'),
		fold: templatePart<HTMLButtonElement>(content, '.fold'),
	};
}

/** A whole card that waits behind the front one, under a button that brings it forward. */
export function createWaiting(templates: CardTemplates): WaitingView {
	const content = document.importNode(templates.waiting.content, true);
	const node = templatePart(content, '.waiting');
	const card = createCard(templates);
	card.section.inert = true;
	card.section.setAttribute('aria-hidden', 'true');
	node.prepend(card.section);
	return { node, card, cover: templatePart<HTMLButtonElement>(content, '.cover') };
}

/** Writes the texts of `ask` into its card, and only those that changed. */
export function writeCard(view: CardView, ask: Ask, labels: Readonly<AgentAskLabels>, templates: CardTemplates): void {
	view.ask = ask;
	const { section } = view;
	const write = (selector: string, text: string, fallback = text): void => {
		setText(templatePart(section, selector), isBlank(text) ? fallback : text);
	};
	setAttribute(section, 'aria-label', isBlank(ask.title) ? labels.untitled : ask.title);
	write('.title', ask.title, labels.untitled);
	write('.reason', ask.reason);
	write('.accept', ask.action, labels.accept);
	write('.not-now', labels.notNow);
	setAttribute(view.fold, 'aria-label', labels.fold);
	write('.working-text', ask.workingText, labels.working);
	write('.result-text', ask.doneText, labels.done);

	const { evidence, mark } = ask;
	templatePart(section, '.evidence').toggleAttribute('hidden', evidence === undefined);
	if (!evidence) {
		return;
	}
	const prefix = templatePart(section, '.source-prefix');
	setText(prefix, evidence.sourcePrefix ?? '');
	prefix.toggleAttribute('hidden', !evidence.sourcePrefix);
	write('.source-name', evidence.source);
	write('.when', `· ${evidence.when}`);
	write('.note', evidence.note);
	setMark(templatePart(section, '.chip'), mark);
	const rows = resizeChildren(templatePart(section, '.rows'), evidence.rows.length, () => templatePart(document.importNode(templates.row.content, true), '.row'));
	for (const [index, { text, accent }] of evidence.rows.entries()) {
		setMark(rows[index], mark);
		setText(templatePart(rows[index], '.row-text'), text);
		rows[index].toggleAttribute('data-accent', accent === true);
	}
}

/** Shows the buttons, the working line or the result. A line that shows again enters again. */
export function showCardStatus({ section, actions }: CardView, status: AskStatus): void {
	actions.toggleAttribute('hidden', status !== 'idle');
	templatePart(section, '.working').toggleAttribute('hidden', status !== 'working');
	templatePart(section, '.result').toggleAttribute('hidden', status !== 'done');
}
