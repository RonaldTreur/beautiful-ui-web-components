// What the keyboard reaches in the engine under test.

/**
 * Whether Tab moves focus to links. WebKit on macOS leaves links out of the
 * Tab order, as Safari does by default. WebKit on Linux, which CI runs, puts
 * them in it, as Chromium and Firefox do everywhere.
 */
export function tabReachesLinks(browserName: string): boolean {
	return browserName !== 'webkit' || process.platform !== 'darwin';
}
