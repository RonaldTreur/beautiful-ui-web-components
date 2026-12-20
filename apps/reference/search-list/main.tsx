// SearchList fixture: upstream's component with the seven-item dataset.
// URL: /search-list/?theme=light or ?theme=dark

import SearchList from '@/components/primitives/SearchList';
import { sevenItems } from '../../../tests/components/search-list/dataset.ts';
import { mountFixture } from '../src/fixture.tsx';

mountFixture(
	'SearchList',
	<SearchList items={[...sevenItems.items]} labels={{ ...sevenItems.labels }} />,
);
