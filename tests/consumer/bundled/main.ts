// The bundled host's only module. It imports the SearchList entry for its side
// effect alone: the registration. If the package's sideEffects setting let the
// bundler drop that import, the element would never be defined.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/search-list';
import { sevenItems } from '../../components/search-list/dataset.ts';

declare global {
	interface Window {
		/** The class that defined bui-search-list before the aggregate entry loaded. */
		firstDefinition?: CustomElementConstructor;
	}
}

async function main(): Promise<void> {
	const search = document.querySelector('bui-search-list');
	if (!search) {
		throw new Error('The page has no <bui-search-list>.');
	}
	window.firstDefinition = await customElements.whenDefined('bui-search-list');
	search.setItems(sevenItems.items);
	await import('beautiful-ui-web-components');
}

const status = document.querySelector('[role="status"]');
main().then(
	() => {
		if (status) {
			status.textContent = 'The aggregate entry loaded.';
		}
	},
	(error: unknown) => {
		if (status) {
			status.textContent = `The module failed: ${error instanceof Error ? error.message : String(error)}`;
		}
	},
);
