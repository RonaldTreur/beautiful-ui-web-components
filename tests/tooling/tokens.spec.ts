import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import {
	type TokenSet,
	checkFonts,
	checkInventory,
	checkPackageTokens,
	checkStylesheet,
	findVarCalls,
	parseInventory,
	pointOfUseDefault,
	rawValues,
	readDeclarations,
	readTokens,
	resolveGlobals,
	shadowForBothModes,
	targetsHost,
} from '../../packages/ui/scripts/tokens.ts';

const packageDir = fileURLToPath(new URL('../../packages/ui/', import.meta.url));
const probeStylesheet = fileURLToPath(new URL('../styles/probe/test-style-probe.css', import.meta.url));
const inventoryPath = fileURLToPath(new URL('../../packages/ui/src/styles/tokens/inventory.md', import.meta.url));

const globalCss = `:root {
	--global-bui-color-white: oklch(1 0 0);
	--global-bui-color-gray-260: oklch(0.26 0.006 271.191);
	--global-bui-color-black-a20: oklch(0 0 0 / 0.2);
	--global-bui-border-width-1: 0.0625rem;
	--global-bui-shadow-soft: 0 0.25rem 0.5rem 0 rgb(0 0 0 / 0.04);
	--global-bui-shadow-strong: 0 0.0625rem 0.125rem oklch(0 0 0 / 0.3);
}`;
const themeCss = `[data-theme='light'] {
	color-scheme: light;
	--theme-bui-surface-card: var(--global-bui-color-white);
	--theme-bui-shadow-card: 0 0 0 var(--global-bui-border-width-1) var(--global-bui-color-gray-260), var(--global-bui-shadow-soft);
}
[data-theme='dark'] {
	color-scheme: dark;
	--theme-bui-surface-card: var(--global-bui-color-gray-260);
	--theme-bui-shadow-card: 0 0 0 var(--global-bui-border-width-1) var(--global-bui-color-black-a20), var(--global-bui-shadow-strong);
}`;

function sample(): TokenSet {
	const { tokens, problems } = readTokens({ path: 'global.css', source: globalCss }, { path: 'theme.css', source: themeCss });
	expect(problems).toEqual([]);
	return tokens;
}

test('the package tokens, inventory, fonts and stylesheets pass every check', () => {
	expect(checkPackageTokens(packageDir, [probeStylesheet])).toEqual([]);
});

test('declarations keep their preludes, resolved rule, preceding comment and line', () => {
	expect(readDeclarations({ path: 'x.css', source: ':root {\n\t--a: 1;\n}\n@layer x {\n\t:host { /* why */ color: red }\n}\n.a, .b { @media print { & > .c { d: 1 } } }' }).declarations).toEqual([
		{ property: '--a', value: '1', selector: ':root', preludes: [':root'], rule: ':root', note: '', line: 2 },
		{ property: 'color', value: 'red', selector: ':host', preludes: ['@layer x', ':host'], rule: ':host', note: 'why', line: 5 },
		{ property: 'd', value: '1', selector: '& > .c', preludes: ['.a, .b', '@media print', '& > .c'], rule: '.a > .c, .b > .c', note: '', line: 7 },
	]);
});

test('var() calls are found with their fallbacks, nested ones included', () => {
	expect(findVarCalls('var(--a, var(--b, light-dark(red, blue))) var(--c)')).toEqual([
		{ name: '--a', fallback: 'var(--b, light-dark(red, blue))' },
		{ name: '--b', fallback: 'light-dark(red, blue)' },
		{ name: '--c', fallback: null },
	]);
});

test('var() is read as CSS reads it: in any case, as a whole name, and never inside a string', () => {
	expect(findVarCalls('VAR(--theme-bui-surface-card) Var(--Mixed-Case, 1px)')).toEqual([
		{ name: '--theme-bui-surface-card', fallback: null },
		{ name: '--Mixed-Case', fallback: '1px' },
	]);
	expect(findVarCalls('"var(--theme-bui-surface-card)" \'var(--a)\' cvar(--b)')).toEqual([]);
	expect(findVarCalls('var(--a, "a)b") var(--b)')).toEqual([
		{ name: '--a', fallback: '"a)b"' },
		{ name: '--b', fallback: null },
	]);

	const tokens = sample();
	expect(checkStylesheet({
		path: 'bui-x.css',
		source: `.card { background-color: VAR(--theme-bui-surface-card); }
.card::after { content: "var(--theme-bui-surface-card)"; }
.gap { margin: VAR(--global-bui-border-width-1, 0.0625rem); }`,
	}, tokens)).toEqual([
		expect.stringContaining('bui-x.css:1: --theme-bui-surface-card has no default'),
	]);
	expect(rawValues('VAR(--global-bui-border-width-1, 0.0625rem) "5px"')).toEqual([]);
});

