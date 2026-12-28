// InsightCards fixture: upstream's component with its own pages.
// URL: /insight-cards/?theme=light|dark&frame=default|constrained
//
// A page of upstream's is a React component that takes no props, and the three
// it ships are not exported. So the route shows upstream's defaults, and
// tests/components/insight-cards/dataset.ts writes them out for the port.
//
// Upstream has no callbacks, so there is nothing to log.

import InsightCards from '@/components/primitives/InsightCards';
import { mountFixture } from '../src/fixture.tsx';

mountFixture('InsightCards', <InsightCards />);
