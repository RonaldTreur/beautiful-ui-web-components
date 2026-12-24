// Visible controls for a component page's URL options. Choosing a value
// writes that option to the URL and loads it, so the page always shows what
// its URL says and any state can be linked to.

import './controls.css';

export interface PageOption {
	/** The URL parameter. */
	name: string;
	/** The control's visible label. */
	label: string;
	choices: readonly string[];
	/** The choice the page shows now. */
	value: string;
}

/** Where the name of the control in use is kept across the load its choice causes. */
const focusKey = 'bui-catalog-control';

/**
 * Puts the controls below the fixture, where they move nothing above them: the
 * screenshot tests compare the fixture frame at the place it has on the
 * reference page. The control whose choice loaded this page gets the focus back.
 */
export function mountControls(options: readonly PageOption[]): void {
	const group = document.createElement('div');
	group.className = 'fixture-controls';
	group.setAttribute('role', 'group');
	group.setAttribute('aria-label', 'Fixture options');

	const used = window.sessionStorage.getItem(focusKey);
	window.sessionStorage.removeItem(focusKey);
	let restore: HTMLSelectElement | undefined;
	for (const { name, label, choices, value } of options) {
		const select = document.createElement('select');
		select.name = name;
		for (const choice of choices) {
			select.append(new Option(choice, choice, choice === value, choice === value));
		}
		select.addEventListener('change', () => {
			const url = new URL(window.location.href);
			url.searchParams.set(name, select.value);
			// This page keeps showing its own URL's choice, so it is right when the browser's Back returns to it.
			select.value = value;
			window.sessionStorage.setItem(focusKey, name);
			window.location.assign(url);
		});
		const field = document.createElement('label');
		field.append(label, select);
		group.append(field);
		if (name === used) {
			restore = select;
		}
	}
	document.querySelector('.fixture-section')?.after(group);
	restore?.focus();
}
