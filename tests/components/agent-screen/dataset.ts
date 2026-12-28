// The shared AgentScreen datasets. The React reference route and the catalog
// page both import this file, so both sides render the same input.
// Synthetic data only.
//
// The image and the clip are screen.png and clip.webm, beside this file, which
// make-media.ts draws. Each fixture imports them as assets of its own build.

/** What the address of a dataset points to. `missing` answers 404, and `none` is no address. */
export type Media = 'image' | 'clip' | 'missing' | 'none';

export interface AgentScreenDataset {
	readonly agentName: string;
	readonly media: Media;
	/** The connecting state. */
	readonly loading: boolean;
}

const agentName = 'Research agent';

export const agentScreenDatasets = {
	image: { agentName, media: 'image', loading: false },
	clip: { agentName, media: 'clip', loading: false },
	missing: { agentName, media: 'missing', loading: false },
	none: { agentName, media: 'none', loading: false },
	loading: { agentName, media: 'image', loading: true },
	long: {
		agentName: 'The agent that compares the prices of every supplier in the northern region and writes a <b>summary</b> of what it finds for the weekly meeting of the purchasing team',
		media: 'image',
		loading: false,
	},
} as const satisfies Record<string, AgentScreenDataset>;

export type AgentScreenDatasetName = keyof typeof agentScreenDatasets;
export const agentScreenDatasetNames = Object.keys(agentScreenDatasets) as AgentScreenDatasetName[];

/** Relative to the fixture's own page, where no such file exists. */
export const missingImage = 'missing-screen.png';
