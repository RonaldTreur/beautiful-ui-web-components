// SearchList fixture: upstream's component with a dataset from the shared file.
// URL: /search-list/?theme=light|dark&dataset=seven|empty|repeated&frame=default|constrained
//
// Upstream's SearchList has no callbacks, so there is nothing to log. The host
// side of a scenario is window.searchListFixture.setItems(items), which renders
// the same component instance with new items, as a host re-rendering it would.

import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import SearchList from '@/components/primitives/SearchList';
import {
	type SearchListDataset,
	searchListDatasetNames,
	searchListDatasets,
} from '../../../tests/components/search-list/dataset.ts';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

declare global {
	interface Window {
		searchListFixture?: { setItems: (items: readonly string[]) => void };
	}
}

function Fixture({ dataset }: { dataset: SearchListDataset }) {
	// Upstream's props are mutable types, so it gets copies.
	const [items, setItems] = useState(() => [...dataset.items]);
	useEffect(() => {
		// flushSync renders before the call returns, so a test sees the new
		// results as soon as its call is done, as with the custom element.
		window.searchListFixture = { setItems: (next) => flushSync(() => setItems([...next])) };
		return () => {
			delete window.searchListFixture;
		};
	}, []);
	return <SearchList items={items} labels={{ ...dataset.labels }} />;
}

const name = parseChoice(window.location.search, 'dataset', searchListDatasetNames);
mountFixture('SearchList', name instanceof Error ? name : <Fixture dataset={searchListDatasets[name]} />);
