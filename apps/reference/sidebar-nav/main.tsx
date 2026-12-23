// SidebarNav fixture: upstream's component with a dataset from the shared file.
// URL: /sidebar-nav/?theme=light|dark&dataset=demo|repeated|many&frame=default|constrained
//      &fill=false|true&footerIcon=none|plus&footer=own|fallback
//
// Upstream's file imports twelve icons from a paid package. The route renders
// the copy that patches/sidebar-nav-icons.patch makes of it, whose icons are
// the free substitutes in src/sidebar-nav-icons.tsx. Nothing else differs.
//
// Upstream's workspace, navigation items and workspace menu are written into
// its source, so the fixture cannot supply them. The adapter maps the props
// and callbacks upstream does have to the custom element's shape:
// - the dataset's `recents` become the `recents` prop and its `footer` the
//   `footerLabel` prop;
// - onNavigate(key) becomes `nav-selected` with { key }. Upstream also calls
//   it with "chats", which is no item, for a press on "New chat" or a recent;
// - onPick(id, label, prompt) becomes `recent-selected` with { id, label, prompt };
// - onNewChat() becomes `new-chat-requested` and onFooterClick() `footer-action`,
//   both with null.
// Each entry is written when the callback runs, so its count and order are
// upstream's. The log is plain DOM outside React, so logging cannot re-render
// the component. Upstream has no callback for collapsing or for its menu's
// rows, so nothing maps to `collapsed-changed` or `workspace-menu-selected`.
//
// `fill=true` passes upstream's `fill` prop inside a box 400px tall.
// `footerIcon=plus` passes a glyph as upstream's `footerIcon` prop.
// `footer=fallback` leaves `onFooterClick` out, so upstream's own fallback
// applies.
//
// The host side of a scenario is window.sidebarNavFixture:
// - setRecents(recents) and setFooter(label) render the same instance with the
//   new props;
// - setActiveNav(key) passes upstream's `activeNav` prop, and
//   setActiveRecent(id) its `activeTitle` prop, which is the label of that
//   recent, or null for none. Upstream follows such a prop from then on and
//   no longer what is pressed.
// Each renders before the call returns, so a test sees the result at once, as
// with the custom element.

import { Plus } from 'iconoir-react';
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import SidebarNav from '../patched/components/primitives/SidebarNav.tsx';
import {
	type SidebarNavDataset,
	type SidebarRecent,
	sidebarNavDatasetNames,
	sidebarNavDatasets,
} from '../../../tests/components/sidebar-nav/dataset.ts';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

declare global {
	interface Window {
		sidebarNavFixture?: {
			setRecents: (recents: readonly SidebarRecent[]) => void;
			setFooter: (label: string) => void;
			setActiveNav: (key: string) => void;
			setActiveRecent: (id: string | null) => void;
		};
	}
}

function log(type: string, detail: unknown): void {
	const list = document.querySelector('[role="log"] ol');
	if (list) {
		const entry = document.createElement('li');
		entry.textContent = `${type} ${JSON.stringify(detail)}`;
		list.append(entry);
	}
}

interface FixtureState {
	recents: readonly SidebarRecent[];
	footer: string;
	/** Left out until the host sets it, so upstream keeps its own selection. */
	activeNav?: string;
	activeRecent?: string | null;
}

interface FixtureProps {
	dataset: SidebarNavDataset;
	fill: boolean;
	footerIcon: boolean;
	ownFooter: boolean;
}

function Fixture({ dataset, fill, footerIcon, ownFooter }: FixtureProps) {
	const [state, setState] = useState<FixtureState>(() => ({ recents: dataset.recents, footer: dataset.footer }));
	useEffect(() => {
		// flushSync renders before the call returns, so a test sees the new
		// props as soon as its call is done, as with the custom element.
		const update = (change: (current: FixtureState) => FixtureState) => flushSync(() => setState(change));
		window.sidebarNavFixture = {
			setRecents: (recents) => update((current) => ({ ...current, recents })),
			setFooter: (footer) => update((current) => ({ ...current, footer })),
			setActiveNav: (activeNav) => update((current) => ({ ...current, activeNav })),
			setActiveRecent: (activeRecent) => update((current) => ({ ...current, activeRecent })),
		};
		return () => {
			delete window.sidebarNavFixture;
		};
	}, []);
	// Upstream marks the active recent by its label.
	const activeTitle = state.activeRecent === undefined
		? undefined
		: state.recents.find((recent) => recent.id === state.activeRecent)?.label ?? null;
	const sidebar = (
		<SidebarNav
			fill={fill}
			recents={state.recents.map((recent) => ({ ...recent }))}
			activeNav={state.activeNav}
			activeTitle={activeTitle}
			footerLabel={state.footer}
			footerIcon={footerIcon ? <Plus width={14} height={14} /> : undefined}
			onNavigate={(key) => log('nav-selected', { key })}
			onPick={(id, label, prompt) => log('recent-selected', { id, label, prompt })}
			onNewChat={() => log('new-chat-requested', null)}
			onFooterClick={ownFooter ? () => log('footer-action', null) : undefined}
		/>
	);
	return fill ? <div style={{ display: 'flex', height: 400 }}>{sidebar}</div> : sidebar;
}

const query = window.location.search;
const name = parseChoice(query, 'dataset', sidebarNavDatasetNames);
const fill = parseChoice(query, 'fill', ['false', 'true']);
const footerIcon = parseChoice(query, 'footerIcon', ['none', 'plus']);
const footer = parseChoice(query, 'footer', ['own', 'fallback']);
const problem = [name, fill, footerIcon, footer].find((value) => value instanceof Error);
mountFixture('SidebarNav', problem instanceof Error || name instanceof Error ? problem ?? name : (
	<Fixture dataset={sidebarNavDatasets[name]} fill={fill === 'true'} footerIcon={footerIcon === 'plus'} ownFooter={footer === 'own'} />
));
