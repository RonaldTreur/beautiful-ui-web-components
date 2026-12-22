// Small text helpers that components share. StreamingText and ThinkingState
// both show host-supplied text in nodes they keep.

/** Whether text shows nothing: only white space and characters that render as nothing, such as a zero-width space. */
export function isBlank(text: string): boolean {
	return /^[\s\p{Default_Ignorable_Code_Point}]*$/u.test(text);
}

/** Writes `text` into `node` only when it differs, so a selection inside it survives an update that changes nothing. */
export function setText(node: Node, text: string): void {
	if (node.textContent !== text) {
		node.textContent = text;
	}
}
