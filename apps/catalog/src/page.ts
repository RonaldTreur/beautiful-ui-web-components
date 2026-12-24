// Helpers every catalog page shares. The URL options match the React
// reference's (apps/reference/src/fixture.tsx), so one test driver opens either.

export const themes = ['light', 'dark'] as const;

/** `default` centres the fixture in a column at most 480px wide. `constrained` narrows that column to 240px. */
export const frames = ['default', 'constrained'] as const;

/** The choices of an option that is on or off. Off is the default. */
export const booleans = ['false', 'true'] as const;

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

/** Replaces the page's content with an alert that names the problem. */
export function showProblem(problem: Error): void {
	const alert = document.createElement('p');
	alert.setAttribute('role', 'alert');
	alert.textContent = problem.message;
	document.body.replaceChildren(alert);
}