test('an escaped quote or a comment marker inside a string never hides the rules after it', () => {
	const tokens = sample();
	const source = `.card::after { content: "Inches: \\""; }
.card { background-color: var(--theme-bui-surface-card); }
.note::before { content: '/* not a comment'; }
.note { color: var(--theme-bui-surface-card); }`;
	expect(readDeclarations({ path: 'bui-x.css', source }).declarations.map(({ property, line }) => `${line}:${property}`)).toEqual([
		'1:content',
		'2:background-color',
		'3:content',
		'4:color',
	]);
	expect(checkStylesheet({ path: 'bui-x.css', source }, tokens)).toEqual([
		expect.stringContaining('bui-x.css:2: --theme-bui-surface-card has no default'),
		expect.stringContaining('bui-x.css:4: --theme-bui-surface-card has no default'),
	]);
	expect(findVarCalls('var(--a, "a\\",b"), var(--b)')).toEqual([
		{ name: '--a', fallback: '"a\\",b"' },
		{ name: '--b', fallback: null },
	]);
});

test('quoted text and url() arguments are never read as CSS values, and pixels are found in any case', () => {
	const tokens = sample();
	const check = (source: string): string[] => checkStylesheet({ path: 'bui-x.css', source }, tokens);
	// Display text, an asset path quoted or bare, and escaped quotes hold no values.
	expect(check('.card::after { content: "24px"; }')).toEqual([]);
	expect(check('.card { background-image: url("./marker-24px.svg"); }')).toEqual([]);
	expect(check('.card { background-image: url(./marker-24px.svg); }')).toEqual([]);
	expect(check('.card::after { content: "Say \\"blue 2rem\\""; }')).toEqual([]);
	// An identifier that ends in px is not a length.
	expect(check('.icon-24px { display: block; }')).toEqual([]);
	// A real pixel length, in any case, in an at-rule condition or a value.
	expect(check('@media (min-width: 640PX) {\n\t.card { display: grid; }\n}')).toEqual([
		expect.stringContaining('bui-x.css:1: uses px'),
	]);
	expect(check('.card {\n\tcontent: "a";\n\twidth: 1.5Px;\n}')).toEqual([
		expect.stringContaining('bui-x.css:3: uses px'),
		expect.stringContaining('bui-x.css:3: width uses the raw value 1.5Px'),
	]);
	// Text after a string on the same line is still read.
	expect(check('.card::after { content: "24px"; margin: 2px; }')).toEqual([
		expect.stringContaining('bui-x.css:1: uses px'),
		expect.stringContaining('bui-x.css:1: margin uses the raw value 2px'),
	]);
});

test('token files read var() as the component check does, from validation through defaults', () => {
	const modesWith = (light: string, dark: string): string => `[data-theme='light'] { color-scheme: light; --theme-bui-x: ${light}; }
[data-theme='dark'] { color-scheme: dark; --theme-bui-x: ${dark}; }`;
	const globals = ':root { --global-bui-test-light: white; --global-bui-test-dark: black; }';

	// Whitespace-padded and uppercase aliases are valid theme values and resolve.
	const { tokens, problems } = readTokens({ path: 'global.css', source: globals }, {
		path: 'theme.css',
		source: modesWith('var( --global-bui-test-light )', 'VAR(--global-bui-test-dark)'),
	});
	expect(problems).toEqual([]);
	expect(pointOfUseDefault(tokens, '--theme-bui-x')).toBe('light-dark(white, black)');
	expect(resolveGlobals('VAR( --global-bui-test-light ) var(--other)', tokens.globals)).toBe('white var(--other)');
	expect(checkStylesheet({ path: 'bui-x.css', source: '.a { background: var(--theme-bui-x, light-dark(white, black)); }' }, tokens)).toEqual([]);

	// A global may not alias another, however var() is spelled.
	expect(readTokens({ path: 'global.css', source: `${globals.slice(0, -1)} --global-bui-alias: VAR(--global-bui-test-light); }` }, {
		path: 'theme.css',
		source: modesWith('var(--global-bui-test-light)', 'var(--global-bui-test-dark)'),
	}).problems).toEqual([expect.stringContaining('--global-bui-alias refers to another token')]);

	// A theme value's raw parts are found outside any var(), however it is spelled.
	expect(readTokens({ path: 'global.css', source: globals }, {
		path: 'theme.css',
		source: modesWith('VAR( --global-bui-test-light ) red', 'var(--global-bui-test-dark)'),
	}).problems).toEqual([expect.stringContaining('--theme-bui-x contains the raw value red')]);
});

