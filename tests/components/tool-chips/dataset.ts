// The ToolChips datasets. The React reference route and the catalog page both
// import this file, so each side renders exactly the same input.
//
// `run` holds the content upstream's ToolChips ships as its defaults
// (components/primitives/ToolChips.tsx at d89776f): its four steps, its three
// diffs with their preview lines, and its two labels. The other data is made
// up for the scenarios. All of it is synthetic.

/** One line of what a step did. `add` draws it as an added line. */
export interface ToolDetailLine {
	readonly text: string;
	readonly tone?: 'add';
}

/** A step, in upstream's shape. */
export interface ToolStep {
	readonly icon: string;
	readonly label: string;
	readonly chip: string;
	readonly mono: boolean;
	readonly detailMono: boolean;
	readonly detail: readonly ToolDetailLine[];
}

/** One line of a diff preview. */
export interface ToolDiffLine {
	readonly text: string;
	readonly tone: 'add' | 'del' | 'ctx';
}

/**
 * A changed file, in the port's shape: the preview lines travel with the file.
 * Upstream takes them as a separate map keyed by file name; the reference
 * adapter splits them off.
 */
export interface ToolDiff {
	readonly file: string;
	readonly add: number;
	readonly del: number;
	readonly lines?: readonly ToolDiffLine[];
}

export interface ToolChipsLabels {
	readonly header: string;
	/** The control after the chips. Upstream always shows one. */
	readonly more: string;
}

export interface ToolChipsDataset {
	readonly steps: readonly ToolStep[];
	readonly diffs: readonly ToolDiff[];
	readonly labels: ToolChipsLabels;
}

/**
 * Upstream's `STEP_MS`: it shows one more row every 700ms, and the chips 700ms
 * after the last row. Upstream runs that inside the component. The port has no
 * timer: the catalog's fixture is the host that follows it (decision 0014).
 */
export const stepInterval = 700;

export const run: ToolChipsDataset = {
	steps: [
		{
			icon: 'think',
			label: 'Thinking',
			chip: 'Planning the churn schedule…',
			mono: false,
			detailMono: false,
			detail: [
				{ text: 'Weekend demand carries pistachio, so it churns first.' },
				{ text: 'Batch capacity leaves two evening freezer windows.' },
			],
		},
		{
			icon: 'write',
			label: 'Write 204 lines',
			chip: 'ChurnSchedule.tsx',
			mono: true,
			detailMono: true,
			detail: [
				{ text: '+ const windows = slots.filter((s) => s.temp <= -12)', tone: 'add' },
				{ text: '+ return schedule(windows, { hero: "pistachio" })', tone: 'add' },
			],
		},
		{
			icon: 'run',
			label: 'Rebuild and verify',
			chip: 'npm run freeze',
			mono: true,
			detailMono: true,
			detail: [
				{ text: '✓ built in 1.2s' },
				{ text: '✓ 34 checks passed' },
			],
		},
		{
			icon: 'read',
			label: 'Read image',
			chip: 'flavor-chart.png',
			mono: true,
			detailMono: false,
			detail: [
				{ text: '1280 × 720 · line chart, three summers.' },
				{ text: 'Mint chip trends up 12% through July.' },
			],
		},
	],
	diffs: [
		{
			file: 'flavors.css',
			add: 13,
			del: 0,
			lines: [
				{ text: '.scoop-card {', tone: 'ctx' },
				{ text: '  gap: 14px;', tone: 'del' },
				{ text: '  gap: 12px;', tone: 'add' },
				{ text: '  container-type: inline-size;', tone: 'add' },
				{ text: '}', tone: 'ctx' },
			],
		},
		{
			file: 'ChurnSchedule.tsx',
			add: 74,
			del: 41,
			lines: [
				{ text: 'const slots = coldSlots(week);', tone: 'ctx' },
				{ text: 'const windows = slots;', tone: 'del' },
				{ text: 'const windows = slots.filter(', tone: 'add' },
				{ text: '  (s) => s.temp <= -12,', tone: 'add' },
				{ text: ');', tone: 'add' },
			],
		},
		{
			file: 'menu.ts',
			add: 8,
			del: 2,
			lines: [
				{ text: 'export const hero = "mint-chip";', tone: 'del' },
				{ text: 'export const hero = "pistachio";', tone: 'add' },
			],
		},
	],
	labels: { header: '4 tool calls, 2 messages', more: '+2 more' },
};

/**
 * A run that reads two files and changes one file in two folders: two steps
 * share the label "Read file" and two diffs share the name "index.ts".
 * Upstream keys its rows, its open rows, its chips and its preview by those
 * texts.
 */
export const repeated: ToolChipsDataset = {
	steps: [
		{
			icon: 'read',
			label: 'Read file',
			chip: 'flavors.ts',
			mono: true,
			detailMono: false,
			detail: [{ text: '48 lines, six flavors.' }],
		},
		{
			icon: 'read',
			label: 'Read file',
			chip: 'suppliers.ts',
			mono: true,
			detailMono: false,
			detail: [{ text: '112 lines, nine suppliers.' }],
		},
		{
			icon: 'run',
			label: 'Run tests',
			chip: 'npm test',
			mono: true,
			detailMono: true,
			detail: [{ text: '✓ 12 passed' }],
		},
	],
	diffs: [
		{
			file: 'index.ts',
			add: 3,
			del: 0,
			lines: [{ text: 'export * from "./flavors";', tone: 'add' }],
		},
		{
			file: 'index.ts',
			add: 5,
			del: 1,
			lines: [
				{ text: 'export * from "./cones";', tone: 'del' },
				{ text: 'export * from "./suppliers";', tone: 'add' },
			],
		},
	],
	labels: { header: '3 tool calls', more: '+1 more' },
};

export const toolChipsDatasets = {
	run,
	repeated,
} as const satisfies Record<string, ToolChipsDataset>;

export type ToolChipsDatasetName = keyof typeof toolChipsDatasets;

/** The datasets a fixture URL can name with ?dataset=. The first is the default. */
export const toolChipsDatasetNames: readonly ToolChipsDatasetName[] = ['run', 'repeated'];

/** Port only: data for cases the reference has no counterpart for. */
export const unusualData = {
	/** A step with an icon the element does not know, a step whose texts show nothing, and one without detail. */
	steps: [
		{ icon: 'deploy', label: 'Deploy', chip: 'preview', mono: false, detailMono: false, detail: [{ text: 'Unknown icon: none shows.' }] },
		{ icon: 'read', label: ' ', chip: '\u200b', mono: false, detailMono: false, detail: [{ text: 'A step without text.' }] },
		{ icon: 'run', label: 'Lint', chip: 'npm run lint', mono: true, detailMono: true, detail: [] },
	],
	/** A file without a name, a file without preview lines, and a long name with long lines. */
	diffs: [
		{ file: '', add: 1, del: 0, lines: [{ text: 'A file without a name.', tone: 'ctx' }] },
		{ file: 'notes.md', add: 0, del: 4 },
		{
			file: 'packages/storefront/src/components/seasonal/SummerFlavorCarousel.tsx',
			add: 120,
			del: 96,
			lines: [
				{ text: 'export function SummerFlavorCarousel({ flavors, onSelect }: SummerFlavorCarouselProps) {', tone: 'ctx' },
				{ text: '  return <Carousel items={flavors} />;', tone: 'del' },
				{ text: '  return <Carousel items={flavors} onSelect={onSelect} label="Summer flavors" />;', tone: 'add' },
			],
		},
	],
} as const satisfies { steps: readonly ToolStep[]; diffs: readonly ToolDiff[] };
