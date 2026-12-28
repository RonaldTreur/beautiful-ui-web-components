// AgentAsk fixture: upstream's component, which ignores its one prop and has
// no callbacks. So there is nothing to map and no "Events" log. Its asks are
// fixed in its source, and the shared dataset copies them for the port.
// URL: /agent-ask/?theme=light|dark&frame=default|constrained&script=off|demo
//
// Upstream fans, flips, folds, connects and dismisses by itself, from 1800ms
// on, until the first pointer or key event. With `script=off`, the default, the
// route sends the component a pointer event as soon as it has mounted, so it
// waits for the test. `script=demo` leaves the demo running.

import { useEffect } from 'react';
import AgentAsk from '@/components/primitives/AgentAsk';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

const scripts = ['off', 'demo'] as const;

function Fixture({ script }: { script: typeof scripts[number] }) {
	useEffect(() => {
		if (script === 'off') {
			// The component is the frame's only child.
			document.querySelector('.fixture-content')?.firstElementChild?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		}
	}, [script]);
	return <AgentAsk />;
}

const script = parseChoice(window.location.search, 'script', scripts);
mountFixture('AgentAsk', script instanceof Error ? script : <Fixture script={script} />);