test('point-of-use defaults switch colors with light-dark() and keep each mode\'s shadow layers', () => {
	const tokens = sample();
	expect(pointOfUseDefault(tokens, '--global-bui-border-width-1')).toBe('0.0625rem');
	expect(pointOfUseDefault(tokens, '--theme-bui-surface-card')).toBe('light-dark(oklch(1 0 0), oklch(0.26 0.006 271.191))');
	expect(pointOfUseDefault(tokens, '--theme-bui-shadow-card')).toBe([
		'0 0 0 0.0625rem light-dark(oklch(0.26 0.006 271.191), oklch(0 0 0 / 0.2))',
		'0 0.25rem 0.5rem 0 light-dark(rgb(0 0 0 / 0.04), transparent)',
		'0 0.0625rem 0.125rem light-dark(transparent, oklch(0 0 0 / 0.3))',
	].join(', '));
	expect(pointOfUseDefault(tokens, '--theme-bui-missing')).toBeNull();
});

test('shadow layers that match in both modes keep one color', () => {
	expect(shadowForBothModes('inset 0 1px red', 'inset 0 1px red')).toBe('inset 0 1px red');
});

test('global.css may hold raw values on :root only', () => {
	const { problems } = readTokens({
		path: 'global.css',
		source: ':root { --global-bui-a: 1px; --global-bui-b: var(--global-bui-a); --theme-bui-c: red; } .x { --global-bui-d: 1; }',
	}, { path: 'theme.css', source: '[data-theme=\'light\'] { color-scheme: light; } [data-theme=\'dark\'] { color-scheme: dark; }' });
	expect(problems).toEqual([
		expect.stringContaining('global.css:1: uses px'),
		expect.stringContaining('--global-bui-b refers to another token'),
		expect.stringContaining('--theme-bui-c is not a global token'),
		expect.stringContaining('global tokens are set in a top-level :root rule only, not in ".x"'),
	]);
});

test('global and theme tokens are set in top-level rules only', () => {
	const modesOnly = '[data-theme=\'light\'] { color-scheme: light; } [data-theme=\'dark\'] { color-scheme: dark; }';
	const { problems } = readTokens({
		path: 'global.css',
		source: ':root { @media (min-width: 40rem) { --global-bui-a: 1; } } @media print { :root { --global-bui-b: 1; } }',
	}, { path: 'theme.css', source: `${modesOnly} @media print { [data-theme='dark'] { --theme-bui-c: var(--global-bui-a); } }` });
	expect(problems).toEqual([
		expect.stringContaining('not in ":root @media (min-width: 40rem)"'),
		expect.stringContaining('not in "@media print :root"'),
		expect.stringContaining('not in "@media print [data-theme=\'dark\']"'),
	]);
});

test('theme.css builds every value from globals, in both modes, with a matching color-scheme', () => {
	const { problems } = readTokens({ path: 'global.css', source: globalCss }, {
		path: 'theme.css',
		source: `[data-theme='light'] {
			color-scheme: dark;
			--theme-bui-a: red;
			--theme-bui-b: var(--global-bui-color-white, white);
			--theme-bui-only-light: var(--global-bui-color-white);
		}
		[data-theme='dark'] { color-scheme: dark; --theme-bui-a: var(--global-bui-color-white); --theme-bui-b: var(--global-bui-color-white); }
		:root { --theme-bui-c: var(--global-bui-color-white); }`,
	});
	expect(problems).toEqual([
		expect.stringContaining('--theme-bui-a contains the raw value red'),
		expect.stringContaining('--theme-bui-b gives --global-bui-color-white a fallback'),
		expect.stringContaining('theme tokens are set in top-level [data-theme=\'light\'] and [data-theme=\'dark\'] rules only, not in ":root"'),
		expect.stringContaining('[data-theme=\'light\'] must set color-scheme: light'),
		expect.stringContaining('--theme-bui-only-light is set for light but not for dark'),
	]);
});

