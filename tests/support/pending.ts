// Counts what a page has pending: timeouts, intervals, animation frames, resize
// observations and listeners on nodes inside shadow roots, so a test can show
// that detaching an element leaves nothing behind. Install it before the
// page's own scripts run.

import { type Page } from '@playwright/test';

export interface Pending {
	timeouts: number;
	intervals: number;
	frames: number;
	observed: number;
	listeners: number;
}

declare global {
	interface Window {
		pendingWork?: () => Pending;
	}
}

export async function trackPending(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const timeouts = new Set<number>();
		const intervals = new Set<number>();
		const frames = new Set<number>();
		const observed = new Map<ResizeObserver, Set<Element>>();
		const listeners = new Set<string>();
		const ids = new WeakMap<object, number>();
		let next = 0;
		const id = (value: object): number => {
			if (!ids.has(value)) {
				ids.set(value, next++);
			}
			return ids.get(value) ?? -1;
		};
		const { setTimeout: set, clearTimeout: clear, requestAnimationFrame: request, cancelAnimationFrame: cancel } = window;
		window.setTimeout = ((handler: TimerHandler, delay?: number, ...rest: unknown[]) => {
			const timer = set(() => {
				timeouts.delete(timer);
				if (typeof handler === 'function') {
					handler(...rest);
				}
			}, delay);
			timeouts.add(timer);
			return timer;
		}) as typeof window.setTimeout;
		window.clearTimeout = ((timer?: number) => {
			if (timer !== undefined) {
				timeouts.delete(timer);
			}
			clear(timer);
		}) as typeof window.clearTimeout;
		const { setInterval: repeat, clearInterval: stop } = window;
		window.setInterval = ((handler: TimerHandler, delay?: number, ...rest: unknown[]) => {
			const timer = repeat(handler, delay, ...rest);
			intervals.add(timer);
			return timer;
		}) as typeof window.setInterval;
		window.clearInterval = ((timer?: number) => {
			if (timer !== undefined) {
				intervals.delete(timer);
			}
			stop(timer);
		}) as typeof window.clearInterval;
		window.requestAnimationFrame = (callback: FrameRequestCallback) => {
			const frame = request((time) => {
				frames.delete(frame);
				callback(time);
			});
			frames.add(frame);
			return frame;
		};
		window.cancelAnimationFrame = (frame: number) => {
			frames.delete(frame);
			cancel(frame);
		};
		const { observe, unobserve, disconnect } = ResizeObserver.prototype;
		ResizeObserver.prototype.observe = function (target: Element, options?: ResizeObserverOptions) {
			observed.set(this, (observed.get(this) ?? new Set()).add(target));
			observe.call(this, target, options);
		};
		ResizeObserver.prototype.unobserve = function (target: Element) {
			observed.get(this)?.delete(target);
			unobserve.call(this, target);
		};
		ResizeObserver.prototype.disconnect = function () {
			observed.delete(this);
			disconnect.call(this);
		};
		const { addEventListener: add, removeEventListener: remove } = EventTarget.prototype;
		const key = (target: EventTarget, type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions) =>
			`${id(target)} ${type} ${listener ? id(listener) : 'null'} ${typeof options === 'boolean' ? options : Boolean(options?.capture)}`;
		EventTarget.prototype.addEventListener = function (type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions) {
			if (this instanceof Node && this.getRootNode() instanceof ShadowRoot) {
				listeners.add(key(this, type, listener, options));
			}
			add.call(this, type, listener, options);
		};
		EventTarget.prototype.removeEventListener = function (type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions) {
			listeners.delete(key(this, type, listener, options));
			remove.call(this, type, listener, options);
		};
		window.pendingWork = () => ({
			timeouts: timeouts.size,
			intervals: intervals.size,
			frames: frames.size,
			observed: [...observed.values()].reduce((sum, targets) => sum + targets.size, 0),
			listeners: listeners.size,
		});
	});
}

export async function pending(page: Page): Promise<Pending> {
	return page.evaluate(() => {
		if (!window.pendingWork) {
			throw new Error('trackPending() was not installed before the page loaded.');
		}
		return window.pendingWork();
	});
}
