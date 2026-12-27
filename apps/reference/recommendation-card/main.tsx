// RecommendationCard fixture: upstream's component with a dataset from the shared file.
// URL: /recommendation-card/?theme=light|dark&dataset=demo|parts|long&frame=default|constrained
//
// The adapter maps the custom element's shape to upstream's props:
// - `heading` becomes `labels.title`;
// - each option's `body` is built from its parts with upstream's own
//   EntityChip and ValuePill, and the medium-weight span of its demo;
// - tones become upstream's: a CSS color for the meter, a name for a pill;
// - a missing `cta` or `ctaVariant` becomes the port's default, since upstream
//   has none.
//
// Upstream has no callbacks. The host side of a scenario is
// window.recommendationCardFixture: setOptions(options) renders the same
// instance with other options before the call returns, as with the custom element.

import { Fragment, type ReactNode, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { EntityChip } from '@/components/atoms/EntityChip';
import { ValuePill } from '@/components/atoms/ValuePill';
import RecommendationCard, { type RecommendationOption } from '@/components/primitives/RecommendationCard';
import {
	type BodyPart,
	type Option,
	type RecommendationCardDataset,
	recommendationCardDatasetNames,
	recommendationCardDatasets,
} from '../../../tests/components/recommendation-card/dataset.ts';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

declare global {
	interface Window {
		recommendationCardFixture?: {
			setOptions: (options: readonly Option[]) => void;
		};
	}
}

const meterTones = { success: 'var(--green)', warning: 'var(--orange)', danger: 'var(--red)', accent: 'var(--accent)', neutral: 'var(--ink-3)' } as const;
const pillTones = { success: 'green', warning: 'orange', danger: 'red', accent: 'accent', neutral: 'neutral' } as const;

function toNode(part: BodyPart): ReactNode {
	if (typeof part === 'string') {
		return part;
	}
	switch (part.type) {
		case 'entity':
			return <EntityChip name={part.name} monogram={part.monogram} />;
		case 'value':
			return <ValuePill tone={part.tone && pillTones[part.tone]}>{part.text}</ValuePill>;
		case 'strong':
			return <span className="font-medium text-ink">{part.text}</span>;
	}
}

function toUpstream({ body, tone = 'neutral', cta = 'Accept', ctaVariant = 'primary', ...rest }: Option): RecommendationOption {
	const parts = typeof body === 'string' ? [body] : body;
	return {
		...rest,
		body: parts.map((part, index) => <Fragment key={index}>{toNode(part)}</Fragment>),
		tone: meterTones[tone],
		cta,
		ctaVariant,
	};
}

function Fixture({ heading, options: initialOptions }: RecommendationCardDataset) {
	const [options, setOptions] = useState(initialOptions);
	useEffect(() => {
		window.recommendationCardFixture = {
			setOptions: (next) => flushSync(() => setOptions(next)),
		};
		return () => {
			delete window.recommendationCardFixture;
		};
	}, []);
	return <RecommendationCard options={options.map(toUpstream)} labels={{ title: heading }} />;
}

const name = parseChoice(window.location.search, 'dataset', recommendationCardDatasetNames);
mountFixture('RecommendationCard', name instanceof Error ? name : <Fixture {...recommendationCardDatasets[name]} />);
