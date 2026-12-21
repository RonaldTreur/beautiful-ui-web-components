import { type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

export const themes = ['light', 'dark'] as const;
export type Theme = typeof themes[number];

/** `default` centres the fixture in a column at most 480px wide. `constrained` narrows that column to 240px. */
export const frames = ['default', 'constrained'] as const;
export type Frame = typeof frames[number];

/**
 * Reads the query parameter `name`, which must be one of `choices`. A missing
 * parameter means the first choice. Any other value is an error, so a
 * mistyped URL cannot silently show the wrong fixture.
 */
export function parseChoice<Choice extends string>(search: string, name: string, choices: readonly Choice[]): Choice | Error {
	const value = new URLSearchParams(search).get(name);
	if (value === null) {
		return choices[0];
	}
	const choice = choices.find((candidate) => candidate === value);
	if (choice !== undefined) {
		return choice;
	}
	const allowed = choices.map((candidate) => `?${name}=${candidate}`).join(' or ');
	return new Error(`Unknown ${name} "${value}". Use ${allowed}.`);
}

/** Reads the theme from the `theme` query parameter: light (the default) or dark. */
export function parseTheme(search: string): Theme | Error {
	return parseChoice(search, 'theme', themes);
}

/**
 * Renders one fixture into #root inside the shared frame. Upstream switches
 * themes with a `dark` class on <html>, so the fixture does the same. The
 * `frame` query parameter picks the column width. A fixture that is an Error,
 * such as an unknown dataset, is shown as an alert, like an unknown theme.
 *
 * This runs from a production build only, where React Strict Mode has no
 * effect, so callbacks fire exactly as often as a real user's actions cause.
 */
export function mountFixture(name: string, fixture: ReactNode | Error): void {
	const container = document.getElementById('root');
	if (!container) {
		throw new Error('The fixture page has no #root element.');
	}
	const theme = parseTheme(window.location.search);
	const frame = parseChoice(window.location.search, 'frame', frames);
	const root = createRoot(container);
	if (theme instanceof Error || frame instanceof Error || fixture instanceof Error) {
		const [problem] = [theme, frame, fixture].filter((value) => value instanceof Error);
		root.render(<p role="alert">{problem.message}</p>);
		return;
	}
	document.documentElement.classList.toggle('dark', theme === 'dark');
	root.render(
		<main className="fixture-page" data-frame={frame} aria-label={`${name} fixture`}>
			<div className="fixture-surface" data-testid="fixture-frame">
				<div className="fixture-content">{fixture}</div>
			</div>
		</main>,
	);
}
