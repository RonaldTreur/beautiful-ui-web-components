// PromptBar fixture: upstream's component in the box both fixture pages share.
// URL: /prompt-bar/?theme=light|dark&dataset=demo&frame=default|constrained
//      &variant=rounded|pill&tall=false|true&placeholder=default|custom
//      &walkthrough=off|on
//
// Upstream's sources, commands, models, file names and dictated sentence are
// fixed in its source, so the route has the one dataset, `demo`, which writes
// that content out for the catalog page. Upstream's marks of three products
// show here as upstream draws them. The catalog page shows neutral marks in
// their place (decision 0017).
//
// `walkthrough=off`, the default, passes upstream's `demo` prop as false: no
// self-running walkthrough, and no demo layout on the component's root. The
// box around it gives the menus the room that layout gave them. `on` leaves
// the prop out, so upstream's own default, on, applies.
//
// Selecting upstream's first model plays its shader sweep on a canvas, with
// the `glimm` package (MIT). It is this app's own dependency, for this route
// alone. The port has no sweep (decision 0017).
//
// The adapter maps upstream's props and callback to the custom element's shape:
// - the `variant` option becomes upstream's `variant`, capitalised;
// - `tall` and `placeholder` pass through;
// - onSend(text) becomes `prompt-sent` with { text }. Upstream passes neither
//   the attachments nor the model.
// Each entry is written when the callback runs, so its count and order are
// upstream's. The log is plain DOM outside React, so logging cannot re-render
// the component. Upstream reports nothing else, so nothing maps to the port's
// other events.
//
// The host side of a scenario is window.promptBarFixture: setVariant(variant),
// setTall(tall) and setPlaceholder(text), where null leaves the prop out. Each
// renders the same instance before the call returns, as with the custom
// element.

import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import PromptBar from '@/components/primitives/PromptBar';
import {
	type PromptBarVariant,
	customPlaceholder,
	promptBarDatasetNames,
	promptBarVariants,
} from '../../../tests/components/prompt-bar/dataset.ts';
import '../../../tests/components/prompt-bar/stage.css';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

declare global {
	interface Window {
		promptBarFixture?: {
			setVariant: (variant: PromptBarVariant) => void;
			setTall: (tall: boolean) => void;
			setPlaceholder: (placeholder: string | null) => void;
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
	variant: PromptBarVariant;
	tall: boolean;
	placeholder: string | null;
}

/** Upstream names its variants with a capital. */
const upstreamVariant: Record<PromptBarVariant, string> = { rounded: 'Rounded', pill: 'Pill' };

function Fixture({ initial, walkthrough }: { initial: FixtureState; walkthrough: boolean }) {
	const [state, setState] = useState(initial);
	useEffect(() => {
		// flushSync renders before the call returns, so a test sees the new
		// props as soon as its call is done, as with the custom element.
		const update = (change: Partial<FixtureState>) => flushSync(() => setState((current) => ({ ...current, ...change })));
		window.promptBarFixture = {
			setVariant: (variant) => update({ variant }),
			setTall: (tall) => update({ tall }),
			setPlaceholder: (placeholder) => update({ placeholder }),
		};
		return () => {
			delete window.promptBarFixture;
		};
	}, []);
	return (
		<div className="prompt-bar-stage">
			<PromptBar
				variant={upstreamVariant[state.variant]}
				tall={state.tall}
				// A prop left out takes upstream's own default.
				{...(walkthrough ? {} : { demo: false })}
				{...(state.placeholder === null ? {} : { placeholder: state.placeholder })}
				onSend={(text) => log('prompt-sent', { text })}
			/>
		</div>
	);
}

const search = window.location.search;
const dataset = parseChoice(search, 'dataset', promptBarDatasetNames);
const variant = parseChoice(search, 'variant', promptBarVariants);
const tall = parseChoice(search, 'tall', ['false', 'true']);
const placeholder = parseChoice(search, 'placeholder', ['default', 'custom']);
const walkthrough = parseChoice(search, 'walkthrough', ['off', 'on']);
const [problem] = [dataset, variant, tall, placeholder, walkthrough].filter((value) => value instanceof Error);
mountFixture('PromptBar', problem ?? (
	<Fixture
		initial={{
			variant: variant as PromptBarVariant,
			tall: tall === 'true',
			placeholder: placeholder === 'custom' ? customPlaceholder : null,
		}}
		walkthrough={walkthrough === 'on'}
	/>
));
