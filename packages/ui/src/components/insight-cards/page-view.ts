// The nodes of one page: its prose, its card and its follow-up button.

import { isBlank, setText } from '../../internal/text.js';
import { AllocationView, AnomalyView, type CardView, CompareView } from './cards.js';
import type { Release } from './keyed-views.js';
import type { InsightCardsLabels } from './labels.js';
import { type Stamp, find, setAttribute, setOptionalText } from './nodes.js';
import type { InsightCard, InsightPage, InsightRun } from './pages.js';

/** An empty node for a run. An element's class is the run's kind. */
function createRun(run: InsightRun, stamp: Stamp): ChildNode {
	return typeof run === 'string' ? document.createTextNode('') : stamp(`${run.kind}-template`);
}

/** Whether `node` is what `createRun()` makes for a run of this kind. */
function fitsRun(node: ChildNode | undefined, run: InsightRun): node is ChildNode {
	return typeof run === 'string' ? node instanceof Text : node instanceof HTMLElement && node.classList.contains(run.kind);
}

function fillRun(node: ChildNode, run: InsightRun): void {
	if (typeof run === 'string') {
		setText(node, run);
	} else if (node instanceof HTMLElement) {
		if (run.kind === 'entity') {
			setAttribute(node, 'data-tone', run.tone);
			setText(find(node, '.entity-name'), `@${run.text}`);
		} else {
			setText(node, run.text);
		}
	}
}

export class PageView {
	readonly node: HTMLElement;
	readonly followUp: HTMLElement;

	private readonly prose: HTMLElement;
	private readonly cardBox: HTMLElement;

	private shownCard: { readonly kind: InsightCard['kind']; readonly view: CardView } | null = null;

	constructor(private readonly stamp: Stamp, private readonly release: Release) {
		this.node = stamp('page-template');
		this.prose = find(this.node, '.prose');
		this.cardBox = find(this.node, '.card');
		this.followUp = find(this.node, '.follow-up');
	}

	get card(): CardView | undefined {
		return this.shownCard?.view;
	}

	update({ prose, card, followUp }: InsightPage, labels: InsightCardsLabels): void {
		this.updateProse(prose);
		this.updateCard(card, labels);
		if (isBlank(followUp ?? '')) {
			this.release(this.followUp);
		}
		setOptionalText(this.followUp, followUp);
	}

	private updateProse(runs: readonly InsightRun[]): void {
		const { prose, stamp } = this;
		while (prose.childNodes.length > runs.length) {
			prose.lastChild?.remove();
		}
		for (const [index, run] of runs.entries()) {
			const current = prose.childNodes[index] as ChildNode | undefined;
			const node = fitsRun(current, run) ? current : createRun(run, stamp);
			fillRun(node, run);
			if (current === undefined) {
				prose.append(node);
			} else if (node !== current) {
				current.replaceWith(node);
			}
		}
	}

	/** A card keeps its nodes while its kind stays. */
	private updateCard(card: InsightCard, labels: InsightCardsLabels): void {
		if (this.shownCard?.kind !== card.kind) {
			this.release(this.cardBox);
			const view = this.createCard(card.kind);
			this.shownCard = { kind: card.kind, view };
			this.cardBox.replaceChildren(view.node);
		}
		this.shownCard.view.update(card, labels);
	}

	private createCard(kind: InsightCard['kind']): CardView {
		switch (kind) {
			case 'compare':
				return new CompareView(this.stamp);
			case 'anomaly':
				return new AnomalyView(this.stamp, this.release);
			case 'allocation':
				return new AllocationView(this.stamp, this.release);
		}
	}
}
