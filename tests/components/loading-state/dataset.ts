// The shared LoadingState datasets. The React reference route and the catalog
// page both import this file, so both sides render the same input.
// Synthetic data only.
//
// The labels are the defaults of upstream's demo, "Churning" and "Subway
// surfing". The port's own default is "Loading", so each fixture passes them.
//
// The clip of the `surfer` variant is clip.webm, beside this file, which
// make-clip.ts draws. Each fixture imports it as an asset of its own build.

/** The port's names for the four variants. */
export type LoadingVariant = 'drive' | 'dots' | 'orbit' | 'surfer';

export interface LoadingStateDataset {
	/** The `variant` attribute as the host writes it. `unknown` holds a value that is none of the four. */
	readonly variant: string;
	readonly label: string;
}

export const drive: LoadingStateDataset = { variant: 'drive', label: 'Churning' };
export const dots: LoadingStateDataset = { variant: 'dots', label: 'Churning' };
export const orbit: LoadingStateDataset = { variant: 'orbit', label: 'Churning' };
export const surfer: LoadingStateDataset = { variant: 'surfer', label: 'Subway surfing' };
/** A variant neither side knows. Both show the drive loader. */
export const unknown: LoadingStateDataset = { variant: 'spiral', label: 'Churning' };

export const loadingStateDatasets = { drive, dots, orbit, surfer, unknown } as const;
export type LoadingStateDatasetName = keyof typeof loadingStateDatasets;
export const loadingStateDatasetNames = Object.keys(loadingStateDatasets) as LoadingStateDatasetName[];

/**
 * Which video the `surfer` variant gets, on both sides: `clip` is clip.webm,
 * and `missing` an address that answers 404.
 */
export const sharedVideoNames = ['clip', 'missing'] as const;
/** The reference also takes `default`, which leaves upstream's `videoSrc` prop out. */
export const referenceVideoNames = [...sharedVideoNames, 'default'] as const;
/** The catalog also takes `none`, which leaves the `video-src` attribute out. */
export const catalogVideoNames = [...sharedVideoNames, 'none'] as const;
export type ReferenceVideoName = typeof referenceVideoNames[number];
export type CatalogVideoName = typeof catalogVideoNames[number];
export type VideoName = ReferenceVideoName | CatalogVideoName;

/** Relative to the fixture's own page, where no such file exists. */
export const missingClip = 'missing-clip.webm';