test('a component stylesheet reads tokens with the computed default and never sets them', () => {
	const tokens = sample();
	const problems = checkStylesheet({
		path: 'bui-x.css',
		source: `:host {
	--theme-bui-surface-card: red;
	--component-bui-x-radius: 0.5rem;
}
.ok { background: var(--theme-bui-surface-card, light-dark(oklch(1 0 0), oklch(0.26 0.006 271.191))); }
.missing { background: var(--theme-bui-surface-card); }
.wrong { background: var(--theme-bui-surface-card, white); }
.unknown { background: var(--theme-bui-nope, white); }
.component { border-radius: var(--component-bui-x-radius); padding: 2px; }
.inner { --component-bui-x-gap: var(--global-bui-border-width-1, 0.0625rem); }
:host([open]) .inner { --component-bui-x-gap: 0; }
.other, :host([open]) { --component-bui-x-gap: 0; }`,
	}, tokens);
	expect(problems).toEqual([
		expect.stringContaining('bui-x.css:9: uses px'),
		expect.stringContaining('bui-x.css:2: sets --theme-bui-surface-card'),
		expect.stringContaining('bui-x.css:2: --theme-bui-surface-card uses the raw value red'),
		expect.stringContaining('bui-x.css:3: sets --component-bui-x-radius on ":host"'),
		expect.stringContaining('bui-x.css:3: --component-bui-x-radius uses the raw value 0.5rem'),
		expect.stringContaining('bui-x.css:6: --theme-bui-surface-card has no default. Write var(--theme-bui-surface-card, light-dark('),
		expect.stringContaining('bui-x.css:7: the default for --theme-bui-surface-card does not match'),
		expect.stringContaining('bui-x.css:8: --theme-bui-nope is not a token'),
		expect.stringContaining('bui-x.css:9: --component-bui-x-radius has no fallback'),
		expect.stringContaining('bui-x.css:9: padding uses the raw value 2px'),
		expect.stringContaining('bui-x.css:12: sets --component-bui-x-gap on ".other, :host([open])"'),
	]);
});

test('a component token set on the host is found through nesting and at-rules', () => {
	const tokens = sample();
	const gap = 'var(--global-bui-border-width-1, 0.0625rem)';
	const problems = checkStylesheet({
		path: 'bui-x.css',
		source: `:host {
	@media (min-width: 20rem) {
		--component-bui-x-gap: ${gap};
	}
	.inner {
		--component-bui-x-gap: ${gap};
	}
	&([open]) {
		--component-bui-x-gap: ${gap};
	}
}
@media (min-width: 20rem) {
	:host { --component-bui-x-gap: ${gap}; }
	.inner { @supports (display: grid) { --component-bui-x-gap: ${gap}; } }
}`,
	}, tokens);
	expect(problems).toEqual([
		expect.stringContaining('bui-x.css:3: sets --component-bui-x-gap on ":host"'),
		expect.stringContaining('bui-x.css:9: sets --component-bui-x-gap on ":host([open])"'),
		expect.stringContaining('bui-x.css:13: sets --component-bui-x-gap on ":host"'),
	]);
});

test('raw design values outside token defaults are refused unless marked', () => {
	const tokens = sample();
	const problems = checkStylesheet({
		path: 'bui-x.css',
		source: `.a { padding: 1rem; --component-bui-card-gap: 0.75rem; }
.b { color: #fff; background: oklch(1 0 0); border-color: white; transition-duration: 150ms; }
.c { margin: var(--component-bui-x-gap, 0.5em); }
.d { opacity: 0.5; width: 100%; margin: 0; z-index: 2; font-family: 'Gray Sans', serif; color: currentcolor; transform: translateY(0); }
.e {
	/* bui-raw: the parent's font size, on purpose. */
	font-size: 1em;
}
.f { background: var(--theme-bui-surface-card, light-dark(oklch(1 0 0), oklch(0.26 0.006 271.191))); }`,
	}, tokens);
	expect(problems).toEqual([
		expect.stringContaining('bui-x.css:1: padding uses the raw value 1rem'),
		expect.stringContaining('bui-x.css:1: --component-bui-card-gap uses the raw value 0.75rem'),
		expect.stringContaining('bui-x.css:2: color uses the raw value #fff'),
		expect.stringContaining('bui-x.css:2: background uses the raw value oklch(…)'),
		expect.stringContaining('bui-x.css:2: border-color uses the raw value white'),
		expect.stringContaining('bui-x.css:2: transition-duration uses the raw value 150ms'),
		expect.stringContaining('bui-x.css:3: margin uses the raw value 0.5em'),
	]);
});

