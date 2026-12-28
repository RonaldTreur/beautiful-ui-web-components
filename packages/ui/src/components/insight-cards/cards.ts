// The three kinds of card. Each keeps what the person chose in it.

import { isBlank, setText } from '../../internal/text.js';
import { anomalyPlot, comparePlot } from './chart.js';
import { ChartView, pointLabel } from './chart-view.js';
import { type Release, updateKeyedViews } from './keyed-views.js';
import { type InsightCardsLabels, fillLabel } from './labels.js';
import { type Stamp, find, setAttribute, setOptionalText } from './nodes.js';
import type { InsightAllocationCard, InsightAnomalyCard, InsightCard, InsightCompareCard, InsightMetric, InsightSegment } from './pages.js';

export interface CardView<Card extends InsightCard = InsightCard> {
	readonly node: HTMLElement;
	readonly chart?: ChartView;
	/** Shows `card`. What the person chose stays while its key is in the card. */
	update(card: Card, labels: InsightCardsLabels): void;
	/** Goes back to the first metric or segment, and hides the chart's cursor. */
	reset(): void;
	/** Handles a press on `target`, a node inside the card. */
	press(target: Node): void;
	/** Shows the chart's point nearest to `clientX`, or none for null. */
	point(clientX: number | null): void;
}

interface ButtonView {
	readonly node: HTMLElement;
}

function nameOf(name: string, { blankName }: InsightCardsLabels): string {
	return isBlank(name) ? blankName : name;
}

/** `chosen` while an item of the list has that key, else the first key. */
function keepChoice(chosen: string, items: readonly { readonly key: string }[]): string {
	return items.some(({ key }) => key === chosen) ? chosen : items[0].key;
}

/** The key of the view whose node holds `target`. */
function keyAt(views: ReadonlyMap<string, ButtonView>, target: Node): string | undefined {
	return [...views].find(([, { node }]) => node.contains(target))?.[0];
}

interface LegendView {
	readonly node: HTMLElement;
	readonly name: HTMLElement;
	readonly figure: HTMLElement;
	readonly sub: HTMLElement;
}

export class CompareView implements CardView<InsightCompareCard> {
	readonly node: HTMLElement;
	readonly chart: ChartView;

	private readonly legend: HTMLElement;
	private readonly caption: HTMLElement;
	private readonly badge: HTMLElement;
	private readonly series = new Map<string, LegendView>();

	constructor(private readonly stamp: Stamp) {
		this.node = stamp('compare-template');
		this.legend = find(this.node, '.series');
		this.caption = find(this.node, '.caption');
		this.badge = find(this.node, '.badge');
		this.chart = new ChartView(stamp, comparePlot);
		find(this.node, '.panel').append(this.chart.node);
	}

	update({ caption, badge, series }: InsightCompareCard, labels: InsightCardsLabels): void {
		const lines = series.map((item) => ({ ...item, name: nameOf(item.name, labels) }));
		setText(this.caption, caption);
		setOptionalText(this.badge, badge);
		updateKeyedViews({
			list: this.legend,
			views: this.series,
			items: lines,
			create: (): LegendView => {
				const node = this.stamp('series-template');
				return { node, name: find(node, '.series-name'), figure: find(node, '.figure'), sub: find(node, '.sub') };
			},
			update: ({ node, name, figure, sub }, item) => {
				setAttribute(node, 'data-tone', item.tone);
				setAttribute(node, 'data-sentiment', item.sentiment);
				setText(name, item.name);
				setText(figure, pointLabel(item.points[item.points.length - 1]));
				setText(sub, item.sub);
			},
		});
		this.chart.update(lines, fillLabel(labels.chart, { names: lines.map(({ name }) => name).join(', ') }));
	}

	reset(): void {
		this.point(null);
	}

	press(): void {
		// Nothing in this card can be pressed.
	}

	point(clientX: number | null): void {
		this.chart.showPoint(clientX);
	}
}

export class AnomalyView implements CardView<InsightAnomalyCard> {
	readonly node: HTMLElement;
	readonly chart: ChartView;

	private readonly arrow: Element;
	private readonly title: HTMLElement;
	private readonly badge: HTMLElement;
	private readonly caption: HTMLElement;
	private readonly toggle: HTMLElement;
	private readonly text: HTMLElement;
	private readonly sub: HTMLElement;
	private readonly note: HTMLElement;
	private readonly buttons = new Map<string, ButtonView>();

	private card: InsightAnomalyCard | null = null;
	private labels: InsightCardsLabels | null = null;
	/** The key of the metric shown. */
	private chosen = '';

	constructor(private readonly stamp: Stamp, private readonly release: Release) {
		this.node = stamp('anomaly-template');
		this.arrow = find<Element>(this.node, '.arrow');
		this.title = find(this.node, '.title');
		this.badge = find(this.node, '.badge');
		this.caption = find(this.node, '.caption');
		this.toggle = find(this.node, '.toggle');
		this.text = find(this.node, '.summary-text');
		this.sub = find(this.node, '.sub');
		this.note = find(this.node, '.summary-note');
		this.chart = new ChartView(stamp, anomalyPlot);
		find(this.node, '.panel').append(this.chart.node);
	}

