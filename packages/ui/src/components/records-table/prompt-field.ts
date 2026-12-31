// The prompt field in the panel of a <bui-records-table> column: editable
// plain text, in which a mention of a column is a chip. The browser edits it,
// and this reads and writes its nodes.

import { setText } from '../../internal/text.js';
import { type RecordsTablePromptPart, isSamePrompt, joinPrompt } from './config.js';

export class PromptField {
	/** What the field last showed for the host, or last reported to it. */
	private known: readonly RecordsTablePromptPart[] = [];

	/** `onLeave` runs when the field loses focus. */
	constructor(readonly node: HTMLElement, private readonly onLeave: () => void) {}

	connect(): void {
		this.node.addEventListener('input', this.tidy);
		this.node.addEventListener('blur', this.onLeave);
	}

	disconnect(): void {
		this.node.removeEventListener('input', this.tidy);
		this.node.removeEventListener('blur', this.onLeave);
	}

	/**
	 * Shows `prompt`. Unless it differs from what the field last showed or
	 * reported, the text and the caret stay as the person left them. `labelOf`
	 * gives a chip its text.
	 */
	show(prompt: readonly RecordsTablePromptPart[], labelOf: (key: string) => string): void {
		if (!isSamePrompt(prompt, this.known)) {
			this.known = prompt;
			this.node.replaceChildren(...prompt.map((part) => typeof part === 'string' ? document.createTextNode(part) : createChip(part.column)));
			const last = prompt.at(-1);
			if (typeof last === 'string' && last.endsWith('\n')) {
				// A line break shows only when something follows it.
				this.node.append(document.createElement('br'));
			}
			this.tidy();
		}
		for (const chip of this.node.querySelectorAll<HTMLElement>('[data-column]')) {
			setText(chip, labelOf(chip.dataset.column ?? ''));
		}
	}

	/** Empties the field, so that the next prompt is written whatever it is. */
	clear(): void {
		this.known = [];
		this.node.replaceChildren();
		this.tidy();
	}

	/** The prompt when the person changed it since it was last shown or reported, and otherwise null. Counts as a report. */
	takeChange(): readonly RecordsTablePromptPart[] | null {
		const prompt = this.read();
		if (isSamePrompt(prompt, this.known)) {
			return null;
		}
		this.known = prompt;
		return prompt;
	}

	private read(): readonly RecordsTablePromptPart[] {
		const parts = readParts(this.node);
		const last = parts.at(-1);
		// A line break at the very end only gives the caret a line to stand on, and shows nothing.
		return joinPrompt(typeof last === 'string' && last.endsWith('\n') ? [...parts.slice(0, -1), last.slice(0, -1)] : parts);
	}

	/** Keeps the end of the field a place for the caret, and says whether the placeholder shows. */
	private readonly tidy = (): void => {
		const last = this.node.lastChild;
		if (last instanceof HTMLElement && last.dataset.column !== undefined) {
			// Firefox takes no text right after a chip that ends the field.
			this.node.append(document.createElement('br'));
		}
		this.node.toggleAttribute('data-empty', this.read().length === 0);
	};
}

/** A mention, which the caret passes over and Backspace deletes as one. */
function createChip(key: string): HTMLElement {
	const chip = document.createElement('span');
	chip.className = 'chip';
	chip.contentEditable = 'false';
	chip.dataset.column = key;
	return chip;
}

function readParts(node: Node): readonly RecordsTablePromptPart[] {
	return joinPrompt([...node.childNodes].flatMap((child): readonly RecordsTablePromptPart[] => {
		if (child instanceof HTMLElement && child.dataset.column !== undefined) {
			return [{ column: child.dataset.column }];
		}
		return child instanceof HTMLBRElement ? ['\n'] : child instanceof Text ? [child.data] : readParts(child);
	}));
}
