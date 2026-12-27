// The CredentialSetup datasets: field definitions, hints, and the parts that
// test values are built from. The catalog page and the tests import this file.
// Upstream's component takes no data, so the reference route needs none of it.
//
// It holds no value. `buildValue()` joins the parts when a test runs, so the
// repository stores nothing that looks like a whole credential. Everything is
// synthetic.
//
// `demo` copies the labels, texts and rules of upstream's CredentialSetup
// (components/primitives/CredentialSetup.tsx at d89776f: `LABEL`, `WHERE`,
// `kindOf`, `problem` and `slackAccepts`). MIT, see THIRD_PARTY_NOTICES.md.
// The other fields belong to a made-up service, and their values follow no
// real vendor's format.

export interface Field {
	readonly name: string;
	readonly label: string;
	readonly where?: string;
	readonly placeholder?: string;
	readonly masked?: boolean;
	readonly recognize?: (value: string) => boolean;
	readonly check?: (value: string) => string | null;
	readonly movedMessage?: string;
}

export type Hints = Readonly<Record<string, string>>;

export interface Dataset {
	readonly service: string;
	readonly setupHref: string;
	readonly fields: readonly Field[];
	readonly hints: Hints;
	/** What the service answers, by field name. No entry means that it accepts the values. */
	readonly verify: (values: Hints) => Hints;
}

/** How long upstream's fake check takes, in milliseconds (`CHECK_MS`). */
export const checkMs = 1600;

const tokenField: Field = {
	name: 'token',
	label: 'Bot token',
	where: 'OAuth & Permissions',
	placeholder: 'xoxb-…',
	recognize: (value) => value.startsWith('xoxb-'),
	check: (value) => {
		if (!value) {
			return 'Paste the bot token from OAuth & Permissions.';
		}
		if (value.startsWith('xoxp-')) {
			return 'That\'s a user token. Copy the bot token, which starts with xoxb-.';
		}
		if (!value.startsWith('xoxb-')) {
			return 'Bot tokens start with xoxb-. Copy it again from OAuth & Permissions.';
		}
		return /\s/.test(value) || value.length < 24 ? 'This token looks cut off. Copy the whole value.' : null;
	},
	movedMessage: 'That was your bot token, so it\'s been moved here.',
};

const secretField: Field = {
	name: 'secret',
	label: 'Signing secret',
	where: 'Basic Information',
	placeholder: '32 characters',
	recognize: (value) => /^[a-f0-9]{32}$/i.test(value),
	check: (value) => {
		if (!value) {
			return 'Paste the signing secret from Basic Information.';
		}
		if (!/^[a-f0-9]+$/i.test(value)) {
			return 'Signing secrets only use a–f and numbers. Copy it again from Basic Information.';
		}
		return value.length === 32 ? null : `Signing secrets are 32 characters; this has ${value.length}. Copy the whole value.`;
	},
	movedMessage: 'That was your signing secret, so it\'s been moved here.',
};

const demo: Dataset = {
	service: 'Slack',
	setupHref: 'https://api.slack.com/apps',
	fields: [tokenField, secretField],
	hints: { token: 'xoxb-••••••••3f9a', secret: '••••••••5e5e' },
	verify: ({ token }): Hints => /^xoxb-\d{6,}-\d{6,}-[A-Za-z0-9]{16,}$/.test(token)
		? {}
		: { token: 'Slack didn\'t recognise this token. Copy it again from OAuth & Permissions.' },
};

/** Without a `check`, so it only has to be filled, and without a `recognize`. */
const siteField: Field = { name: 'site', label: 'Site', where: 'Account page', placeholder: 'north' };

const keyField: Field = {
	name: 'key',
	label: 'Access key',
	where: 'Keys page',
	masked: true,
	recognize: (value) => value.startsWith('harbor/key/'),
	check: (value) => value.startsWith('harbor/key/') ? null : 'Access keys start with harbor/key/.',
};

const phraseField: Field = {
	name: 'phrase',
	label: 'Pass phrase',
	recognize: (value) => value.startsWith('harbor/phrase/'),
};

const harbor = {
	service: 'Harborlight',
	setupHref: 'https://harborlight.example/keys',
	verify: () => ({}),
};

export const credentialSetupDatasets = {
	demo,
	one: { ...harbor, fields: [keyField], hints: { key: '••••lamp' } },
	two: { ...harbor, fields: [keyField, phraseField], hints: { key: '••••lamp', phrase: '••••tide' } },
	three: { ...harbor, fields: [siteField, keyField, phraseField], hints: { site: 'north', key: '••••lamp', phrase: '••••tide' } },
} as const satisfies Record<string, Dataset>;

export type CredentialSetupDatasetName = keyof typeof credentialSetupDatasets;

export const credentialSetupDatasetNames = ['demo', 'one', 'two', 'three'] as const satisfies readonly CredentialSetupDatasetName[];

/** The parts of each value: joined with the separator, and repeated where it says so. */
const valueParts = {
	/** Upstream's rules accept it, and so does its fake service. */
	token: { parts: ['xoxb', '000000', '000000', 'syntheticTestValue3f9a'], separator: '-' },
	/** Upstream's local rules accept it, and its fake service does not. */
	unknownToken: { parts: ['xoxb', 'synthetic', 'unknown', 'value'], separator: '-' },
	/** Upstream's local rules tell what is wrong with it. */
	shortToken: { parts: ['xoxb', 'short'], separator: '-' },
	secret: { parts: Array<string>(16).fill('5e'), separator: '' },
	site: { parts: ['north'], separator: '' },
	key: { parts: ['harbor', 'key', 'synthetic', 'lamp'], separator: '/' },
	phrase: { parts: ['harbor', 'phrase', 'synthetic', 'tide'], separator: '/' },
} as const;

export type ValueName = keyof typeof valueParts;

/** Builds a synthetic value. */
export function buildValue(name: ValueName): string {
	const { parts, separator } = valueParts[name];
	return parts.join(separator);
}
