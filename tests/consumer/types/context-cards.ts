// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not.

import 'beautiful-ui-web-components/components/context-cards';
import type {
	BuiContextCards,
	ContextChunk,
	ContextChunkTone,
} from 'beautiful-ui-web-components/components/context-cards';

const tone: ContextChunkTone = 'orange';
const chunk: ContextChunk = { title: 'Rule', chars: '12 characters', body: 'Text.', source: 'Rules.pdf', badge: 'PDF' };
const chunks: readonly ContextChunk[] = [chunk, { ...chunk, tone }];

const cards = document.querySelector('bui-context-cards');
if (cards) {
	cards.heading = 'Sources used';
	cards.count = '2 of 32';
	cards.setChunks(chunks);
	// Native events keep their own types.
	cards.addEventListener('click', (event) => console.log(event.clientX));
}

const created: BuiContextCards = document.createElement('bui-context-cards');
// @ts-expect-error a tone is one of the four.
created.setChunks([{ ...chunk, tone: 'blue' }]);
// @ts-expect-error every text is required.
created.setChunks([{ title: 'Rule' }]);
// @ts-expect-error a size is a string.
created.setChunks([{ ...chunk, chars: 290 }]);
