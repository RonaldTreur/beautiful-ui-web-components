// TaskRowsPlan fixture: upstream's component, which ignores its one prop and
// has no callbacks. So there is nothing to map and no "Events" log. Its title
// and steps are fixed in its source, and the shared dataset copies them for
// the port.
// URL: /task-rows-plan/?theme=light|dark&frame=default|constrained&script=off|demo
//
// Upstream runs, approves and resets its plan by itself, from 1800ms on, until
// the first pointer or key event. With `script=off`, the default, the route
// sends the component a pointer event as soon as it has mounted, so it waits
// for the test. `script=demo` leaves the demo running. Each running step ends
// by itself on either setting.

import { useEffect } from 'react';
import TaskRowsPlan from '@/components/primitives/TaskRowsPlan';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

const scripts = ['off', 'demo'] as const;

function Fixture({ script }: { script: typeof scripts[number] }) {
	useEffect(() => {
		if (script === 'off') {
			// The component is the frame's only child.
			document.querySelector('.fixture-content')?.firstElementChild?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		}
	}, [script]);
	return <TaskRowsPlan />;
}

const script = parseChoice(window.location.search, 'script', scripts);
mountFixture('TaskRowsPlan', script instanceof Error ? script : <Fixture script={script} />);
