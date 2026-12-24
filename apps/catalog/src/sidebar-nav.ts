// The SidebarNav catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark, ?dataset=demo|repeated|many,
// ?frame=default|constrained, ?fill=false|true and ?footerIcon=none|plus.
//
// Upstream's workspace, navigation items and workspace menu are written into
// its source. Here the page supplies them, with the icons upstream draws, in
// the element's slots.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/sidebar-nav';
import type { BuiSidebarNav } from 'beautiful-ui-web-components/components/sidebar-nav';
import {
	demo,
	navItems,
	repeated,
	sidebarNavDatasetNames,
	sidebarNavDatasets,
	unusualRecents,
	workspace,
	workspaceMenu,
} from '../../../tests/components/sidebar-nav/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { booleans, frames, parseChoice, showProblem, themes } from './page.ts';
import { icon } from './sidebar-nav-icons.ts';
import './catalog.css';

const eventTypes = [
	'nav-selected',
	'recent-selected',
	'workspace-menu-selected',
	'new-chat-requested',
	'footer-action',
	'collapsed-changed',
] as const;

/** `plus` slots an icon into the footer action. */
const footerIcons = ['none', 'plus'] as const;

function examples(name: string): BuiSidebarNav[] {
	return [...document.querySelectorAll<BuiSidebarNav>(`bui-sidebar-nav[data-example="${name}"]`)];
}

/** Gives an instance upstream's workspace, navigation and menu, with the icons upstream draws. */
function supply(element: BuiSidebarNav): void {
	element.setWorkspace(workspace);
	element.setNavItems(navItems);
	element.setWorkspaceMenu(workspaceMenu);
	element.append(
		icon('iceCream', 'workspace-icon'),
		icon('home', 'icon-home'),
		icon('userPlus', 'icon-invite'),
		icon('plus', 'icon-new-workspace'),
		icon('settings', 'icon-workspace-settings'),
		icon('userPlus', 'icon-invite-team'),
		icon('logOut', 'icon-sign-out'),
	);
}

function setUpLog(fixture: BuiSidebarNav): void {
	const log = document.querySelector('[role="log"] ol');
	const record = (event: Event): void => {
		if (log && event instanceof CustomEvent) {
			const entry = document.createElement('li');
			entry.textContent = `${event.type} ${JSON.stringify(event.detail)}`;
			log.append(entry);
		}
	};
	for (const type of eventTypes) {
		fixture.addEventListener(type, record);
	}
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => log?.replaceChildren());
}

/** The host controls below the fixture: each sets an attribute, which fires nothing. */
function setUpHostControls(fixture: BuiSidebarNav, firstRecent: string): void {
	const actions: Record<string, () => void> = {
		'select-home': () => fixture.setAttribute('active-nav', 'home'),
		'select-first-recent': () => fixture.setAttribute('active-recent', firstRecent),
		'clear-selection': () => {
			fixture.removeAttribute('active-nav');
			fixture.removeAttribute('active-recent');
		},
		'toggle-collapsed': () => fixture.toggleAttribute('collapsed'),
	};
	for (const [name, run] of Object.entries(actions)) {
		document.querySelector(`[data-action="${name}"]`)?.addEventListener('click', run);
	}
}

async function main(): Promise<void> {
	const query = window.location.search;
	const theme = parseChoice(query, 'theme', themes);
	const frame = parseChoice(query, 'frame', frames);
	const dataset = parseChoice(query, 'dataset', sidebarNavDatasetNames);
	const fill = parseChoice(query, 'fill', booleans);
	const footerIcon = parseChoice(query, 'footerIcon', footerIcons);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error || fill instanceof Error || footerIcon instanceof Error) {
		const [problem] = [theme, frame, dataset, fill, footerIcon].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'sidebar-nav',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: sidebarNavDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
			{ name: 'fill', label: 'Fill', choices: booleans, value: fill },
			{ name: 'footerIcon', label: 'Footer icon', choices: footerIcons, value: footerIcon },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-sidebar-nav');
	const [fixture] = examples('fixture');
	const { recents, footer } = sidebarNavDatasets[dataset];
	supply(fixture);
	fixture.setRecents(recents);
	fixture.setLabels({ footer });
	if (footerIcon === 'plus') {
		fixture.append(icon('plus', 'footer-icon'));
	}
	if (fill === 'true') {
		// The reference passes upstream's `fill` inside a box 400px tall.
		const box = document.createElement('div');
		box.className = 'sidebar-fill-box';
		fixture.replaceWith(box);
		box.append(fixture);
		fixture.fill = true;
	}
	setUpLog(fixture);
	setUpHostControls(fixture, recents[0].id);

	// A page with several sidebars names each landmark apart, as a host with two would.
	for (const name of ['collapsed', 'stage', 'theme', 'selected']) {
		for (const [index, element] of examples(name).entries()) {
			supply(element);
			element.setRecents(demo.recents);
			element.setLabels({ footer: demo.footer, navigation: `Workspace navigation, ${name} example ${index + 1}` });
		}
	}
	for (const element of examples('selected')) {
		element.activeNav = 'home';
		element.activeRecent = 'flavor';
	}
	for (const element of examples('labels')) {
		supply(element);
		element.setRecents(demo.recents.slice(0, 3));
		element.setLabels({
			navigation: 'Shop navigation',
			workspaceMenu: 'Shop menu',
			collapse: 'Hide the sidebar',
			expand: 'Show the sidebar',
			newChat: 'New conversation',
			chats: 'Conversations',
			searchOpen: 'Search conversations',
			searchPlaceholder: 'Find a conversation',
			searchField: 'Search the conversation history',
			searchClose: 'Close the search',
			noChats: 'Nothing matches',
			blankRecent: 'Unnamed conversation',
			footer: 'Send feedback',
		});
	}
	for (const element of examples('repeated')) {
		supply(element);
		element.setRecents(repeated.recents);
		element.setLabels({ navigation: 'Workspace navigation, repeated labels' });
		element.activeRecent = 'report-april';
	}
	for (const element of examples('unusual')) {
		// No workspace, no navigation items and no footer label: only what the element owns shows.
		element.setRecents(unusualRecents);
		element.setLabels({ navigation: 'Chats only' });
	}
	document.body.dataset.ready = '';
}

void main();
