// CredentialSetup fixture: upstream's component, which takes no data and has
// no callbacks. So there is nothing to map, no dataset and no "Events" log.
// URL: /credential-setup/?theme=light|dark&frame=default|constrained&script=off|demo
//
// Upstream plays a storyboard by itself until the first pointer or key event:
// it pastes two sample values, connects and starts over. With `script=off`,
// the default, the route sends the component a pointer event as soon as it has
// mounted, so it waits for the test instead. `script=demo` leaves the
// storyboard running.

import { useEffect } from 'react';
import CredentialSetup from '@/components/primitives/CredentialSetup';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

const scripts = ['off', 'demo'] as const;

function Fixture({ script }: { script: typeof scripts[number] }) {
	useEffect(() => {
		if (script === 'off') {
			// The component is the frame's only child.
			document.querySelector('.fixture-content')?.firstElementChild?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		}
	}, [script]);
	return <CredentialSetup />;
}

const script = parseChoice(window.location.search, 'script', scripts);
mountFixture('CredentialSetup', script instanceof Error ? script : <Fixture script={script} />);
