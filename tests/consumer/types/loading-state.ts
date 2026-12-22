// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not.

import 'beautiful-ui-web-components/components/loading-state';
import type {
	BuiLoadingState,
	LoadingStateLabels,
	LoadingVariant,
} from 'beautiful-ui-web-components/components/loading-state';

const variant: LoadingVariant = 'surfer';
const labels: Partial<LoadingStateLabels> = { videoUnavailable: 'No video' };

const loader = document.querySelector('bui-loading-state');
if (loader) {
	loader.variant = variant;
	loader.label = 'Building the report';
	loader.videoSrc = '/media/waiting.webm';
	loader.setLabels(labels);

	// Native events keep their own types.
	loader.addEventListener('click', (event) => console.log(event.clientX));
}

const created: BuiLoadingState = document.createElement('bui-loading-state');
// @ts-expect-error a variant is not any string.
created.variant = 'spinner';
// @ts-expect-error a label is a string.
created.setLabels({ videoUnavailable: 3 });
// @ts-expect-error there is no label of this name.
created.setLabels({ title: 'Loading' });
