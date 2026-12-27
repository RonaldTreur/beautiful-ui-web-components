// CodeBlock fixture: upstream's component with a dataset from the shared file.
// URL: /code-block/?theme=light|dark&dataset=demo|wrapping|unusual&variant=code|diff&frame=default|constrained
//
// The adapter maps the custom element's shape to upstream's props and callback:
// - `variant` becomes upstream's `variant`, "Code" or "Diff";
// - the lines become `lines`, the copy text `code`, and the rows `diff`;
// - onCopy(text) is logged as `code-copied` with { text }. Each entry is
//   written when the callback runs, so its count and order are upstream's. The
//   log is plain DOM outside React, so logging cannot re-render the component.
//
// The host side of a scenario is window.codeBlockFixture: setVariant(variant),
// setLines(lines, copyText) and setDiff(rows) render the same instance with
// other props before the call returns, as with the custom element.

import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import CodeBlock from '@/components/primitives/CodeBlock';
import {
	type CodeBlockDataset,
	type CodeBlockVariantName,
	type DiffRow,
	codeBlockDatasetNames,
	codeBlockDatasets,
	codeBlockVariants,
} from '../../../tests/components/code-block/dataset.ts';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

declare global {
	interface Window {
		codeBlockFixture?: {
			setVariant: (variant: CodeBlockVariantName) => void;
			setLines: (lines: readonly string[], copyText?: string) => void;
			setDiff: (rows: readonly DiffRow[]) => void;
		};
	}
}

const upstreamVariants = { code: 'Code', diff: 'Diff' } as const;

function log(type: string, detail: unknown): void {
	const list = document.querySelector('[role="log"] ol');
	if (list) {
		const entry = document.createElement('li');
		entry.textContent = `${type} ${JSON.stringify(detail)}`;
		list.append(entry);
	}
}

function Fixture({ dataset, initialVariant }: { dataset: CodeBlockDataset; initialVariant: CodeBlockVariantName }) {
	const [{ filename, lines, copyText, diff }, setData] = useState(dataset);
	const [variant, setVariant] = useState(initialVariant);
	useEffect(() => {
		window.codeBlockFixture = {
			setVariant: (next) => flushSync(() => setVariant(next)),
			setLines: (next, nextCopyText) => flushSync(() => setData((data) => ({ ...data, lines: next, copyText: nextCopyText }))),
			setDiff: (rows) => flushSync(() => setData((data) => ({ ...data, diff: rows }))),
		};
		return () => {
			delete window.codeBlockFixture;
		};
	}, []);
	return (
		<CodeBlock
			variant={upstreamVariants[variant]}
			filename={filename}
			lines={[...lines]}
			code={copyText}
			diff={diff.map((row) => ({ ...row, pieces: row.pieces.map((piece) => ({ ...piece })) }))}
			onCopy={(text) => log('code-copied', { text })}
		/>
	);
}

const { search } = window.location;
const name = parseChoice(search, 'dataset', codeBlockDatasetNames);
const variant = parseChoice(search, 'variant', codeBlockVariants);
mountFixture('CodeBlock', name instanceof Error
	? name
	: variant instanceof Error ? variant : <Fixture dataset={codeBlockDatasets[name]} initialVariant={variant} />);
