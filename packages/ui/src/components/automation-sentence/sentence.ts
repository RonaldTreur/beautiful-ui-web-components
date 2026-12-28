// The sentence of <bui-automation-sentence> as data: what it consists of, when
// a phrase can be completed, and what each edit makes of it. No DOM.
// Ported from Beautiful UI at d89776f, components/primitives/AutomationSentence.tsx
// (`suggest()`, `input()` and the reducer). MIT, see THIRD_PARTY_NOTICES.md.

export type AutomationKind = 'trigger' | 'filter' | 'action' | 'channel' | 'schedule';

/** A phrase that can become a tag. */
export interface AutomationOption {
	/** Identifies the option. Not empty, and used once in the list. */
	readonly id: string;
	readonly kind: AutomationKind;
	/** The phrase itself, which the person types the start of. */
	readonly label: string;
	/** Shown beside the phrase in the list of suggestions. */
	readonly hint?: string;
}

/** When a phrase may be completed, and by options of which kind. */
export interface AutomationRule {
	readonly kind: AutomationKind;
	/** Tested against the text before the phrase. Without the `g` and `y` flags, which give a pattern a state. */
	readonly after: RegExp;
	/** The least number of typed characters. 1 when left out. */
	readonly min?: number;
}

/** Text between the tags. */
export interface AutomationTextPart {
	readonly type: 'text';
	readonly text: string;
}

/** A tag. `key` is the element's own, and `option` a copy that outlives the host's list. */
export interface TokenPart {
	readonly type: 'token';
	readonly key: number;
	readonly option: AutomationOption;
}

export type Part = AutomationTextPart | TokenPart;

export interface Sentence {
	readonly parts: readonly Part[];
	/** What the field holds, at the end of the sentence. */
	readonly draft: string;
}

/** The phrase at the end of the draft that `options` can complete. */
export interface Completion {
	/** Where the phrase starts in the draft. */
	readonly start: number;
	readonly typed: string;
	readonly options: readonly AutomationOption[];
}

export type Suggest = (sentence: Sentence) => Completion | null;

const maxSuggestions = 5;

export function textOf(parts: readonly Part[]): string {
	return parts.map((part) => part.type === 'text' ? part.text : part.option.label).join('');
}

/** `parts` with `text` at the end, as part of the text that is there. */
export function appendText(parts: readonly Part[], text: string): readonly Part[] {
	if (text === '') {
		return parts;
	}
	const last = parts.at(-1);
	return last?.type === 'text'
		? [...parts.slice(0, -1), { type: 'text', text: last.text + text }]
		: [...parts, { type: 'text', text }];
}

/** The longest phrase at the end of the draft, from the start of a word, that some option starts with. */
export function suggest({ parts, draft }: Sentence, options: readonly AutomationOption[], rules: readonly AutomationRule[]): Completion | null {
	const context = textOf(parts);
	for (let start = 0; start < draft.length; start++) {
		const typed = draft.slice(start);
		if ((start > 0 && draft[start - 1] !== ' ') || typed.startsWith(' ') || typed.trim() === '') {
			continue;
		}
		const before = context + draft.slice(0, start);
		for (const { kind, after, min = 1 } of rules) {
			if (typed.length < min || !after.test(before)) {
				continue;
			}
			const matching = options.filter((option) => option.kind === kind && option.label.toLowerCase().startsWith(typed.toLowerCase()));
			if (matching.length > 0) {
				return { start, typed, options: matching.slice(0, maxSuggestions) };
			}
		}
	}
	return null;
}

/**
 * The sentence after the person changed the draft to `draft`. With `atEnd`,
 * for a caret at its end, finished words settle into the parts, and only the
 * phrase that can still be completed stays in the draft.
 */
export function typeDraft({ parts, draft: previous }: Sentence, draft: string, atEnd: boolean, complete: Suggest): Sentence {
	const last = parts.at(-1);
	// Punctuation straight after a tag takes the place of the space the tag added.
	if (previous === '' && /^[,.;:!?]/.test(draft) && last?.type === 'text' && last.text === ' ' && parts.at(-2)?.type === 'token') {
		parts = parts.slice(0, -1);
	}
	if (!atEnd) {
		return { parts, draft };
	}
	const cut = complete({ parts, draft })?.start ?? draft.lastIndexOf(' ') + 1;
	return { parts: appendText(parts, draft.slice(0, cut)), draft: draft.slice(cut) };
}

/** The sentence with `option` as a tag in place of the completed phrase, and a space after it. */
export function accept({ parts, draft }: Sentence, { start }: Completion, option: AutomationOption, key: number): Sentence {
	return {
		parts: [...appendText(parts, draft.slice(0, start)), { type: 'token', key, option }, { type: 'text', text: ' ' }],
		draft: '',
	};
}

/**
 * The sentence after Backspace at the start of the draft: without its last
 * tag, or with its last word back in the draft, less one character as a person
 * sees it: an emoji goes whole. `caret` is the caret's place in the new draft.
 */
export function deleteBack({ parts, draft }: Sentence): { sentence: Sentence; caret: number } | null {
	const last = parts.at(-1);
	if (!last) {
		return null;
	}
	const rest = parts.slice(0, -1);
	if (last.type === 'token') {
		return { sentence: { parts: rest, draft }, caret: 0 };
	}
	const text = last.text.slice(0, [...new Intl.Segmenter().segment(last.text)].at(-1)?.index);
	const cut = text.lastIndexOf(' ') + 1;
	const pulled = text.slice(cut);
	return { sentence: { parts: appendText(rest, text.slice(0, cut)), draft: pulled + draft }, caret: pulled.length };
}

export function replaceToken({ parts, draft }: Sentence, key: number, option: AutomationOption): Sentence {
	return { parts: parts.map((part) => part.type === 'token' && part.key === key ? { ...part, option } : part), draft };
}

/** The sentence without a tag. The text on both sides of it is joined, without a doubled space. */
export function removeToken({ parts, draft }: Sentence, key: number): Sentence {
	const index = parts.findIndex((part) => part.type === 'token' && part.key === key);
	if (index < 0) {
		return { parts, draft };
	}
	const before = parts.slice(0, index);
	const after = parts.slice(index + 1);
	const [previous, next] = [before.at(-1), after[0]];
	if (previous?.type !== 'text' || next?.type !== 'text') {
		return { parts: [...before, ...after], draft };
	}
	const doubled = previous.text.endsWith(' ') && next.text.startsWith(' ');
	return { parts: [...appendText(before, next.text.slice(doubled ? 1 : 0)), ...after.slice(1)], draft };
}
