// The shared AgentAvatar datasets. The React reference route and the catalog
// page both import this file, so both sides render the same input. Synthetic
// data only: the first five names are the roster of upstream's demo.

export const avatarStates = ['idle', 'working', 'waiting'] as const;
export type AvatarState = typeof avatarStates[number];

/** The salts the fixtures take in their URL. */
export const saltNames = ['0', '1', '2', '7'] as const;
export type SaltName = typeof saltNames[number];

export interface AvatarEntry {
	readonly name: string;
	readonly size: number;
	/** Left out, the fixture's `state` option decides, as the control of upstream's demo does. */
	readonly state?: AvatarState;
	/** Left out, the fixture's `salt` option decides. */
	readonly salt?: number;
}

/** An entry with the fixture's options filled in. */
export type ShownAvatar = Required<AvatarEntry>;

/** Upstream's roster, with the status text the host shows beside each. */
export const roster: ReadonlyArray<{ readonly name: string; readonly state: AvatarState; readonly status: string }> = [
	{ name: 'Scoop Ops', state: 'idle', status: 'Idle' },
	{ name: 'Flavor Lab', state: 'idle', status: 'Idle' },
	{ name: 'Books', state: 'waiting', status: 'Waiting for you' },
	{ name: 'Freezer Watch', state: 'working', status: 'Working' },
	{ name: 'Weekend Planner', state: 'idle', status: 'Idle' },
];

/** The roster, and five names that bring in the flavors it lacks at salt 0: Bubblegum, Ube, Lemon, Mint and Licorice. */
const names = [...roster.map(({ name }) => name), 'Recipe Desk', 'Van Route', 'Delivery Run', 'Stock Count', 'Price Tags'];

const sizes = [28, 44, 48, 104];

/** Each dataset is a list of rows. */
export const agentAvatarDatasets = {
	/** Upstream's demo: one agent at three sizes, then the roster. */
	demo: [
		[28, 44, 104].map((size) => ({ name: 'Scoop Ops', size })),
		roster.map(({ name, state }) => ({ name, state, size: 48, salt: 0 })),
	],
	/** Every name at every size upstream's demo uses. */
	names: names.map((name) => sizes.map((size) => ({ name, size }))),
	/** Names that show nothing, which grow the marble of "agent". */
	blank: [['', '   ', 'agent'].map((name) => ({ name, size: 44 }))],
} as const satisfies Record<string, ReadonlyArray<readonly AvatarEntry[]>>;

export type AgentAvatarDatasetName = keyof typeof agentAvatarDatasets;
export const agentAvatarDatasetNames = Object.keys(agentAvatarDatasets) as AgentAvatarDatasetName[];

/** The rows of a dataset, with `state` and `salt` for each entry that has none of its own. */
export function avatarRows(dataset: AgentAvatarDatasetName, state: AvatarState, salt: number): ShownAvatar[][] {
	const rows: ReadonlyArray<readonly AvatarEntry[]> = agentAvatarDatasets[dataset];
	return rows.map((row) => row.map((entry) => ({ state, salt, ...entry })));
}
