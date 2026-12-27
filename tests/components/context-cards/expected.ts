// Expected ContextCards outcomes, written from the host contract in issue #57
// and decision 0024, not from either implementation. Where the reference
// behaves differently, what it was observed to do is kept beside the approved
// expectation, and each side is checked against its own.

import { type Chunk, demo } from './dataset.ts';

/** Upstream's times, in milliseconds. */
export const chipsWait = 700;
export const cardStagger = 100;
export const chipStagger = 80;

/** What one card shows, in order. */
export const cardTexts = ({ title, chars, body, badge, source }: Chunk): string[] =>
	[title, chars, body, badge, source].filter((text) => text !== '');

/** CARD-05: the badge beside the heading without a count, above `demo`'s two cards. */
export const defaultCount = { port: '2', reference: '32' };

const repeatedTitle = { ...demo.chunks[1], title: 'Repeated title' };

/** CARD-06: two chunks share a title, and the one before them goes. */
export const repeated = {
	before: [demo.chunks[0], { ...repeatedTitle, body: 'First.' }, { ...repeatedTitle, body: 'Second.' }],
	after: [{ ...repeatedTitle, body: 'First.' }, { ...repeatedTitle, body: 'Second.' }],
	/** The bodies shown after the update. The reference keeps a card of a chunk that is gone. */
	bodies: { port: ['First.', 'Second.'], reference: ['First.', 'First.', 'Second.'] },
};

/** CARD-07: whether a card enters again when its title changes in place. */
export const entersAgainWithNewTitle = { port: false, reference: true };

/** CARD-10: what shows as soon as the component is in the page with reduced motion. */
export const reducedChipOpacity = { port: 1, reference: 0 };