	update(card: InsightAnomalyCard, labels: InsightCardsLabels): void {
		const { title, arrow, badge, tone, metrics, summary } = card;
		this.card = card;
		this.labels = labels;
		this.arrow.toggleAttribute('hidden', arrow === undefined);
		setAttribute(this.arrow, 'data-direction', arrow ?? 'up');
		setAttribute(this.arrow, 'data-tone', tone);
		setText(this.title, title);
		setOptionalText(this.badge, badge);
		updateKeyedViews({
			list: this.toggle,
			views: this.buttons,
			items: metrics,
			create: (): ButtonView => ({ node: this.stamp('metric-template') }),
			update: ({ node }, { label }) => setText(node, nameOf(label, labels)),
			release: this.release,
		});
		setText(this.text, summary.text);
		setOptionalText(this.sub, summary.sub);
		setAttribute(this.sub, 'data-sentiment', summary.sentiment ?? 'none');
		setOptionalText(this.note, summary.note);
		this.choose(keepChoice(this.chosen, metrics));
	}

	reset(): void {
		if (this.card) {
			this.choose(this.card.metrics[0].key);
		}
	}

	press(target: Node): void {
		const key = keyAt(this.buttons, target);
		if (key !== undefined) {
			this.choose(key);
		}
	}

	point(clientX: number | null): void {
		const index = this.chart.showPoint(clientX);
		const metric = this.metric();
		if (metric) {
			setText(this.caption, index === null ? metric.caption : pointLabel(metric.points[index]));
		}
	}

	private metric(): InsightMetric | undefined {
		return this.card?.metrics.find(({ key }) => key === this.chosen);
	}

	private choose(chosen: string): void {
		this.chosen = chosen;
		const metric = this.metric();
		if (!metric || !this.card || !this.labels) {
			return;
		}
		for (const [key, { node }] of this.buttons) {
			setAttribute(node, 'aria-pressed', String(key === chosen));
		}
		const { key, label, points } = metric;
		const name = nameOf(label, this.labels);
		this.chart.update([{ key, name, tone: this.card.tone, points }], fillLabel(this.labels.chart, { names: name }));
		setText(this.caption, metric.caption);
	}
}

interface KeyView {
	readonly node: HTMLElement;
	readonly name: HTMLElement;
	readonly percent: HTMLElement;
}

export class AllocationView implements CardView<InsightAllocationCard> {
	readonly node: HTMLElement;

	private readonly mark: HTMLElement;
	private readonly title: HTMLElement;
	private readonly amount: HTMLElement;
	private readonly bar: HTMLElement;
	private readonly legend: HTMLElement;
	private readonly box: HTMLElement;
	private readonly name: HTMLElement;
	private readonly note: HTMLElement;
	private readonly parts = new Map<string, ButtonView>();
	private readonly keys = new Map<string, KeyView>();

	private card: InsightAllocationCard | null = null;
	private labels: InsightCardsLabels | null = null;
	/** The key of the segment selected. */
	private chosen = '';

	constructor(private readonly stamp: Stamp, private readonly release: Release) {
		this.node = stamp('allocation-template');
		this.mark = find(this.node, '.mark');
		this.title = find(this.node, '.title');
		this.amount = find(this.node, '.amount');
		this.bar = find(this.node, '.bar');
		this.legend = find(this.node, '.legend');
		this.box = find(this.node, '.box');
		this.name = find(this.node, '.box-name');
		this.note = find(this.node, '.box-note');
	}

	update(card: InsightAllocationCard, labels: InsightCardsLabels): void {
		const { title, mark, segments, note } = card;
		this.card = card;
		this.labels = labels;
		setOptionalText(this.mark, mark?.text);
		setAttribute(this.mark, 'data-tone', mark?.tone ?? 'neutral');
		setText(this.title, title);
		setText(this.note, note);
		setAttribute(this.bar, 'aria-label', labels.segments);
		updateKeyedViews({
			list: this.bar,
			views: this.parts,
			items: segments,
			create: (): ButtonView => ({ node: this.stamp('part-template') }),
			update: ({ node }, { label, percent, tone }) => {
				setAttribute(node, 'data-tone', tone);
				setAttribute(node, 'aria-label', fillLabel(labels.segment, { label: nameOf(label, labels), percent: String(percent) }));
				node.style.width = `${percent}%`;
			},
			release: this.release,
		});
		updateKeyedViews({
			list: this.legend,
			views: this.keys,
			items: segments,
			create: (): KeyView => {
				const node = this.stamp('key-template');
				return { node, name: find(node, '.key-name'), percent: find(node, '.key-percent') };
			},
			update: (view, { short, percent, tone }) => {
				setAttribute(view.node, 'data-tone', tone);
				setText(view.name, nameOf(short, labels));
				setText(view.percent, `${percent}%`);
			},
			release: this.release,
		});
		this.choose(keepChoice(this.chosen, segments));
	}

	reset(): void {
		if (this.card) {
			this.choose(this.card.segments[0].key);
		}
	}

	press(target: Node): void {
		const key = keyAt(this.parts, target) ?? keyAt(this.keys, target);
		if (key !== undefined) {
			this.choose(key);
		}
	}

	point(): void {
		// This card has no chart.
	}

	private choose(chosen: string): void {
		this.chosen = chosen;
		const segment: InsightSegment | undefined = this.card?.segments.find(({ key }) => key === chosen);
		if (!segment || !this.labels) {
			return;
		}
		for (const [key, { node }] of [...this.parts, ...this.keys]) {
			setAttribute(node, 'aria-pressed', String(key === chosen));
		}
		setText(this.amount, segment.amount);
		setAttribute(this.box, 'data-tone', segment.tone);
		setText(this.name, nameOf(segment.label, this.labels));
	}
}
