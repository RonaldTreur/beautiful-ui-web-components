// The LoadingState catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark,
// ?dataset=drive|dots|orbit|surfer|unknown, ?frame=default|constrained and
// ?video=clip|missing|none.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/loading-state';
import type { BuiLoadingState } from 'beautiful-ui-web-components/components/loading-state';
import clip from '../../../tests/components/loading-state/clip.webm';
import {
	type CatalogVideoName,
	catalogVideoNames,
	loadingStateDatasetNames,
	loadingStateDatasets,
	missingClip,
} from '../../../tests/components/loading-state/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

function examples(name: string): BuiLoadingState[] {
	return [...document.querySelectorAll<BuiLoadingState>(`bui-loading-state[data-example="${name}"]`)];
}

/** The `video-src` of each choice. `none` leaves the attribute out. */
const videoSources: Record<CatalogVideoName, string | undefined> = {
	clip,
	missing: missingClip,
	none: undefined,
};

async function main(): Promise<void> {
	const query = window.location.search;
	const theme = parseChoice(query, 'theme', themes);
	const frame = parseChoice(query, 'frame', frames);
	const dataset = parseChoice(query, 'dataset', loadingStateDatasetNames);
	const video = parseChoice(query, 'video', catalogVideoNames);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error || video instanceof Error) {
		const [problem] = [theme, frame, dataset, video].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'loading-state',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: loadingStateDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
			{ name: 'video', label: 'Video', choices: catalogVideoNames, value: video },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	// Attributes work before the element is defined.
	const { variant, label } = loadingStateDatasets[dataset];
	const videoSrc = videoSources[video];
	for (const element of examples('fixture')) {
		element.setAttribute('variant', variant);
		element.setAttribute('label', label);
		if (videoSrc !== undefined) {
			element.setAttribute('video-src', videoSrc);
		}
	}
	for (const element of examples('video')) {
		element.setAttribute('video-src', clip);
	}

	await customElements.whenDefined('bui-loading-state');
	for (const element of examples('labels')) {
		element.setLabels({ videoUnavailable: 'Nothing to watch' });
	}
	document.body.dataset.ready = '';
}

void main();
