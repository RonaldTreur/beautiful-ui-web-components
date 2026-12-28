// <bui-insight-cards>: a pager of insights. A page has a line of prose, one
// card and a follow-up button. A card compares series in a chart, shows one of
// several metrics in a chart, or shows how a whole is divided.
// Ported from Beautiful UI at d89776f, components/primitives/InsightCards.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0034-insight-cards.md.

import { BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import { setText } from '../../internal/text.js';
import template from './bui-insight-cards.html?raw';
import style from './bui-insight-cards.css?inline';
import { updateKeyedViews } from './keyed-views.js';
import { type InsightCardsLabels, defaultInsightCardsLabels, parseLabels } from './labels.js';
import { createStamp, setAttribute } from './nodes.js';
import { PageView } from './page-view.js';
import { type InsightPage, parsePages } from './pages.js';

export { type InsightCardsLabels, defaultInsightCardsLabels } from './labels.js';
export type {
	InsightAllocationCard,
	InsightAnomalyCard,
	InsightCard,
	InsightCompareCard,
	InsightMetric,
	InsightPage,
	InsightPoint,
	InsightRun,
	InsightSegment,
	InsightSentiment,
	InsightSeries,
	InsightTone,
} from './pages.js';

/** Detail of `page-changed`: the page shown now and its place in the list. */
export interface InsightCardsPageChangedDetail {
	key: string;
	index: number;
}

/** Detail of `follow-up-selected`: the page's key and the button's text. */
export interface InsightCardsFollowUpSelectedDetail {
	key: string;
	text: string;
}

/** The events the element dispatches. Each bubbles, crosses shadow roots and cannot be canceled. */
export interface InsightCardsEventMap {
	'page-changed': CustomEvent<InsightCardsPageChangedDetail>;
	'follow-up-selected': CustomEvent<InsightCardsFollowUpSelectedDetail>;
}

/**
 * A heading with the number of pages, previous and next buttons, and one page
 * at a time.
 *
 * Host contract:
 * - `setPages(pages)` supplies the pages, in order: `{ key, prose, card,
 *   followUp? }` each. `card` is one of three kinds, `compare`, `anomaly` and
 *   `allocation`. The types describe every field. The host formats its own
 *   numbers: a point has the `value` that is drawn and the `label` that is
 *   shown. All of it shows as text.
 * - The `page` attribute and property: the key of the page shown. Without it,
 *   or with a key no page has, the first page shows. The element sets it when
 *   the person pages.
 * - `setLabels(labels)` overrides labels, starting from the defaults, so a
 *   label left out reverts.
 * - Both methods throw a TypeError for input of the wrong shape and keep the
 *   state they had. They work before or after the element connects, once it is
 *   defined. The element keeps copies.
 * - A series, metric or segment whose name shows nothing is shown under the
 *   `blankName` label. A point whose label shows nothing shows its value.
 * - `page-changed` fires with `{ key, index }` when the person presses previous
 *   or next, which go round, and `follow-up-selected` with `{ key, text }` when
 *   they press the button under the card. Each fires after the change, with a
 *   detail of its own. None fires for a change the host makes, nor for the
 *   metric toggle, the segments or the chart's cursor.
 *
 * Charts: a pointer over a chart shows a cursor and the labels of the nearest
 * point. A table that is hidden from view has every label.
 *
 * Replacement: the page shown, the metric and the segment stay while their keys
 * are in the new lists, and otherwise the first is taken. If another page would
 * show, the element sets `page` to keep the one shown, and it removes `page`
 * when that one goes. The chart's cursor hides until the pointer moves again.
 * Leaving a page puts its metric and its segment back to the first.
 *
 * Identity: pages, series, metrics and segments are matched by `key`, points
 * and runs of prose by position. A node stays while its list holds its key, and
 * the nodes of a card while its kind stays.
 *
 * Focus: a control that stays keeps it. When the control that has it goes, it
 * moves to the next button, which stays focusable with fewer than two pages.
 *
 * `addEventListener()` knows the detail type of every event.
 */
@customElement('bui-insight-cards')
export class BuiInsightCards extends BaseComponentElement<InsightCardsEventMap> {
	/** The key of the page shown. Reflects the `page` attribute, and is empty without one. */
	@bindAttribute('page')
	accessor page = '';

	@bindTemplateElement('.heading-title')
	private headingTitle: HTMLElement | null = null;

	@bindTemplateElement('.count')
	private count: HTMLElement | null = null;

	@bindTemplateElement('.previous')
	private previousButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.next')
	private nextButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.pages')
	private pageList: HTMLElement | null = null;

	private pages: readonly InsightPage[] = [];

	private labels: Readonly<InsightCardsLabels> = defaultInsightCardsLabels;

	private readonly views = new Map<string, PageView>();

	private readonly stamp = createStamp(this.contentRoot);

	/** Whether this connection has rendered in full. A change of `page` then only shows another page. */
	private live = false;

	constructor() {
		super(template, style);
	}

	/** Supplies the pages. The page shown stays while its key is in the list. The element keeps a copy. */
	setPages(pages: readonly InsightPage[]): void {
		const parsed = parsePages(pages);
		const before = this.shownPage()?.key;
		this.pages = parsed;
		if (before !== undefined && this.shownPage()?.key !== before) {
			if (parsed.some(({ key }) => key === before)) {
				this.page = before;
			} else {
				this.removeAttribute('page');
			}
		}
		// Also while detached, so that each call decides what stays chosen.
		this.updatePages();
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<InsightCardsLabels>): void {
		this.labels = parseLabels(labels);
		this.updateHeader();
		this.updatePages();
	}

	/** Runs on connection and whenever `page` changes while connected. */
	protected render(): void {
		if (this.live) {
			this.showPage();
			return;
		}
		this.live = true;
		this.updateHeader();
		this.updatePages();
	}

	protected onConnected(): void {
		this.previousButton?.addEventListener('click', this.onPreviousClick);
		this.nextButton?.addEventListener('click', this.onNextClick);
		this.pageList?.addEventListener('click', this.onPageClick);
		this.pageList?.addEventListener('pointerdown', this.onPointerMove);
		this.pageList?.addEventListener('pointermove', this.onPointerMove);
		this.pageList?.addEventListener('pointerup', this.hidePoint);
		this.pageList?.addEventListener('pointercancel', this.hidePoint);
		this.pageList?.addEventListener('pointerout', this.onPointerOut);
	}

	protected onDisconnected(): void {
		this.live = false;
		this.hidePoint();
		this.previousButton?.removeEventListener('click', this.onPreviousClick);
		this.nextButton?.removeEventListener('click', this.onNextClick);
		this.pageList?.removeEventListener('click', this.onPageClick);
		this.pageList?.removeEventListener('pointerdown', this.onPointerMove);
		this.pageList?.removeEventListener('pointermove', this.onPointerMove);
		this.pageList?.removeEventListener('pointerup', this.hidePoint);
		this.pageList?.removeEventListener('pointercancel', this.hidePoint);
		this.pageList?.removeEventListener('pointerout', this.onPointerOut);
	}

	/** The page `page` names, or the first. Undefined without pages. */
	private shownPage(): InsightPage | undefined {
		return this.pages.find(({ key }) => key === this.page) ?? this.pages[0];
	}

	private shownView(): PageView | undefined {
		const page = this.shownPage();
		return page && this.views.get(page.key);
	}

	// User actions. Each dispatches last, so a listener sees a settled element.

	@bind
	private onPreviousClick(): void {
		this.move(-1);
	}

	@bind
	private onNextClick(): void {
		this.move(1);
	}

	private move(by: -1 | 1): void {
		const { pages } = this;
		const current = this.shownPage();
		if (!current || pages.length < 2) {
			return;
		}
		const index = (pages.indexOf(current) + by + pages.length) % pages.length;
		const { key } = pages[index];
		this.page = key;
		this.emitEvent('page-changed', { key, index });
	}

	@bind
	private onPageClick({ target }: MouseEvent): void {
		const page = this.shownPage();
		const view = this.shownView();
		if (!page || !view || !(target instanceof Node)) {
			return;
		}
		if (view.followUp.contains(target)) {
			this.emitEvent('follow-up-selected', { key: page.key, text: page.followUp ?? '' });
		} else {
			view.card?.press(target);
		}
	}

	/** A pointer that went down on a touch screen keeps its target, so it also gets here once it has left the chart. */
	@bind
	private onPointerMove({ target, clientX }: PointerEvent): void {
		const card = this.shownView()?.card;
		if (target instanceof Node && card?.chart?.node.contains(target)) {
			card.point(clientX);
		}
	}

	@bind
	private onPointerOut({ relatedTarget }: PointerEvent): void {
		if (!(relatedTarget instanceof Node && this.shownView()?.card?.chart?.node.contains(relatedTarget))) {
			this.hidePoint();
		}
	}

	@bind
	private hidePoint(): void {
		this.shownView()?.card?.point(null);
	}

	// DOM updates

	// Before the first connection there are no nodes to update, and nothing is chosen.
	private updateHeader(): void {
		const { headingTitle, previousButton, nextButton, labels } = this;
		if (headingTitle && previousButton && nextButton) {
			setText(headingTitle, labels.title);
			setAttribute(previousButton, 'aria-label', labels.previous);
			setAttribute(nextButton, 'aria-label', labels.next);
		}
	}

	private updatePages(): void {
		const { pages, labels, count, pageList, previousButton, nextButton } = this;
		if (!count || !pageList) {
			return;
		}
		setText(count, String(pages.length));
		for (const button of [previousButton, nextButton]) {
			if (pages.length < 2) {
				button?.setAttribute('aria-disabled', 'true');
			} else {
				button?.removeAttribute('aria-disabled');
			}
		}
		updateKeyedViews({
			list: pageList,
			views: this.views,
			items: pages,
			create: () => {
				const view = new PageView(this.stamp, this.release);
				view.node.hidden = true;
				return view;
			},
			update: (view, page) => view.update(page, labels),
			release: this.release,
		});
		this.showPage();
	}

	/** Shows one page and hides the others. A page that hides forgets what was chosen in it. */
	private showPage(): void {
		const shown = this.shownPage()?.key;
		for (const [key, { node, card }] of this.views) {
			if (key === shown) {
				node.hidden = false;
			} else if (!node.hidden) {
				this.release(node);
				node.hidden = true;
				card?.reset();
			}
		}
	}

	/** Before `node` goes: moves focus from inside it to the next button, so it never falls to the page. */
	@bind
	private release(node: Element): void {
		if (node.contains(this.contentRoot.activeElement)) {
			this.nextButton?.focus({ preventScroll: true });
		}
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-insight-cards': BuiInsightCards;
	}
}
