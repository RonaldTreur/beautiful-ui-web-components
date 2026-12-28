// Draws every marble on the page with one WebGL context, one after another, and
// copies each into the avatar's own 2D canvas. Chromium and WebKit keep 16
// contexts on a page and drop the oldest, which may be the host's.
//
// Adapted from Beautiful UI at d89776f, components/primitives/AgentAvatar.tsx.
// MIT, see THIRD_PARTY_NOTICES.md. Upstream's renderer keeps its context and
// its frame loop, and does not handle a lost context (decision 0035).

import type { Marble } from './marble.js';
import { fragmentSource, vertexSource } from './shader.js';

/** Seconds of swirl for each second on the clock. */
const speeds = { idle: 1, working: 3.2 };

/** The longest step between two frames, in seconds, so the swirl does not jump after a pause. */
const longestStep = 0.1;

/** What one avatar has drawn. */
export class Sketch {
	/** How far the swirl is, in seconds. */
	time = 0;

	/** Whether the avatar is in view. Only then is it drawn. */
	visible = false;

	working = false;

	/** Whether the canvas does not show the marble yet. */
	dirty = true;

	constructor(readonly context: CanvasRenderingContext2D, public marble: Marble) {}

	/** Takes a marble, with a bitmap of `pixels` by `pixels`, and starts its swirl. */
	show(marble: Marble, pixels: number): void {
		this.marble = marble;
		this.time = marble.seed * 40;
		// This clears the canvas too.
		this.context.canvas.width = pixels;
		this.context.canvas.height = pixels;
		this.dirty = true;
	}

	/** Empties the canvas, so the gradient under it shows. */
	clear(): void {
		const { width, height } = this.context.canvas;
		this.context.clearRect(0, 0, width, height);
		this.dirty = true;
	}
}

type Uniforms = ReturnType<typeof locateUniforms>;

function locateUniforms(gl: WebGLRenderingContext, program: WebGLProgram) {
	const locate = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(program, name);
	return {
		resolution: locate('u_res'),
		time: locate('u_time'),
		seed: locate('u_seed'),
		glass: locate('u_bg'),
		balls: ['u_c0', 'u_c1', 'u_c2', 'u_c3'].map(locate),
	};
}

/** Builds the program and the one triangle that covers the canvas. Null when the shader does not build. */
function buildProgram(gl: WebGLRenderingContext): Uniforms | null {
	const program = gl.createProgram();
	for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]] as const) {
		const shader = gl.createShader(type);
		if (!shader) {
			return null;
		}
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
	}
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		return null;
	}
	gl.useProgram(program);
	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
	const position = gl.getAttribLocation(program, 'a_pos');
	gl.enableVertexAttribArray(position);
	gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
	return locateUniforms(gl, program);
}

class MarbleRenderer {
	private readonly sketches = new Set<Sketch>();

	private gl: WebGLRenderingContext | null = null;

	/** Null while the context is lost. */
	private uniforms: Uniforms | null = null;

	/** WebGL is missing or the shader does not build. It is not tried again, as upstream does not. */
	private failed = false;

	private reducedMotion: MediaQueryList | null = null;

	private frame: number | null = null;

	/** The clock's time at the last frame. Null when no frame came before. */
	private lastFrame: number | null = null;

	/** Draws `sketch` from now on, while it is visible. */
	add(sketch: Sketch): void {
		this.sketches.add(sketch);
		if (!this.reducedMotion) {
			this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
			this.reducedMotion.addEventListener('change', this.update);
		}
		if (this.failed || (this.gl && !this.uniforms)) {
			// It may still show what it drew before it was removed.
			sketch.clear();
		}
		this.update();
	}

	/**
	 * Stops drawing `sketch`. After the last one, everything is let go of in the
	 * next frame, so an avatar that is moved in the document keeps the context.
	 */
	remove(sketch: Sketch): void {
		this.sketches.delete(sketch);
		if (this.sketches.size === 0) {
			this.frame ??= requestAnimationFrame(this.tick);
		}
	}