test('raw values are whole CSS tokens: identifiers are never split, and every length and time unit counts', () => {
	// Keyframe and other names that contain a color word are identifiers.
	expect(rawValues('bui-pulse-blue 1s')).toEqual(['1s']);
	expect(rawValues('bui-pulse-blue')).toEqual([]);
	expect(rawValues('red-team')).toEqual([]);
	// Viewport, container and font-relative units, the dynamic ones included.
	expect(rawValues('100dvw')).toEqual(['100dvw']);
	expect(rawValues('10svh 2lvh 1cap 3ic 2rex 5cqmin')).toEqual(['10svh', '2lvh', '1cap', '3ic', '2rex', '5cqmin']);
	expect(rawValues('calc(100% - 2px)')).toEqual(['2px']);
	expect(rawValues('-0.5rem 1e2px')).toEqual(['-0.5rem', '1e2px']);
	// Angles, fractions, zero, unitless numbers and keywords pass.
	expect(rawValues('rotate(180deg) scale(0.95) 0.25turn')).toEqual([]);
	expect(rawValues('repeat(2, 1fr) 0rem 0.0 transparent currentcolor')).toEqual([]);
	// Colors by name in any case, by hex, by function.
	expect(rawValues('Blue #abc #abcdef oklch(1 0 0) RGB(0 0 0)')).toEqual(['Blue', '#abc', '#abcdef', 'oklch(…)', 'RGB(…)']);
	expect(rawValues('#abcde')).toEqual([]);

	const tokens = sample();
	expect(checkStylesheet({ path: 'bui-x.css', source: '.body { animation-name: bui-pulse-blue; }' }, tokens)).toEqual([]);
	expect(checkStylesheet({ path: 'bui-x.css', source: '.body { width: 100dvw; }' }, tokens)).toEqual([
		expect.stringContaining('bui-x.css:1: width uses the raw value 100dvw'),
	]);
});

test('every selector form that applies declarations to the host counts as the host', () => {
	for (const selector of [':host', ':HOST', ':Host([open])', ':host-context(.dark)', ':is(:host)', ':where(.x, :host(.y))', ':is(:host).a', ':host(:is(.a, .b))', '.other, :host']) {
		expect(targetsHost(selector), selector).toBe(true);
	}
	// Quoted attribute values are opaque.
	for (const selector of [':host([data-example="a::b"])', ':host([data-x="a b"])', ':host([data-x=\'a)b\'])']) {
		expect(targetsHost(selector), selector).toBe(true);
	}
	for (const selector of [':host .inner', ':host > .a', ':is(:host) .inner', ':host::before', ':host:before', ':host(.a)::part(x)', ':not(:host)', '.a:hover', '[data-x=":host"]']) {
		expect(targetsHost(selector), selector).toBe(false);
	}

	const tokens = sample();
	const gap = 'var(--global-bui-border-width-1, 0.0625rem)';
	expect(checkStylesheet({
		path: 'bui-x.css',
		source: `:is(:host) { --component-bui-card-radius: ${gap}; }
:HOST { --component-bui-card-radius: ${gap}; }
:where(:host([open])) { --component-bui-card-radius: ${gap}; }
:is(:host) .inner { --component-bui-card-radius: ${gap}; }
:host([data-example="a::b"]) { --component-bui-card-radius: ${gap}; }
:host::before { --component-bui-card-radius: ${gap}; }`,
	}, tokens)).toEqual([
		expect.stringContaining('bui-x.css:1: sets --component-bui-card-radius on ":is(:host)"'),
		expect.stringContaining('bui-x.css:2: sets --component-bui-card-radius on ":HOST"'),
		expect.stringContaining('bui-x.css:3: sets --component-bui-card-radius on ":where(:host([open]))"'),
		expect.stringContaining('bui-x.css:5: sets --component-bui-card-radius on ":host([data-example="a::b"])"'),
	]);
});

