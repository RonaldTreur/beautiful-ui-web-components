// Expected CredentialSetup outcomes, written from upstream's behavior as
// observed and from the contract in decision 0028. Both sides show the same.
// What a field holds is named by the value it was built from, never written.

import type { ValueName } from './dataset.ts';

export interface ShownField {
	/** The value the field holds, or '' for none. `text` is any other text a test typed. */
	readonly value: ValueName | '' | { readonly text: string };
	/** The text under the field, or '' when its note is folded away. */
	readonly note: string;
	readonly invalid: boolean;
	readonly readOnly: boolean;
}

export interface Shown {
	readonly heading: string;
	/** The names of the link and the buttons that can be used, in order. */
	readonly controls: readonly string[];
	/** The fields of the form, or null while it is folded away. */
	readonly fields: readonly ShownField[] | null;
	readonly status: string;
	/** Label and hint of each row of the summary, or null while it is folded away. */
	readonly saved: ReadonlyArray<readonly [label: string, hint: string]> | null;
}

export const emptyField: ShownField = { value: '', note: '', invalid: false, readOnly: false };

export const start: Shown = {
	heading: 'Connect Slack',
	controls: ['Open Slack', 'Connect'],
	fields: [emptyField, emptyField],
	status: '',
	saved: null,
};

/** The same form while saved credentials can be returned to. */
export const replacing: Shown = { ...start, controls: ['Open Slack', 'Cancel', 'Connect'] };

export const connected: Shown = {
	heading: 'Slack connected',
	controls: ['Replace keys'],
	fields: null,
	status: '',
	saved: [['Bot token', 'xoxb-••••••••3f9a'], ['Signing secret', '••••••••5e5e']],
};

export const filled: Shown = { ...start, fields: [{ ...emptyField, value: 'token' }, { ...emptyField, value: 'secret' }] };

export const checking: Shown = {
	...filled,
	status: 'Checking with Slack…',
	fields: [{ ...emptyField, value: 'token', readOnly: true }, { ...emptyField, value: 'secret', readOnly: true }],
};

export const notes = {
	tokenMoved: 'That was your bot token, so it\'s been moved here.',
	secretMoved: 'That was your signing secret, so it\'s been moved here.',
	tokenEmpty: 'Paste the bot token from OAuth & Permissions.',
	secretEmpty: 'Paste the signing secret from Basic Information.',
	tokenShort: 'This token looks cut off. Copy the whole value.',
	tokenUnknown: 'Slack didn\'t recognise this token. Copy it again from OAuth & Permissions.',
} as const;

export function withNote(value: ShownField['value'], note: string): ShownField {
	return { ...emptyField, value, note };
}

export function withError(value: ShownField['value'], note: string): ShownField {
	return { ...emptyField, value, note, invalid: true };
}
