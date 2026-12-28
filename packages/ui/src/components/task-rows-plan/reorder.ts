// Dragging a row of a list to another place, as upstream's useReorder() does:
// the row follows the pointer, the others glide aside, and the list hears of
// it once, when the row has landed. The pointer rules are those of decision
// 0029.

const glideMs = 180;
const glide = `translate ${glideMs}ms cubic-bezier(0.2, 0, 0, 1)`;

/** How far the pointer travels before the row follows, in pixels. */
const threshold = 4;

export function reducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface Drag {
	readonly pointerId: number;
	readonly handle: HTMLElement;
	readonly row: HTMLElement;
	readonly rows: readonly HTMLElement[];
	readonly from: number;
	to: number;
	readonly startY: number;
	moved: boolean;
	/** The timer of a row that glides to its place after the release. */
	landing: number | undefined;
}

/** Where the row lies, from its own place, once it has the place `index`. */
function offsetTo({ row, rows, from }: Drag, index: number): number {
	const target = rows[index];
	return index > from
		? target.offsetTop + target.offsetHeight - row.offsetTop - row.offsetHeight
		: target.offsetTop - row.offsetTop;
}

/** A pull past the end gives less and less, up to 14px. */
const give = (over: number): number => (over * 14) / (over + 40);

/**
 * One drag at a time over the rows of a list, whose parent is their
 * `offsetParent`. `onMove` gets the places a row went from and to. It puts the
 * rows in their new order at once, and the offsets go in the same task.
 */
export class RowReorder {
	private drag: Drag | null = null;

	constructor(private readonly onMove: (from: number, to: number) => void) {}

	/** Whether a pointer holds a row. A row that is landing is let go. */
	get held(): boolean {
		return this.drag !== null && this.drag.landing === undefined;
	}

	/** Takes hold of `row` by its handle, which captures the pointer. */
	start(event: PointerEvent, handle: HTMLElement, row: HTMLElement, rows: readonly HTMLElement[]): void {
		handle.setPointerCapture(event.pointerId);
		const from = rows.indexOf(row);
		this.drag = { pointerId: event.pointerId, handle, row, rows, from, to: from, startY: event.clientY, moved: false, landing: undefined };
	}

	move(event: PointerEvent): void {
		const { drag } = this;
		if (!drag || drag.pointerId !== event.pointerId || drag.landing !== undefined) {
			return;
		}
		if ((event.buttons & 1) === 0) {
			// The primary button is up while another is down, which sends no pointerup.
			this.land(event);
			return;
		}
		const { row, rows, from } = drag;
		// An ancestor may be zoomed: work in the row's own pixels.
		const zoom = row.getBoundingClientRect().height / row.offsetHeight || 1;
		let dy = (event.clientY - drag.startY) / zoom;
		if (!drag.moved) {
			if (Math.abs(dy) < threshold) {
				return;
			}
			drag.moved = true;
			row.toggleAttribute('data-dragging', true);
			for (const other of rows) {
				if (other !== row) {
					other.style.transition = reducedMotion() ? 'none' : glide;
				}
			}
		}
		const min = offsetTo(drag, 0);
		const max = offsetTo(drag, rows.length - 1);
		// Upstream keeps this between the ends, where it can meet the first and the last place but not pass them (decision 0033).
		const middle = row.offsetTop + row.offsetHeight / 2 + dy;
		if (dy < min) {
			dy = min - give(min - dy);
		} else if (dy > max) {
			dy = max + give(dy - max);
		}
		row.style.translate = `0 ${dy}px`;

		let to = from;
		for (const [index, other] of rows.entries()) {
			const center = other.offsetTop + other.offsetHeight / 2;
			if (index < from && middle < center) {
				to = Math.min(to, index);
			} else if (index > from && middle > center) {
				to = Math.max(to, index);
			}
		}
		if (to === drag.to) {
			return;
		}
		drag.to = to;
		for (const [index, other] of rows.entries()) {
			if (other !== row) {
				const shift = index > from && index <= to ? -1 : index < from && index >= to ? 1 : 0;
				other.style.translate = shift === 0 ? '' : `0 ${shift * row.offsetHeight}px`;
			}
		}
	}

	/** Release, cancel and lost capture: the row glides to the place it reached, and then has it. */
	land(event: PointerEvent): void {
		const { drag } = this;
		if (!drag || drag.pointerId !== event.pointerId || drag.landing !== undefined) {
			return;
		}
		if (!drag.moved || reducedMotion()) {
			this.finish();
			return;
		}
		drag.row.style.transition = glide;
		drag.row.style.translate = `0 ${offsetTo(drag, drag.to)}px`;
		drag.landing = window.setTimeout(() => this.finish(), glideMs);
	}

	/** Ends the drag at once. The row has the place it reached, unless `keep` is false. */
	finish(keep = true): void {
		const { drag } = this;
		if (!drag) {
			return;
		}
		this.drag = null;
		window.clearTimeout(drag.landing);
		if (drag.handle.hasPointerCapture(drag.pointerId)) {
			drag.handle.releasePointerCapture(drag.pointerId);
		}
		for (const row of drag.rows) {
			row.style.transition = '';
			row.style.translate = '';
		}
		drag.row.removeAttribute('data-dragging');
		if (keep && drag.to !== drag.from) {
			this.onMove(drag.from, drag.to);
		}
	}
}
