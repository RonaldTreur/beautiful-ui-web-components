// The catalog's start page: a card for every entry of the supported list,
// with a live preview, then the prototypes. It takes ?theme=light|dark, as
// every page does.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import { type ComponentCard, type GalleryCard, componentCard, prototypes } from './gallery/cards.ts';
import { supportedComponents } from './gallery/supported.ts';
import { galleryLink, showTheme, themeSwitch } from './gallery/theme.ts';
import { parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';
import './gallery/nav.css';
import './start.css';

/** A card: the name as a link to the page, then the line on what it is for. */
function cardItem(page: string, { title, summary }: GalleryCard): HTMLLIElement {
	const item = document.createElement('li');
	item.className = 'card';
	const heading = document.createElement('h3');
	heading.append(galleryLink(page, title));
	const text = document.createElement('p');
	text.textContent = summary;
	item.append(heading, text);
	return item;
}

/**
 * Starts each preview when its card first scrolls into view, so a preview
 * outside the viewport loads nothing and runs no timer, animation or video.
 */
function startPreviewsInView(previews: Map<Element, ComponentCard>): void {
	const observer = new IntersectionObserver((entries) => {
		for (const { target, isIntersecting } of entries) {
			const card = previews.get(target);
			if (isIntersecting && card && target instanceof HTMLElement) {
				observer.unobserve(target);
				void card.preview(target).then(() => {
					target.dataset.preview = 'live';
				});
			}
		}
	});
	for (const stage of previews.keys()) {
		observer.observe(stage);
	}
}

function main(): void {
	const theme = parseChoice(window.location.search, 'theme', themes);
	if (theme instanceof Error) {
		showProblem(theme);
		return;
	}
	showTheme(theme);
	document.querySelector('.page-header')?.prepend(themeSwitch());

	const previews = new Map<Element, ComponentCard>();
	const components = document.querySelector('[data-cards="components"]');
	for (const name of supportedComponents) {
		const card = componentCard(name);
		const item = cardItem(`${name}.html`, card);
		// The preview is for looking. The component's page is where it is used, so the keyboard and assistive technology pass over it here.
		const stage = document.createElement('div');
		stage.className = 'card-preview';
		stage.inert = true;
		stage.dataset.preview = 'waiting';
		item.append(stage);
		previews.set(stage, card);
		components?.append(item);
	}

	const prototypeList = document.querySelector('[data-cards="prototypes"]');
	for (const { name, card } of prototypes()) {
		const item = cardItem(`prototypes/${name}/`, card);
		const mark = document.createElement('p');
		mark.className = 'card-mark';
		mark.textContent = 'Prototype';
		item.prepend(mark);
		prototypeList?.append(item);
	}

	startPreviewsInView(previews);
	document.body.dataset.ready = '';
}

main();
