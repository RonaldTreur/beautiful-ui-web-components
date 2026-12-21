import { type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

export type Theme = 'light' | 'dark';

/**
 * Reads the theme from the `theme` query parameter. A missing parameter means
 * light. Any other value is an error, so a mistyped URL cannot silently show
 * the wrong theme.
 */
export function parseTheme(search: string): Theme | Error {
	const value = new URLSearchParams(search).get('theme');
	if (value === null || value === 'light') {
		return 'light';
	}
	if (value === 'dark') {
		return 'dark';
	}
	return new Error(`Unknown theme "${value}". Use ?theme=light or ?theme=dark.`);
}

export interface FixtureOptions {
	/**
	 * `showcase`, the default, centres the fixture in upstream's demo surface.
	 * `none` renders it straight into <main>, for a fixture that lays out its
	 * own page.
	 */
	readonly frame?: 'showcase' | 'none';
}

/**
 * Renders one fixture into #root, by default inside the shared frame. Upstream
 * switches themes with a `dark` class on <html>, so the fixture does the same.
 *
 * This runs from a production build only, where React Strict Mode has no
 * effect, so callbacks fire exactly as often as a real user's actions cause.
 */
export function mountFixture(name: string, fixture: ReactNode, { frame = 'showcase' }: FixtureOptions = {}): void {
	const container = document.getElementById('root');
	if (!container) {
		throw new Error('The fixture page has no #root element.');
	}
	const theme = parseTheme(window.location.search);
	const root = createRoot(container);
	if (theme instanceof Error) {
		root.render(<p role="alert">{theme.message}</p>);
		return;
	}
	document.documentElement.classList.toggle('dark', theme === 'dark');
	if (frame === 'none') {
		root.render(<main aria-label={`${name} fixture`}>{fixture}</main>);
		return;
	}
	root.render(
		<main className="fixture-page" aria-label={`${name} fixture`}>
			<div className="fixture-surface">
				<div className="fixture-content">{fixture}</div>
			</div>
		</main>,
	);
}
