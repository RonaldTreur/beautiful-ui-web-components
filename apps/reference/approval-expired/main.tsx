// ApprovalExpired fixture: upstream's component, which takes no content.
// URL: /approval-expired/?theme=light|dark&dataset=restock&frame=default|constrained&script=off|demo
//
// Upstream's question, amounts and labels are fixed in its source. The shared
// dataset writes them out for the catalog page; this route only checks that
// the dataset it is asked for is that one.
//
// The adapter maps the custom element's shape to upstream's one prop and one
// callback:
// - a status becomes the `variant` prop, by upstream's name for its tab.
//   Upstream has five tabs for seven states, so a host cannot put it in
//   `sending` or `declined`;
// - onVariantChange(variant) is logged as `variant-change` with { variant },
//   upstream's tab name. The port has no such event: it reports what the person
//   asked for, and upstream reports only which tab shows. Each entry is written
//   when the callback runs, so its count and order are upstream's. The log is
//   plain DOM outside React, so logging cannot re-render the component.
// The route follows the callback with its `variant`, as upstream's own page
// does with its tabs, so setting the same status twice works.
//
// Upstream plays a script by itself until the first pointer or key event. With
// `script=off`, the default, the route sends the component a pointer event as
// soon as it has mounted, so it waits for the test instead. `script=demo`
// leaves the script running.
//
// The host side of a scenario is window.approvalExpiredFixture.setStatus(status),
// which renders the same instance with the new `variant`. Upstream follows the
// prop in an effect, so a test lets React settle before it looks.

import { useCallback, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import ApprovalExpired from '@/components/primitives/ApprovalExpired';
import {
	type ReferenceSettableStatus,
	approvalExpiredDatasetNames,
	referenceSettableStatuses,
} from '../../../tests/components/approval-expired/dataset.ts';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

declare global {
	interface Window {
		approvalExpiredFixture?: { setStatus: (status: string) => void };
	}
}

/** Upstream's names for the tabs a host can pick. */
const upstreamVariants: Record<ReferenceSettableStatus, string> = {
	'waiting': 'Waiting',
	'expired': 'Expired',
	'timed-out': 'Timed out',
	'failed': 'Failed',
	'approved': 'Approved',
};

const scripts = ['off', 'demo'] as const;

function isSettable(status: string): status is ReferenceSettableStatus {
	return referenceSettableStatuses.some((candidate) => candidate === status);
}

function log(type: string, detail: unknown): void {
	const list = document.querySelector('[role="log"] ol');
	if (list) {
		const entry = document.createElement('li');
		entry.textContent = `${type} ${JSON.stringify(detail)}`;
		list.append(entry);
	}
}

function Fixture({ script }: { script: typeof scripts[number] }) {
	const [variant, setVariant] = useState(upstreamVariants.waiting);
	// One function for the component's life: upstream calls it again whenever it changes.
	const onVariantChange = useCallback((next: string) => {
		log('variant-change', { variant: next });
		setVariant(next);
	}, []);
	useEffect(() => {
		if (script === 'off') {
			// Any pointer event on the component stops its script. The component is the frame's only child.
			document.querySelector('.fixture-content')?.firstElementChild?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		}
		window.approvalExpiredFixture = {
			setStatus: (next) => {
				if (!isSettable(next)) {
					throw new Error(`Upstream's component cannot be put in "${next}" from outside. It takes ${referenceSettableStatuses.join(', ')}.`);
				}
				// flushSync renders before the call returns. Upstream follows a new
				// `variant` in an effect, so the state shows a moment after the call.
				flushSync(() => setVariant(upstreamVariants[next]));
			},
		};
		return () => {
			delete window.approvalExpiredFixture;
		};
	}, [script]);
	return <ApprovalExpired variant={variant} onVariantChange={onVariantChange} />;
}

const search = window.location.search;
const name = parseChoice(search, 'dataset', approvalExpiredDatasetNames);
const script = parseChoice(search, 'script', scripts);
mountFixture('ApprovalExpired', name instanceof Error
	? name
	: script instanceof Error
		? script
		: <Fixture script={script} />);