test('a stylesheet the parser cannot read is a problem at its line, not skipped', () => {
	const tokens = sample();
	expect(checkStylesheet({
		path: 'bui-x.css',
		source: `.a { margin: var(--global-bui-border-width-1, 0.0625rem); }
.b::after { content: "unclosed; }
.c { color: red; }`,
	}, tokens)).toEqual([
		expect.stringContaining('bui-x.css:2: the CSS cannot be parsed (Unclosed string)'),
	]);
	expect(readTokens({ path: 'global.css', source: ':root {\n\t--global-bui-a: 1rem;\n' }, {
		path: 'theme.css',
		source: '[data-theme=\'light\'] { color-scheme: light; } [data-theme=\'dark\'] { color-scheme: dark; }',
	}).problems).toEqual([
		expect.stringContaining('global.css:1: the CSS cannot be parsed (Unclosed block)'),
	]);
	// A selector is read even when its rule holds no declarations.
	expect(checkStylesheet({ path: 'bui-x.css', source: '.a { display: none; }\n.a: {}' }, tokens)).toEqual([
		expect.stringContaining('bui-x.css:2: the CSS cannot be parsed (selector ".a:"'),
	]);
	// An unclosed condition that swallows the rule after it.
	expect(checkStylesheet({
		path: 'bui-x.css',
		source: '.a { display: block; }\n@media (width > min(40rem, 80rem) {\n\t.a { display: grid; }\n}',
	}, tokens)).toEqual([
		expect.stringContaining('bui-x.css:2: the CSS cannot be parsed ("(" is never closed)'),
	]);
	// A url() is opaque in any case, and a surplus closing bracket is found where it sits.
	const check = (source: string): string[] => checkStylesheet({ path: 'bui-x.css', source }, tokens);
	expect(check('.a { background-image: URL(./badge.svg?pattern=/*); }')).toEqual([]);
	// The rest of a shorthand after such a url() is still checked.
	expect(check('.a { background: URL(./badge.svg?pattern=/*) 0 0 / 16px auto; }')).toEqual([
		expect.stringContaining('bui-x.css:1: uses px'),
		expect.stringContaining('bui-x.css:1: background uses the raw value 16px'),
	]);
	expect(check('.a { background: URL(./badge.svg?pattern=/*) 0 0 / var(--global-bui-border-width-1) auto; }')).toEqual([
		expect.stringContaining('bui-x.css:1: --global-bui-border-width-1 has no default'),
	]);
	expect(check('.a {\n\tbackground-image: URL(./badge.svg;\n}')).toEqual([
		expect.stringContaining('bui-x.css:2: the CSS cannot be parsed'),
	]);
	expect(check('.a {\n\twidth: var(--global-bui-border-width-1, 0.0625rem));\n}')).toEqual([
		expect.stringContaining('bui-x.css:2: the CSS cannot be parsed (")" closes nothing)'),
	]);
	expect(check('.a { display: block; }\n@media (width > 20rem)) { .a { display: grid; } }')).toEqual([
		expect.stringContaining('bui-x.css:2: the CSS cannot be parsed (")" closes nothing)'),
	]);
});

test('values are read token by token: compact range conditions, math and grid line names', () => {
	const tokens = sample();
	const check = (source: string): string[] => checkStylesheet({ path: 'bui-x.css', source }, tokens);
	const width = 'var(--global-bui-border-width-1, 0.0625rem)';
	// A pixel length on either side of a compact comparison.
	expect(check('.a { display: block; }\n@media (width>=640px) { .a { display: grid; } }')).toEqual([
		expect.stringContaining('bui-x.css:2: uses px'),
	]);
	expect(check('@container (20PX<width) { .a { display: grid; } }')).toEqual([
		expect.stringContaining('bui-x.css:1: uses px'),
	]);
	// Compact multiplication keeps the token read and its operands apart.
	expect(check('.a { width: min(2*var(--global-bui-border-width-1), 100%); }')).toEqual([
		expect.stringContaining('bui-x.css:1: --global-bui-border-width-1 has no default'),
	]);
	expect(check(`.a { width: min(2*${width}, 100%); }`)).toEqual([]);
	expect(check('.a { width: min(100%*2, 20%); }')).toEqual([]);
	expect(check(`.a { width: calc(2rem*${width}); }`)).toEqual([
		expect.stringContaining('bui-x.css:1: width uses the raw value 2rem'),
	]);
	// A track size next to a line name is its own token, and a line name is never a color.
	expect(check('.a { grid-template-columns: [start]1rem[end]; }')).toEqual([
		expect.stringContaining('bui-x.css:1: grid-template-columns uses the raw value 1rem'),
	]);
	expect(check('.a { grid-template-columns: [start] 1fr[end] [red]1fr; }')).toEqual([]);
	// Only an identifier in brackets is a line name: a length or a color there still counts.
	expect(check('.a { --spacing: [1rem]; --tint: [#fff]; }')).toEqual([
		expect.stringContaining('bui-x.css:1: --spacing uses the raw value 1rem'),
		expect.stringContaining('bui-x.css:1: --tint uses the raw value #fff'),
	]);
});

