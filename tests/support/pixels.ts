// PNG comparison and pixel sampling, done by the browser under test with a
// canvas, so the suite needs no image library. Images go in and out as base64.

import { type Page } from '@playwright/test';

export type Rgba = [number, number, number, number];

/**
 * A reviewed difference: inside the rectangle, up to `pixels` pixels may each
 * differ by up to `channel` in any colour channel. Coordinates are in image pixels.
 */
export interface Allowance {
	x: number;
	y: number;
	width: number;
	height: number;
	channel: number;
	pixels: number;
}

export interface PngComparison {
	/** Width and height of each image. */
	sizes: { first: [number, number]; second: [number, number] };
	/** Pixels that differ and no allowance covers. Every pixel when the sizes differ. */
	differing: number;
	/** The largest difference in any channel of those pixels, 0–255. */
	largest: number;
	/** How many differing pixels each allowance covered, in order. */
	allowed: number[];
	total: number;
	/** The smallest rectangle holding every uncovered differing pixel, when the sizes match and some differ. */
	region?: { x: number; y: number; width: number; height: number };
	/** The second image faded, with each uncovered differing pixel painted magenta. Absent when the sizes differ. */
	diff?: Buffer;
}

/** The colour of each pixel at `points` in a PNG. */
export async function samplePixels(page: Page, png: Buffer, points: readonly [number, number][]): Promise<Rgba[]> {
	return page.evaluate(async ({ data, points }) => {
		const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
		const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
		const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
		const context = canvas.getContext('2d');
		if (!context) {
			throw new Error('No 2D canvas context.');
		}
		context.drawImage(bitmap, 0, 0);
		return points.map(([x, y]) => {
			const [r, g, b, a] = context.getImageData(Math.round(x), Math.round(y), 1, 1).data;
			return [r, g, b, a] as [number, number, number, number];
		});
	}, { data: png.toString('base64'), points });
}

/**
 * Compares two PNGs pixel by pixel. A pixel that differs counts against the
 * first allowance whose rectangle holds it, whose channel limit it keeps to and
 * which has pixels left; otherwise it is a difference.
 */
export async function comparePngs(page: Page, first: Buffer, second: Buffer, allowances: readonly Allowance[] = []): Promise<PngComparison> {
	const result = await page.evaluate(async ({ first, second, allowances }) => {
		const decode = async (data: string) => {
			const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
			const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
			const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
			const context = canvas.getContext('2d');
			if (!context) {
				throw new Error('No 2D canvas context.');
			}
			context.drawImage(bitmap, 0, 0);
			return { width: bitmap.width, height: bitmap.height, pixels: context.getImageData(0, 0, bitmap.width, bitmap.height) };
		};
		const a = await decode(first);
		const b = await decode(second);
		const sizes = { first: [a.width, a.height] as [number, number], second: [b.width, b.height] as [number, number] };
		if (a.width !== b.width || a.height !== b.height) {
			const total = Math.max(a.width * a.height, b.width * b.height);
			return { sizes, differing: total, largest: 255, allowed: allowances.map(() => 0), total, region: undefined, diff: undefined };
		}
		const out = new ImageData(a.width, a.height);
		let differing = 0;
		let largest = 0;
		const allowed = allowances.map(() => 0);
		const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
		for (let index = 0; index < a.pixels.data.length; index += 4) {
			let difference = 0;
			for (let channel = 0; channel < 4; channel++) {
				difference = Math.max(difference, Math.abs(a.pixels.data[index + channel] - b.pixels.data[index + channel]));
			}
			const x = (index / 4) % a.width;
			const y = Math.floor(index / 4 / a.width);
			let same = difference === 0;
			if (!same) {
				const covering = allowances.findIndex((allowance, at) => x >= allowance.x && x < allowance.x + allowance.width
					&& y >= allowance.y && y < allowance.y + allowance.height
					&& difference <= allowance.channel && allowed[at] < allowance.pixels);
				if (covering >= 0) {
					allowed[covering]++;
					same = true;
				}
			}
			if (same) {
				// A faded copy, so the differences stand out.
				for (let channel = 0; channel < 3; channel++) {
					out.data[index + channel] = 255 - (255 - b.pixels.data[index + channel]) * 0.25;
				}
			} else {
				differing++;
				largest = Math.max(largest, difference);
				out.data.set([255, 0, 255], index);
				bounds.left = Math.min(bounds.left, x);
				bounds.top = Math.min(bounds.top, y);
				bounds.right = Math.max(bounds.right, x);
				bounds.bottom = Math.max(bounds.bottom, y);
			}
			out.data[index + 3] = 255;
		}
		const canvas = new OffscreenCanvas(a.width, a.height);
		canvas.getContext('2d')?.putImageData(out, 0, 0);
		const blob = await canvas.convertToBlob({ type: 'image/png' });
		const diffBytes = new Uint8Array(await blob.arrayBuffer());
		let binary = '';
		for (const byte of diffBytes) {
			binary += String.fromCharCode(byte);
		}
		const region = differing === 0 ? undefined : {
			x: bounds.left,
			y: bounds.top,
			width: bounds.right - bounds.left + 1,
			height: bounds.bottom - bounds.top + 1,
		};
		return { sizes, differing, largest, allowed, total: a.width * a.height, region, diff: btoa(binary) };
	}, { first: first.toString('base64'), second: second.toString('base64'), allowances: [...allowances] });
	return { ...result, diff: result.diff === undefined ? undefined : Buffer.from(result.diff, 'base64') };
}
