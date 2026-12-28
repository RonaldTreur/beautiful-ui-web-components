// The arithmetic of the charts: where a value, a point and a grid line lie.
// It has no DOM and no state.
//
// Adapted from liveline 0.0.7 (computeRange, drawSpline and pickInterval),
// MIT, Copyright (c) 2025-2026 Benji Taylor, and from the resampling in Beautiful UI at
// d89776f, components/primitives/InsightCards.tsx, MIT. See THIRD_PARTY_NOTICES.md.
// A y is in pixels of upstream's stage. An x is a share of the stage's width,
// so a chart follows its container without a script.

/** The height of upstream's stage. */
export const stageHeight = 166;

/** The width of the box a curve is drawn in. The box is stretched over the stage. */
export const curveWidth = 1000;

/** How one kind of chart lies in the stage. */
export interface Plot {
	readonly top: number;
	readonly bottom: number;
	/** How far left of the right edge the last point lies, and the first of the left edge, as a share of the width. */
	readonly lag: number;
	/** Whether the curve follows a smoothed copy of the values. */
	readonly smooth: boolean;
	/** Whether there are grid lines. */
	readonly grid: boolean;
}

/** Upstream's comparison. Its plot starts 22px lower than its padding says, under a row of toggles the port does not have. */
export const comparePlot: Plot = { top: 62, bottom: 166, lag: 0.015, smooth: true, grid: false };

/** Upstream's anomaly. */
export const anomalyPlot: Plot = { top: 34, bottom: 144, lag: 0.05, smooth: false, grid: true };

export interface Range {
	readonly min: number;
	readonly max: number;
}

export interface GridLine {
	readonly y: number;
	readonly opacity: number;
}

/** Where point `index` of `count` lies, as a share of the width. The first lies left of the stage. */
export function pointX({ lag }: Plot, index: number, count: number): number {
	return index / (count - 1) - lag;
}

/** The point of `count` that is nearest to `x`, a share of the width. */
export function nearestPoint({ lag }: Plot, x: number, count: number): number {
	return Math.min(Math.max(Math.round((x + lag) * (count - 1)), 0), count - 1);
}

/** Nine values for each step between two of `values`, on a Catmull-Rom curve through them. */
function resample(values: readonly number[]): readonly number[] {
	if (values.length < 3) {
		return values;
	}
	const perStep = 9;
	const last = values.length - 1;
	const dense: number[] = [];
	for (let index = 0; index < last; index++) {
		const p0 = values[Math.max(0, index - 1)];
		const p1 = values[index];
		const p2 = values[index + 1];
		const p3 = values[Math.min(last, index + 2)];
		for (let step = 0; step < perStep; step++) {
			const t = step / perStep;
			dense.push(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3));
		}
	}
	return [...dense, values[last]];
}

/** The values a line is drawn through. */
export function drawnValues({ smooth }: Plot, values: readonly number[]): readonly number[] {
	return smooth ? resample(values) : values;
}

/** The range of one line, with a margin of 12% on both sides. A flat line lies in the middle of its range. */
function lineRange(values: readonly number[]): Range {
	const min = values.reduce((a, b) => Math.min(a, b));
	const max = values.reduce((a, b) => Math.max(a, b));
	const margin = max > min ? (max - min) * 0.12 : 0.2;
	return { min: min - margin, max: max + margin };
}

/** The range that holds the range of every line. */
export function valueRange(lines: readonly (readonly number[])[]): Range {
	const ranges = lines.map(lineRange);
	return { min: Math.min(...ranges.map(({ min }) => min)), max: Math.max(...ranges.map(({ max }) => max)) };
}

/** Where `value` lies, in pixels from the top of the stage. */
export function valueY({ top, bottom }: Plot, { min, max }: Range, value: number): number {
	// A number so large that the margin is lost in it leaves no range.
	const share = max > min ? (value - min) / (max - min) : 0.5;
	return bottom - share * (bottom - top);
}

/**
 * The path of a curve through `values`, in a box `curveWidth` wide and as high
 * as the plot. It never turns between two values: the slopes are those of a
 * monotone cubic, and the last is flat.
 */
export function curvePath(plot: Plot, range: Range, values: readonly number[]): string {
	const last = values.length - 1;
	const ys = values.map((value) => valueY(plot, range, value) - plot.top);
	const steps = ys.slice(1).map((y, index) => y - ys[index]);
	const slopes = ys.map((_, index) => {
		if (index === 0) {
			return steps[0];
		}
		return index === last || steps[index - 1] * steps[index] <= 0 ? 0 : (steps[index - 1] + steps[index]) / 2;
	});
	for (const [index, step] of steps.entries()) {
		if (step === 0) {
			slopes[index] = 0;
			slopes[index + 1] = 0;
			continue;
		}
		const steepness = Math.hypot(slopes[index] / step, slopes[index + 1] / step);
		if (steepness > 3) {
			slopes[index] *= 3 / steepness;
			slopes[index + 1] *= 3 / steepness;
		}
	}
	const point = (index: number, y: number): string => `${(pointX(plot, index, values.length) * curveWidth).toFixed(2)} ${y.toFixed(2)}`;
	const curves = steps.map((_, index) => [
		point(index + 1 / 3, ys[index] + slopes[index] / 3),
		point(index + 2 / 3, ys[index + 1] - slopes[index + 1] / 3),
		point(index + 1, ys[index + 1]),
	].join(' '));
	return `M${point(0, ys[0])}C${curves.join(' ')}`;
}

/** The least distance between two whole grid lines, in pixels. */
const gridGap = 36;

/**
 * The grid lines of a range: whole ones at a round step, and halfway between
 * them others that fade in as the step grows from 80 to 120 pixels. All fade out
 * over the 32 pixels at the top and the bottom of the plot.
 */
export function gridLines(plot: Plot, range: Range): GridLine[] {
	const { top, bottom, grid } = plot;
	const size = range.max - range.min;
	if (!grid || size <= 0) {
		return [];
	}
	const pixels = (bottom - top) / size;
	const candidates = [[2, 2.5, 2], [2, 2, 2.5], [2.5, 2, 2]].map((divisors) => {
		let step = 10 ** Math.ceil(Math.log10(size));
		for (let index = 0; step / divisors[index % 3] * pixels >= gridGap; index++) {
			step /= divisors[index % 3];
		}
		return step;
	});
	const half = Math.min(...candidates) / 2;
	const halfOpacity = Math.min(Math.max((half * pixels - 40) / 20, 0), 1);
	const lines: GridLine[] = [];
	const first = Math.ceil(range.min / half);
	// Counted from the first, as a multiple too large to count from never grows.
	for (let count = 0; count * half <= size; count++) {
		const index = first + count;
		const y = valueY(plot, range, index * half);
		const edge = Math.min(Math.max(Math.min(y - top, bottom - y) / 32, 0), 1);
		const opacity = (index % 2 === 0 ? 1 : halfOpacity) * edge;
		if (opacity >= 0.02) {
			lines.push({ y, opacity });
		}
	}
	return lines;
}