test('a comment inside a value never changes a token read or its default', () => {
	const tokens = sample();
	const check = (source: string): string[] => checkStylesheet({ path: 'bui-x.css', source }, tokens);
	expect(check('.a { margin: var(/* why */--global-bui-border-width-1); }')).toEqual([
		expect.stringContaining('bui-x.css:1: --global-bui-border-width-1 has no default'),
	]);
	expect(check('.a { margin: var(--global-bui-border-width-1, 0.0625rem/* the default */); }')).toEqual([]);
	expect(check('.a { color: red/* a */blue; }')).toEqual([
		expect.stringContaining('bui-x.css:1: color uses the raw value red, blue'),
	]);
	expect(check('.a::after { content: "/* not a comment */ 2rem"; }')).toEqual([]);
});

test('a comment in a token file never changes the default the check asks for', () => {
	const { tokens, problems } = readTokens({ path: 'global.css', source: ':root { --global-bui-color-black: rgb(0 0 0/* black */); }' }, {
		path: 'theme.css',
		source: '[data-theme=\'light\'] { color-scheme: light; } [data-theme=\'dark\'] { color-scheme: dark; }',
	});
	expect(problems).toEqual([]);
	expect(pointOfUseDefault(tokens, '--global-bui-color-black')).toBe('rgb(0 0 0)');
	const check = (source: string): string[] => checkStylesheet({ path: 'bui-x.css', source }, tokens);
	const [missing] = check('.a { color: var(--global-bui-color-black); }');
	expect(missing).toContain('Write var(--global-bui-color-black, rgb(0 0 0)).');
	expect(check('.a { color: var(--global-bui-color-black, rgb(0 0 0)); }')).toEqual([]);

	// A comment beside an alpha slash leaves the slash spaced as usual.
	const alpha = readTokens({ path: 'global.css', source: ':root { --global-bui-color-black-a10: rgb(0 0 0/* alpha *// 0.1); }' }, {
		path: 'theme.css',
		source: '[data-theme=\'light\'] { color-scheme: light; } [data-theme=\'dark\'] { color-scheme: dark; }',
	}).tokens;
	expect(pointOfUseDefault(alpha, '--global-bui-color-black-a10')).toBe('rgb(0 0 0 / 0.1)');
	expect(checkStylesheet({ path: 'bui-x.css', source: '.a { color: var(--global-bui-color-black-a10, rgb(0 0 0 / 0.1)); }' }, alpha)).toEqual([]);
});

test('resolveGlobals changes only the global reads it substitutes', () => {
	const globals = new Map([['--global-bui-a', '1rem']]);
	expect(resolveGlobals('var(--component-bui-gap, 0/* keep */)', new Map())).toBe('var(--component-bui-gap, 0/* keep */)');
	expect(resolveGlobals('red /* label */ var(--global-bui-a)', globals)).toBe('red /* label */ 1rem');
	expect(resolveGlobals('calc(2*var(--global-bui-a) + var(--x, var(--global-bui-a)))', globals)).toBe('calc(2*1rem + var(--x, var(--global-bui-a)))');
});

test('an empty fallback is a fallback in theme.css and no fallback where one is required', () => {
	const { problems } = readTokens({ path: 'global.css', source: ':root { --global-bui-a: 1rem; }' }, {
		path: 'theme.css',
		source: `[data-theme='light'] { color-scheme: light; --theme-bui-size: var(--global-bui-a,); }
[data-theme='dark'] { color-scheme: dark; --theme-bui-size: var(--global-bui-a); }`,
	});
	expect(problems).toEqual([expect.stringContaining('theme.css:1: --theme-bui-size gives --global-bui-a a fallback')]);

	const tokens = sample();
	expect(checkStylesheet({
		path: 'bui-x.css',
		source: '.a { margin: var(--global-bui-border-width-1,); padding: var(--component-bui-x-gap, ); }',
	}, tokens)).toEqual([
		expect.stringContaining('bui-x.css:1: --global-bui-border-width-1 has no default'),
		expect.stringContaining('bui-x.css:1: --component-bui-x-gap has no fallback'),
	]);
});

