// The nodes of a chart: its SVG, the cursor and the tooltip of the point under
// the pointer, and a table with every label for assistive technology.

import { resizeChildren } from '../../internal/indexed-list.js';
import { isBlank, setText } from '../../internal/text.js';
import { type Plot, type Range, curvePath, curveWidth, drawnValues, gridLines, nearestPoint, pointX, stageHeight, valueRange, valueY } from './chart.js';
import { updateKeyedViews } from './keyed-views.js';
import { type Stamp, find, setAttribute } from './nodes.js';
import type { InsightPoint, InsightTone } from './pages.js';

/** A line of a chart. All lines of one chart have the same number of points. */
export interface ChartLine {
	readonly key: string;
	readonly name: string;
	readonly tone: InsightTone;
	readonly points: readonly InsightPoint[];
}

interface LineView {
	readonly node: Element;
	readonly curve: Element;
	readonly level: Element;
	readonly dots: readonly Element[];
}

interface TipView {
	readonly node: HTMLElement;
	readonly text: HTMLElement;
}

interface RowView {
	readonly node: HTMLElement;
}

/** The text of a point: its label, or its value as a plain number when the label shows nothing. */
export function pointLabel({ label, value }: InsightPoint): string {
	return isBlank(label) ? String(value) : label;
}

function percent(share: number): string {
	return `${Number((share * 100).toFixed(4))}%`;
}

function createCell(): HTMLElement {
	return document.createElement('td');
}

export class ChartView {
	readonly node: HTMLElement;

	private readonly drawing: SVGElement;
	private readonly grid: Element;
	private readonly baseline: Element;
	private readonly cursor: HTMLElement;
	private readonly tooltip: HTMLElement;
	private readonly table: HTMLElement;
	private readonly rowList: HTMLElement;

	private readonly lineViews = new Map<string, LineView>();
	private readonly tips = new Map<string, TipView>();
	private readonly rows = new Map<string, RowView>();

	private lines: readonly ChartLine[] = [];

	constructor(private readonly stamp: Stamp, private readonly plot: Plot) {
		this.node = stamp('chart-template');
		this.drawing = find<SVGElement>(this.node, '.drawing');
		this.grid = find<Element>(this.node, '.grid');
		this.baseline = find<Element>(this.node, '.baseline');
		this.cursor = find(this.node, '.cursor');
		this.tooltip = find(this.node, '.tooltip');
		this.table = find(this.node, 'table');
		this.rowList = find(this.node, 'tbody');
	}

	/** Draws `lines` and hides the cursor. `name` names the chart and its table. */
	update(lines: readonly ChartLine[], name: string): void {
		this.lines = lines;
		this.showPoint(null);
		this.drawing.setAttribute('aria-label', name);
		this.table.setAttribute('aria-label', name);
		const values = lines.map(({ points }) => drawnValues(this.plot, points.map(({ value }) => value)));
		const range = valueRange(values);
		this.updateGrid(range);
		updateKeyedViews({
			list: this.drawing,
			views: this.lineViews,
			items: lines,
			start: this.grid,
			create: () => this.createLine(),
			update: (view, { tone }, index) => this.updateLine(view, tone, values[index], range),
		});
		this.updateTips();
		this.updateTable();
	}

	/** Shows the point nearest to `clientX`, or none for null. Returns its index. */
	showPoint(clientX: number | null): number | null {
		const { cursor, tooltip, lines, plot } = this;
		cursor.hidden = clientX === null;
		tooltip.hidden = clientX === null;
		if (clientX === null) {
			return null;
		}
		const { left, width } = this.node.getBoundingClientRect();
		const count = lines[0].points.length;
		const index = nearestPoint(plot, (clientX - left) / width, count);
		// The first point lies left of the stage.
		const x = Math.max(pointX(plot, index, count), 0);
		cursor.style.left = percent(x);
		for (const { key, points } of lines) {
			const tip = this.tips.get(key);
			if (tip) {
				setText(tip.text, pointLabel(points[index]));
			}
		}
		// Upstream's limits, and for a wide tooltip those that keep it on the stage.
		const half = tooltip.getBoundingClientRect().width / width / 2;
		tooltip.style.left = percent(Math.min(Math.max(x, 0.28, half), 0.72, 1 - half));
		return index;
	}

	private updateGrid(range: Range): void {
		const lines = gridLines(this.plot, range);
		while (this.grid.children.length > lines.length) {
			this.grid.lastElementChild?.remove();
		}
		while (this.grid.children.length < lines.length) {
			this.grid.append(this.baseline.cloneNode());
		}
		for (const [index, { y, opacity }] of lines.entries()) {
			const line = this.grid.children[index];
			line.setAttribute('class', 'grid-line');
			placeLine(line, y);
			line.setAttribute('opacity', opacity.toFixed(3));
		}
		placeLine(this.baseline, this.plot.bottom);
	}

	private createLine(): LineView {
		const { top, bottom } = this.plot;
		const node = this.stamp<Element>('line-template');
		const box = find<Element>(node, '.curve-box');
		box.setAttribute('viewBox', `0 0 ${curveWidth} ${bottom - top}`);
		box.setAttribute('y', percent(top / stageHeight));
		box.setAttribute('height', percent((bottom - top) / stageHeight));
		return { node, curve: find<Element>(node, '.curve'), level: find<Element>(node, '.level'), dots: [...node.querySelectorAll('circle')] };
	}

	private updateLine({ node, curve, level, dots }: LineView, tone: InsightTone, values: readonly number[], range: Range): void {
		const last = values.length - 1;
		const y = valueY(this.plot, range, values[last]);
		setAttribute(node, 'data-tone', tone);
		setAttribute(curve, 'd', curvePath(this.plot, range, values));
		placeLine(level, y);
		for (const dot of dots) {
			setAttribute(dot, 'cx', percent(pointX(this.plot, last, values.length)));
			setAttribute(dot, 'cy', percent(y / stageHeight));
		}
	}

	private updateTips(): void {
		updateKeyedViews({
			list: this.tooltip,
			views: this.tips,
			items: this.lines,
			create: (): TipView => {
				const node = this.stamp('tip-template');
				return { node, text: find(node, '.tip-text') };
			},
			update: ({ node }, { tone }) => setAttribute(node, 'data-tone', tone),
		});
	}

	private updateTable(): void {
		updateKeyedViews({
			list: this.rowList,
			views: this.rows,
			items: this.lines,
			create: (): RowView => ({ node: this.stamp('row-template') }),
			update: ({ node }, { name, points }) => {
				// The first cell is the row's heading.
				const [heading, ...cells] = resizeChildren(node, points.length + 1, createCell);
				setText(heading, name);
				for (const [index, cell] of cells.entries()) {
					setText(cell, pointLabel(points[index]));
				}
			},
		});
	}
}

/** Puts a line that spans the stage at `y`. */
function placeLine(line: Element, y: number): void {
	const at = percent(y / stageHeight);
	setAttribute(line, 'y1', at);
	setAttribute(line, 'y2', at);
}
