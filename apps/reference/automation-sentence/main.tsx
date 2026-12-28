// AutomationSentence fixture: upstream's component, which uses no props and
// has no callbacks. So there is nothing to map and no "Events" log. Its
// phrases and rules are fixed in its source, and the shared dataset copies
// them for the port.
// URL: /automation-sentence/?theme=light|dark&frame=default|constrained&script=off|demo
//
// Upstream types a sentence by itself, from 600ms on, until the first pointer
// or key event. With `script=off`, the default, the route sends the component
// a pointer event as soon as it has mounted, so the sentence starts empty and
// waits for the test. `script=demo` leaves the demo running.

import { useEffect } from 'react';
import AutomationSentence from '@/components/primitives/AutomationSentence';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

const scripts = ['off', 'demo'] as const;

function Fixture({ script }: { script: typeof scripts[number] }) {
	useEffect(() => {
		if (script === 'off') {
			// The component is the frame's only child.
			document.querySelector('.fixture-content')?.firstElementChild?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		}
	}, [script]);
	return <AutomationSentence />;
}

const script = parseChoice(window.location.search, 'script', scripts);
mountFixture('AutomationSentence', script instanceof Error ? script : <Fixture script={script} />);
