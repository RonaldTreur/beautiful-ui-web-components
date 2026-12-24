// node --experimental-transform-types tests/components/prompt-bar/sweep-captures.ts
//
// Reproduces the captures of decision 0019: upstream's shader sweep on the
// reference route beside a CSS-only sketch of it on the catalog page, at the
// same moments after the first model is picked, in Chromium, Firefox and
// WebKit, light and dark. Run `pnpm build` first. It starts the test server
// itself, on BUI_TEST_PORT or 4380, and writes one sheet for each browser and
// theme to docs/decisions/0019-prompt-bar-shader/.
//
// The sketch is throwaway. It is put into the catalog page's element from
// here and is not part of the package, so this file reaches into the shadow
// root by class name, which a test must not do.

import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { type Browser, type Page, chromium, firefox, webkit } from '@playwright/test';
import { PromptBarDriver, type Side, type Theme } from '../../drivers/prompt-bar.ts';

const path = (relative: string): string => fileURLToPath(new URL(relative, import.meta.url));
const outDir = path('../../../docs/decisions/0019-prompt-bar-shader/');
const port = Number(process.env.BUI_TEST_PORT ?? 4380);

/** The model upstream plays its sweep for. */
const model = 'sprinkles-5';
/** Milliseconds after the pick. Upstream sweeps for 570ms and fades for 80ms. */
const moments = [0, 50, 100, 150, 200, 300, 450, 600, 700];

// The colours are upstream's palette as its shader draws it halfway up the
// bar: glimm's accentChain() of upstream's seven accents, blurred and
// brightened as in the shader. The mask is the shader's band, exp(-10 d²),
// over the trail it leaves, 30% at upstream's peak alpha of 1.3. It is three
// bars wide with the crest in its middle. The keyframes follow glimm's
// easeOutExpo travel and its fade at both ends.
const sketchCss = `
.sweep {
	position: absolute;
	inset: 0;
	z-index: -1;
	border-radius: inherit;
	pointer-events: none;
	opacity: 0;
	background: linear-gradient(90deg, #ff7c50, #ffbc42, #fff244, #f9ff56, #caff76, #a3ffa2, #87ffd7, #79fdff, #7acbff, #8a8dff, #a848ff);
	mask: linear-gradient(90deg, rgb(0 0 0 / 0.39) 39.8%, rgb(0 0 0 / 0.67) 43.3%, rgb(0 0 0 / 0.9) 46.7%, #000 50%, rgb(0 0 0 / 0.9) 53.3%, rgb(0 0 0 / 0.67) 56.7%, rgb(0 0 0 / 0.41) 60%, rgb(0 0 0 / 0.2) 63.3%, rgb(0 0 0 / 0.08) 66.7%, transparent 75%) 85% 0 / 300% 100% no-repeat;
}
@media (prefers-reduced-motion: no-preference) {
	.sweep.playing {
		animation: sweep-travel 650ms linear, sweep-fade 650ms linear;
	}
}
@keyframes sweep-travel {
	from { mask-position: 85% 0; animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1); }
	87.7%, to { mask-position: 15% 0; }
}
@keyframes sweep-fade {
	0% { opacity: 0.26; }
	4.4%, 17.5% { opacity: 1; }
	26.3% { opacity: 0.72; }
	35% { opacity: 0.5; }
	43.9% { opacity: 0.39; }
	61.4% { opacity: 0.29; }
	87.7% { opacity: 0.26; }
	100% { opacity: 0; }
}
`;

/** Adds the sketch to the catalog's fixture element, played when the person picks `key`, as a host would ask for it. */
async function addSketch(bar: PromptBarDriver, key: string): Promise<void> {
	await bar.scope.locator('bui-prompt-bar').evaluate((element, { css, key }) => {
		const root = element.shadowRoot;
		const composer = root?.querySelector('.composer');
		if (!root || !composer) {
			throw new Error('The element has no composer.');
		}
		const style = document.createElement('style');
		style.textContent = css;
		const sweep = document.createElement('span');
		sweep.className = 'sweep';
		sweep.setAttribute('aria-hidden', 'true');
		root.append(style);
		composer.prepend(sweep);
		element.addEventListener('model-selected', (event) => {
			if (event instanceof CustomEvent && event.detail.key === key) {
				sweep.classList.add('playing');
			}
		});
	}, { css: sketchCss, key });
}

