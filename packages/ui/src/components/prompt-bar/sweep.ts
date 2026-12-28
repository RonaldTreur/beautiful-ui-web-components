// The rainbow sweep of <bui-prompt-bar>. The element loads this module, and
// glimm with it, when the first sweep plays.
//
// Ported from Beautiful UI at d89776f, components/primitives/PromptBar.tsx.
// Drawn by glimm 0.3.0, which the build bundles. Both MIT, see
// THIRD_PARTY_NOTICES.md. Upstream keeps its canvas and its WebGL context for
// as long as the bar is there. Here they last as long as a sweep (decision 0036).

import { ACCENTS, type ShaderController, accentChain, createShader, playSweep } from 'glimm';

const rainbow = accentChain([
	ACCENTS.red,
	ACCENTS.orange,
	ACCENTS.yellow,
	ACCENTS.green,
	ACCENTS.cyan,
	ACCENTS.blue,
	ACCENTS.purple,
]);

/** Null without WebGL. `createShader()` takes its hue from `Math.random()`, which upstream pins so that every sweep has the same colors. */
function createRainbowShader(canvas: HTMLCanvasElement): ShaderController | null {
	const { random } = Math;
	Math.random = () => 0;
	try {
		return createShader({ canvas, palette: rainbow, direction: 'ltr', bandTight: 10, swellAmount: 0.85 });
	} finally {
		Math.random = random;
	}
}

/**
 * Plays one sweep behind the controls of `composer`, on a canvas made for it,
 * and resolves when it has ended: at its end, when `signal` aborts or when the
 * browser takes the WebGL context away. By then the canvas is gone and its
 * context released. Without WebGL nothing plays.
 */
export async function sweepAcross(composer: HTMLElement, signal: AbortSignal): Promise<void> {
	const canvas = document.createElement('canvas');
	canvas.className = 'sweep';
	canvas.setAttribute('aria-hidden', 'true');
	// In the tree first: the shader takes its size from the canvas's box.
	composer.prepend(canvas);
	const shader = createRainbowShader(canvas);
	if (shader) {
		const sweep = playSweep(shader, {
			palette: rainbow,
			direction: 'ltr',
			sweepMs: 570,
			outroMs: 80,
			peakAlpha: 1.3,
			bandTight: 10,
			brightness: 1.4,
			swellAmount: 1,
			waveSpeed: 1.8,
			easing: 'easeOutExpo',
		});
		// Canceled, `done` resolves too.
		signal.addEventListener('abort', sweep.cancel);
		canvas.addEventListener('webglcontextlost', sweep.cancel);
		await sweep.done;
		signal.removeEventListener('abort', sweep.cancel);
		canvas.removeEventListener('webglcontextlost', sweep.cancel);
		shader.destroy();
	}
	// glimm leaves the context to the canvas, where it counts against the browser's limit until it is collected.
	canvas.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
	// WebKit counts even a released context until it is collected, so after some twenty sweeps it takes away an idle
	// context of the host's. It lets go sooner of one that leaves with its document, so the canvas goes out in the
	// document of a frame that is never seen (decision 0036).
	const frame = document.createElement('iframe');
	canvas.replaceWith(frame);
	frame.contentDocument?.body.append(canvas);
	frame.remove();
}