test('the inventory names consumers in every implemented part of the pilot', () => {
	// The plan's pilot: SearchList, ApprovalCard (with the GlideMenu and Button
	// atoms they render) and the RecordsTable prototype. The CredentialSetup
	// sketch is an API only and has no styles.
	const { rows } = parseInventory(readFileSync(inventoryPath, 'utf8'));
	const consumers = rows.map((row) => row.consumers).join('\n');
	for (const component of ['SearchList', 'ApprovalCard', 'GlideMenu', 'Button', 'RecordsTable']) {
		expect(consumers, component).toContain(`${component}:`);
	}
});

test('the inventory needs one matching row per token and mode', () => {
	const tokens = sample();
	const row = (cells: string[]): string => `| ${cells.map((cell) => `\`${cell}\``).join(' | ')} |`;
	const problems = checkInventory({
		path: 'inventory.md',
		source: [
			row(['--global-bui-color-white', 'upstream', 'oklch(1 0 0)', 'oklch(1 0 0)', 'card']),
			row(['--global-bui-color-white', 'upstream', 'oklch(1 0 0)', 'oklch(1 0 0)', 'card']),
			row(['--global-bui-border-width-1', 'upstream', '2px', '0.0625rem', 'ring']),
			row(['--global-bui-color-gray-260', 'upstream', 'x', 'oklch(0.3 0 0)', 'card']),
			'| `--theme-bui-surface-card` | light | upstream | `oklch(1 0 0)` | `var(--global-bui-color-white)` | |',
			'| `--theme-bui-surface-card` | dusk | upstream | `x` | `x` | card |',
			'| `--theme-bui-shadow-card` | light | upstream | `0 0 0 1px oklch(0.26 0.006 271.191), 0 4px 8px 0 rgb(0 0 0 / 0.04)` | `0 0 0 var(--global-bui-border-width-1) var(--global-bui-color-gray-260), var(--global-bui-shadow-soft)` | card |',
			'| `--global-bui-x` | too few |',
		].join('\n'),
	}, tokens);
	expect(problems).toEqual([
		expect.stringContaining('inventory.md:8: a token row needs 5 cells'),
		expect.stringContaining('inventory.md:2: --global-bui-color-white has a second row'),
		expect.stringContaining('inventory.md:3: the chosen value of --global-bui-border-width-1 is not its resolved pixel value divided by 16'),
		expect.stringContaining('inventory.md:4: the chosen value of --global-bui-color-gray-260 is not the value in global.css'),
		expect.stringContaining('inventory.md:5: --theme-bui-surface-card names no consumers'),
		expect.stringContaining('inventory.md:6: "dusk" is not a mode'),
		expect.stringContaining('--global-bui-color-black-a20 has no row'),
		expect.stringContaining('--global-bui-shadow-soft has no row'),
		expect.stringContaining('--global-bui-shadow-strong has no row'),
		expect.stringContaining('--theme-bui-surface-card has no dark row'),
		expect.stringContaining('--theme-bui-shadow-card has no dark row'),
	]);
});

test('every font token starts with a family the font stylesheet declares', () => {
	const tokens = sample();
	tokens.globals.set('--global-bui-font-family-sans', '\'BUI Inter\', system-ui, sans-serif');
	tokens.globals.set('--global-bui-font-family-mono', '\'BUI Mono\', monospace');
	expect(checkFonts({ path: 'fonts.css', source: '@font-face { font-family: \'BUI Inter\'; src: url(\'./files/a.woff2\'); }' }, tokens)).toEqual([
		'fonts.css: --global-bui-font-family-mono starts with "BUI Mono", which has no @font-face.',
	]);
});

test('an @font-face family descriptor names exactly one family', () => {
	const tokens = sample();
	tokens.globals.set('--global-bui-font-family-sans', '\'BUI Inter\', sans-serif');
	for (const family of ['\'BUI Inter\', sans-serif', '\'BUI Inter\',']) {
		expect(checkFonts({ path: 'fonts.css', source: `@font-face { font-family: ${family}; src: url('./files/a.woff2'); }` }, tokens), family).toEqual([
			'fonts.css: --global-bui-font-family-sans starts with "BUI Inter", which has no @font-face.',
		]);
	}
});
