// Records what a page draws and asks for: WebGL contexts, animation frames,
// copies to a 2D canvas, and the observers and media query listeners that
// tests/support/pending.ts does not count. Install it before the page loads.

import { type Page } from '@playwright/test';

declare global {
	interface Window {
		drawing?: {
			/** How often the page asked for a WebGL context. */
			attempts: number;
			/** Every WebGL context the page got, in order. */
			contexts: WebGLRenderingContext[];
			/** Animation frames that ran. */
			frames: number;
			/** Animation frames asked for and not run yet. */
			waiting: number;
			/** Copies to each 2D canvas. */
			copies: Map<HTMLCanvasElement | OffscreenCanvas, number>;
			/** Elements that intersection observers watch. */
			watched: number;
			/** Listeners on media queries. */
			mediaListeners: number;
			/** Loses the last context, as the browser may, and restores it. */
			lose: () => void;
			restore: () => void;
		};
	}
}

/** With `webgl: false`, the page gets no WebGL context. With `shaders: false`, no shader builds in it. */
export async function trackDrawing(page: Page, { webgl = true, shaders = true } = {}): Promise<void> {
	await page.addInitScript(({ webgl, shaders }) => {
		let extension: WEBGL_lose_context | null = null;
		const drawing: NonNullable<Window['drawing']> = {
			attempts: 0,
			contexts: [],
			frames: 0,
			waiting: 0,
			copies: new Map(),
			watched: 0,
			mediaListeners: 0,
			lose: () => {
				extension = drawing.contexts.at(-1)?.getExtension('WEBGL_lose_context') ?? null;
				extension?.loseContext();
			},
			restore: () => extension?.restoreContext(),
		};
		window.drawing = drawing;

		const { getContext } = HTMLCanvasElement.prototype;
		HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
			drawing.attempts += type === 'webgl' ? 1 : 0;
			if (type === 'webgl' && !webgl) {
				return null;
			}
			const context = (getContext as (type: string, options?: unknown) => RenderingContext | null).call(this, type, options);
			if (context instanceof WebGLRenderingContext && !drawing.contexts.includes(context)) {
				drawing.contexts.push(context);
			}
			return context;
		} as typeof getContext;

		if (!shaders) {
			const { shaderSource } = WebGLRenderingContext.prototype;
			WebGLRenderingContext.prototype.shaderSource = function (shader) {
				shaderSource.call(this, shader, 'not a shader');
			};
		}

		const { requestAnimationFrame: request, cancelAnimationFrame: cancel } = window;
		const waiting = new Set<number>();
		window.requestAnimationFrame = (callback) => {
			const frame = request((time) => {
				waiting.delete(frame);
				drawing.waiting = waiting.size;
				drawing.frames++;
				callback(time);
			});
			waiting.add(frame);
			drawing.waiting = waiting.size;
			return frame;
		};
		window.cancelAnimationFrame = (frame) => {
			waiting.delete(frame);
			drawing.waiting = waiting.size;
			cancel(frame);
		};

		const { drawImage } = CanvasRenderingContext2D.prototype;
		CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
			drawing.copies.set(this.canvas, (drawing.copies.get(this.canvas) ?? 0) + 1);
			(drawImage as (...args: unknown[]) => void).apply(this, args);
		};

		const { observe, disconnect } = IntersectionObserver.prototype;
		const watched = new Map<IntersectionObserver, number>();
		const count = (): void => {
			drawing.watched = [...watched.values()].reduce((sum, targets) => sum + targets, 0);
		};
		IntersectionObserver.prototype.observe = function (target) {
			watched.set(this, (watched.get(this) ?? 0) + 1);
			count();
			observe.call(this, target);
		};
		IntersectionObserver.prototype.disconnect = function () {
			watched.delete(this);
			count();
			disconnect.call(this);
		};

		const { addEventListener: add, removeEventListener: remove } = EventTarget.prototype;
		EventTarget.prototype.addEventListener = function (...args: Parameters<EventTarget['addEventListener']>) {
			drawing.mediaListeners += this instanceof MediaQueryList ? 1 : 0;
			add.apply(this, args);
		};
		EventTarget.prototype.removeEventListener = function (...args: Parameters<EventTarget['removeEventListener']>) {
			drawing.mediaListeners -= this instanceof MediaQueryList ? 1 : 0;
			remove.apply(this, args);
		};
	}, { webgl, shaders });
}
