// The cards of the start page. Each supported component has one module under
// src/cards/, named after it, and each prototype has a card.ts in its folder.
// The build fails when one is missing (gallery-pages.ts).

export interface GalleryCard {
	/** The component's name, as its page's heading writes it. */
	title: string;
	/** One line on what the component is for. */
	summary: string;
}

export interface ComponentCard extends GalleryCard {
	/**
	 * Puts the component in `stage` with its default dataset. It loads the
	 * component and the dataset itself, so nothing of a preview loads or runs
	 * before the start page asks for it.
	 */
	preview: (stage: HTMLElement) => Promise<void>;
}

const componentCards = import.meta.glob<ComponentCard>('../cards/*.ts', { eager: true, import: 'card' });
const prototypeCards = import.meta.glob<GalleryCard>('../../prototypes/*/card.ts', { eager: true, import: 'card' });

/** The card of the supported component `name`. */
export function componentCard(name: string): ComponentCard {
	const card = componentCards[`../cards/${name}.ts`];
	if (!card) {
		throw new Error(`The supported component "${name}" has no src/cards/${name}.ts.`);
	}
	return card;
}

/** Each prototype's folder name and card, in the order of the names. */
export function prototypes(): Array<{ name: string; card: GalleryCard }> {
	return Object.entries(prototypeCards)
		.map(([file, card]) => ({ name: file.split('/').at(-2) ?? '', card }))
		.sort((a, b) => a.name.localeCompare(b.name));
}