/** Holds the sketch's animations at `ms`. The reference's frames follow the page's clock instead. */
async function holdSketch(bar: PromptBarDriver, ms: number): Promise<void> {
	await bar.scope.locator('bui-prompt-bar').evaluate((element, ms) => {
		for (const animation of element.shadowRoot?.querySelector('.sweep')?.getAnimations() ?? []) {
			animation.pause();
			animation.currentTime = ms;
		}
	}, ms);
}

/** Picks the model and photographs the composer at each moment after the pick. */
async function capture(page: Page, side: Side, theme: Theme): Promise<Buffer[]> {
	const bar = await PromptBarDriver.openPaused(page, side, { theme });
	if (side === 'catalog') {
		await addSketch(bar, model);
	}
	await bar.click(bar.modelButton);
	await bar.click(bar.model(model));
	// The pointer leaves, so that neither side shows a control under it.
	await page.mouse.move(0, 0);
	const composer = side === 'reference' ? bar.scope.locator('canvas') : bar.scope.locator('.composer');
	const box = await composer.boundingBox();
	if (!box) {
		throw new Error('The composer has no box.');
	}
	const clip = { x: box.x - 8, y: box.y - 8, width: box.width + 16, height: box.height + 16 };
	const shots: Buffer[] = [];
	let at = 0;
	for (const moment of moments) {
		await bar.advance(moment - at);
		at = moment;
		if (side === 'catalog') {
			await holdSketch(bar, moment);
		}
		// Firefox shows a canvas frame a moment after it is drawn. The page's clock is stopped, so this wait moves nothing.
		await page.waitForTimeout(150);
		shots.push(await page.screenshot({ clip, caret: 'hide', scale: 'css' }));
	}
	return shots;
}

/** One image of both sides, a row for each moment. */
async function sheet(page: Page, title: string, reference: Buffer[], sketch: Buffer[]): Promise<Buffer> {
	const image = (png: Buffer): string => `<td><img src="data:image/png;base64,${png.toString('base64')}"></td>`;
	const rows = moments.map((moment, index) => `<tr><th>${moment}ms</th>${image(reference[index])}${image(sketch[index])}</tr>`);
	await page.setContent(`<style>
		body { margin: 0; }
		table { border-spacing: 4px; padding: 8px; background: #fff; color: #222; font: 12px/1.2 system-ui, sans-serif; }
		th { padding: 0 8px; font-weight: 400; text-align: right; }
		img { display: block; }
	</style><table><tr><th>${title}</th><th>Reference: the shader</th><th>CSS sketch</th></tr>${rows.join('')}</table>`);
	return page.locator('table').screenshot({ scale: 'css' });
}

async function run(name: string, browser: Browser): Promise<void> {
	for (const theme of ['light', 'dark'] as const) {
		const shots: Buffer[][] = [];
		for (const side of ['reference', 'catalog'] as const) {
			const context = await browser.newContext({ baseURL: `http://127.0.0.1:${port}`, viewport: { width: 1280, height: 720 } });
			shots.push(await capture(await context.newPage(), side, theme));
			await context.close();
		}
		const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
		writeFileSync(`${outDir}${name}-${theme}.png`, await sheet(page, `${name}, ${theme}`, shots[0], shots[1]));
		await page.close();
		console.log(`Wrote ${name}-${theme}.png`);
	}
}

const server = spawn(process.execPath, [path('../../support/static-server.ts')], {
	env: { ...process.env, BUI_TEST_PORT: String(port) },
	stdio: ['ignore', 'pipe', 'inherit'],
});
try {
	await new Promise<void>((resolve, reject) => {
		server.stdout.on('data', (data: Buffer) => {
			if (String(data).includes('Test server listening on')) {
				resolve();
			}
		});
		server.on('exit', () => reject(new Error('The test server did not start.')));
	});
	mkdirSync(outDir, { recursive: true });
	for (const [name, type] of Object.entries({ chromium, firefox, webkit })) {
		const browser = await type.launch();
		await run(name, browser);
		await browser.close();
	}
} finally {
	server.kill();
}
