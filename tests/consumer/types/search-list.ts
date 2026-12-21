// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not, which proves the detail types are
// not `any`.

import 'beautiful-ui-web-components/components/search-list';
import type { BuiSearchList } from 'beautiful-ui-web-components/components/search-list';

const search = document.querySelector('bui-search-list');
if (search) {
	search.setItems(['Plan the sprint', 'Review the draft']);
	search.setLabels({ ariaLabel: 'Search tasks', blankResultLabel: 'Untitled task' });

	search.addEventListener('result-selected', (event) => {
		const item: string = event.detail.item;
		const index: number = event.detail.index;
		const query: string = event.detail.query;
		// @ts-expect-error result-selected has no items.
		console.log(item, index, query, event.detail.items);
	});
	const onQuery = (event: CustomEvent<{ query: string }>): void => {
		const query: string = event.detail.query;
		// @ts-expect-error query-changed has no item.
		console.log(query, event.detail.item);
	};
	search.addEventListener('query-changed', onQuery);
	search.removeEventListener('query-changed', onQuery);

	// Native events keep their own types.
	search.addEventListener('keydown', (event) => console.log(event.key));
	search.addEventListener('focusout', function (this: BuiSearchList, event) {
		console.log(this.localName, event.relatedTarget);
	});
}

const created: BuiSearchList = document.createElement('bui-search-list');
// @ts-expect-error setItems takes strings.
created.setItems([1, 2]);