	/** Asks for a frame if a sketch in view moves or has a change to draw. Call it after a change to a sketch. */
	readonly update = (): void => {
		const canDraw = !this.failed && (!this.gl || this.uniforms);
		if (canDraw && [...this.sketches].some((sketch) => sketch.visible && (sketch.dirty || this.speedOf(sketch) > 0))) {
			this.frame ??= requestAnimationFrame(this.tick);
		}
	};

	private speedOf(sketch: Sketch): number {
		if (this.reducedMotion?.matches) {
			return 0;
		}
		return sketch.working ? speeds.working : speeds.idle;
	}

	private readonly tick = (now: number): void => {
		this.frame = null;
		if (this.sketches.size === 0) {
			this.release();
			return;
		}
		const seconds = this.lastFrame === null ? 0 : Math.min(longestStep, (now - this.lastFrame) / 1000);
		this.lastFrame = now;
		for (const sketch of this.sketches) {
			const speed = this.speedOf(sketch);
			if (sketch.visible && (sketch.dirty || speed > 0)) {
				sketch.time += seconds * speed;
				this.draw(sketch);
			}
		}
		this.update();
		if (this.frame === null) {
			this.lastFrame = null;
		}
	};

	private draw(sketch: Sketch): void {
		this.open();
		const { gl, uniforms } = this;
		if (!gl || !uniforms) {
			return;
		}
		const { context, marble, time } = sketch;
		const { width: pixels } = context.canvas;
		const { canvas } = gl;
		if (canvas.width < pixels || canvas.height < pixels) {
			canvas.width = Math.max(canvas.width, pixels);
			canvas.height = Math.max(canvas.height, pixels);
		}
		gl.viewport(0, 0, pixels, pixels);
		gl.clearColor(0, 0, 0, 0);
		gl.clear(gl.COLOR_BUFFER_BIT);
		gl.uniform2f(uniforms.resolution, pixels, pixels);
		gl.uniform1f(uniforms.time, time);
		gl.uniform1f(uniforms.seed, marble.seed);
		gl.uniform3fv(uniforms.glass, marble.glassColor);
		marble.ballColors.forEach((color, index) => gl.uniform3fv(uniforms.balls[index], color));
		gl.drawArrays(gl.TRIANGLES, 0, 3);
		context.clearRect(0, 0, pixels, pixels);
		// WebGL counts from the bottom.
		context.drawImage(canvas, 0, canvas.height - pixels, pixels, pixels, 0, 0, pixels, pixels);
		sketch.dirty = false;
	}

	/** Makes the context, unless there is one or it failed before. */
	private open(): void {
		if (this.gl || this.failed) {
			return;
		}
		this.gl = document.createElement('canvas').getContext('webgl', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
		this.gl?.canvas.addEventListener('webglcontextlost', this.onLost);
		this.gl?.canvas.addEventListener('webglcontextrestored', this.onRestored);
		this.prepare();
	}

	/** Builds the program in the context. If that fails, every avatar keeps its gradient. */
	private prepare(): void {
		this.uniforms = this.gl && buildProgram(this.gl);
		// Nothing builds in a context that is lost. The restored one is tried again.
		if (!this.uniforms && !this.gl?.isContextLost()) {
			this.failed = true;
			this.closeContext();
			this.clearAll();
		}
	}

	private readonly onLost = (event: Event): void => {
		// Without this the browser does not restore it.
		event.preventDefault();
		this.uniforms = null;
		this.clearAll();
	};

	private readonly onRestored = (): void => {
		this.prepare();
		this.update();
	};

	private clearAll(): void {
		for (const sketch of this.sketches) {
			sketch.clear();
		}
	}

	private closeContext(): void {
		this.gl?.canvas.removeEventListener('webglcontextlost', this.onLost);
		this.gl?.canvas.removeEventListener('webglcontextrestored', this.onRestored);
		// Lost on purpose, so it stops counting against the browser's limit now and not when it is collected.
		this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
		this.gl = null;
		this.uniforms = null;
	}

	private release(): void {
		this.closeContext();
		this.lastFrame = null;
		this.reducedMotion?.removeEventListener('change', this.update);
		this.reducedMotion = null;
	}
}

/** The one renderer of the page. It holds nothing until an avatar is in view. */
export const marbleRenderer = new MarbleRenderer();
